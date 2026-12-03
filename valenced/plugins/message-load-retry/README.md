# Message Load Retry

Refresh Fluttershy's repository in Valenced and install **Message Load Retry** from **Browse Plugins**. Enable it and fully restart Discord. It runs automatically in the chat you are viewing, including DMs, group DMs, server channels and threads.

When **Load More Messages** is stuck, the plugin uses the current message list to load the correct older or newer page. If Discord opens a blank chat whose history row is ready to load, the plugin starts the load automatically. It uses Discord's own message loader and preserves the history cursor or jump target.

When a load fails or the requested page does not advance, the plugin tries again after 1.5 seconds and, if needed, after 4.5 seconds. It waits while Discord reports an offline connection or the app is in the background. Leaving the chat, switching accounts or disabling the plugin cancels a queued retry.
