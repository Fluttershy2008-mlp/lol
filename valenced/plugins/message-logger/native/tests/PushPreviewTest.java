import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public final class PushPreviewTest {
    private static final String RECEIVER = "200000000000000001";
    private static final String SENDER = "100000000000000001";

    public static void main(String[] args) throws Exception {
        Class<?> plugin = Class.forName("dev.fluttershy2008.messagelogger.PushPreviews");
        Class<?> payload = Class.forName(plugin.getName() + "$Payload");
        Method capture = plugin.getDeclaredMethod("preview", payload, JSONObject.class, long.class);
        capture.setAccessible(true);
        Map<String, String> fields = new HashMap<>();
        fields.put("type", "MESSAGE_CREATE");
        fields.put("receiving_user_id", RECEIVER);
        fields.put("channel_id", "300000000000000001");
        fields.put("message_id", "400000000000000001");
        fields.put("message_content", "Hi hello");
        fields.put("message", "{\"author\":{\"id\":\"" + SENDER + "\",\"global_name\":\"Sender\"}}");
        fields.put("token", "not-part-of-the-preview");
        Object data = Proxy.newProxyInstance(plugin.getClassLoader(), new Class<?>[]{payload}, (p, m, parameters) -> fields.get(parameters[0]));
        JSONObject rules = new JSONObject().put("enabled", true).put("account", RECEIVER);
        JSONObject preview = (JSONObject) capture.invoke(null, data, rules, 1000L);
        check("Hi hello".equals(preview.getString("content")));
        check(SENDER.equals(preview.getString("authorId")));
        check("Sender".equals(preview.getString("authorName")));
        check(!preview.has("token") && preview.getLong("receivedAt") == 1000L);

        check(capture.invoke(null, data, new JSONObject().put("enabled", true).put("account", SENDER), 1000L) == null);
        check(capture.invoke(null, data, new JSONObject().put("enabled", false).put("account", RECEIVER), 1000L) == null);
        check(capture.invoke(null, data, rules.put("users", new JSONArray().put(SENDER)), 1000L) == null);
        rules.remove("users");
        fields.put("is_spoiler_channel", "true");
        check(capture.invoke(null, data, rules, 1000L) == null);
        fields.remove("is_spoiler_channel");
        fields.put("message_flags", "64");
        check(capture.invoke(null, data, rules, 1000L) == null);
        fields.remove("message_flags");
        fields.put("type", "CALL_RING");
        check(capture.invoke(null, data, rules, 1000L) == null);
        System.out.println("Discord push preview parsing and account/filter checks passed.");
    }

    private static void check(boolean condition) {
        if (!condition) throw new AssertionError("Unexpected push preview");
    }
}
