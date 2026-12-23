/* SPDX-License-Identifier: CC0-1.0 */
// Valenced settings for the shared HideBlockedAndIgnoredMessages filters.
const HIDER_SETTINGS_TITLE = 'Hidden users & servers';
let useHiderThemeStyles;

function useHiderColors(V) {
  const scheme = V.metro.common.ReactNative.useColorScheme?.();
  let theme;
  try { theme = V.metro.findByStoreName?.('ThemeStore')?.theme; } catch {}
  const fallback = (theme ?? scheme) === 'light'
    ? { light: true, background: '#F3F5FA', surface: '#FFFFFF', inset: '#EDF0F7', line: '#DFE4EE',
        text: '#182236', muted: '#4D5C73', accent: '#443CC1', accentSurface: '#EAE8FE',
        switchOff: '#768197', switchOn: '#6251D6', danger: '#A52841', people: '#006E88',
        peopleBg: '#DDF5FB', servers: '#196F57', serversBg: '#DDF6ED', selected: '#5746CB', selectedText: '#FFFFFF' }
    : { light: false, background: theme === 'midnight' ? '#101116' : '#161A24', surface: '#202634', inset: '#181E2A', line: '#353F52',
        text: '#F2F5FC', muted: '#B1BCD0', accent: '#C5BCFF', accentSurface: '#383557',
        switchOff: '#586277', switchOn: '#8372F4', danger: '#FFA5B7', people: '#8ADFF6',
        peopleBg: '#1D414F', servers: '#7EE3BF', serversBg: '#193F38', selected: '#C6BDFF', selectedText: '#251E4A' };
  if (!useHiderThemeStyles) {
    const tokens = valenced.discord.common?.tokens?.Tokens;
    const colors = (tokens?.default ?? tokens)?.colors;
    if (colors) {
      useHiderThemeStyles = V.metro.common.stylesheet?.createStyles?.({
        background: { color: colors.BACKGROUND_BASE_LOWER },
        surface: { color: colors.BACKGROUND_SURFACE_HIGHEST },
        inset: { color: colors.BACKGROUND_BASE_LOWEST },
        line: { color: colors.BORDER_SUBTLE },
        text: { color: colors.TEXT_DEFAULT },
        muted: { color: colors.TEXT_MUTED },
        danger: { color: colors.TEXT_DANGER },
      });
    }
  }
  const themed = useHiderThemeStyles?.();
  return { ...fallback,
    background: themed?.background?.color ?? fallback.background,
    surface: themed?.surface?.color ?? fallback.surface,
    inset: themed?.inset?.color ?? fallback.inset,
    line: themed?.line?.color ?? fallback.line,
    text: themed?.text?.color ?? fallback.text,
    muted: themed?.muted?.color ?? fallback.muted,
    danger: themed?.danger?.color ?? fallback.danger,
  };
}

