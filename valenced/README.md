## Discord 358.15 Stable

**[Read All Plus 2.2.0](plugins/read-all-plus/README.md)** includes new forum and media posts, unread replies and other active threads, even if you haven’t joined them. Leave **Include active threads** on and use **Mark everything read** or **Threads & posts only**. Only visible, loaded posts are included. You can exclude a single post or its whole parent channel.

**[Hide Blocked & Ignored Messages 1.0.0-beta35](plugins/hide-blocked-and-ignored-messages/reactions.js)** hides blocked and ignored users in the reaction list and subtracts their normal and Super Reactions from messages. An emoji disappears when no visible reactions remain. Your own reactions and whitelisted users stay visible. **People → Hide their reactions** is on by default.

For older messages Discord may initially provide only a count. The plugin spaces out Discord’s own lookups for the first page of reactors in the open chat. Counts can take a moment to update. On large or unavailable lists, only identified reactions are hidden. Opening the reaction list can load more names. This changes your view locally and leaves poll votes and other people’s reactions on Discord untouched.

**[Hide Blocked & Ignored Messages 1.0.0-beta34](plugins/hide-blocked-and-ignored-messages/pagination.js)** and **[Message Load Retry 1.0.0-beta5](plugins/message-load-retry/README.md)** address **Load More Messages** getting stuck above a few recent posts. Update both plugins and restart Discord. In a live chat with up to eight messages showing, the plugins load older history using the oldest actual message ID. Hide Blocked can follow up to five pages if most of the messages are hidden. The button stays available for older history.

**[Seamless Status Bar 1.0.0-beta1](plugins/seamless-status-bar/README.md)** removes the dark strip behind the clock and battery on Android. After enabling it, restart Discord. Automatic mode lets your theme show through and fills a remaining gap. If Discord still draws a dark band, open the plugin settings and select **Solid colour**. The default navy matches Rainbow Skies.

**Hide Blocked & Ignored Messages 1.0.0-beta33** brings a 2027 settings refresh with **All**, **Pings**, **People** and **Servers** tabs. Open **Hidden users & servers → Pings** to preview your choices. **Hide sender names** shows “Hidden user” for blocked or ignored senders in Discord Notifications. **Hide their @mentions** removes their tags from notification previews and chat, including a message you open from a direct ping. Your own tag and whitelisted users stay visible. Both switches default to on for new installs. Updates keep your existing mention setting.

**Hide Blocked & Ignored Messages 1.0.0-beta32** lets you tap a **mentioned you** notification to see that one message in chat, even if you blocked or ignored the sender. It works when the sender tags you alongside other people. Other messages stay hidden, and leaving the chat clears the exception. Role pings, @everyone and replies without a direct tag do not reveal messages.

**Hide Blocked & Ignored Messages 1.0.0-beta31** fixes **Load More Messages** getting stuck when hidden messages sit at the top or bottom of the chat. It uses the actual message IDs to load more history and keeps hidden messages out of view. It can follow up to five hidden pages at a time. You can still load more manually.

**ValidUser 1.0.0-beta10** opens Discord’s profile screen when you tap a resolved user mention, including in bot logs. You can open the first profile after restarting Discord directly from the mention. If the profile screen fails to open, the plugin tries Discord’s profile link.

**Discord profiles on Android 358.15** — Friends List 1.0.0-beta7, Blocked User List 1.0.0-beta8 and Relationship Notifier 1.0.0-beta11 use Discord’s own profile screen. Tap a friend, a blocked user’s name or **Profile** button, or **View profile** in your notification history. Discord may ask you to confirm before showing a blocked user’s profile. Viewing a profile leaves the block in place. The separate **View here** preview has been removed.

**[Bulk Attachments 1.0.11](plugins/bulk-attachments/README.md)** lets you select up to 100 files and sends them in groups of up to 10. Your caption and reply stay with the first group. Long-press your own message and choose **Add Attachments** to add files within the 10-file limit.

