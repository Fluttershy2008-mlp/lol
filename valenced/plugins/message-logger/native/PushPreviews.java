// SPDX-License-Identifier: GPL-3.0-or-later
package dev.fluttershy2008.messagelogger;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ResolveInfo;
import android.os.Bundle;
import android.util.AtomicFile;
import app.valenced.plugins.PluginBuilder;
import app.valenced.plugins.PluginScope;
import de.robv.android.xposed.XC_MethodHook;
import de.robv.android.xposed.XposedBridge;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import kotlin.Unit;
import kotlin.jvm.functions.Function1;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class PushPreviews {
    public static final PluginBuilder plugin = new PluginBuilder();
    private static final String PREFIX = "dev.fluttershy2008.message-logger.";
    private static final String FCM = "com.google.android.c2dm.intent.RECEIVE";
    private static final String FCM_PERMISSION = "com.google.android.c2dm.permission.SEND";
    private static final String CLIENT = "com.discord.notifications.client.NotificationClient";
    private static final Pattern ID = Pattern.compile("[0-9]{1,20}");
    private static final int MAX_PREVIEWS = 80;
    private static final int MAX_FILE = 512 * 1024;
    private static final long RETENTION = 7L * 24 * 60 * 60 * 1000;
    private static Session session;

    static {
        plugin.start(new Function1<PluginScope, Unit>() {
            @Override public Unit invoke(PluginScope scope) {
                start(scope);
                return Unit.INSTANCE;
            }
        });
        plugin.stop(new Function1<PluginScope, Unit>() {
            @Override public Unit invoke(PluginScope scope) {
                stop();
                return Unit.INSTANCE;
            }
        });
    }

    private PushPreviews() {}

    private static synchronized void start(final PluginScope scope) {
        stop();
        final Session current = new Session(scope.getStorageDir());
        session = current;
        scope.getBridge().registerMethod(PREFIX + "notificationPreviews", new Function1<List<?>, Object>() {
            @Override public Object invoke(List<?> args) { return current.sync(string(args, 0)); }
        });
        scope.getBridge().registerMethod(PREFIX + "clearNotificationPreviews", new Function1<List<?>, Object>() {
            @Override public Object invoke(List<?> args) {
                return current.clear(string(args, 0), string(args, 1), string(args, 2));
            }
        });
        scope.withAppContext(new Function1<Context, Unit>() {
            @Override public Unit invoke(Context context) {
                current.install(context, scope.getClassLoader());
                return Unit.INSTANCE;
            }
        });
    }

    private static synchronized void stop() {
        if (session != null) session.close();
        session = null;
    }

    private static String string(List<?> args, int index) {
        return args.size() > index && args.get(index) instanceof String ? (String) args.get(index) : "";
    }

    private interface Payload {
        String get(String key);
    }

    private static boolean isId(String value) {
        return value != null && ID.matcher(value).matches();
    }

    private static String limit(String value, int maximum) {
        if (value == null) return "";
        if (value.length() <= maximum) return value;
        return value.substring(0, Character.isHighSurrogate(value.charAt(maximum - 1)) ? maximum - 1 : maximum);
    }

    private static String first(String value, String fallback) {
        return value == null || value.isEmpty() ? fallback : value;
    }

    private static boolean truth(String value) {
        return "true".equalsIgnoreCase(value) || "1".equals(value);
    }

    private static boolean ignored(JSONObject rules, String key, String id) {
        JSONArray ids = rules.optJSONArray(key);
        if (ids == null) return false;
        for (int i = 0; i < ids.length(); i++) if (id.equals(ids.optString(i))) return true;
        return false;
    }

    private static JSONObject object(String text, int maximum) {
        try { return text != null && text.length() <= maximum ? new JSONObject(text) : new JSONObject(); }
        catch (JSONException error) { return new JSONObject(); }
    }

    private static long number(String value) {
        try { return Long.parseLong(value); }
        catch (NumberFormatException error) { return 0; }
    }

    private static JSONObject preview(Payload data, JSONObject rules, long now) throws JSONException {
        if (!"MESSAGE_CREATE".equals(data.get("type")) || truth(data.get("is_spoiler_channel"))) return null;
        String account = data.get("receiving_user_id");
        if (!isId(account) || !account.equals(rules.optString("account")) || !rules.optBoolean("enabled")) return null;
        String channel = data.get("channel_id");
        String messageId = data.get("message_id");
        if (!isId(channel) || !isId(messageId) || ignored(rules, "channels", channel)) return null;

        JSONObject message = object(data.get("message"), 48_000);
        JSONObject author = message.optJSONObject("author");
        if (author == null) author = new JSONObject();
        String sender = first(data.get("user_id"), author.optString("id"));
        String guild = first(data.get("guild_id"), "");
        boolean bot = author.optBoolean("bot") || truth(data.get("user_bot"));
        long flags = number(data.get("message_flags")) | message.optLong("flags");
        if (!isId(sender) || "1".equals(sender) || (flags & 64) != 0
                || (bot && rules.optBoolean("ignoreBots")) || (sender.equals(account) && rules.optBoolean("ignoreSelf"))
                || ignored(rules, "users", sender) || (!guild.isEmpty() && ignored(rules, "guilds", guild))) return null;

        String content = limit(first(data.get("message_content"), message.optString("content")), 2000);
        if (content.trim().isEmpty()) return null;
        String name = first(author.optString("global_name"), first(data.get("user_global_name"),
                first(author.optString("username"), data.get("user_username"))));
        return new JSONObject()
                .put("account", account).put("id", messageId).put("channelId", channel)
                .put("guildId", isId(guild) ? guild : "").put("channelName", limit(data.get("channel_name"), 200))
                .put("authorId", sender).put("authorName", limit(name, 200)).put("bot", bot)
                .put("content", content).put("receivedAt", now);
    }

    private static final class Session {
        private final AtomicFile settings;
        private final AtomicFile archive;
        private final List<XC_MethodHook.Unhook> hooks = new ArrayList<>();
        private boolean active = true;
        private NotificationManager notifications;

        Session(File directory) {
            settings = new AtomicFile(new File(directory, "notification-settings.json"));
            archive = new AtomicFile(new File(directory, "notification-previews.json"));
        }

        synchronized void install(final Context context, ClassLoader loader) {
            if (!active) return;
            notifications = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            try {
                Method receive = Class.forName(CLIENT, false, loader)
                        .getDeclaredMethod("onNotificationReceived", Context.class, Map.class);
                hooks.add(XposedBridge.hookMethod(receive, new XC_MethodHook() {
                    @Override protected void beforeHookedMethod(MethodHookParam param) {
                        if (!(param.args[1] instanceof Map)) return;
                        final Map<?, ?> data = (Map<?, ?>) param.args[1];
                        capture(new Payload() {
                            @Override public String get(String key) {
                                Object value = data.get(key);
                                return value instanceof String ? (String) value : null;
                            }
                        });
                    }
                }));
            } catch (Exception | LinkageError error) { /* The Firebase receiver can supply the same payload. */ }

            try {
                Intent action = new Intent(FCM).setPackage(context.getPackageName());
                Set<Method> installed = new HashSet<>();
                for (ResolveInfo match : context.getPackageManager().queryBroadcastReceivers(action, 0)) {
                    ActivityInfo info = match.activityInfo;
                    if (info == null || !context.getPackageName().equals(info.packageName)
                            || !FCM_PERMISSION.equals(info.permission)) continue;
                    try {
                        final Class<?> receiver = Class.forName(info.name, false, loader);
                        Method receive = receiver.getMethod("onReceive", Context.class, Intent.class);
                        if (!installed.add(receive)) continue;
                        hooks.add(XposedBridge.hookMethod(receive, new XC_MethodHook() {
                            @Override protected void beforeHookedMethod(MethodHookParam param) {
                                if (!receiver.isInstance(param.thisObject) || !(param.args[1] instanceof Intent)) return;
                                Intent incoming = (Intent) param.args[1];
                                if (!FCM.equals(incoming.getAction())) return;
                                try {
                                    final Bundle extras = incoming.getExtras();
                                    if (extras == null) return;
                                    capture(new Payload() {
                                        @Override public String get(String key) {
                                            Object value = extras.get(key);
                                            return value instanceof String ? (String) value : null;
                                        }
                                    });
                                } catch (RuntimeException error) { /* The host still receives malformed data normally. */ }
                            }
                        }));
                    } catch (Exception | LinkageError error) { /* Try the remaining protected receivers. */ }
                }
            } catch (RuntimeException error) { /* The Discord notification client hook can still run. */ }
        }

        private synchronized void capture(Payload data) {
            if (!active) return;
            try {
                if (notifications == null || !notifications.areNotificationsEnabled()) return;
                long now = System.currentTimeMillis();
                JSONObject row = preview(data, read(settings, 32_000), now);
                if (row == null) return;
                JSONArray stored = recent(now);
                String id = row.optString("id");
                String account = row.optString("account");
                JSONArray next = new JSONArray().put(row);
                for (int i = 0; i < stored.length() && next.length() < MAX_PREVIEWS; i++) {
                    JSONObject old = stored.getJSONObject(i);
                    if (id.equals(old.optString("id")) && account.equals(old.optString("account"))) return;
                    next.put(old);
                }
                write(archive, new JSONObject().put("entries", next));
            } catch (IOException | JSONException | RuntimeException error) { /* Logging must leave Discord's push delivery intact. */ }
        }

        synchronized String sync(String raw) {
            if (!active) return null;
            JSONObject rules = object(raw, 32_000);
            String account = rules.optString("account");
            if (!isId(account)) return null;
            try {
                JSONObject previous = read(settings, 32_000);
                if (!rules.optBoolean("enabled")) {
                    if (account.equals(previous.optString("account"))) settings.delete();
                    clear(account, "", "");
                    return new JSONArray().toString();
                }
                if (!previous.toString().equals(rules.toString())) write(settings, rules);
                JSONArray result = new JSONArray();
                JSONArray stored = recent(System.currentTimeMillis());
                for (int i = 0; i < stored.length(); i++) {
                    JSONObject row = stored.getJSONObject(i);
                    if (account.equals(row.optString("account"))) result.put(row);
                }
                return result.toString();
            } catch (IOException | JSONException error) { return null; }
        }

        synchronized boolean clear(String account, String channel, String id) {
            if (!active || !isId(account) || (!channel.isEmpty() && !isId(channel)) || (!id.isEmpty() && !isId(id))) return false;
            try {
                JSONArray remaining = new JSONArray();
                JSONArray stored = recent(System.currentTimeMillis());
                for (int i = 0; i < stored.length(); i++) {
                    JSONObject row = stored.getJSONObject(i);
                    if (account.equals(row.optString("account")) && (channel.isEmpty() || channel.equals(row.optString("channelId")))
                            && (id.isEmpty() || id.equals(row.optString("id")))) continue;
                    remaining.put(row);
                }
                if (remaining.length() == 0) archive.delete();
                else write(archive, new JSONObject().put("entries", remaining));
                return true;
            } catch (IOException | JSONException error) { return false; }
        }

        private JSONArray recent(long now) {
            JSONArray entries = read(archive, MAX_FILE).optJSONArray("entries");
            JSONArray recent = new JSONArray();
            if (entries == null) return recent;
            for (int i = 0; i < entries.length() && recent.length() < MAX_PREVIEWS; i++) {
                JSONObject row = entries.optJSONObject(i);
                if (row != null && row.optLong("receivedAt") >= now - RETENTION) recent.put(row);
            }
            return recent;
        }

        private static JSONObject read(AtomicFile file, int maximum) {
            try { return object(new String(file.readFully(), StandardCharsets.UTF_8), maximum); }
            catch (IOException error) { return new JSONObject(); }
        }

        private static void write(AtomicFile file, JSONObject value) throws IOException {
            FileOutputStream stream = file.startWrite();
            try {
                stream.write(value.toString().getBytes(StandardCharsets.UTF_8));
                file.finishWrite(stream);
            } catch (IOException error) {
                file.failWrite(stream);
                throw error;
            }
        }

        synchronized void close() {
            active = false;
            for (XC_MethodHook.Unhook hook : hooks) hook.unhook();
            hooks.clear();
        }
    }
}