function createSettings(V, refresh) {
  const { React, ReactNative: RN } = V.metro.common;
  let insetsContext;
  try { insetsContext = valenced.externals.ReactNativeSafeAreaContext.ReactNativeSafeAreaContext.SafeAreaInsetsContext; } catch {}
  const Insets = insetsContext ?? React.createContext(null);
  const icons = {};
  for (const name of ['FriendsIcon', 'GridSquareIcon']) {
    try { icons[name] = V.ui.assets.getAssetIDByName(name); } catch {}
  }
  return function HideBlockedSettings({ onClose } = {}) {
    const h = React.createElement, colors = useHiderColors(V);
    const insets = React.useContext(Insets);
    const window = RN.useWindowDimensions?.() ?? RN.Dimensions.get('window');
    const narrow = window.width / (window.fontScale || 1) < 325;
    const android = RN.Platform?.OS === 'android';
    const bottom = insets?.bottom ?? (android ? 48 : 0);
    const [section, setSection] = React.useState('All');
    const storage = V.storage.useProxy(V.plugin.storage);
    const [manager, setManager] = React.useState(null);
    const [serverInput, setServerInput] = React.useState('');
    const [userInput, setUserInput] = React.useState('');
    const [feedback, setFeedback] = React.useState(null);
    const serverIds = normalizeServerIds(storage.hiddenServerIds);
    const userIds = normalizeWhitelist(storage.whitelistedIds);
    const text = (value, style, props) => h(RN.Text, { ...props, style: { color: colors.text, fontSize: 15, ...style } }, value);
    const detail = (value, style, props) => text(value, { color: colors.muted, fontSize: 13, lineHeight: 18, ...style }, props);
    const lineWidth = RN.StyleSheet.hairlineWidth ?? 1;
    const card = { backgroundColor: colors.surface, borderRadius: 20, overflow: 'hidden',
      borderWidth: lineWidth, borderColor: colors.line };
    const row = { minHeight: 56, paddingHorizontal: 15, paddingVertical: 12, flexDirection: 'row', alignItems: 'center' };
    const divider = { borderTopWidth: lineWidth, borderTopColor: colors.line };
    const frame = { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 14 };
    const checked = key => key === 'whitelistEnabled' ? storage[key] === true : storage[key] !== false;
    const button = (label, onPress, { accessibilityLabel = label, style, labelStyle, ...props } = {}) => h(RN.Pressable, {
      ...props, onPress, accessibilityLabel, accessibilityRole: 'button',
      style: ({ pressed }) => [{ minHeight: 48, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center',
        borderRadius: 14, opacity: pressed ? 0.72 : 1 }, style],
    }, text(label, { color: colors.accent, fontWeight: '700', ...labelStyle }));

    function setOption(key, value) {
      storage[key] = value;
      refresh();
    }
    function readName(isServer, id) {
      try {
        const store = V.metro.findByStoreName?.(isServer ? 'GuildStore' : 'UserStore');
        if (isServer) return store?.getGuild?.(id)?.name;
        const user = store?.getUser?.(id);
        return user?.globalName ?? user?.username;
      } catch { return undefined; }
    }
    function editList(isServer) {
      const key = isServer ? 'hiddenServerIds' : 'whitelistedIds';
      const ids = isServer ? serverIds : userIds;
      const input = isServer ? serverInput : userInput;
      const setInput = isServer ? setServerInput : setUserInput;
      const noun = isServer ? 'server' : 'user';
      const save = () => {
        const parsed = (isServer ? parseServerIds : parseWhitelistInput)(input);
        if (parsed.invalid.length || !parsed.ids.length) {
          const message = parsed.invalid.length
            ? `Enter ${noun} IDs with 17–20 digits${isServer ? '.' : ' or paste user mentions.'}`
            : `Paste a ${noun} ID first.`;
          setFeedback({ message, error: true });
          return;
        }
        storage[key] = [...new Set([...ids, ...parsed.ids])];
        setOption(isServer ? 'hideServers' : 'whitelistEnabled', true);
        setInput('');
        setFeedback({ message: isServer ? 'Server list saved. Message hiding is on.' : 'User list saved. The whitelist is on.' });
      };
      return h(RN.View, { style: { ...divider, padding: 15 } },
        detail(isServer ? 'Copy Server ID from the server menu in Developer Mode. Separate multiple IDs with commas or new lines.'
          : 'Paste user IDs or mentions, separated by commas or new lines.'),
        h(RN.TextInput, { value: input, onChangeText: value => { setInput(value); setFeedback(null); },
          accessibilityLabel: isServer ? 'Server IDs to hide' : 'User IDs to whitelist',
          placeholder: isServer ? 'Paste server IDs' : 'Paste user IDs or mentions',
          placeholderTextColor: colors.muted, multiline: true, autoCorrect: false, autoCapitalize: 'none',
          style: { color: colors.text, backgroundColor: colors.inset, minHeight: 68, maxHeight: 145, fontSize: 15, padding: 11,
            marginTop: 10, textAlignVertical: 'top', borderWidth: 1, borderColor: colors.line, borderRadius: 13 } }),
        button(isServer ? 'Add and hide servers' : 'Add and show', save, { style: { marginTop: 8, backgroundColor: colors.accentSurface } }),
        feedback ? detail(feedback.message, { color: feedback.error ? colors.danger : colors.muted, marginTop: 8 }, { accessibilityLiveRegion: 'polite' }) : null,
        ids.length ? h(RN.View, { style: { marginTop: 10 } }, ...ids.map(id => {
          const name = readName(isServer, id);
          return h(RN.View, { key: id, style: { ...divider, ...row, paddingHorizontal: 0, paddingVertical: 5 } },
            h(RN.View, { style: { flex: 1, marginRight: 6 } },
              name ? text(name, { fontWeight: '600' }) : null,
              detail(id, name ? undefined : { color: colors.text }, { selectable: true })),
            button('Remove', () => {
              storage[key] = ids.filter(value => value !== id);
              setFeedback({ message: isServer ? 'Server removed.' : 'User removed.' });
              refresh();
            }, { accessibilityLabel: `Remove ${isServer ? 'hidden server' : 'whitelisted user'} ${id}`,
              labelStyle: { fontSize: 13, color: colors.danger } }));
        })) : detail(isServer ? 'No saved servers.' : 'No whitelisted users.', { marginTop: 10 }));
    }

    function listRow(key, title, count, label) {
      const expanded = manager === key;
      return h(React.Fragment, { key },
        h(RN.Pressable, { accessibilityLabel: `${label} (${count})`, accessibilityRole: 'button',
          accessibilityState: { expanded }, onPress() { setManager(expanded ? null : key); setFeedback(null); },
          style: ({ pressed }) => [row, pressed && { backgroundColor: colors.inset }] },
          text(title, { flex: 1, marginRight: 10, fontWeight: '700' }),
          text(String(count), { minWidth: 28, textAlign: 'center', paddingHorizontal: 6, paddingVertical: 3,
            borderRadius: 8, backgroundColor: colors.accentSurface, color: colors.accent, fontSize: 13, fontWeight: '700' }),
          text(expanded ? '−' : '›', { marginLeft: 12, color: colors.muted, fontSize: 21, fontWeight: '600' })),
        expanded ? editList(key === 'servers') : null);
    }
    function switchRow([key, label, hint, title], separated) {
      const value = checked(key);
      return h(RN.View, { key, style: [row, separated && divider] },
        h(RN.View, { style: { flex: 1, marginRight: 12 } },
          text(title ?? label, { fontWeight: '600', lineHeight: 20 }),
          hint && detail(hint, { marginTop: 3 })),
        h(RN.Switch, { value, accessibilityLabel: label, accessibilityHint: hint,
          onValueChange: next => setOption(key, next),
          trackColor: { false: colors.switchOff, true: colors.switchOn },
          thumbColor: '#FFFFFF', ios_backgroundColor: colors.switchOff }));
    }
    function group(id, title, options, managerRow) {
      if (section !== 'All' && section !== id) return null;
      const people = id === 'People', servers = id === 'Servers';
      const tint = people ? colors.people : servers ? colors.servers : colors.accent;
      const fill = people ? colors.peopleBg : servers ? colors.serversBg : colors.accentSurface;
      const icon = people ? icons.FriendsIcon : servers ? icons.GridSquareIcon : null;
      const on = options.filter(([key]) => checked(key)).length;
      return h(RN.View, { key: id, style: { marginTop: 20 } },
        h(RN.View, { style: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, paddingHorizontal: 2 } },
          h(RN.View, { accessible: false, style: { width: 31, height: 31, borderRadius: 11, backgroundColor: fill,
            alignItems: 'center', justifyContent: 'center' } },
            icon != null ? h(RN.Image, { source: icon, accessible: false, style: { width: 18, height: 18, tintColor: tint } })
              : text(people ? '●' : servers ? '#' : '@', { color: tint, fontWeight: '800', fontSize: 18 })),
          text(title, { flex: 1, marginHorizontal: 10, fontSize: 18, fontWeight: '700' }, { accessibilityRole: 'header' }),
          detail(on + ' of ' + options.length + ' on', { fontSize: 12, fontWeight: '600' })),
        h(RN.View, { style: card }, managerRow,
          ...options.map((option, i) => switchRow(option, Boolean(managerRow) || i > 0))));
    }
    function tabs() {
      return h(RN.View, { accessibilityRole: 'tablist', style: { flexDirection: 'row', flexWrap: 'wrap',
        backgroundColor: colors.inset, borderRadius: 18, padding: 4 } },
        ...['All', 'Pings', 'People', 'Servers'].map(id => {
          const selected = id === section;
          return h(RN.Pressable, { key: id, accessibilityRole: 'tab', accessibilityLabel: id,
            accessibilityState: { selected }, onPress() {
              if (selected) return;
              RN.Keyboard?.dismiss?.();
              setManager(null); setFeedback(null); setSection(id);
            }, style: ({ pressed }) => ({ width: narrow ? '50%' : '25%', minHeight: 44,
              justifyContent: 'center', alignItems: 'center', borderRadius: 14, paddingVertical: 8,
              backgroundColor: selected ? colors.selected : pressed ? colors.surface : 'transparent' }) },
            text(id, { fontSize: 14, textAlign: 'center', color: selected ? colors.selectedText : colors.muted,
              fontWeight: selected ? '800' : '600' }));
        }));
    }
    function pingExample() {
      const filtering = checked('blocked') || checked('ignored');
      const name = filtering && checked('hidePingNames') ? 'Hidden user' : 'Alex';
      const tags = filtering && checked('removeMentions') ? '@You' : '@You @Sam';
      return h(RN.View, { testID: 'hide-blocked.ping-example', style: { ...card, marginTop: 16, padding: 16 } },
        detail('Notification preview', { fontWeight: '700', marginBottom: 10 }),
        h(RN.View, { style: { flexDirection: 'row', alignItems: 'center' } },
          h(RN.View, { style: { backgroundColor: colors.accentSurface, width: 38, height: 38, borderRadius: 19,
            alignItems: 'center', justifyContent: 'center', marginRight: 12 } },
            text('@', { color: colors.accent, fontWeight: '800', fontSize: 21 })),
          h(RN.View, { style: { flex: 1 } },
            text(name + ' mentioned you', { fontWeight: '600' }),
            text([text(tags, { color: colors.accent, fontWeight: '600' }, { key: 'tags' }), ' Ready to play?'],
              { marginTop: 4, lineHeight: 21 }))),
        detail(filtering ? 'Tap a direct ping to see just that message until you leave the chat.'
          : 'Turn on a filter in People to hide names.', { marginTop: 12 }));
    }
    const top = android ? Math.max(insets?.top ?? 0, RN.StatusBar?.currentHeight ?? 24) : 0;
    return h(RN.View, { style: { flex: 1, backgroundColor: colors.background,
      paddingBottom: onClose && android ? bottom : 0, paddingLeft: insets?.left ?? 0, paddingRight: insets?.right ?? 0 } },
      h(RN.View, { style: { ...frame, paddingTop: onClose ? top : 0, paddingBottom: 10 } },
        onClose && typeof RN.StatusBar === 'function'
          ? h(RN.StatusBar, { barStyle: colors.light ? 'dark-content' : 'light-content' }) : null,
        h(RN.View, { style: { ...row, paddingHorizontal: 2, paddingVertical: 9 } },
          text(HIDER_SETTINGS_TITLE, { fontSize: 21, fontWeight: '800', flex: 1, marginRight: 8 },
            { accessibilityRole: 'header' }),
          onClose ? button('Done', onClose, { accessibilityLabel: 'Close ' + HIDER_SETTINGS_TITLE,
            style: { backgroundColor: colors.accentSurface, borderRadius: 16 } }) : null),
        tabs()),
      h(RN.ScrollView, { key: section, style: { flex: 1 }, keyboardShouldPersistTaps: 'handled', keyboardDismissMode: 'on-drag',
        contentContainerStyle: { ...frame, paddingBottom: 28 + (onClose ? 0 : bottom) } },
        group('Pings', 'Pings & mentions', [
          ['hidePingNames', 'Hide sender names', 'Show “Hidden user” in Notifications for blocked or ignored senders.'],
          ['removeMentions', 'Hide mentions of them', 'Remove their tags from chat and notification previews.', 'Hide their @mentions'],
        ]),
        section === 'Pings' ? pingExample() : null,
        group('People', 'People', [
          ['blocked', 'Hide blocked users', 'Hide their messages and member list entries.'],
          ['ignored', 'Hide ignored users', 'Hide their messages and member list entries.'],
          ['hideReactions', 'Hide their reactions', 'Hide their emoji and Super Reactions in chat and the list of people who reacted. Discord may load that list in the open chat.'],
          ['removeReplies', 'Hide replies to them', 'Hide messages that reply to a hidden user.'],
          ['removeBotCommands', 'Hide their bot commands', 'Hide bot responses to their commands.', 'Hide bot responses'],
          ['whitelistEnabled', 'Show whitelisted users', 'Keep their messages and @mentions visible.'],
        ], listRow('users', 'Whitelisted users', userIds.length, 'Manage whitelisted IDs')),
        group('Servers', 'Servers', [
          ['hideServers', 'Hide messages from selected servers', 'Keep direct messages with members visible.', 'Hide chat & threads'],
          ['hideServerVoiceActivity', 'Hide voice activity from selected servers', 'Remove their activity cards in Messages.', 'Hide voice activity'],
          ['hideServerChannels', 'Hide channel lists in selected servers', 'Applies when chat is hidden.', 'Hide channel lists'],
          ['hideServerIcons', 'Hide selected server icons', 'Includes icons inside folders.', 'Hide server icons'],
          ['hideServerPings', 'Hide pings from selected servers', 'Hide in-app alerts, badges and Recent Activity.', 'Hide server pings'],
        ], listRow('servers', 'Hidden servers', serverIds.length, 'Manage hidden server IDs')),
        detail('Search stays available. Discord controls Android push notifications.', { marginTop: 18, marginHorizontal: 3 }),
        V.plugin.version && detail('Version ' + V.plugin.version, { marginTop: 6, marginHorizontal: 3, fontSize: 12 })));
  };
}

