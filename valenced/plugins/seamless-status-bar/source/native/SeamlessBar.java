/* SPDX-License-Identifier: MIT */
package dev.fluttershy2008.statusbar;

import android.app.Activity;
import android.app.Application;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import app.valenced.plugins.PluginBuilder;
import app.valenced.plugins.PluginScope;
import java.util.List;
import kotlin.Unit;
import kotlin.jvm.functions.Function1;

/** Bind only the launcher activity reported by Valenced, including recreations. */
public final class SeamlessBar implements Application.ActivityLifecycleCallbacks {
    public static final PluginBuilder plugin = new PluginBuilder();
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static volatile SeamlessBar current;
    private Application application;
    private Class<?> launcher;
    private WindowBar bar;
    private String mode = "auto";
    private int colour = 0xff101f34;
    private boolean extend = true;

    static {
        plugin.start(new Function1<PluginScope, Unit>() {
            @Override public Unit invoke(PluginScope scope) {
                final SeamlessBar session = new SeamlessBar();
                final SeamlessBar old = current;
                current = session;
                if (old != null) old.dispose();
                scope.getBridge().registerMethod("dev.fluttershy2008.seamless-status-bar.configure",
                    new Function1<List<?>, Object>() {
                        @Override public Object invoke(List<?> args) { return session.configure(args); }
                    });
                scope.withAppActivity(new Function1<Activity, Unit>() {
                    @Override public Unit invoke(final Activity activity) {
                        UI.post(new Runnable() {
                            @Override public void run() { session.attach(activity); }
                        });
                        return Unit.INSTANCE;
                    }
                });
                return Unit.INSTANCE;
            }
        });
        plugin.stop(new Function1<PluginScope, Unit>() {
            @Override public Unit invoke(PluginScope scope) {
                SeamlessBar session = current;
                current = null;
                if (session != null) session.dispose();
                return Unit.INSTANCE;
            }
        });
    }

    private boolean configure(List<?> args) {
        if (current != this || args == null || args.size() != 3 || !(args.get(2) instanceof Boolean)) return false;
        final String nextMode = String.valueOf(args.get(0));
        final String hex = String.valueOf(args.get(1));
        final boolean nextExtend = Boolean.TRUE.equals(args.get(2));
        if (!("auto".equals(nextMode) || "clear".equals(nextMode) || "colour".equals(nextMode))
            || !hex.matches("#[a-fA-F0-9]{6}")) return false;
        UI.post(new Runnable() {
            @Override public void run() {
                if (current != SeamlessBar.this) return;
                mode = nextMode;
                colour = 0xff000000 | Integer.parseInt(hex.substring(1), 16);
                extend = nextExtend;
                if (bar != null) bar.configure(mode, colour, extend);
            }
        });
        return true;
    }

    private void attach(Activity activity) {
        if (current != this || activity == null) return;
        if (application == null) {
            application = activity.getApplication();
            launcher = activity.getClass();
            application.registerActivityLifecycleCallbacks(this);
        }
        if (activity.getClass() != launcher || activity.isDestroyed() || activity.isFinishing()) return;
        if (bar == null || bar.activity != activity) {
            detach();
            bar = new WindowBar(activity);
        }
        bar.configure(mode, colour, extend);
    }

    private void detach() {
        if (bar != null) bar.close();
        bar = null;
    }

    private void dispose() {
        UI.post(new Runnable() {
            @Override public void run() {
                if (application != null) application.unregisterActivityLifecycleCallbacks(SeamlessBar.this);
                application = null;
                launcher = null;
                detach();
            }
        });
    }

    @Override public void onActivityResumed(Activity activity) { attach(activity); }
    @Override public void onActivityDestroyed(Activity activity) {
        if (bar != null && bar.activity == activity) detach();
    }
    @Override public void onActivityCreated(Activity a, Bundle state) {}
    @Override public void onActivityStarted(Activity a) {}
    @Override public void onActivityPaused(Activity a) {}
    @Override public void onActivityStopped(Activity a) {}
    @Override public void onActivitySaveInstanceState(Activity a, Bundle state) {}
}
