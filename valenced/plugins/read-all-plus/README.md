# Read All Plus 2.2.1

An expanded version of Read All Servers for Valenced Discord, customised for fluttershy_simper67.

## Install

1. Refresh Fluttershy’s Valenced repository and install or update **Read All Plus**. You can also install the release ZIP from file.
2. Enable **Read All Plus**, then fully close and reopen Discord.
3. Hold the **Messages** icon in the server sidebar to open the panel. You can also open **Read All Plus** from the Valenced settings section, or use this plugin's **Settings** button in the plugin manager.

Button labels in Valenced may vary slightly by build. The plugin manager's Settings button is available even when a Discord UI change prevents the sidebar shortcut from appearing.

Tap **Close** or use Android **Back** to return to the Discord screen you opened the panel from.

## What you can do

- Mark every available unread conversation as read, including servers, individual channels, DMs, group chats, active threads and posts.
- Clear **servers only**, **DMs and groups only**, **Threads & posts only**, the **current channel**, or the **current server**.
- Search by channel, person, server or ID and select exactly which conversations to clear.
- Exclude whole servers or individual channels and conversations. A protected server or parent channel also protects its threads and posts.
- Include or skip muted conversations, and protect any conversation with mentions.
- See how many conversations are ready, preview a bulk action, follow its progress, and stop the remaining batches.
- Review recent results, clear your activity history, and choose quiet completion.
- Keep exclusions separate for each signed-in Discord account.

## Forums, media and threads

Leave **Options → Include active threads** enabled to include visible, loaded threads even if you haven’t joined them. On Discord 358.15, Read All Plus checks **NEW** labels on forum and media posts separately from unread replies. A post with zero replies can still count. Each post counts once.

Version 2.2.1 fixes posts that kept appearing under **Awaiting confirmation**. Discord can skip a post in a normal batch when it has only a **NEW** badge. For a complete set of eligible new posts, Read All Plus advances the forum marker to the newest post ID in your preview. It checks the posts again and sends individual read actions for selections, incomplete lists and any thread still unread. When a forum is open, Discord may need a moment to refresh its sidebar count.

- Use **Threads & posts only** to leave regular channels, DMs and groups alone. **Mark everything read**, **Servers only** and **Current server** include eligible posts too.
- Choose **Current channel** from a forum or media channel for its posts. From inside a thread it clears only that thread.
- Use **Channels → Threads** to pick individual posts. Search by post title, parent channel, server or ID.
- In **Exclusions → Conversations**, choose the parent channel labelled **All posts** to protect the whole forum or media channel. You can also exclude a single post.

## Defaults

Muted conversations and active threads are included. Mention protection is off, and the preview confirmation is on. Exclusions start empty. Nothing is marked as read simply by enabling the plugin or opening Discord.

## How it behaves

“Read” means **mark messages as read** and clear their unread markers. This plugin does not speak or summarise message content. It works with Discord's channel and read-state information and uses Discord's normal read acknowledgement flow.

Actions capture the latest known message for each target when you preview the action. Messages arriving afterwards stay unread. Regular batches contain up to 25 conversations. Individual thread actions are spaced out. **Stop** cancels remaining work. Earlier read actions cannot be undone.

Only channels available to your account and loaded into Discord can be included. Voice and stage text chats are included when their read state and latest message are available. The plugin skips hidden, archived and unloaded threads. It never joins threads or downloads message history. If a post is missing, open the forum or media feed and refresh the panel.

The result separates **confirmed**, **awaiting confirmation**, **failed** and **skipped** updates. A completed queue is not a guarantee that Discord has finished syncing every acknowledgement. If the app is offline or a new Discord build changes its read-state internals, unconfirmed items remain visible instead of being reported as successes.

Switching accounts or disabling the plugin stops the remaining queue. Saved history contains timestamps and counts, not message contents. The plugin makes no independent HTTP requests and loads no remote scripts.

## Compatibility and validation

Packaged for Valenced's format-1 manifest and `valenced.api` version 1. Uses Valenced's plugin settings, storage, patcher and Discord Flux APIs. The full-screen panel uses Discord theme colours where available. Tabs and the queue controls stay visible while the content scrolls. Channels and exclusions use virtualized lists, and the selection bar stays visible while you scroll the Channels tab.

The included tests reproduce a run with 333 regular chats and 198 new forum or media posts using simulated Discord 358.15 read actions. Other tests cover channel discovery, private chats, new posts and unread replies, thread inheritance, muted channels, mentions, message snapshots, queue batching, stop/disable, account changes, error reporting, plugin loading, settings access and the long-press shortcut. Tests use mocked Discord stores. This package has not been run on your Android device, so the live Discord UI and server synchronisation still need an on-device check.

## Source and rebuild

All source is included in `source/`. Node.js 20 or newer is sufficient; no dependencies are needed.

```sh
cd source
node build.cjs
node --test tests/*.test.cjs
```

The root `index.js` is the runnable installation script. `source/` is included for inspection and modification, not as a substitute for the compiled script.

## Credits

Original **Read All Servers 1.0.2**: sapphire / aeongdesu, <https://github.com/aeongdesu/slimplugins>.

The original Messages long-press hook informed this version. The server-channel bulk acknowledgement shape was cross-checked against the ReadAllNotificationsButton implementation in Vencord, <https://github.com/Vendicated/Vencord/tree/main/src/plugins/readAllNotificationsButton>. The native API and manifest were checked against <https://github.com/Valenced/valenced>.

Licensed under GPL-3.0-or-later. See `LICENSE` and `NOTICE.txt`.