function createHiddenSettingsButton(V, Settings, isActive, listeners) {
  const { React, ReactNative: RN } = V.metro.common;
  const h = React.createElement;
  let source;
  function SettingsIcon({ style, color = '#B1BCD0' } = {}) {
    if (source == null) {
      for (const name of ['EyeSlashIcon', 'CircleSlashIcon', 'ic_block', 'WrenchIcon']) {
        try { source = V.ui.assets.getAssetIDByName(name); } catch {}
        if (source != null) break;
      }
    }
    return source != null ? h(RN.Image, { source, style: [{ width: 21, height: 21, tintColor: color }, style] })
      : h(RN.Text, { style: [{ fontSize: 22, color }, style] }, '⊘');
  }
  return function HiddenSettingsButton() {
    const [open, setOpen] = React.useState(false);
    const [, redraw] = React.useState(0);
    const colors = useHiderColors(V);
    React.useEffect(() => {
      const update = () => redraw(n => n + 1);
      listeners.add(update);
      return () => listeners.delete(update);
    }, []);
    if (!isActive()) return null;
    const close = () => setOpen(false);
    const android = RN.Platform?.OS === 'android';
    const Frame = android ? RN.View : RN.SafeAreaView ?? RN.View;
    return h(React.Fragment, null,
      h(RN.Pressable, { accessibilityRole: 'button', accessibilityLabel: HIDER_SETTINGS_TITLE,
        accessibilityHint: 'Opens filter settings', chatButtonsId: 'dev.fluttershy2008.hide-blocked-and-ignored-messages',
        chatButtonsLabel: HIDER_SETTINGS_TITLE, IconComponent: SettingsIcon, testID: 'hide-blocked.settings-button',
        onPress() { if (isActive()) setOpen(true); }, hitSlop: 4,
        style: ({ pressed }) => ({ width: 36, height: 44, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.65 : 1 }) },
      h(RN.View, { style: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.accentSurface,
        justifyContent: 'center', alignItems: 'center' } }, h(SettingsIcon, { color: colors.accent }))),
      open ? h(RN.Modal, { visible: true, animationType: 'slide', presentationStyle: 'fullScreen',
        statusBarTranslucent: android, navigationBarTranslucent: android, onRequestClose: close, testID: 'hide-blocked.settings-panel' },
        h(Frame, { style: { flex: 1, backgroundColor: colors.surface } }, h(Settings, { onClose: close }))) : null);
  };
}
