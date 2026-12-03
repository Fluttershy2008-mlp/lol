# Message Logger for Valenced

Update to **1.0.0-beta7** from the Valenced repository and restart Discord. **Keep history after restart** is enabled by default. Recorded deletions and edits are saved in the app's local storage for the signed-in Discord account.

- **Settings → Valenced → Message Logger** opens the logging options and full history.
- **`/messagelogger`** opens the history for the current chat. Switch to all channels to search across recorded messages.
- Long-press a message with a recorded edit or deletion and tap **View Message History**. **Clear Message History** clears the record and removes its retained chat row if the message was deleted.
- Older versions label attachments that were removed in the next version. Discord attachment links can expire.

Use **Open message history** after restarting to see records from an earlier session. Enable **Keep deleted messages in chat** to keep cached deletions visible in red in the current session. Each account has a bounded history of up to 200 messages, with archives for up to five accounts. Signing out clears that account's archive.

If Discord reconnects and delivers an edit or deletion, the logger can also use a recent message it received during that session. A message sent and deleted during a full shutdown can only be logged if Discord supplies the necessary events and a copy of the message.

The mobile port adapts [Vencord MessageLogger](https://github.com/Vendicated/Vencord/tree/main/src/plugins/messageLogger) and uses the repository's shared message history and retention engine. To regenerate `bundle.js`, run `node valenced/plugins/message-logger/build.mjs` from the repository root.
