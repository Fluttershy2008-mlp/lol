# Message Load Retry

Refresh Fluttershy's repository in Valenced and install **Message Load Retry** from **Browse Plugins**. Enable it and fully restart Discord. It runs automatically in the chat you are viewing, including DMs, group DMs, server channels and threads.

If **Load More Messages** appears above just a few recent posts, you may have too little chat history to scroll. Version **1.0.0-beta5** asks Discord for an older page when the live chat is ready, has up to eight visible messages and still has older history. It also handles empty chats. A tap that starts no request gets a second check against the current chat and message ID.

If you use **Hide Blocked & Ignored Messages**, update it to **1.0.0-beta34** as well. It supplies the actual oldest and newest IDs, even when those messages are hidden. It handles the initial load and can continue through up to five pages when filtering leaves too few messages. Message Load Retry handles failures. Neither plugin needs to be enabled first. Servers you chose to hide are excluded from automatic loading.

The button can still appear at the start of loaded history. Tap it to request another page. A search or notification jump keeps its destination.

When a load fails or the requested page does not advance, the plugin tries again after 1.5 seconds and, if needed, after 4.5 seconds. It waits while Discord reports an offline connection or the app is in the background. Leaving the chat, switching accounts or disabling the plugin cancels a queued retry.
