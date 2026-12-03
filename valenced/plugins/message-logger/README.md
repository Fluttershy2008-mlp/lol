# Message Logger for Valenced

Update to **1.0.0-beta8** and open Discord once to arm Android notification capture for the signed-in account. **Keep history after restart** is enabled by default.

- **Settings → Valenced → Message Logger** opens the logging options and full history.
- **`/messagelogger`** opens the history for the current chat. Switch to all channels to search across recorded messages.
- Long-press a message with a recorded edit or deletion and tap **View Message History**. **Clear Message History** clears the record and removes its retained chat row if the message was deleted.
- Older versions label attachments that were removed in the next version. Discord attachment links can expire.

Use **Open message history** after restarting to see records from an earlier session. Enable **Keep deleted messages in chat** to keep cached deletions visible in red in the current session. Each account has a bounded history of up to 200 messages, with archives for up to five accounts. Signing out clears that account's archive.

On Android, go to **Open message history → Notifications** for text saved from Discord message pushes, including pushes that arrived before chat opened. **Log deleted messages** and **Keep history after restart** enable capture. The queue holds up to 80 previews from the past seven days and follows your ignore settings. Discord's deletion event confirms the deletion and lets the logger use a saved preview as an earlier copy.

The mobile port adapts [Vencord MessageLogger](https://github.com/Vendicated/Vencord/tree/main/src/plugins/messageLogger) and uses the repository's shared message history and retention engine. Run `node valenced/plugins/message-logger/build.mjs` to regenerate the JS bundle. Build the native payload with `python3 valenced/plugins/message-logger/native/build.py`, with `ANDROID_JAR` and `D8_JAR` set to the SDK and compiler jars.
