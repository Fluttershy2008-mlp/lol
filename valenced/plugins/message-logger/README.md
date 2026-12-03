# Message Logger for Valenced

Update to **1.0.0-beta5** from the Valenced repository and restart Discord. Beta5 retains the Android Hermes startup fix and hardens deferred retained-message cleanup when the plugin stops during Flux dispatch. It uses the same plugin ID and settings as previous versions.

- **Settings → Valenced → Message Logger** opens the logging options and full history.
- **`/messagelogger`** opens the history for the current chat. Switch to all channels to search across recorded messages.
- Long-press a message with a recorded edit or deletion and tap **View Message History**. **Clear Message History** clears the record and removes its retained chat row if the message was deleted.
- Older versions label attachments that were removed in the next version. Discord attachment links can expire.

History stays in memory for the current session. The plugin records messages available in Discord's local cache when they change. Enable **Keep deleted messages in chat** to keep a local copy visible in chat. The setting is enabled by default.

The mobile port adapts [Vencord MessageLogger](https://github.com/Vendicated/Vencord/tree/main/src/plugins/messageLogger) and uses the repository's shared message history and retention engine. To regenerate `bundle.js`, run `node valenced/plugins/message-logger/build.mjs` from the repository root.
