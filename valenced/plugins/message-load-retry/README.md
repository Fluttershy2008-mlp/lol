# Message Load Retry

Refresh Fluttershy's repository in Valenced and install **Message Load Retry** from **Browse Plugins**. Enable it and fully restart Discord. It runs automatically in the chat you are viewing, including DMs, group DMs, server channels and threads.

When Discord reports that a message load failed, the plugin retries through Discord's own loader after 1.5 seconds and, if needed, again after 4.5 seconds. It keeps the original history cursor or jump target. It waits while Discord reports an offline connection or the app is in the background. Leaving the chat, switching accounts or disabling the plugin cancels a queued retry.

Recovery depends on Discord accepting the request. Discord still shows its usual error if it cannot load the messages.
