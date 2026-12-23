#!/usr/bin/env python3
"""Build deterministic, self-contained Valenced packages with stdlib only."""
import argparse
from functools import cmp_to_key
import hashlib
import io
import json
from pathlib import Path
import re
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9.-]*$")
VERSION_RE = re.compile(r"^\d+(?:\.\d+)*(?:-[a-z0-9]+)?$")


def dump(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + "\n"


def color(value):
    if not isinstance(value, str):
        return None
    if re.fullmatch(r"#[0-9a-fA-F]{3}", value):
        return "#" + "".join(x * 2 for x in value[1:])
    return value if re.fullmatch(r"#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?", value) else None


def theme_colors(theme):
    bases = {base: {} for base in ("dark", "darker", "light", "midnight")}
    for key, values in theme.get("semanticColors", {}).items():
        if not isinstance(values, list) or not values:
            continue
        for base, idx in (("dark", 0), ("darker", 0), ("light", 1), ("midnight", 2)):
            value = color(values[idx] if len(values) > idx else values[0])
            if value:
                bases[base][key] = value
    raw = {key: valid for key, value in theme.get("rawColors", {}).items() if (valid := color(value))}
    return {"semantic": bases, "raw": raw}


def author_string(author):
    if isinstance(author, str):
        return author
    name = author.get("name", "Unknown author")
    # Contributor syntax puts IDs before links. Parentheses in legacy names are plain text.
    name = name.replace("(", "[").replace(")", "]")
    return name + (f" <{author['id']}>" if str(author.get("id", "")).isdigit() else "")


def manifest_for(slug, legacy, version, theme=False):
    authors = [author_string(a) for a in legacy.get("authors", [])]
    authors = authors or ["Fluttershy2008-mlp <753962426407452713>"]
    dependencies = {"valenced.api": {"version": ">=1 <2"}, "discord": {"version": "*"}}
    if theme:
        dependencies["valenced.api.themes"] = {"version": ">=1 <2"}
        dependencies["discord"] = {"version": ">=352.2"}
    manifest = {"format": 1, "id": "dev.fluttershy2008." + slug,
                "name": legacy["name"] + " (Valenced)",
                "description": "Valenced preview. " + legacy.get("description", "").replace("Revenge", "Valenced"),
                "author": authors[0], "version": version, "dependencies": dependencies,
                "icon": "PaintPaletteIcon" if theme else legacy.get("vendetta", {}).get("icon", "PuzzlePieceIcon"),
                "dist": {"script": "index.js"}}
    if len(authors) > 1:
        manifest["contributors"] = authors[1:]
    return manifest


def with_patcher_compat(script):
    """Give packages using Valenced hooks a local, descriptor-safe patcher."""
    text = script.decode() if isinstance(script, bytes) else script
    if not re.search(r"\bpatcher\b", text):
        return text
    template = (HERE / "patcher-compat.cjs").read_text()
    return template.replace("/* VALENCED_SCRIPT */", text.rstrip().rstrip(";") + ";")


def archive(files):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name, value in sorted(files.items()):
            entry = zipfile.ZipInfo(name, (2026, 10, 28, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, value.encode() if isinstance(value, str) else value, compresslevel=9)
    return stream.getvalue()


def validate_manifest(manifest):
    assert manifest["format"] == 1
    assert ID_RE.fullmatch(manifest["id"]) and ".." not in manifest["id"]
    assert VERSION_RE.fullmatch(manifest["version"])
    assert all(k in manifest["dependencies"] for k in ("valenced.api", "discord"))
    assert all(not dep.get("optional") for dep in manifest["dependencies"].values())
    assert manifest["dist"]["script"] == "index.js"


def compare_versions(a, b):
    left, _, left_label = a.partition("-")
    right, _, right_label = b.partition("-")
    nums_a, nums_b = list(map(int, left.split("."))), list(map(int, right.split(".")))
    length = max(len(nums_a), len(nums_b))
    nums_a += [0] * (length - len(nums_a))
    nums_b += [0] * (length - len(nums_b))
    if nums_a != nums_b:
        return (nums_a > nums_b) - (nums_a < nums_b)
    if left_label == right_label:
        return 0
    if not left_label:
        return 1
    if not right_label:
        return -1
    runs_a, runs_b = re.findall(r"\d+|\D+", left_label), re.findall(r"\d+|\D+", right_label)
    for x, y in zip(runs_a, runs_b):
        if x.isdigit() and y.isdigit():
            x, y = int(x), int(y)
        if x != y:
            return (x > y) - (x < y)
    return (len(runs_a) > len(runs_b)) - (len(runs_a) < len(runs_b))


def write(path, value, check):
    data = value.encode() if isinstance(value, str) else value
    if check:
        if not path.exists() or path.read_bytes() != data:
            raise RuntimeError(f"Out-of-date generated file: {path.relative_to(ROOT)}")
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)


PROFILE_PLUGINS = ("friends-list", "blocked-user-list", "relationship-notifier", "valid-user")


def adapt_relationship_notifier(source, mobile, profile, version):
    # Keep the original View profile and Copy mention controls. The Valenced
    # handler is shared by notification history and persistent popups.
    opener = source.index("  async function openProfile(id, context =")
    settings = source.index("  const settings = createSettings({", opener)
    source = source[:opener] + profile + "\n" + source[settings:]
    deliver_start = source.index("  function deliver(events, options) {")
    deliver_end = source.index("  function currentUserId() {", deliver_start)
    schedule_start = source.index("  function schedule(delay = 750) {", deliver_end)
    schedule_end = source.index("  function subscribeEvent(", schedule_start)
    source = source[:deliver_start] + mobile + "\n" + source[deliver_end:schedule_start] + source[schedule_end:]
    for old, new in (
        ("    if (String(owner) !== activeAccount) {\n"
         "      activeAccount = owner ? String(owner) : null;\n"
         "      tracker.select(activeAccount);\n"
         "      offlinePending = new Set(['friends', 'requests', 'guilds', 'groups']);\n"
         "      readyAfter = Math.max(readyAfter, clock.now() + 5000);\n"
         "      unavailable.clear();\n"
         "      setStatus('Waiting for Discord to connect…');\n"
         "    }",
         "    syncAccount(owner);"),
        ("        const onUserChange = () => { if (String(currentUserId() || '') !== String(activeAccount || '')) schedule(0); };",
         "        const onUserChange = () => {\n"
         "          const previous = activeAccount;\n"
         "          syncAccount(currentUserId());\n"
         "          if (activeAccount !== previous) schedule(0);\n"
         "        };"),
        ("'ConnectionStore', 'GuildAvailabilityStore'].map", "'ConnectionStore', 'GuildAvailabilityStore', 'GuildMemberStore'].map"),
        ("    const guilds = readFirst(stores.GuildStore, ['getGuilds']);",
         "    const previousGuilds = V.plugin.storage.accounts?.[result.accountId]?.snapshots?.guilds ?? {};\n"
         "    const guilds = readFirst(stores.GuildStore, ['getGuilds']);"),
        ("if (!guild || typeof guild !== 'object' || guild.isMember === false) continue;",
         "if (!guild || typeof guild !== 'object' || !observedGuildMembership(guild, id, accountId, previousGuilds[id])) continue;"),
        ("    const knownGuildIds = Object.keys(V.plugin.storage.accounts?.[result.accountId]?.snapshots?.guilds ?? {});\n"
         "    for (const id of knownGuildIds) {", "    for (const id of Object.keys(previousGuilds)) {"),
        ("        if (guild.unavailable && guild.id) unavailable.add(String(guild.id));",
         "        const id = guild.id ?? guild.guildId ?? guild.guild_id;\n"
         "        if (id) {\n"
         "          if (guild.unavailable) unavailable.add(String(id));\n"
         "          else unavailable.delete(String(id));\n"
         "        }"),
        ("typeof relation === 'object' ? relation.type : relation", "typeof relation === 'object' ? relation?.type : relation"),
        ("const api = byProps('getAPIBaseURL', 'get');", "const api = findHttpActions();"),
        ("if (result && typeof result.then === 'function') result.then(complete, cancel);",
         "if (result && typeof result.then === 'function') result.then(value => {\n"
         "            if (value?.ok === false || value?.status >= 400) cancel();\n"
         "            else complete();\n"
         "          }, cancel);"),
        (r"const guild = /\/users\/@me\/guilds\/([0-9]+)$/.exec(path);",
         r"const guild = /\/(?:users\/@me\/)?guilds\/([0-9]+)$/.exec(path);"),
        ("Keep an alert visible until you dismiss it.", "Keep alerts open with shortcuts to history and profiles."),
        ("Version 1.2.1 · Adapted from Vencord", f"Version {version} · Adapted from Vencord"),
    ):
        if source.count(old) != 1:
            raise RuntimeError(f"Relationship Notifier mobile adapter needs updating: {old}")
        source = source.replace(old, new)
    return source


def build(check=False, release=False):
    config = json.loads((HERE / "repo.config.json").read_text())
    runtime = (HERE / "runtime.cjs").read_text().split("module.exports =")[0]
    shortcut_runtime = (HERE / "settings-shortcut.cjs").read_text().split("module.exports =")[0]
    entries = []
    source_info = {}
    for directory in sorted(ROOT.iterdir()):
        manifest_path = directory / "manifest.json"
        if (not directory.is_dir() or not manifest_path.exists() or directory.name in config["exclude"]
                or directory.name in config.get("nativePlugins", {})):
            continue
        legacy = json.loads(manifest_path.read_text())
        if not legacy.get("main") or "authors" not in legacy:
            continue
        source_path = directory / legacy["main"]
        if not source_path.exists():
            raise RuntimeError(f"Missing source bundle: {source_path}")
        source = source_path.read_text()
        slug = "addon-list" if directory.name == "addonList" else directory.name
        adapted_source = source
        if slug == "save-as-sticker":
            adapted_source = (HERE / "plugins" / slug / "bundle.js").read_text()
            source_hash = hashlib.sha256(source.encode()).hexdigest()
            if not adapted_source.startswith(f"/* Source SHA-256 {source_hash} */"):
                raise RuntimeError("Run npm ci and npm run build in valenced/plugins/save-as-sticker")
        if slug == "view-icons":
            profile_path = HERE / "plugins" / slug / "profile-components.js"
            profile_source = profile_path.read_text()
            images_path = HERE / "plugins" / slug / "profile-images.js"
            images_source = images_path.read_text()
            banner_start = adapted_source.index("    function getUserBannerUrl(")
            decoration_start = adapted_source.index("    function getDecorationData(", banner_start)
            targets_start = adapted_source.index("    function userTargets(", decoration_start)
            guild_start = adapted_source.index("    function guildTargets(", targets_start)
            adapted_source = (adapted_source[:banner_start] + adapted_source[decoration_start:targets_start]
                              + images_source + "\n" + adapted_source[guild_start:])
            for old, new in (
                ('    function resolveModules() {', profile_source + '\n    function resolveModules() {'),
                ('ActionSheetRow = optional(() => findByProps("ActionSheetRow")?.ActionSheetRow);',
                 'ActionSheetRow = optional(() => componentExport(findByProps("ActionSheetRow")?.ActionSheetRow));'),
                ('            if (ActionSheetRow.Icon) {\n'
                 '                props.icon = React.createElement(ActionSheetRow.Icon, { source: imageIcon });',
                 '            // Metro can wrap the icon in a module namespace.\n'
                 '            const Icon = componentExport(ActionSheetRow.Icon);\n'
                 '            if (Icon) {\n'
                 '                props.icon = React.createElement(Icon, { source: imageIcon });'),
                ('?? safeString(displayProfile?.guildId) ?? safeString(props?.channel?.guild_id)\n'
                 '            ?? safeString(props?.channel?.guildId);',
                 '?? safeString(displayProfile?.guildId) ?? safeString(displayProfile?.guild_id)\n'
                 '            ?? safeString(props?.channel?.guild_id) ?? safeString(props?.channel?.guildId)\n'
                 '            ?? safeString(context?.channel?.guild_id) ?? safeString(context?.channel?.guildId);'),
                ('        if (!rows?.push) return;\n',
                 '        if (!rows?.push) return;\n        let index = Math.min(1, rows.length);\n'),
                ('            if (row) rows.splice(Math.min(1, rows.length), 0, row);',
                 '            if (row) rows.splice(index++, 0, row);'),
            ):
                if adapted_source.count(old) != 1:
                    raise RuntimeError("ViewIcons profile component adapter needs updating")
                adapted_source = adapted_source.replace(old, new)
            legacy["hash"] = hashlib.sha256(adapted_source.encode()).hexdigest()
        version = config.get("pluginVersions", {}).get(slug, config["portVersion"])
        source_ref = config.get("sourceRefs", {}).get(slug, config["sourceCommit"])
        manifest = manifest_for(slug, legacy, version)
        if slug == "view-icons":
            manifest["description"] = ("View main and per-server profile avatars, banners and avatar decorations, "
                                       "plus server and group DM images.")
        shortcut = config.get("settingsShortcuts", {}).get(slug)
        if shortcut and shortcut.get("description"):
            manifest["description"] = "Valenced preview. " + shortcut["description"]
        metadata = {"id": manifest["id"], "legacyManifest": legacy,
                    "repository": config["repositoryUrl"], "host": "valenced", "version": version}
        transformed = adapted_source.rstrip().rstrip(";")
        if slug == "message-logger":
            mobile_directory = HERE / "plugins" / slug
            mobile_bundle = mobile_directory / "bundle.js"
            transformed = mobile_bundle.read_text().strip()
            manifest["description"] = ("View deleted messages, edit history and Android notification previews. "
                                       "Open from message actions, Valenced settings or /messagelogger.")
            native_info_path = mobile_directory / "native-source.json"
            native_info = json.loads(native_info_path.read_text())
            native_payload_path = mobile_directory / "plugin.jar"
            native_payload = native_payload_path.read_bytes()
            if hashlib.sha256(native_payload).hexdigest() != native_info["sha256"]:
                raise RuntimeError("Rebuild the Message Logger Android payload.")
            for relative, digest in native_info["sources"].items():
                if hashlib.sha256((mobile_directory / relative).read_bytes()).hexdigest() != digest:
                    raise RuntimeError("Message Logger Android source changed. Rebuild plugin.jar.")
            manifest["dist"]["android"] = {"path": "plugin.jar", "class": native_info["entryPoint"]}
        if slug == "relationship-notifier":
            mobile_path = HERE / "plugins" / slug / "mobile.js"
            mobile_source = mobile_path.read_text()
            profile_path = mobile_path.with_name("profile.js")
            profile_source = profile_path.read_text()
            transformed = adapt_relationship_notifier(transformed, mobile_source, profile_source, version)
            manifest["description"] = ("Get in-app alerts for lost friends, cancelled incoming requests, and server or group removals. "
                                       "Includes reconnect checks and searchable notification history.")
        # These legacy plugins announce every onLoad, including app restarts.
        # Remove only the enabled notification from their Valenced packages;
        # action results and unsupported-menu errors must still reach the user.
        startup_notifications = {
            "save-as-sticker": (r'\b[\w$]+\("SaveAsSticker enabled"\)', 'void 0'),
            "expression-cloner": (re.escape('showToast("ExpressionCloner enabled", iconEmoji)'), 'void 0'),
            "view-icons": (re.escape('toast(unpatches.length ? "ViewIcons enabled" : "ViewIcons: no supported menus found on this Discord build");'),
                           'if (!unpatches.length) toast("ViewIcons: no supported menus found on this Discord build");'),
        }
        if slug in startup_notifications:
            pattern, replacement = startup_notifications[slug]
            transformed, count = re.subn(pattern, replacement, transformed)
            if count != 1:
                raise RuntimeError(f"{slug} startup notification bridge needs updating")
        plugin_runtime = runtime
        factory_args = "vendetta, setTimeout, clearTimeout, setInterval, clearInterval"
        if slug in PROFILE_PLUGINS:
            # Build these plugins from one native opener. Leave the Classic and
            # Next bundles intact and fail the build if their helper changes.
            original = (ROOT / "compatibility/user-profile.mjs").read_text().replace("export ", "").strip()
            native_profile_path = HERE / "native-user-profile.js"
            native_profile = native_profile_path.read_text()
            if transformed.count(original) != 1:
                raise RuntimeError(f"Update the profile adapter for {slug}")
            opener = native_profile
            if slug == "valid-user":
                # mentionTarget has already validated the optional guild and
                # channel IDs. Other callers intentionally send only userId.
                for old, new in (
                    ("openUserProfile(V, { userId }, isCurrent) {",
                     "openUserProfile(V, options, isCurrent) {\n    const { userId } = options;"),
                    ("[{ userId }, 'stack']", "[options, 'stack']"),
                    ("Pass only the snowflake.", "Keep the validated mention context."),
                ):
                    if opener.count(old) != 1:
                        raise RuntimeError("Update ValidUser's native profile context")
                    opener = opener.replace(old, new)
            transformed = transformed.replace(original, opener)
            transformed = transformed.replace("Profile buttons are unavailable on this Discord version.",
                                              "Open a profile in Discord chat, then try again.")
            factory_args += ", valencedApi"
            invocation = "factory(bridge.adapter, ...bridge.timers)"
            if plugin_runtime.count(invocation) != 1:
                raise RuntimeError(f"Update the Valenced factory for {slug}")
            plugin_runtime = plugin_runtime.replace(invocation, "factory(bridge.adapter, ...bridge.timers, api)")
        if slug == "blocked-user-list":
            for old, new in (
                ("let messageStore, appLists, removeAppFilter, appFilterError;",
                 "let messageStore, appLists, removeAppFilter, appFilterError, unreadDots;"),
                ("  const storage = V.plugin?.storage;",
                 "  const storage = V.plugin?.storage;\n"
                 "  const hideAppMessage = message => active && Boolean(removeAppFilter)\n"
                 "    && shouldHideAppMessage(message, appEntries(storage, currentAccount()));"),
                ("  function refreshAppMessages() {\n    appLists?.clear();",
                 "  function refreshAppMessages() {\n    appLists?.clear();\n    optional(() => unreadDots?.refresh());"),
                ("      appLists = createCollectionFilter(message => shouldHideAppMessage(message, appEntries(storage, currentAccount())), () => {",
                 "      const channelStore = byStore('ChannelStore') ?? byProps('getChannel', 'getChannels');\n"
                 "      unreadDots = optional(() => installHiddenUnreadDots(V, messageStore, id => channelStore?.getChannel?.(id), hideAppMessage));\n"
                 "      appLists = createCollectionFilter(hideAppMessage, () => {"),
                ("        if (!active) return result;\n        try { return appEntries(storage, currentAccount()).length",
                 "        if (!active || unreadDots?.readingHistory()) return result;\n"
                 "        try { return appEntries(storage, currentAccount()).length"),
                ("      appFilterError = error?.message ?? String(error); log(error);",
                 "      optional(() => unreadDots?.stop()); unreadDots = undefined;\n"
                 "      appFilterError = error?.message ?? String(error); log(error);"),
                ("      optional(() => removeAppFilter?.()); removeAppFilter = undefined;",
                 "      optional(() => unreadDots?.stop()); unreadDots = undefined;\n"
                 "      optional(() => removeAppFilter?.()); removeAppFilter = undefined;"),
            ):
                if transformed.count(old) != 1:
                    raise RuntimeError("Blocked User List unread dot integration needs updating")
                transformed = transformed.replace(old, new)
        if slug == "hide-blocked-and-ignored-messages":
            manifest["name"] = "Hide Blocked & Ignored Messages (Valenced)"
            manifest["description"] = (
                "Hides blocked and ignored users’ messages and reactions, plus messages, channels, icons, in-app pings "
                "and voice activity cards from selected server IDs. Explicit search stays available."
            )
            # Keep filtering on the shared bundle and use Valenced's composer
            # and storage for its settings UI. Other hosts retain their UI.
            settings_path = HERE / "plugins" / slug / "settings.js"
            settings_source = settings_path.read_text()
            settings_start = transformed.index("function createSettings(V, refresh) {")
            chat_start = transformed.index("function installChatSettings(V, refresh) {", settings_start)
            transformed = transformed[:settings_start] + settings_source + "\n" + transformed[chat_start:]
            button_start = transformed.index("  function SettingsIcon(props = {}) {", settings_start)
            button_end = transformed.index("  function addButton(tree) {", button_start)
            transformed = (transformed[:button_start]
                + "  const HiddenSettingsButton = createHiddenSettingsButton(V, Settings, () => active, listeners);\n"
                + transformed[button_end:])
            previews_path = HERE / "plugins" / slug / "previews.js"
            previews_source = previews_path.read_text()
            ping_path = previews_path.with_name("notification-jump.js")
            ping_source = ping_path.read_text()
            names_path = previews_path.with_name("ping-names.js")
            names_source = names_path.read_text()
            reactions_path = previews_path.with_name("reactions.js")
            reactions_source = reactions_path.read_text()
            # Mobile scroll callbacks can close over a filtered or stale page.
            # Keep action discovery, cursor repair and retries under one owner.
            pagination_path = HERE / "plugins" / slug / "pagination.js"
            pagination_source = pagination_path.read_text()
            original = (directory / "src/pagination.js").read_text().replace("export ", "").strip()
            if transformed.count(original) != 1:
                raise RuntimeError("Update the mobile message history adapter")
            transformed = transformed.replace(original, pagination_source.rstrip())
            for start_marker, end_marker, replacement in (
                ("    const originalGetMessages = messageStore.getMessages.bind(messageStore);",
                 "    mentions = createMentionFilter(",
                 "    pagination = createMobilePagination(V, messageStore, list => lists.project(list),\n"
                 "      servers.isChannelHidden, getChannel);\n"),
                ("      if (method(actions, 'fetchMessages')) {", "      const dispatcher = V.metro.common.FluxDispatcher;",
                 "      pagination.start();\n"),
            ):
                start = transformed.index(start_marker)
                end = transformed.index(end_marker, start)
                transformed = transformed[:start] + replacement + transformed[end:]
            plugin_start = transformed.index("function createPlugin(V) {")
            transformed = (transformed[:plugin_start] + names_source + "\n" + ping_source + "\n"
                           + previews_source + "\n" + reactions_source + "\n" + transformed[plugin_start:])
            # Wire the mobile preview renderers into the existing filter lifecycle.
            for old, new in (
                ("function isServerMessageHidden(message) {\n"
                    "    if (!message || storage.hideServers === false || !storage.hiddenServerIds?.length) return false;",
                    "function isServerMessageHidden(message) {\n"
                    "    return storage.hideServers !== false && isServerRecordSelected(message);\n"
                    "  }\n"
                    "  function isServerRecordSelected(message) {\n"
                    "    if (!message || !storage.hiddenServerIds?.length) return false;"),
                ("return { isChannelHidden, isServerMessageHidden, clearChannels, pingRevision,",
                    "return { isChannelHidden, isServerMessageHidden, isServerRecordSelected, clearChannels, pingRevision,"),
                ("    if (typeof storage.hideServers !== 'boolean') storage.hideServers = true;",
                    "    if (typeof storage.hideServers !== 'boolean') storage.hideServers = true;\n"
                    "    if (typeof storage.hideServerVoiceActivity !== 'boolean') storage.hideServerVoiceActivity = storage.hideServers;"),
                ("let filter, lists, mentions, pagination, search,", "let previews, unreadDots, reactions, filter, lists, mentions, pagination, search,"),
                ("hiddenPings = installHiddenPings(V, servers);",
                    "reactions = installHiddenReactions(V, filter.isFilteredUser, originalGetMessage, refreshMessages);\n"
                    "      cleanup.push(reactions.stop);\n"
                    "      const pingNames = createPingNames(V, filter.isFilteredUser, mentions);\n"
                    "      hiddenPings = installHiddenPings(V, servers, pingNames);"),
                ("function installHiddenPings(V, servers) {", "function installHiddenPings(V, servers, names) {"),
                ("function createPingProjection(servers) {", "function createPingProjection(servers, names) {"),
                ("const projection = createPingProjection(servers),", "const projection = createPingProjection(servers, names),"),
                ("function clear() { arrays = new WeakMap(); entries = new WeakMap(); }",
                    "function clear() { arrays = new WeakMap(); entries = new WeakMap(); names.clear(); }"),
                ("if (!enabled() || !Array.isArray(value) || !value.length) return value;",
                    "const filterServers = enabled();\n"
                    "    if (!Array.isArray(value) || !value.length || (!filterServers && !names.enabled())) return value;"),
                ("const next = value.filter(item => !hidden(item));\n    cached.view = next.length === value.length ? value : next;",
                    "cached.view = names.list(value, filterServers ? hidden : undefined);"),
                ("return active && projection.hidden(result) ? null : result;",
                    "return active ? (projection.hidden(result) ? null : names.project(result)) : result;"),
                ("return { refresh, invalidate: projection.clear, observe, stop };",
                    "return { refresh, invalidate: projection.clear, observe, stop,\n"
                    "    relationshipsChanged() { if (names.changed()) refresh(); } };"),
                # Hermes shares loop bindings across callbacks. Keep the right
                # store and counter for delayed imports and badge reads.
                ("watch(path, module => attachStore(name, module));", "watch(path, attachStore.bind(null, name));"),
                ("for (const [key, field] of [['getTotalMentionCount', 'highImportanceMentionCount'], "
                    "['getTotalNotificationsMentionCount', 'ncMentionCount']]) {",
                    "[['getTotalMentionCount', 'highImportanceMentionCount'], "
                    "['getTotalNotificationsMentionCount', 'ncMentionCount']].forEach(([key, field]) => {"),
                ("      }\n    }\n    if (name === 'InAppNotificationStore')",
                    "      });\n    }\n    if (name === 'InAppNotificationStore')"),
                ("    hiddenPings?.refresh();", "    hiddenPings?.refresh();\n    reactions?.refresh();\n    previews?.refresh();\n    unreadDots?.refresh();"),
                # A channel's last-message metadata can change on every load.
                # Redraw the filter without resetting the in-flight page or its budget.
                ("  function refreshMessages() {", "  function refreshMessages(keepHistory = false) {"),
                ("    pagination?.reset();", "    if (keepHistory !== true) pagination?.reset();"),
                ("          hiddenPings?.invalidate();\n          refreshMessages();",
                 "          hiddenPings?.invalidate();\n          refreshMessages(true);"),
                ("      cleanup.push(installChatSettings(V, refresh));", "      cleanup.push(installChatSettings(V, refresh));\n"
                    "      previews = installHiddenPreviews(V, filter, servers, originalGetMessage, refreshMessages, pingNames);\n"
                    "      cleanup.push(previews.stop);\n"
                    "      try {\n"
                    "        unreadDots = installHiddenUnreadDots(V, messageStore, getChannel, filter.shouldHide);\n"
                    "        if (unreadDots) cleanup.push(unreadDots.stop);\n"
                    "      } catch {}"),
                ("lists = createCollectionFilter(filter.shouldHide, () => {",
                    "lists = createCollectionFilter((message, collection) =>\n"
                    "      !previews?.isJumpTarget(message, collection) && !previews?.isPingTarget(message, collection)\n"
                    "        && (filter.shouldHide(message) || (!message?.author?.id\n"
                    "          && filter.isFilteredUser(message?.authorId ?? message?.author_id))), () => {"),
                ("raw.filter(message => !shouldHide(message)).map(projectMessage)",
                    "raw.filter(message => !shouldHide(message, collection)).map(projectMessage)"),
                ("    const projected = { ...descriptors };",
                    "    const projected = { ...descriptors };\n    preserveHistoryFlags(projected, collection);"),
                ("if (collection._map instanceof Map) {",
                    "if (collection._map instanceof Map || Object.prototype.toString.call(collection._map) === '[object Map]') {"),
                ("        try { pagination.consider(channelId); } catch {}\n"
                    "        try {\n          return lists.project(result);",
                    "        try {\n          return pagination.present(channelId, result, lists.project(result));"),
                ("    }, mentions.project);",
                    "    }, message => reactions.project(mentions.project(previews?.isPingTarget(message) ? previews.unmask(message)\n"
                    "      : previews ? previews.projectMessage(message) : message)));"),
                ("try { return mentions.project(result); } catch { return result; }",
                    "try { return reactions.project(mentions.project(previews.isPingTarget(result) ? previews.unmask(result) : result)); }\n"
                    "        catch { return result; }"),
                ("      cleanup.push(V.patcher.after('getMessages', messageStore, ([channelId], result) => {\n"
                    "        if (!active || pagination.isNative()) return;",
                    "      cleanup.push(V.patcher.after('getMessages', messageStore, ([channelId], result) => {\n"
                    "        if (!active || pagination.isNative() || unreadDots?.readingHistory()) return;"),
                ("          try { filter.observe(args[0]); hiddenPings?.observe(args[0]); } catch {}",
                    "          if (!previews.acceptSearchEvent(args[0])) return Promise.resolve();\n"
                    "          try { reactions.observe(args[0]); } catch {}\n"
                    "          try { filter.observe(args[0]); hiddenPings?.observe(args[0]); } catch {}"),
                ("function installNativeRows(V, storage, isFilteredUser, isServerMessageHidden) {",
                    "function installNativeRows(V, storage, isFilteredUser, isServerMessageHidden, previews, reactions) {"),
                ("function projectNativeRows(row, storage, isFilteredUser, isServerMessageHidden = () => false) {",
                    "function projectNativeRows(row, storage, isFilteredUser, isServerMessageHidden, isPing) {\n"
                    "  const hidden = message => isServerMessageHidden(message) || (isFilteredUser(message?.authorId) && !isPing(message));"),
                ("isServerMessageHidden(child.message) || isFilteredUser(child.message.authorId)",
                    "hidden(child.message)"),
                ("children.some(child => isUserWhitelisted(storage, child.message.authorId))",
                    "children.some(child => isPing(child.message) || isUserWhitelisted(storage, child.message.authorId))"),
                ("      try { rows = projectNativeRows(args[0], storage, isFilteredUser, isServerMessageHidden); }",
                    "      try {\n"
                    "        rows = projectNativeRows(args[0], storage, isFilteredUser, message =>\n"
                    "          !previews.isJumpTarget(message, this.messages) && isServerMessageHidden(message),\n"
                    "          message => previews.isPingTarget(message, this.messages));\n"
                    "      }"),
                ("      if (rows.length === 1 && rows[0] === args[0]) return original.apply(this, args);\n"
                    "      let result;\n"
                    "      for (const row of rows) result = original.apply(this, [row, ...args.slice(1)]);",
                    "      let result;\n"
                    "      for (const row of rows) {\n"
                    "        let projected = row;\n"
                    "        try {\n"
                    "          const reply = previews.projectReply(row, this);\n"
                    "          projected = previews.rebindNativeRow(reply, this, row !== args[0] &&\n"
                    "            (args[0]?.type === 2 || args[0]?.type === 6));\n"
                    "        } catch {}\n"
                    "        try { projected = reactions.nativeRow(projected, this); } catch {}\n"
                    "        result = original.apply(this, projected === args[0] ? args : [projected, ...args.slice(1)]);\n"
                    "      }"),
                ("installNativeRows(V, storage, filter.isFilteredUser, servers.isServerMessageHidden)",
                    "installNativeRows(V, storage, filter.isFilteredUser, servers.isServerMessageHidden, previews, reactions)"),
                ("const relationshipsChanged = () => { refreshMessages(); channelMembers?.refresh(); };",
                    "const relationshipsChanged = () => {\n"
                    "        hiddenPings?.relationshipsChanged(); reactions?.refresh();\n"
                    "        refreshMessages(); channelMembers?.refresh(); previews?.refresh(); unreadDots?.refresh();\n"
                    "      };"),
                ("    filter = lists = mentions = pagination = search =", "    previews = unreadDots = reactions = filter = lists = mentions = pagination = search ="),
                ("if (row?.type === 1 && isServerMessageHidden(row.message)) return [];",
                    "if (row?.type === 1 && hidden(row.message)) return [];"),
            ):
                if transformed.count(old) != 1:
                    raise RuntimeError("Hide Blocked & Ignored Messages preview integration needs updating")
                transformed = transformed.replace(old, new)
        if directory.name in ("stealmoji", "save-as-sticker"):
            # These packages open their custom pages from chat. The ordinary
            # legacy navigation bridge is used by plugins already in Settings.
            start = runtime.index("    function openLegacyPage(")
            end = runtime.index("    function wrapNavigation(", start)
            navigation_file = "stealmoji-navigation.cjs" if directory.name == "stealmoji" else "expression-navigation.cjs"
            page_navigation = (HERE / navigation_file).read_text()
            plugin_runtime = runtime[:start] + page_navigation + "\n" + runtime[end:]
        if directory.name == "addonList":
            transformed = transformed.replace("entry.enabled ? 'Enabled' : 'Disabled'",
                "entry.enabled === undefined ? 'Installed' : entry.enabled ? 'Enabled' : 'Disabled'")
            transformed = transformed.replace("entry.selected ? 'Selected' : 'Not selected'", "'Installed'")
        if directory.name == "info-commands":
            manifest["description"] = (
                "Long-press a server for details, images, friends, blocked and ignored members. "
                "Includes userinfo and inviteinfo."
            )
            # Classic's helper depends on a window global and an old lodash
            # barrel. Use the scoped local-message adapter for Valenced output.
            old = "if (window.sendMessage) return window.sendMessage(...arguments);"
            if transformed.count(old) != 1:
                raise RuntimeError("InfoCommands local-output bridge needs updating")
            transformed = transformed.replace(old,
                "return vendetta.commands.sendLocalMessage(arguments[0].channelId, arguments[0], arguments[1]);")
        if directory.name == "auto-text":
            transformed = transformed.replace("Stopped because Revenge moved to the background.", "Stopped because Valenced moved to the background.")
            # A saved phrase card and its suggestion share one sibling list.
            # Give them separate React keys so suggestions cannot reuse a card.
            for old, new in (("key: phrase.shortcut", "key: 'phrase.' + phrase.shortcut"),
                             ("key: p.shortcut", "key: 'suggestion.' + p.shortcut")):
                if transformed.count(old) != 1:
                    raise RuntimeError("AutoText React key bridge needs updating")
                transformed = transformed.replace(old, new)
        if directory.name == "valid-user":
            labels_path = HERE / "plugins" / slug / "mention-labels.js"
            labels_source = labels_path.read_text()
            manifest["description"] = (
                "Shows usernames for unresolved user mentions in messages, bot log embeds, replies, forwards and components. "
                "Tap a mention to open the user's profile."
            )
            refresh_start = transformed.index("    function refresh() {")
            resolver_start = transformed.index("    function resetResolver() {", refresh_start)
            transformed = (transformed[:refresh_start] + "    function refresh() { mentionLabels?.refresh(); }\n"
                           + transformed[resolver_start:])
            queue_start = transformed.index("    function queueMessage(message, eventChannel) {")
            scan_start = transformed.index("    function scanCurrentChannel() {", queue_start)
            transformed = (transformed[:queue_start]
                + '    function queueMessage(message, eventChannel, priority = 0) {\n'
                  '        if (!active || !message) return;\n'
                  '        const channel = message.channel_id ?? message.channelId ?? eventChannel;\n'
                  '        if (!channel || channel !== selected?.getChannelId?.()) return;\n'
                  '        const ids = extractMentionIds(message);\n'
                  '        mentionLabels?.observe(message, channel, ids);\n'
                  '        mentionLabels?.queue(ids, priority);\n'
                  '    }\n' + transformed[scan_start:])
            cleanup = 'timers.clear(); autoIds.clear(); scanTimer = refreshTimer = null;'
            if transformed.count(cleanup) != 2:
                raise RuntimeError("ValidUser scan cleanup needs updating")
            transformed = transformed.replace(cleanup, 'timers.clear();')
            for old, new in (
                ("function createPlugin(V) {", labels_source + "\nfunction createPlugin(V) {"),
                ("let autoScanner, mentionTaps,", "let autoScanner, mentionTaps, mentionLabels,"),
                ("autoIds = new Set(), ", ""),
                (", resolverAccount, scanTimer, refreshTimer;", ", resolverAccount;"),
                ("onResolved: refresh", "onResolved: refresh, spacing: validUserLookupSpacing"),
                ('request: id => (V.metro.common.RestAPI ?? rest).get({ url: `/users/${id}`,\n'
                 '                oldFormErrors: true, failImmediatelyWhenRateLimited: true }),',
                 'request: id => {\n'
                 '                mentionLabels?.onRequest(id);\n'
                 '                return (V.metro.common.RestAPI ?? rest).get({ url: `/users/${id}`,\n'
                 '                    oldFormErrors: true, failImmediatelyWhenRateLimited: true });\n'
                 '            },'),
                ('if (Array.isArray(list)) for (const message of list.slice(-80)) queueMessage(message, id);',
                 'if (Array.isArray(list)) for (const message of recentValidUserMessages(list)) queueMessage(message, id);'),
                ('payload => queueMessage(payload?.message)',
                 'payload => queueMessage(payload?.message, payload?.channelId ?? payload?.channel_id, 2)'),
                ('(Array.isArray(payload?.messages) ? payload.messages.slice(-80) : [])', 'recentValidUserMessages(payload?.messages)'),
                ('const listener = () => autoScanner?.notify();',
                 'const listener = () => {\n'
                 '            if (store !== users || resolverAccount !== users.getCurrentUser?.()?.id) autoScanner?.notify();\n'
                 '        };'),
                ("function installMentionTaps(V, { isActive, open }) {",
                 "function installMentionTaps(V, { isActive, open, decorateLabel }) {"),
                ("if (!live() || typeof element?.props?.onTapMention !== 'function') return element;\n"
                 "        return V.metro.common.React.cloneElement(element, { onTapMention: wrap(element.props.onTapMention) });",
                 "if (!live()) return element;\n"
                 "        if (typeof element?.props?.onTapMention === 'function') {\n"
                 "            element = V.metro.common.React.cloneElement(element, { onTapMention: wrap(element.props.onTapMention) });\n"
                 "        }\n"
                 "        return decorateLabel(element);"),
                ("mentionTaps = installMentionTaps(V, { isActive: () => active, open: openMention });",
                 "mentionLabels = installValidUserLabels(V, { users, getChannel: () => selected?.getChannelId?.(),\n"
                 "                getAccount: () => !loggedOut && users.getCurrentUser?.()?.id,\n"
                 "                autoResolve: () => storage.autoResolve !== false,\n"
                 "                lookup: id => { if (ensureResolver()) return resolver.resolve(id); } });\n"
                 "            mentionTaps = installMentionTaps(V, { isActive: () => active, open: openMention,\n"
                 "                decorateLabel: mentionLabels.decorate });"),
                ("tapSequence++; pendingTap = null; mentionTaps?.stop(); mentionTaps = null;",
                 "tapSequence++; pendingTap = null; mentionTaps?.stop(); mentionTaps = null;\n"
                 "        mentionLabels?.stop(); mentionLabels = null;"),
                (r'${result.status === "resolved" ? "\n\nIf the old mention stays visible, switch channels and return." : ""}', ""),
                (". If a resolved mention has not redrawn, switch channels and return.", "."),
                ("Runs automatically when Revenge starts, messages load, you switch channels, or you return to the app.",
                 "Shows usernames in messages and bot logs as mentions resolve."),
            ):
                if transformed.count(old) != 1:
                    raise RuntimeError("ValidUser mention label integration needs updating")
                transformed = transformed.replace(old, new)
        if slug in ("blocked-user-list", "hide-blocked-and-ignored-messages"):
            unread_path = HERE / "plugins" / "hide-blocked-and-ignored-messages" / "unread.js"
            unread_source = unread_path.read_text()
            plugin_start = transformed.index("function createPlugin(V")
            transformed = transformed[:plugin_start] + unread_source + "\n" + transformed[plugin_start:]
        if slug == "info-commands":
            # Only the Valenced build targets Discord's new typography names.
            manifest["dependencies"]["discord"]["version"] = ">=358.15"
            transformed = re.sub(r"\btext-(xs|sm|md|lg)/(normal|medium|semibold)\b", r"body-\1/\2", transformed)
        factory = f"function({factory_args}) {{ return (\n" + transformed + "\n); }"
        script = "(() => {\n" + plugin_runtime + "\nreturn { default: createValencedPlugin(" + factory + ", " + json.dumps(metadata, ensure_ascii=False) + ") };\n})()\n"
        if shortcut:
            shortcut_meta = {"id": manifest["id"], "title": shortcut["title"], "icon": shortcut["icon"]}
            script = ("(() => {\n" + plugin_runtime + "\n" + shortcut_runtime
                + "\nreturn { default: withValencedSettingsShortcut(createValencedPlugin(" + factory + ", "
                + json.dumps(metadata, ensure_ascii=False) + "), " + json.dumps(shortcut_meta, ensure_ascii=False) + ") };\n})()\n")
        files = {"manifest.json": dump(manifest), "index.js": script}
        for name in ("LICENSE", "NOTICE", "THIRD_PARTY_LICENSES.txt", "THIRD_PARTY_NOTICES.md", "LICENSE.upstream"):
            if (directory / name).exists():
                files[name] = (directory / name).read_bytes()
        files["ADAPTER_LICENSE.txt"] = (ROOT / "revenge-next/LICENSE").read_text()
        files["NOTICE.txt"] = (f"Source: https://github.com/Fluttershy2008-mlp/lol/tree/{source_ref}/{directory.name}\n"
            f"Original version: {legacy['version']}\nValenced adapter: {version}\n"
            "Experimental compatibility port; not tested on a physical device.\n"
            "Classic settings/accounts are not imported automatically.\n")
        source_info[manifest["id"]] = {"path": str(source_path.relative_to(ROOT)),
            "sha256": hashlib.sha256(source.encode()).hexdigest(), "originalVersion": legacy["version"],
            "kind": "compatibility-preview"}
        if slug in PROFILE_PLUGINS:
            source_info[manifest["id"]]["nativeProfile"] = {
                "path": native_profile_path.relative_to(ROOT).as_posix(),
                "sha256": hashlib.sha256(native_profile.encode()).hexdigest(),
            }
            files["NOTICE.txt"] += "Native profile action: https://github.com/Fluttershy2008-mlp/lol/blob/main/valenced/native-user-profile.js\n"
        if slug == "view-icons":
            for name, path, content in (("profileComponents", profile_path, profile_source),
                                        ("profileImages", images_path, images_source)):
                source_info[manifest["id"]][name] = {
                    "path": path.relative_to(ROOT).as_posix(),
                    "sha256": hashlib.sha256(content.encode()).hexdigest(),
                }
        if slug == "valid-user":
            source_info[manifest["id"]]["mentionLabels"] = {
                "path": labels_path.relative_to(ROOT).as_posix(),
                "sha256": hashlib.sha256(labels_source.encode()).hexdigest(),
            }
        if slug == "relationship-notifier":
            source_info[manifest["id"]]["mobile"] = {
                "path": mobile_path.relative_to(ROOT).as_posix(),
                "sha256": hashlib.sha256(mobile_source.encode()).hexdigest(),
            }
            source_info[manifest["id"]]["profile"] = {
                "path": profile_path.relative_to(ROOT).as_posix(),
                "sha256": hashlib.sha256(profile_source.encode()).hexdigest(),
            }
            files["NOTICE.txt"] += ("Valenced mobile source: https://github.com/Fluttershy2008-mlp/lol/tree/main/valenced/plugins/relationship-notifier\n"
                                    "Valenced build recipe: https://github.com/Fluttershy2008-mlp/lol/blob/main/valenced/build.py\n")
        if slug == "message-logger":
            source_info[manifest["id"]]["mobile"] = {
                "path": mobile_bundle.relative_to(ROOT).as_posix(),
                "sha256": hashlib.sha256(mobile_bundle.read_bytes()).hexdigest(),
            }
            files["README.md"] = (mobile_directory / "README.md").read_bytes()
            files["plugin.jar"] = native_payload
            files["native-source.json"] = native_info_path.read_bytes()
            for path in sorted((mobile_directory / "native").rglob("*")):
                if path.is_file() and path.suffix in (".java", ".py"):
                    files[path.relative_to(mobile_directory).as_posix()] = path.read_bytes()
            source_info[manifest["id"]]["android"] = {
                "path": native_payload_path.relative_to(ROOT).as_posix(), "sha256": native_info["sha256"],
            }
            files["NOTICE.txt"] += ("Valenced mobile source and build: https://github.com/Fluttershy2008-mlp/lol/tree/main/valenced/plugins/message-logger\n"
                                    "Shared logger source: https://github.com/Fluttershy2008-mlp/lol/tree/main/vendetta-plugins/plugins/message-logger\n")
        if slug == "hide-blocked-and-ignored-messages":
            for name, path, content in (("settings", settings_path, settings_source), ("previews", previews_path, previews_source),
                                        ("pagination", pagination_path, pagination_source), ("notificationJump", ping_path, ping_source),
                                        ("pingNames", names_path, names_source), ("reactions", reactions_path, reactions_source)):
                source_info[manifest["id"]][name] = {
                    "path": path.relative_to(ROOT).as_posix(),
                    "sha256": hashlib.sha256(content.encode()).hexdigest(),
                }
        if slug in ("blocked-user-list", "hide-blocked-and-ignored-messages"):
            source_info[manifest["id"]]["unread"] = {"path": unread_path.relative_to(ROOT).as_posix(),
                                                   "sha256": hashlib.sha256(unread_source.encode()).hexdigest()}
        if source_ref != config["sourceCommit"]:
            source_info[manifest["id"]]["sourceRef"] = source_ref
        if shortcut:
            source_info[manifest["id"]]["settingsShortcut"] = {
                "path": "valenced/settings-shortcut.cjs",
                "sha256": hashlib.sha256((HERE / "settings-shortcut.cjs").read_bytes()).hexdigest(),
                "section": "VALENCED", "title": shortcut["title"],
            }
        entries.append((slug, manifest, files))

    for slug, filename in config["themes"].items():
        theme = json.loads((ROOT / filename).read_text())
        manifest = manifest_for(slug, theme, config["themeVersion"], theme=True)
        background = theme.get("background", {})
        definition = {"name": theme["name"], "description": theme.get("description", "")}
        if re.match(r"^https://", background.get("url", "")):
            definition["background"] = {"path": background["url"], "opacity": background.get("alpha", 1),
                "blur": background.get("blur", 0)}
        script = ("(() => {\nconst colors = " + json.dumps(theme_colors(theme), ensure_ascii=False) + ";\n"
            "const definition = " + json.dumps(definition, ensure_ascii=False) + ";\n"
            "return { default: { preInit({ themes }) {\n"
            "themes.registerGroup('fluttershy', { name: \"Fluttershy's Themes\" });\n"
            "themes.registerTheme('fluttershy', " + json.dumps(slug) + ", { ...definition, getColors: () => colors });\n"
            "} } };\n})()\n")
        files = {"manifest.json": dump(manifest), "index.js": script, "LICENSE": (ROOT / "revenge-next/LICENSE").read_text(),
            "NOTICE.txt": f"Theme source: https://github.com/Fluttershy2008-mlp/lol/blob/{config['sourceCommit']}/{filename}\n"
                "Colours and background use Valenced's Themes API. No Classic wallpaper companion is required.\n"
                "Font packs are separate and are not included in this colour theme package.\n"}
        source_info[manifest["id"]] = {"path": filename, "sha256": hashlib.sha256((ROOT / filename).read_bytes()).hexdigest(),
            "originalVersion": theme.get("version", ""), "kind": "native-theme"}
        entries.append((slug, manifest, files))

    for slug, relative in config.get("nativeThemes", {}).items():
        directory = ROOT / relative
        manifest = json.loads((directory / "manifest.json").read_text())
        files = {name: (directory / name).read_bytes()
                 for name in ("manifest.json", "index.js", "LICENSE", "NOTICE.txt")}
        native = manifest.get("dist", {}).get("android")
        if native:
            native_path = Path(native["path"])
            if native_path.is_absolute() or ".." in native_path.parts:
                raise RuntimeError(f"Unsafe native payload path: {native_path}")
            files[native_path.as_posix()] = (directory / native_path).read_bytes()
        for path in sorted((directory / "assets").rglob("*")):
            if path.is_file():
                files[path.relative_to(directory).as_posix()] = path.read_bytes()
        source_path = directory / "index.js"
        source_info[manifest["id"]] = {
            "path": source_path.relative_to(ROOT).as_posix(),
            "sha256": hashlib.sha256(source_path.read_bytes()).hexdigest(),
            "originalVersion": manifest["version"], "kind": "native-theme",
        }
        entries.append((slug, manifest, files))

    for slug, entry in config.get("nativePlugins", {}).items():
        native_config = {"path": entry} if isinstance(entry, str) else entry
        directory = ROOT / native_config["path"]
        manifest = json.loads((directory / "manifest.json").read_text())
        files = {name: (directory / name).read_bytes()
                 for name in ("manifest.json", "index.js", "LICENSE", "NOTICE.txt", "README.md")}
        # Ship the corresponding source and build recipes for copyleft ports.
        if slug in ("chat-buttons", "more-alts", "voice-messages"):
            files["build.mjs"] = (directory / "build.mjs").read_bytes()
        if slug in ("chat-buttons", "more-alts", "read-all-plus", "voice-messages", "better-font-scale", "bulk-attachments"):
            for path in sorted((directory / "source").rglob("*")):
                if path.is_file():
                    files[path.relative_to(directory).as_posix()] = path.read_bytes()
        if slug in ("more-alts", "voice-messages"):
            for name in ("build-native.sh", "native-source.json"):
                files[name] = (directory / name).read_bytes()
        if slug == "better-font-scale":
            files["native-source.json"] = (directory / "native-source.json").read_bytes()
        if slug == "seamless-status-bar":
            files["native-source.json"] = (directory / "native-source.json").read_bytes()
            for path in sorted((directory / "source").rglob("*")):
                if path.is_file() and path.suffix in (".java", ".py"):
                    files[path.relative_to(directory).as_posix()] = path.read_bytes()
        if slug == "voice-messages":
            api = HERE / "plugins" / "more-alts" / "source" / "valenced-api"
            for path in sorted(api.rglob("*.kt")):
                files[(Path("source/valenced-api") / path.relative_to(api)).as_posix()] = path.read_bytes()
        if slug == "translate-message":
            for path in sorted(directory.rglob("*")):
                if path.is_file() and not any(part in ("__pycache__", "node_modules") for part in path.parts):
                    files[path.relative_to(directory).as_posix()] = path.read_bytes()
        if slug == "message-bubbles":
            for path in sorted((directory / "source").rglob("*")):
                if path.is_file() and "__pycache__" not in path.parts:
                    files[path.relative_to(directory).as_posix()] = path.read_bytes()
            files["native-source.json"] = (directory / "native-source.json").read_bytes()
        if slug == "always-animate":
            # Preserve the GPL Android helper's corresponding source, build
            # recipe and regression fixtures in every repository release.
            for folder in ("source", "tests"):
                for path in sorted((directory / folder).rglob("*")):
                    if path.is_file() and "__pycache__" not in path.parts:
                        files[path.relative_to(directory).as_posix()] = path.read_bytes()
        native = manifest.get("dist", {}).get("android")
        if native:
            native_path = Path(native["path"])
            if native_path.is_absolute() or ".." in native_path.parts:
                raise RuntimeError(f"Unsafe native payload path: {native_path}")
            files[native_path.as_posix()] = (directory / native_path).read_bytes()
        source_path = directory / "index.js"
        source_info[manifest["id"]] = {
            "path": source_path.relative_to(ROOT).as_posix(),
            "sha256": hashlib.sha256(source_path.read_bytes()).hexdigest(),
            "originalVersion": manifest["version"], "kind": "native-plugin",
        }
        if native_config.get("upstream"):
            source_info[manifest["id"]]["upstream"] = native_config["upstream"]
        shortcut = native_config.get("settingsShortcut")
        if shortcut:
            shortcut_meta = {"id": manifest["id"], "title": shortcut["title"], "icon": shortcut["icon"]}
            files["index.js"] = ("(() => {\n" + shortcut_runtime + "\nconst nativeOptions = "
                + source_path.read_text().rstrip().rstrip(";") + ";\nreturn { default: withValencedSettingsShortcut(nativeOptions.default, "
                + json.dumps(shortcut_meta, ensure_ascii=False) + ") };\n})()\n")
            source_info[manifest["id"]]["settingsShortcut"] = {
                "path": "valenced/settings-shortcut.cjs",
                "sha256": hashlib.sha256((HERE / "settings-shortcut.cjs").read_bytes()).hexdigest(),
                "section": "VALENCED", "title": shortcut["title"],
            }
        entries.append((slug, manifest, files))

    for slug, manifest, files in entries:
        validate_manifest(manifest)
        if slug == "translate-message":
            # Translate's standalone ZIP must carry the same local patcher.
            template = (HERE / "patcher-compat.cjs").read_bytes()
            prefix, suffix = template.split(b"/* VALENCED_SCRIPT */")
            if not files["index.js"].startswith(prefix) or not files["index.js"].endswith(suffix):
                raise RuntimeError("Run python3 valenced/plugins/translate-message/build.py")
            files["patcher-compat.cjs"] = template
        else:
            files["index.js"] = with_patcher_compat(files["index.js"])
        write(HERE / ".build" / "plugins" / slug / "manifest.json", dump(manifest), False)
        write(HERE / ".build" / "plugins" / slug / "index.js", files["index.js"], False)
        path = HERE / "pool" / f"{manifest['id']}@{manifest['version']}.zip"
        if release and path.exists():
            # Compare the packaged contents so a runner's zlib version cannot
            # change the bytes or hashes of an already published ZIP.
            expected = {name: value.encode() if isinstance(value, str) else value for name, value in files.items()}
            with zipfile.ZipFile(path) as published:
                if sorted(published.namelist()) != sorted(expected) or any(
                    published.read(name) != value for name, value in expected.items()
                ):
                    raise RuntimeError(f"Published {path.name} differs from the build. Bump its version before releasing.")
        else:
            write(path, archive(files), check)
    # The pool is the release history: never silently remove previous versions.
    plugins, manifests = {}, {}
    for path in sorted((HERE / "pool").glob("*.zip")):
        data = path.read_bytes()
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            manifest = json.loads(z.read("manifest.json"))
        validate_manifest(manifest)
        assert path.name == f"{manifest['id']}@{manifest['version']}.zip"
        manifests.setdefault(manifest["id"], {})[manifest["version"]] = manifest
        item = plugins.setdefault(manifest["id"], {})
        item.setdefault("versions", {})[manifest["version"]] = {
            "url": config["baseUrl"] + "/pool/" + path.name,
            "sha256": hashlib.sha256(data).hexdigest(), "size": len(data), "dependencies": manifest["dependencies"]}
    for plugin_id, item in plugins.items():
        versions = sorted(item["versions"], key=cmp_to_key(compare_versions))
        newest = versions[-1]
        stable = [v for v in versions if "-" not in v]
        latest = stable[-1] if stable else newest
        # A new repository with only previews can still use the default channel.
        item["channels"] = {"latest": latest, "beta": newest}
        item["channels"].update(config.get("channels", {}).get(plugin_id, {}))
        if not all(v in item["versions"] for v in item["channels"].values()):
            raise RuntimeError(f"Channel points at an unpublished version: {plugin_id}")
        item.update({key: value for key, value in manifests[plugin_id][newest].items()
            if key in ("name", "description", "author", "contributors", "icon")})
    index = {key: config[key] for key in ("name", "description", "icon")}
    index = {"format": 1, **index, "plugins": plugins}
    write(HERE / "index.json", dump(index), check)
    write(HERE / "sources.json", dump({"sourceCommit": config["sourceCommit"], "plugins": source_info}), check)
    theme_count = len(config["themes"]) + len(config.get("nativeThemes", {}))
    print(f"{'Verified' if check else 'Built'} {len(entries)} packages ({theme_count} native theme plugins); {len(plugins)} catalogue entries.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify checked-in packages without rewriting them")
    mode.add_argument("--release", action="store_true", help="Build new releases and preserve existing ZIPs")
    args = parser.parse_args()
    build(check=args.check, release=args.release)