Use [Valenced 1.4.0](https://github.com/Valenced/valenced/releases/tag/1.4.0) with Discord 358.15. Refresh [this repository](https://fluttershy2008-mlp.github.io/lol/valenced/index.json), update your installed plugins, then restart Discord. If Valenced disabled a failed plugin, enable it again after updating. Keep your current release channel.

If startup failed with `Cannot assign to property 'logger' which has only a getter`, install the latest plugin updates. The shared plugin code now lets Valenced initialise its logger and load saved settings on the original plugin API. You can keep your settings and your current Manager installation.

These releases fix a startup error when plugins hook a Discord method that another plugin has already wrapped. The error mentions `getOwnPropertyDescriptor` and `createProxyTarget`. The regression test starts ExpressionCloner, Hide Blocked & Ignored Messages, SaveAsSticker, ValidUser and Translate together in both orders. It checks that Discord still handles each message and menu exactly once and that disabling the plugins restores the previous methods.

If Discord fails **before** plugins load with `target is not an object`, check the Valenced module version. Manager's **Current** and **Target** show the Discord version. For a stale module with a custom patch bundle, leave that bundle selected, use **Settings → Developer only → Reset module location**, then **Advanced → Clear cache** in Manager and **Reinstall**. Keep the same package name and signing key.

### Previous updates

**Message Logger 1.0.0-beta8** saves Discord's Android notification previews. Open **Message Logger → Open message history → Notifications** after restarting Discord. [Usage and source](plugins/message-logger/README.md).

**More Alts! 1.2.2-beta1** moves token entry into a separate dialog, fixes clipboard paste, and keeps the save result visible. Refresh this repository, select the Beta channel for More Alts!, then restart Discord. [Usage and source](plugins/more-alts/README.md).

**Better GIF Picker 1.0.0-beta3** adds custom categories for saved GIFs. **Delete category** sits above the GIF grid in the editor. Refresh the repository, install or update Better GIF Picker in Valenced, then restart Discord. [Usage and source](plugins/better-gif-picker/README.md).

**Silent Typing 1.0.0-beta1** hides your outgoing typing indicator. Use the keyboard button in the composer or **Chat Buttons → Silent Typing** to toggle it. [Usage and source](plugins/silent-typing/README.md).

**Hide Nitro Gift Button 1.0.0-beta1** hides the gift button beside the message field. Refresh the repository, install and enable it from **Browse Plugins**, then restart Discord. [Usage and source](plugins/hide-nitro-gift-button/README.md).

**Message Load Retry 1.0.0-beta2** recovers stuck **Load More Messages** pages and retries failed loads in the open chat. Refresh the repository, install or update it from **Browse Plugins**, and fully restart Discord. [Usage and source](plugins/message-load-retry/README.md).

**Birthday Badge 1.0.0-beta3** puts upcoming birthdays first in a compact list, adds a month picker, and uses a smaller profile countdown. Open **Settings → Valenced → Birthday Badge** to manage your saved dates. [Usage and source](plugins/birthday-badge/README.md).

**Better Font Scale 1.0.0-beta5** adds a compact OpenDyslexic preset and controls for reply size, letter spacing, and line spacing. [Usage and source](plugins/better-font-scale/README.md).

**Streak Tracker 1.0.0-beta4** adds group DM and server streaks under **Settings → Valenced → Streak Tracker → Who to track**. Group chats can show fire badges in Messages. Long-press a tracked server icon to see its streak, shared across its channels. [Usage and source](plugins/streak-tracker/README.md).

**Voice Messages 1.0.2** adds a record and import panel to the microphone slot in an empty composer. Preview the clip and send it as a Discord voice message. [Usage and source](plugins/voice-messages/README.md).

**InfoCommands 1.0.0-beta9** reduces Server Info scrolling and tab-switching work. It batches store updates, counts channels only while Overview is visible, and uses smaller still previews. Tap the icon or banner to view the full-size image. Refresh the repository, update InfoCommands and restart Discord.

**InfoCommands 1.0.0-beta8** adds Vencord-style Friends, Blocked and Ignored tabs, join date, language, verification level, copyable vanity invites, and tappable server images. Press and hold a server icon and tap **Server Info**. Refresh this repository, update **InfoCommands** and fully restart Discord. [Usage and source](../info-commands/README.md).

**ViewIcons 1.0.0-beta7** shows separate main and server profile avatars, banners and avatar decorations in the user profile menu. Server profile actions appear when their images are available for that server. Refresh the repository, update ViewIcons and fully restart Discord.

**ViewIcons 1.0.0-beta6** unwraps profile sheet icon exports before rendering menu rows. This fixes a reproduced React component error in the Valenced profile sheet.

**ViewIcons 1.0.0-beta5** opens **View Server Icon** and **View Server Banner** after the server menu closes.

**ViewIcons 1.0.0-beta4** adds **View Avatar** and **View Banner** to the **⋯** menu on user profiles. The menu also shows **View Server Avatar** and **View Avatar Decoration** when available. Refresh the repository, update ViewIcons and fully restart Discord.

**Chat Buttons 1.0.13** restores the compact composer icon and menu from 1.0.11. Refresh the repository, update Chat Buttons and restart Discord.

**Blocked User List 1.0.0-beta5** hides the white unread dot for server text and announcement channels when every unread message is hidden by a local APP or webhook rule. **Hide Blocked & Ignored Messages 1.0.0-beta28** combines both plugins' filters when both are enabled, including channels with a mix of hidden users and webhooks. Refresh the repository, update both installed plugins, and restart Discord.

**Hide Blocked & Ignored Messages 1.0.0-beta27** hides the white unread dot beside server text and announcement channels when all known unread messages are filtered and Discord has the full unread range. Refresh the repository, update the plugin, and restart Discord.

**Hide Blocked & Ignored Messages 1.0.0-beta26** keeps search previews and jumps tied to the tapped message. Whitelisted messages use their own sender headers and can be highlighted in chat when opened from search.

**Hide Blocked & Ignored Messages 1.0.0-beta25** shows message content in Discord search for blocked or ignored IDs under **Whitelisted users**. Refresh the repository, update the plugin, restart Discord, and run the search again.

**Hide Blocked & Ignored Messages 1.0.0-beta24** hides the “Blocked message” and “Ignored message” previews above visible replies in chat. The preview follows the existing blocked, ignored, and whitelist settings. Turn off **Hide replies to them** to keep other users’ replies visible. Refresh the repository, update the plugin, and restart Discord.

**Hide Blocked & Ignored Messages 1.0.0-beta23** adds **Hide voice activity from selected servers** under **Server filters**. It uses the same server IDs and works independently of the message filter. On upgrade, the new switch starts with your previous message filter setting.

**Hide Blocked & Ignored Messages 1.0.0-beta22** hides voice activity cards at the top of **Messages** for server IDs in **Hidden users & servers** when **Hide messages from selected servers** is on. Other servers’ cards and group DM calls remain visible. Refresh the repository, update the plugin and restart Discord.

**Hide Blocked & Ignored Messages 1.0.0-beta21** hides blocked and ignored message previews on forum cards, in thread lists and in the Messages tab for DMs and group chats. Post titles and conversation rows stay available. Refresh the repository, update the plugin and restart Discord.

**Hide Blocked & Ignored Messages 1.0.0-beta20** follows Discord’s theme and puts hidden servers and whitelisted users above the filter switches. Open **Buttons → Hidden users & servers** from any chat.

**HideBlockedAndIgnoredMessages 1.0.0-beta19** filters the Members tab in server-wide and channel searches, including direct username matches. The existing hide switches and whitelist apply. Refresh the repository, update the plugin, and restart Discord.

**HideBlockedAndIgnoredMessages 1.0.0-beta18** also hides blocked and ignored users in the Members results when searching a text or announcement channel. The Members count follows the visible results. Refresh the repository, update the plugin, and restart Discord.

**HideBlockedAndIgnoredMessages 1.0.0-beta17** hides blocked and ignored users from the Members tab in text and announcement channels. The existing hide switches and user whitelist apply. Refresh the repository, update the plugin, and restart Discord.

**Message Bubbles 1.0.0-beta3** puts your blue bubbles on the left and everyone else’s bubbles on the right. Refresh this repository, update **Message Bubbles**, and fully restart Discord. [Usage and source](plugins/message-bubbles/README.md).

**More Alts! 1.1.4** adds an account dashboard with clearer names and shortcuts to switch or add accounts, a separate Preferences tab, and refreshed account sheets. Update from your existing repo and open **Discord Settings → Valenced → More Alts!**. [Usage and source](plugins/more-alts/README.md).

**AutoText 1.0.0-beta4:** replaces fixed-delay labels with six WPM presets: Very slow (15), Slow (30), Normal (40), Fast (60), Very fast (85), and Elite (120). Existing named selections migrate automatically. Refresh the repository, update AutoText, and restart Valenced. [Usage and timing](../auto-text/README.md#automatic-typing).

**Always Animate 1.1.0-beta1:** adds the Android adaptation of Vencord AlwaysAnimate, based on beta17. Includes chat avatars and decorations, emoji, stickers, server banners, status emoji and supported role/nameplate animation hooks. Keeps the original plugin ID and four settings switches. Refresh the repository, install or update **Always Animate**, then fully restart Discord. Local JavaScript and native smoke checks pass; physical Android playback remains unverified. [Usage and source](plugins/always-animate/README.md).

**Chat Buttons 1.0.8:** fixes “Plugin options must be an object” on Android. The final bundle now transforms captured loop bindings for Hermes, keeping the default export as the plugin options object. The regression check reproduces the failure from the archived 1.0.7 ZIP, then checks every current catalogue package through Valenced’s actual options resolver with Hermes-style binding semantics. Refresh the repository, update **Chat Buttons**, then fully restart Discord.

**Chat Buttons 1.0.7:** adds mlemception’s composer button menu with full-catalogue coexistence checks. Math AI 2.2.3 and Translate 2.0.5 expose stable menu entries and their own icons; tap toggles, hold opens settings. Refresh the repository, install/enable **Chat Buttons**, update **Math AI** and **Translate**, then fully restart Discord. Use **Manage buttons** to keep buttons on the bar or rename them. Checks cover all 34 existing catalogue entries with Chat Buttons loaded first and last; physical Android testing is still needed. [Source and usage](plugins/chat-buttons/README.md).

**Translate (Vencord port) 2.0.4:** incoming translations replace the local message text, with one Translate/Revert button. Tap the chat-bar icon to toggle outgoing auto-translation; it lights up green when enabled. Hold the icon to open language and provider settings. Refresh this repository and install **Translate (Vencord port)** from **Browse Plugins**. [Usage and source](plugins/translate-message/README.md).

**ShowHiddenChannels 1.0.0-beta11:** adds the updated native plugin to this repository. Keeps beta10's channel details, permission inspector, avatars, profiles, local search and saved settings. Original channel-list names take priority, row labels use native text, and opening details preserves the original name and topic. The plugin ID matches the ZIP release, so it can update the same installation. Refresh the repository, install or update **ShowHiddenChannels**, then fully close and reopen Discord. All 76 mocked runtime checks pass; physical Android rendering remains unverified. [Plugin notes and source](plugins/show-hidden-channels/README.md).

**Scrollbar 1.0.0-beta3:** stops the duplicate floating bars shown in the channel list, fixes RecyclerListView's numeric scroll-command signature, filters the server-icon rail, and checks native scroll movement after dragging. One active handle at a time; unsupported screens hide the handle instead of showing a fake scroller. Refresh the repository, update Scrollbar, and fully restart Valenced. Tested with 11 mocked interaction cases; handset compatibility still needs checking. [Usage and compatibility](plugins/scrollbar/README.md).

**Scrollbar 1.0.0-beta2:** fixed lost viewport/content measurements, expanded detection for modern Discord chat and DM list components, enabled home/DM coverage by default and added native list scrolling fallbacks and diagnostics. Refresh the repository, update **Scrollbar**, then fully restart Valenced. Tested locally against mocked list components; physical Android chat-list compatibility still needs verification. [Scrollbar notes](plugins/scrollbar/README.md).

**Scrollbar 1.0.0-beta1:** optional side scrollbar for long message histories, with left/right position, thumb size, colour and inverted scroll support. Other scrollable screens can be enabled experimentally. Native chat views that do not expose compatible scrolling methods may not support the handle. Refresh the repository, install Scrollbar, then restart Discord. Android handset testing is still required.

**ValidUser 1.0.0-beta7** repaints the affected chat rows sooner, checks new messages ahead of older history, and keeps profile taps out of the automatic lookup backlog. Verification embeds still show the bot's handle when the mention and `User ID` agree. Refresh the repo, update ValidUser and fully restart Discord.

**Rainbow Dash · Sonic Collage 1.1.0:** new bundled Rainbow Dash collage wallpaper, sky-blue/navy colours, rainbow accents, a darker Clear Chat option and matching Sonic/Clear font packs. Refresh the repo, update Rainbow Dash, restart Discord, then choose the theme under **Themes → Colors** and **Rainbow Dash · Sonic** under **Fonts**. [Setup and credits](themes/rainbow-dash/README.md).

**More Alts! stable13:** Added account-specific **Re-sign in** when Discord rejects a saved session. Password and two-factor authentication errors are now explained separately, and the plugin never deletes an expired account automatically. Only More Alts! is promoted to stable13; all other plugin versions remain unchanged. QR login stays removed. Keep your plugin data when updating.

**Math AI & Scientific Calculator 2.0.0** replaces cloud AI/key fields with on-device Gemini Nano. Install the [Math Nano companion APK](plugins/math-ai/Math_Nano_Companion_v1.0.0.apk), update the plugin, and fully restart Discord. Use **AI setup → Open Nano setup** to check/download the model. Existing automatic maths, scientific keys and inline previews remain available. [Setup and requirements](plugins/math-ai/README.md).

# Fluttershy's Valenced plugins

**Long Video Share 1.0.0-beta2:** fixes the install error “No version of Plugin API
matching >=1.2.4 <2 is available” by correcting the required API to 1.x and removing
the unnecessary Discord 352.2 minimum. Refresh the repository and install beta2,
then fully restart Valenced. Compress a long video locally on Android to a
chosen upload-size target, save an MP4, then attach it using Discord's **+** button.
Includes progress, cancellation, size retries and a hosted-link field. Refresh
this repository, install **Long Video Share**, fully restart Valenced, and open
**Settings → Valenced → Long Video Share**. File-size limits still apply and
compression reduces quality. [Usage, requirements and validation](plugins/long-video-share/README.md).

**Quick Delete 1.2.1 fixes reply triggering:** one-tap reply no longer waits for
Android's interaction-idle queue, and the first tap can open Reply before its
native helper modules have loaded. Menu Reply gets a bounded wait; composer
lookup handles native ref objects and the current channel's captured input.
Refresh the repository, update **Quick Delete**, then **fully close and reopen
Valenced** to replace cached chat callbacks. Keep **Settings → Valenced → Quick
Delete → One-tap reply** enabled. Existing preferences, drafts and deletion
permissions are retained. [Details and validation](plugins/quick-delete/README.md).

**SaveAsSticker 1.0.0-beta8, ExpressionCloner 1.0.0-beta4 and ViewIcons 1.0.0-beta3:** start silently when Valenced opens or restarts. The plugins stay enabled, and action confirmations and error messages remain available. Refresh the repository, update these three plugins, then fully close and reopen Discord.

**InfoCommands 1.0.0-beta7:** replaces the nested Server Info alert/native modal with a normal Discord navigation screen. Beta6's timing fix did not resolve the reported handset freeze. The banner, server information, scrolling, ID copying and owner/friend actions remain available. A profile's **X** or **Android Back** now returns to Server Info; **Close** or Back from there returns to Discord. Native screen registration also handles cold Settings modules, cancellation and stopping. Refresh this repository, update InfoCommands, then force-close and reopen Discord to release any window retained by the old version. Automated checks reject the old dialog presentation path; the affected phone still needs to verify beta7.

Paste this exact URL into Valenced's **Repository URL** field:

```text
https://fluttershy2008-mlp.github.io/lol/valenced/index.json
```

Tap **Add repository**, open **Browse Plugins**, install the plugins you want, then fully restart Discord.

**More Alts! 1.0.0-stable12 (stable, QR-free):** This release removes the nonworking QR login, the QR placeholder, and the large Discord web-login panel. Add another account now opens a compact native email/password form with two-factor authentication and an option to use Discord's normal sign-in. Saved accounts, search, switching, session refresh and importing remain available. The stable12 channel is dedicated to More Alts! only; every other plugin keeps its own existing version and release channel. Refresh the repository and update More Alts! without clearing its saved data.


**Altitude 1.0.0-beta3** adds the selected wallpaper behind **Settings**, including the overview and theme picker. Update Altitude and fully restart Discord. It retains beta2's clear backgrounds, the **Altitude · Lexend Deca** font pack and your background preferences. If needed, **Themes → Colors → Background → Reset** follows the theme defaults (full opacity, blur 0). [Altitude setup, backgrounds and differences from Aliucord](themes/altitude/README.md).

**Server Leaver 1.0.0-beta6 separates ID editing from the scrolling preview.** Tap **Edit protected IDs** to open the bounded editor; Save closes it and Cancel or Android Back discards unsaved changes. Protect updates rows in place without an editable ID field in the list. All 22 main IDs stay protected and existing additional protections remain scoped to their account. Refresh the repository, update Server Leaver and fully restart Discord.

**More Alts! 1.0.0-beta11 introduces an experimental WebView view-only fallback.** The previous beta10 error can occur when Discord registers `RNCWebView` as an Android view but does not expose `RNCWebViewModule`. The new QR loader probes that view and can render the local, CSP-restricted QR document directly without the separate module. This does not install a WebView. If the view itself is absent, real QR login remains unavailable. The existing password and native sign-in alternatives are retained. Back up your active sign-in and update from your existing repository. Physical-device QR approval is not yet verified.

**More Alts! 1.0.0-beta10 attempts Valenced's native WebView lookup before reporting a missing module.** The compatibility adapter now passes Valenced's actual module API to the QR loader. This can resolve Android WebView modules hidden from React Native's legacy `NativeModules` export. If the Discord build contains no registered WebView, QR login will still be unavailable; no JavaScript plugin can install that native component. The Discord-style login panel, email/password fallback, and saved accounts remain unchanged. Previous release: **More Alts! 1.0.0-beta9 redesigns Add another account to match Discord's web login.** The email/password form and QR sign-in panel appear side-by-side on wide screens and stack on phones. Tap **Log in with QR Code** to request a real, fresh sign-in code. It cannot create or import a real QR session on Android builds that omit the native `RNCWebView` module; the screen now explains that limitation instead of promising that restarting will fix it. Email/password and **Use Discord’s normal sign-in** remain available; the latter requires returning to More Alts and saving the active account. Refresh this repository and update the plugin after the release is merged. Existing saved accounts are preserved.

**ExpressionCloner 1.0.0-beta3 fixes sticker upload discovery.** Refresh the repository, update ExpressionCloner, then force-close and reopen Discord. It resolves a late-loaded native uploader when you clone and uses a multipart request through Discord's signed-in HTTP client when the old module is absent. Mobile uploads use a temporary local file, cleaned up afterward. Failed creation requests are not retried automatically.

**Friends List and Blocked User List** appear in the Valenced section of Settings. Tap a friend or a blocked user to open their Discord profile. For blocked users, **Profile** and **Unblock** are separate actions.

InfoCommands is at **1.0.0-beta9**; SaveAsSticker at **1.0.0-beta4** and Stealmoji at **1.0.0-beta6**; CustomRPC, ExpressionCloner, Copy User ID, Addon List and Valid User at **1.0.0-beta3**; AutoText and the remaining ports at **1.0.0-beta2**. The repository URL stays the same.

Raw GitHub fallback, serving the same catalogue:

```text
https://raw.githubusercontent.com/Fluttershy2008-mlp/lol/main/valenced/index.json
```

Use an address ending in `index.json`. A GitHub repository page or a `github.com/.../blob/...` page returns HTML and causes the JSON error shown in your screenshot.

**SaveAsSticker 1.0.0-beta4 and Stealmoji 1.0.0-beta6 address cropping, scrolling, upload confirmation and picker presentation.** SaveAsSticker can fit PNG/JPEG into a 320×320 transparent PNG without Discord's cropper. SaveAsSticker uses its bounded modal; Stealmoji now opens a normal Valenced page with no alert/modal host. Both retain search and one virtualized server list. Uploads accept text/nested/Fetch responses and verify an empty success response against a newly created server entry, without repeating the POST. Stealmoji now closes after successful upload/copy/save, keeps Close available while busy and bounds stalled operations. Refresh the repository, update both plugins and fully restart Discord.

## Included

**Auto Quest 1.2.2** and **Quick Delete** are native plugins alongside the compatibility ports and themes below. Auto Quest retains simultaneous video quests and fixes native HTTP response/error handling, adds bounded automatic connection retries, and shows a specific error code if recovery fails. See each quest's progress at **Settings → Valenced → Auto Quest**. Refresh this repository, update **Auto Quest** and fully restart Discord. [Setup, fixes and supported quest types](plugins/auto-quest/README.md).

All **21 unique Revenge plugins** are included. More Alts! is at **1.0.0-beta8** and InfoCommands at **1.0.0-beta9**. Server Leaver is at **1.0.0-beta6**. Friends List and Blocked User List are at **1.0.0-beta4**. SaveAsSticker is at **1.0.0-beta4** and Stealmoji at **1.0.0-beta6**. CustomRPC, ExpressionCloner, Copy User ID, Addon List and Valid User are at **1.0.0-beta3**. The other ports are at **1.0.0-beta2**:

| Plugin | Plugin | Plugin |
| --- | --- | --- |
| Addon List | AutoText | Blocked User List |
| Copy User ID | Custom RPC | Expression Cloner |
| Friends List | Hide Blocked and Ignored Messages | InfoCommands |
| Message Logger | More Alts | Nitro Auto Claim |
| Ping Jumper | Profile Status Presets | Read All Notifications |
| Relationship Notifier | Save as Sticker | Server Leaver |
| Stealmoji | Valid User | View Icons |

Five native theme plugins are included: Altitude (High and Low), Fluttershy, Rainbow Dash, Sunset Shimmer and Tokyo Nights. Keep **Valenced Community Plugins** available so the `valenced.api.themes` dependency can be installed.

**Fluttershy 1.0.0-beta6** refreshes saved colours once Discord’s palette loads and pairs the scrapbook with sky-blue text and navy panels. Update the theme, restart Discord, then look for **Fluttershy · Rainbow Skies** in Valenced Themes → Colors. [Fluttershy setup and appearance](themes/fluttershy/README.md).

`message-logger-v2` duplicates Message Logger. The root Classic bundle duplicates Save as Sticker. The three Classic background companions are replaced by their native themes. No duplicate plugin installation is needed.

## Requested fixes

**More Alts! beta7:** ships its Android browser wrapper and binds it to React Native’s native view, command dispatcher and callable messaging APIs. The Android path no longer depends on finding Discord’s WebView JS package or matching its dependency graph. Existing native view registration is reused; plugin-owned messaging names and callback cleanup preserve other handlers. The QR HTML, secure crypto and approval verification remain unchanged. The same source ships as Classic 3.1.7 and Next beta8.

**More Alts! beta6:** fixes two upstream-only assumptions in beta5: Discord’s fork requests `RNCWebView` instead of `RNCWebViewModule` and imports BatchedBridge instead of EventEmitter. Both native aliases and messaging layouts are supported, including a cold BatchedBridge wrapper. A unique full dependency match is still required. The SDK owns its component and messaging callbacks; the plugin does not replace either. A remaining lookup failure includes a short stage code without account or QR data. The same source ships as Classic 3.1.6 and Next beta7.

**More Alts! beta5:** handles a browser package that is still uninitialized on the first QR click. It verifies the native browser bridge and a unique SDK dependency graph using Valenced's metadata API, then initializes that module on demand. Metadata inspection does not execute factories; ambiguous or incomplete matches remain inactive. Current and older bridge import layouts, compiled commands and minified codegen helpers are covered. An already loaded component is preferred, and a failed initialization is not repeatedly executed. The previous rendering boundary, Back/Close, QR approval verification and account storage remain intact. The same source ships as Classic 3.1.5 and Next beta6.

**More Alts! beta4:** replaces the ambiguous `WebView` property search with imported-path and validated package/platform discovery. Translation exports are never used as the QR browser. Validation handles memo/forward-ref components without invoking them, and does not initialize unrelated Metro factories. Unexpected browser render failures are contained inside the QR dialog and cancel the attempt; Back, Close and Refresh remain usable. Failed exports are excluded until plugin restart, and an available replacement can be selected immediately. The QR protocol and account storage are unchanged. The same source ships as Classic 3.1.4 and Next beta5.

**ExpressionCloner beta3:** looks up `createGuildSticker` at clone time and does not require `fetchSticker` or `updateGuildSticker` on the same export. When unavailable, it posts multipart data to `/guilds/{guild.id}/stickers` through the canonical signed-in HTTP client. PNG/APNG/GIF uploads retain their format and use an owned local cache file on mobile. Cleanup runs after success, failure and cancellation. Duplicate confirmations are suppressed; a failed or unconfirmed POST never causes a second creation request. Plugin/account checks and a final permission/slot check precede creation. The same source ships as Classic 1.1.3 and Next beta5; all other packages are unchanged.

**Native profiles in Discord 358.15** use the shared [Valenced profile action](native-user-profile.js). The first tap can load Discord’s profile screen even if no profiles have been viewed yet. Friends List, Blocked User List, Relationship Notifier and ValidUser preserve the exact user ID and check the active account before opening a profile.

**Five native settings entries (since beta3):** Blocked User List, CustomRPC, Friends List, More Alts! and Server Leaver use Valenced's native `registerSettingsItem` and `addSettingsItemToSection` APIs. The route is registered before its row is added to `VALENCED`. Settings loading can happen after plugin startup; pending callbacks are cancelled on disable. Disabling one plugin removes only its own row and route. Cached pages stop rendering that plugin after disable. The regular settings button on the Plugins page remains available.

The settings shortcuts remain in place. The Valenced profile update preserves the previous ZIPs and leaves the Classic and Next packages unchanged.

**Historical InfoCommands beta5** attempted to fix Close on the themed Server Info panel. Close text, its surrounding touch target, Android Back and the backdrop now update the panel's own visibility, so it disappears even when native alert dismissal is delayed or fails. Retained host entries are removed by exact ownership without clearing other alerts. Unique keys prevent an old dismissal from closing a reopened panel. Data listeners/timers and old profile/copy actions are released or disabled on close. The beta4 layout is retained.

**Historical InfoCommands beta4** replaced the default white Android Server Info dialog with a themed bottom panel matching the supplied screenshots. It shows the banner, server icon/name, member/online/role/channel counts, boosts, owner/avatar, creation date, server ID and cached friends. The whole panel scrolls, including on short windows. ID copying stays local; owner/friend rows close the panel before opening the correct profile. Close, the backdrop and Android Back dismiss it. It uses Valenced's React alert host and React Native Modal, rather than the lazy sheet that previously failed to appear. An emergency OS dialog remains available if the custom panel cannot be shown. Other plugin artifacts are unchanged.

**Copy User ID beta3** attaches to `modules/user_profile/native/UserProfileOverflowMenu.tsx` through Valenced's imported-path API. It no longer depends on the component's function name or a one-minute discovery window. Open a profile, tap **⋯**, and use the row showing **Copy User ID** and the full ID. Tapping copies `<@ID>` locally. Existing English native copy-ID rows are upgraded instead of duplicated; other menu actions and frozen groups are preserved. Function, memo, forward-ref, nested and class exports are covered. Message long-press support is retained. All other previously published plugin artifacts are unchanged by this update.

**Addon List beta3** fixes `Local commands are unavailable on this Discord version` at startup. Following Valenced's community command library, it subscribes to `getBuiltInCommands` and registers `/plugin-list` and `/theme-list` when Discord loads that module. It does not poll or force unrelated modules to initialize. Settings can copy plugin and theme lists immediately, including on builds without command discovery. Pending subscriptions, commands and queued callbacks are cancelled or invalidated when stopped.

Beta3 fixes **View Owner Profile** and Valid User's **Open profile**. Both actions now resolve Discord's default profile-opener export by imported path or its namespace markers. If the opener is still unloaded, they use Valenced's dependency fingerprint to initialize that module on demand. This follows Valenced's own profile action and opens with `stack`. The native result-dialog button, settings button and rich-sheet profile rows use the same resolver. AutoText's beta2 artifact is unchanged.

- **InfoCommands:** finds the server menu by its imported path and opens a regular native screen on Valenced. It renders cached details immediately, then refreshes them in the background. There is also an **Open current server info** button in the plugin's settings. User information commands keep local output local.
- **AutoText:** patches `modules/chat_input/native/ChatInput.tsx` through Valenced's imported-path API. The guard only renders a child component; it does not expose the full input tree. The new hook sees the floating input, native events and real composer reference. It keeps waiting when the input loads after thirty seconds. Native commands also resolve by imported path. Function, memo, forwardRef and nested exports remain supported. Auto-send remains opt-in.
- **Valid User:** selects the nested `HTTP` client before generic `get/post/del` matches. `TrackedHTTPUtils` exposes those methods too, but requires tracking arguments and cannot serve as a general REST client. User lookups use `oldFormErrors` and fail immediately when rate-limited, so a queued request is not mistaken for a connection timeout. Missing users, denied access, malformed responses and timeouts keep distinct outcomes. The plugin never creates a user when Discord cannot supply one.
- **All ports:** use `valenced.api`, Valenced's native registry, separate plugin storage and cleanup of patches, listeners, timers and pending requests.

The first release does not import Classic Revenge or Revenge Next settings automatically.

## Validation

Automated checks cover every plugin's startup, settings, shutdown and restart, all ports running together, native menus, commands and ZIP metadata. Three new fixtures fail against beta1 and pass against beta2: a tracked HTTP wrapper preceding the canonical client, a separately rendered unnamed chat input, and a late server menu that must open native details. The lookup fixture now checks namespace exports before default exports, matching Valenced's finder.

The fixture uses Valenced's actual patcher sources pinned in `tests/vendor/valenced-patcher/SOURCE.json`. Plugins evaluate with the same lexical `valenced` parameter used by the upstream loader; no global Valenced or Vendetta object is required. The old rich-sheet tests continue to run for Revenge Next. Valenced's native panel tests use a React alert-host fixture that mounts and unmounts real component trees.

The beta3 profile fixtures fail against beta2 and pass against beta3. They cover the first profile opened in a session, anonymous default exports, the native result dialog, preserved owner/server IDs, and cancellation after stopping a plugin. The cold-module fixture also checks that an unrelated module is not initialized.

Six Addon List regressions fail against its beta2 package and pass against beta3: startup and settings copy before commands load, command loading after a minute, stop/restart without duplicates, a queued callback after stop, imported-path fallback, and settings copy without command discovery. Both plugin/theme copies and command execution use the native registry. The Classic source fixture includes the native Android toast API used by the existing compatibility guard.

Ten Copy User ID profile regressions fail against beta2 and pass against beta3. They cover unnamed imported exports in five component forms, loading after two minutes, upgrading the existing copy row, per-user/bot callbacks, rejecting unrelated IDs, restoring hooks on stop/restart, and cancelling queued callbacks. Shared message-menu and Classic source tests continue to run.

Twenty-two Server Info screen checks cover the ordinary native route, no alert/Modal presentation, themed data and scrolling, owner and friend profiles, profile X and Android Back, returning to Discord, exact ID copying, stale controls, account changes, duplicate taps, cold Settings modules, navigation readiness, failed registration, unavailable data and native profile failures. The dialog-rejection regression fails against beta6 and passes against beta7. The earlier simulated modal teardown checks did not establish that the affected phone had released its native alert window.

The profile tests cover the first tap after launch, already loaded profiles, exact user IDs, both blocked-user controls, notification history and popups. They also check that viewing a profile leaves relationships unchanged and ignores requests from a previous session after an account switch or restart.

Seventeen ExpressionCloner cases exercise the complete sticker clone flow on both Valenced and Next: late standalone upload actions, no old action module, PNG/APNG/GIF multipart uploads, canonical HTTP selection, local URI/file cleanup, failures without retries, unconfirmed responses, duplicate confirmations, cancellation, account changes, stale prompts, permission loss, oversized files, Lottie metadata and browser FormData. The four discovery cases fail against Valenced beta2 and pass against beta3. [Implementation and source references](../expression-cloner/README.md#113--valenced-beta3--next-beta5).

Twelve More Alts QR integration cases exercise the actual native dialog, browser selection, approved-account verification, refresh, cancellation and local error recovery. The translation-function fixture reproduces the exact `{locale, ast}` crash against beta3 and passes against beta4. Nine new resolver cases cover package/platform shapes, imported-path priority, initialized-only scanning, immediate discovery after a miss and failed-export invalidation. Existing credential, MFA, storage and real-crypto QR protocol tests still run. CI builds the deterministic QR asset before these source tests. [More Alts details and primary references](../more-alts/README.md#qr-rendering-fix-314--valenced-beta4--next-beta5).

Seven more native QR cases bring the suite to nineteen on each host. They cover initially unloaded browser packages with both bridge layouts and compiled/minified commands, verified approval after loading, preferring an existing component, an opaque platform export and an initialization failure. The two fully unloaded cases fail against beta4 and pass against beta5, without initializing the unrelated native-component fixture. Ten source checks cover native commands, initialized view descriptors, missing support, incomplete/ambiguous graphs and bounded retry behavior. All 78 More Alts source tests pass. [Loading details and primary references](../more-alts/README.md#qr-browser-loading-315--valenced-beta5--next-beta6).

The settings API and section key were checked against the build shown in the supplied screenshot, [Valenced d3e17fe](https://github.com/Valenced/valenced/blob/d3e17fe0416c3dc5f4b4d783b465eeb4a99caec1/bundle/lib/discord/src/modules/settings/index.ts), including its [VALENCED section registration](https://github.com/Valenced/valenced/blob/d3e17fe0416c3dc5f4b4d783b465eeb4a99caec1/bundle/src/plugins/start/settings/register.tsx).

These are preview ports. Automated fixtures cannot verify the Discord UI on your physical Android device. Some Discord versions can change internal menus or composer layouts. Valid User can only show accounts Discord makes available to your session; an inaccessible or nonexistent ID cannot be resolved by a plugin.

Build and validate with Node 24 and Python 3:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm ci --ignore-scripts --no-audit --no-fund --prefix revenge-next
node save-as-sticker/build.mjs
node stealmoji/build.mjs
python3 valenced/build.py --check
PLUGIN_TEST_TARGET=valenced node --test revenge-next/tests/plugins.test.cjs valenced/tests/*.test.cjs
PLUGIN_TEST_TARGET=valenced node --test --test-skip-pattern=InfoCommands revenge-next/tests/features.test.cjs
node more-alts/build.mjs
node --test compatibility/expression-upload.test.mjs save-as-sticker/tests/*.test.mjs stealmoji/tests/*.test.mjs compatibility/user-profile.test.mjs more-alts/tests/*.test.mjs friends-list/tests/*.test.mjs blocked-user-list/tests/*.test.mjs addonList/tests/*.test.mjs copy-user-id/tests/*.test.mjs info-commands/tests/*.test.mjs valid-user/tests/*.test.mjs
python3 -m unittest discover -s valenced/tests -p 'test_*.py'
```

The Valenced catalogue lives under `/valenced/index.json`. The existing root catalogue continues to serve Revenge Next.

### Releasing Valenced updates

Bump the plugin version in its `manifest.json` or the matching version entry in `repo.config.json` for a compatibility port. Commit the source and any regenerated script or Android payload. The release workflow checks every package on `main`, publishes new ZIPs with the updated index, refreshes GitHub Pages, and creates a GitHub release per new version. Existing ZIPs stay available at their original URLs and keep their original checksums.

Rebuild the Valenced image codecs whenever the shared SaveAsSticker bundle changes. In `valenced/plugins/save-as-sticker`, run `npm ci --ignore-scripts` and `npm run build`. The build records the shared source hash so a stale copy cannot be released. After editing the shared patcher template, also run `python3 valenced/plugins/translate-message/build.py` from the repository root to refresh Translate's standalone package.

Run `python3 valenced/build.py --release` to try the release build locally. Use **Actions → Release Valenced plugins → Run workflow** on `main` to retry publication or refresh the Pages index.

The imported-path API and lifecycle were checked against [Valenced 1.2.1](https://github.com/Valenced/valenced/tree/706dae437058922a10246a1df0a614328db79a5c/bundle). Valenced's [Silent Typing plugin](https://github.com/Valenced/valenced-community-plugins/blob/main/plugins/silent-typing/index.tsx) uses the same imported-path API for chat controls.

The profile lookup follows Valenced's [profile action](https://github.com/Valenced/valenced/blob/706dae437058922a10246a1df0a614328db79a5c/bundle/src/plugins/start/settings.plugins/utils/contacts.ts). The shared implementation is in `compatibility/user-profile.mjs`.

Deferred command discovery follows the community library's [module subscriptions](https://github.com/Valenced/valenced-community-plugins/blob/faac957ba3e982e9bca6bc9778067224c82e8b56/plugins/cocos-command-lib/js/modules.ts) and [command registration](https://github.com/Valenced/valenced-community-plugins/blob/faac957ba3e982e9bca6bc9778067224c82e8b56/plugins/cocos-command-lib/js/commands.ts).

Four more native QR checks run Discord’s actual pinned WebView component, shared hook and native spec, deriving the graph from its compiled imports. All four fail against beta5 and pass against beta6. They cover loaded/cold callable bridges, native-message approval, external-navigation rejection, Close, Refresh and stale callbacks. The suite now has 23 QR cases per host and 84 More Alts source/protocol checks; six new source cases isolate native-name and messaging differences. Physical phone verification remains pending. [Fork sources and details](../more-alts/README.md#discord-webview-fork-316--valenced-beta6--next-beta7).

Seven more native QR checks run with no Discord WebView JavaScript package or usable dependency metadata. They fail against beta6 and pass against beta7, covering legacy/bridgeless messaging, commands, Close, refresh, stop, stale callbacks and an existing native view. One runs the exact HTML through a real RSA handshake and QR SVG generation against a simulated Discord service, then verifies and saves the approved account through the native SDK callback. There are now 30 QR cases per host and 91 More Alts source/protocol checks. Phone verification remains pending. [Bundled browser details](../more-alts/README.md#bundled-android-qr-browser-317--valenced-beta7--next-beta8).

Server Leaver beta4 protects the exact 22 main ID strings in both preview and the final per-request check, even if the stored list or a supplied plan omits them. Other saved protections survive the update. The field restores main IDs on save; main rows cannot be unprotected. Unknown additional IDs still block leaving until corrected. Twenty-eight source/runtime checks and three native-page cases per host cover defaults, account isolation, existing data, absent main guilds, confirmation and a simulated queue that leaves only an unprotected server. The existing Valenced settings entry is retained. Classic receives 1.0.3 and Next beta5. [Main protected list and details](../server-leaver/README.md#main-protected-list).

### Server Leaver beta5 — stable scrolling

Protect and Remove protection now update a server in place in name order. The ID editor stays 160 points tall rather than growing the header as IDs are added, and these actions dismiss any focused keyboard. Guild/theme subscriptions replace the 1.2-second refresh timer; manual Refresh and live queue progress remain available. Native Android clipping is disabled for this FlatList. Three new regression cases fail against beta4 and pass against beta5, covering a long preview, editor size/identity/focus, idle updates and store cleanup. Together with the existing main-ID checks, six native cases pass per host and all 28 source/runtime checks still pass. Actual Android touch scrolling remains to be verified on a device. Classic receives 1.0.4 and Next beta6.

### More Alts beta8 — QR panel and public messaging

The QR panel has a square white code, the Discord-style heading and scan instructions, and native live approval status. No uploaded QR image is reused. The bundled browser prefers RN’s public registerCallableModule API before the existing bridge-global fallbacks. Missing-browser errors include the installed plugin version. Three added native cases fail on beta7 and pass on beta8, covering public-only registration through approved-account saving, the panel/status/Back flow and version diagnostics. There are 33 QR cases per host and 92 More Alts source/protocol checks. Physical login remains unverified. Classic receives 3.1.8 and Next beta9. [Details and primary sources](../more-alts/README.md#qr-panel-and-public-rn-messaging-318--valenced-beta8--next-beta9).

### SaveAsSticker and Stealmoji beta3 — upload fallbacks

A shared helper resolves native actions at submission time and uses canonical authenticated HTTP when an action is missing. Stickers retain their prepared PNG/GIF local file in native multipart; emoji retain their image data in JSON. Native file APIs include the curated FileModule. No POST is retried through a second route. REST success requires a returned ID; account/session, permissions and slots are checked before creation. Both pickers respect Discord’s theme. Nineteen native cases per host cover the full menus/pickers, upload bytes, JPEG cropping, cleanup, late actions, rate limits, unconfirmed responses, account changes, permission loss, repeated taps and theme contrast. Four missing-action cases fail against beta2 and pass against beta3. Twelve helper contract checks and existing source/GIF tests also run. The Classic fixtures now expose the Android toast API used by their compatibility wrapper. Physical phone upload remains unverified; the optional Hermes test requires HERMES_BINARY. Classic receives SaveAsSticker 1.3.5 and Stealmoji 2.1.4; Next receives beta5 for both.

### SaveAsSticker/Stealmoji beta4 and Server Leaver beta6

SaveAsSticker bundles PNG/JPEG decoding, EXIF rotation and aspect-preserving 320×320 fitting when native cropping is absent or fails to open. PNG inflation and decoded dimensions are bounded. Private dependency text codecs avoid relying on browser TextEncoder/TextDecoder or installing global polyfills. GIF conversion and local-file cleanup remain covered. Both expression pickers own one native modal/list instead of nesting a scrolling list inside a draggable action sheet. Close/Back/backdrop/disable/reopen remain functional even with a retaining or throwing alert host. Upload confirmation unwraps JSON strings, data envelopes, promises and Fetch responses. A successful empty REST result is checked against a before/after list of IDs, requiring one new matching entry. Existing or ambiguous matches cannot report success, and no POST is retried.

Server Leaver uses a separate protected-ID modal so tapping Protect cannot alter or focus a text input in the scrolling preview. Save, Cancel, Android Back and account switches close it correctly. The 22 main IDs and existing account protections are unchanged.

Validation: **851 Node checks passed, one optional Hermes check skipped, and 16 Python checks passed**. Deterministic package checks cover both 25-entry catalogues. The expression suite now has 38 native cases per host, including real PNG/JPEG output without native cropping or browser codecs, 196-server lists, response variants and dismissal/reopening. Six Server Leaver cases per host cover the editor and protection behavior. These are simulated native hosts, not physical phone verification. Classic releases are SaveAsSticker 1.3.6, Stealmoji 2.1.5 and Server Leaver 1.0.5; Next releases are beta6, beta6 and beta7 respectively.

Seven selected cropping/response/picker/editor scenarios fail against each host's preceding published packages and pass against these builds. The scroll checks verify structure and component identity; they do not simulate Android touch physics.

### Stealmoji beta5 — cleanup after copying/uploading

The picker now closes after a confirmed upload or successful clipboard/save action instead of rebuilding its server list and keeping a modal window active. Its owned alert entry is removed even when native dismissal retains it or throws; unrelated alerts remain untouched. Close stays enabled while busy. Preparation is cancelled on dismissal, but a write already handed to Discord retains the single-request guard until completion or the 45-second deadline. A pending request shows an in-progress message instead of silently ignoring a server row. Clipboard/save actions have a 15-second deadline. Late results cannot affect a reopened picker. The native image viewer opens after picker dismissal and queued presentation is cancelled on disable, account change or another picker opening.

Fourteen new integration scenarios run on each host and fail against its preceding published Stealmoji package. Two additional source checks cover aborting image downloads and clearing their deadlines. The full run passes **881 Node checks and 16 Python checks**, with one optional Hermes check skipped; both deterministic catalogue checks pass. Physical phone behavior remains unverified. Only Stealmoji receives a new package: Valenced beta5, Next beta7 and Classic 2.1.6. Other current artifacts and all previous ZIPs are preserved.

### Stealmoji beta6 — normal Valenced page

The picker now uses Valenced's registered settings/navigation page instead of nesting an RN Modal inside Discord's alert system. It makes no picker alert/Modal/second-sheet call on Valenced, including when navigation is missing. Search, the server list, name editing, copying, saving and upload safeguards are retained. Successful actions and Close go back only when the current route carries this opening's marker. Android Back and external navigation deactivate the picker, and late responses cannot pop another screen. A cached closed page exits when focused again. Queued openings are cancelled on stop; cold registration and a page that never mounts are bounded. Plugin settings remain usable if navigation cannot open.

Nine new page-flow cases fail against beta5 and pass with this release; one additional test keeps a page mounted while it loses and regains focus. Both old upload/cancellation checks and the ordinary-page checks pass. The complete suite passes 890 Node checks and 16 Python checks, with one optional unrelated Hermes test skipped; both 25-entry deterministic checks pass. Physical device input behavior remains unverified. Only Stealmoji receives new packages: Valenced beta6, Next beta8 and Classic 2.1.7. Other current artifacts and all older archives remain unchanged. [Details and source references](../stealmoji/README.md#valenced-page-picker-in-217).

The stable12 release keeps the existing account storage intact; do not clear plugin data during the update.



### HideBlockedAndIgnoredMessages beta9 — server IDs

Open the plugin gear → **Manage hidden server IDs** → paste IDs → **Add and hide servers**.
The **Hide messages from selected servers** switch pauses the saved list. All chat
messages in selected servers, including threads, are hidden; user whitelist entries
do not override server hiding. DMs and other servers follow the existing user settings.
Explicit search remains available. This does not mute notifications or leave servers.
Refresh the repository, update to beta9 and fully restart Discord.

### HideBlockedAndIgnoredMessages beta10 — hide the server sidebar

Saved hidden server IDs now also hide the server's text, forum, media, voice,
stage, category and thread entries from the channel list. **Hide channel lists
in selected servers** controls this separately from message filtering. Existing
IDs carry over; refreshing the repository, updating and restarting Discord is
all that is needed. The actual ShowHiddenChannels package was tested in both
load orders. Server icons and headers stay visible; search remains available.

### HideBlockedAndIgnoredMessages beta11 — hide the server icons

**Hide selected server icons** uses the same saved server IDs to remove their
icons from the server bar and folder previews. The switch is enabled by default.
Restore an icon by disabling it or removing the server ID in plugin settings.
Refresh the repository, update to beta11 and fully restart Discord. Existing
message and channel filters remain available. Membership and synced folder order
stay intact; empty folder shells may remain. Phone verification is still needed.

### HideBlockedAndIgnoredMessages beta12 — native icon rendering fix

Beta12 adds native server bar, props-selector and server-row render hooks for
builds where beta11's store filtering leaves the icon visible. It covers cached
bar snapshots and late-loaded/minified server rows, including streaming badges.
Saved server IDs carry over. Update and fully restart Discord. A captured-snapshot
regression test fails on beta11 and passes on beta12; phone coverage is unverified.

### HideBlockedAndIgnoredMessages beta13 — live icon visibility toggle

**Hide selected server icons** now works independently of message/channel hiding.
ON hides icons; OFF restores them immediately while keeping the saved server IDs.
Beta13 fixes cached native lists that otherwise kept icons missing after OFF.
Update and restart once to load the new version. Further ON/OFF flips work live,
without remounting the server bar. Regression tests cover repeated flips and
independent settings. Physical phone verification remains pending.

### Chat Buttons 1.0.9 — Hidden users & servers settings shortcut

Open **Buttons → Hidden users & servers** in chat to reach the existing
HideBlockedAndIgnoredMessages settings page. It opens the same live settings,
including saved server IDs and visibility toggles. It does not toggle any hide
setting just by being tapped. Use **Manage buttons** to give it a nickname or keep
it on the composer bar. Update Chat Buttons and restart Discord once.

### Chat Buttons 1.0.10 — fix the false enable-plugin alert

The **Hidden users & servers** shortcut now supports Valenced builds without the
optional pluginSettings helper, or where it is added after startup. It can open
the same native settings route as the target plugin's gear button directly.
Update Chat Buttons and restart once; the hider itself does not need reinstalling.
Saved IDs, visibility settings and button customizations stay intact.

### Hider beta14 + Chat Buttons 1.0.11 — direct settings panel

Update **both plugins** and restart Discord. **Buttons → Hidden users & servers**
now opens the hider's live settings as an in-chat native panel, supplied by the
hider's own composer button. It no longer depends on a cross-plugin settings
helper or navigation route. Existing saved IDs, switches, nicknames and pinning
remain in place. Tests verify that the panel actually mounts and edits live
settings, including when navigation silently does nothing.

### HideBlockedAndIgnoredMessages beta16 — reduce filtering overhead

Caches notification snapshots, mention-ID lookups and channel/thread ownership
between native changes. Channel and relationship updates no longer force unrelated
inbox/server-bar/sidebar redraws. Settings switches still update live. Automated
checks cover repeated reads of 2,000-row inboxes, in-place native updates and
cleanup; on-device performance still needs checking. Update and restart once.

### HideBlockedAndIgnoredMessages beta15 — hide server pings

**Hide pings from selected servers** reuses saved server IDs and starts enabled.
It filters their Recent Activity/mention entries, channel/server/thread mention
badges and foreground notification banners/sounds. OFF restores cached entries;
other servers, DMs and friend requests remain visible. It preserves native caches,
pagination and read state. Android push while Discord is closed is not covered.
Update only the hider and restart once. The new switch is also available in the
existing **Hidden users & servers** chat settings panel.
