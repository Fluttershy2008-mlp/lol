# Fluttershy's Revenge plugins

## Valenced

Paste this into Valenced's **Repository URL** field:

```text
https://fluttershy2008-mlp.github.io/lol/valenced/index.json
```

**Message Load Retry 1.0.0-beta1** automatically retries a failed message load in the open chat. [Usage and source](valenced/plugins/message-load-retry/README.md).

All **21 unique plugins** plus five native theme plugins are available as Valenced previews. **SaveAsSticker 1.0.0-beta4** and **Stealmoji 1.0.0-beta6** include a searchable server picker and accept Discord's different upload-response formats, verifying a new server entry when a successful response is empty. Stealmoji now uses a regular Valenced page, avoiding nested popup windows. It returns after success/copying, keeps Close available while busy and bounds stalled operations. SaveAsSticker also bundles PNG/JPEG resizing for builds without a working cropper. **Server Leaver 1.0.0-beta6** puts ID editing in a separate dialog so Protect cannot focus an editor in the scrolling preview. Your 22 main server IDs and additional protections are preserved. Refresh the repository, update these three plugins, then fully restart Discord.

More Alts! remains at **1.0.0-beta8**, InfoCommands at **1.0.0-beta9**, Friends List and Blocked User List at **1.0.0-beta4**; CustomRPC, ExpressionCloner, Copy User ID, Addon List and Valid User at **1.0.0-beta3**; AutoText and other ports at **1.0.0-beta2**. [Valenced setup, raw fallback and validation notes](valenced/README.md).

**Altitude** is now available for Valenced, including **High Altitude**, **Low Altitude**, clear wallpapers in chat and Settings, and a bundled **Lexend Deca** font pack. [Install and select Altitude](valenced/themes/altitude/README.md).

**Auto Quest 1.2.2** keeps concurrent video quests running with native HTTP response fixes, bounded connection retries and automatic recovery after Discord reconnects. Refresh the Valenced repository, update Auto Quest and fully restart Discord. Open **Settings → Valenced → Auto Quest** to see each quest's progress and any specific error code. [Supported quests and setup](valenced/plugins/auto-quest/README.md).

**Streak Tracker 1.0.0-beta4** adds opt-in group DM and server streaks. Open **Settings → Valenced → Streak Tracker → Who to track** to choose chats by ID. Refresh this repository, update the plugin, then fully restart Discord. [Usage and source](valenced/plugins/streak-tracker/README.md).

**Better Font Scale 1.0.0-beta5** adds a compact OpenDyslexic preset and controls for reply size, letter spacing, and line spacing. [Usage and source](valenced/plugins/better-font-scale/README.md).

**Voice Messages 1.0.2** is available for Valenced Android. Refresh this repository and install or update it from **Browse Plugins**. [Usage and source](valenced/plugins/voice-messages/README.md).

## Revenge Next

Paste this into **Plugins > Settings > Advanced > Repository URL**:

```text
https://fluttershy2008-mlp.github.io/lol/index.json
```

Tap **Add repository**, then open Browse Plugins. If you already added the Pages root or raw repository, refresh that entry instead of adding a duplicate.

The catalogue contains **21 plugin ports** and **four native themes**. **InfoCommands is at 1.0.0-beta16**, with shared Server Info data fixes and the existing Next sheet. **Server Leaver is at 1.0.0-beta7** with a separate protected-ID dialog. **SaveAsSticker is at 1.0.0-beta6** with cropping and scrolling fixes, and **Stealmoji at 1.0.0-beta8** with shared source for the Valenced page picker, cleanup after copying/uploading and cancellable preparation. **ExpressionCloner, Friends List, Blocked User List, Copy User ID and Addon List are at 1.0.0-beta5**, **Valid User at 1.0.0-beta7**, **More Alts! at 1.0.0-beta9**, and **AutoText at 1.0.0-beta6**. Other plugin ports remain at **1.0.0-beta4**. Update the plugins you use, then fully restart Discord. Keep Revenge Community Plugins enabled for the Themes API dependency.

Beta4 fixes Addon List's native response handling and repository links. All plugin ports also remove patches and timers immediately when stopped. Automated checks cover all ports and package downloads. Physical Android testing is still required, including Samsung S26 Ultra with Android 17 / One UI 9.

- [Setup and included plugins](revenge-next/README.md)
- [Per-plugin compatibility and test results](revenge-next/COMPATIBILITY.md)
- [Repository catalogue](https://fluttershy2008-mlp.github.io/lol/index.json)
- [Raw fallback URL](https://raw.githubusercontent.com/Fluttershy2008-mlp/lol/main/revenge-next/index.json)

## Classic Revenge

Existing Classic plugin URLs still serve their original bundles. [Classic setup and compatibility notes](compatibility/README.md) describe those installs. Next uses the repository URL above and separate settings storage.
