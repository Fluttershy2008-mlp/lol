  // SPDX-License-Identifier: GPL-3.0-or-later
  // This file is loaded inside createPlugin. Only look up a user on a tap.
  function currentProfile(context) {
    return running && context.run === generation && context.owner === currentUserId()
      && (!context.mounted || context.mounted());
  }

  async function openProfile(id, context) {
    if (!currentProfile(context) || typeof id !== 'string' || !/^\d{1,20}$/.test(id)) return;
    const tried = new Set();
    async function attempt(action) {
      if (!currentProfile(context) || typeof action?.call !== 'function' || tried.has(action.call)) return false;
      tried.add(action.call);
      try { return await Reflect.apply(action.call, action.owner, [{ userId: id }, 'stack']) !== false; }
      catch (error) { if (currentProfile(context)) log(error); return false; }
    }

    // Start with the resolver shared with Friends List and Blocked User List.
    if (await attempt(profileTry(() => findUserProfileOpener(V, valencedApi.unscoped)))) return;
    if (!currentProfile(context) || await attempt(profileTry(alternateProfile))) return;
    for (const method of ['showUserProfileActionSheet', 'showUserProfileActionSheetPostConnection',
      'openUserProfile', 'showUserProfile', 'openUserProfileModal']) {
      if (!currentProfile(context)) return;
      if (method.startsWith('showUserProfileActionSheet')) {
        const named = profileTry(() => V.metro.findByName?.(method));
        if (await attempt(profileTry(() => profileCallable(named)))) return;
      }
      if (!currentProfile(context)) return;
      const owner = byProps(method);
      if (await attempt(profileTry(() => ({ owner, call: owner?.[method] })))) return;
    }
    if (!currentProfile(context) || await openProfileLink(id, context)) return;
    await showProfileDetails(id, context);
  }

  function importedAction(path, keys) {
    for (const prefix of ['', '../discord_app/', 'discord_app/']) {
      const ns = profileTry(() => V.metro.findByImportedPath?.(prefix + path));
      if (!ns) continue;
      for (const key of keys) {
        const call = profileTry(() => ns[key]);
        if (typeof call === 'function') return { owner: ns, call };
      }
      if (typeof ns === 'function') return { call: ns };
    }
  }

  // Some Discord builds put the relative import before Logger. Use the
  // dependency order from Valenced's Better Typing Indicators, and only
  // initialise a module identified by the profile exports and those anchors.
  function alternateProfile() {
    const path = 'modules/user_profile/native/showUserProfileActionSheet.tsx';
    const imported = importedAction(path, ['showUserProfileActionSheet', 'default', 'showUserProfileActionSheetPostConnection']);
    if (imported) return imported;
    const U = valencedApi.unscoped, F = U.modules.finders, filters = F.filters;
    const marker = filters.withProps('getUserProfileActionSheetKey');
    const live = F.lookupModule(marker, { cached: false, initialize: false, returnNamespace: true })[0];
    const ready = profileCallable(live);
    if (ready) return ready;
    const deps = filters.withDependencies;
    if (!deps?.ordered || !deps.relative) return;
    const logger = U.discord.common.logger.LoggerModuleId;
    const tracker = U.discord.common.importTracker.ImportTrackerModuleId;
    const user = F.lookupModule(U.discord.flux.withStoreName('UserStore'))[1];
    if (![logger, tracker, user].every(n => Number.isInteger(n) && n >= 0)) return;
    const name = filters.withName('showUserProfileActionSheet');
    const identity = typeof name.or === 'function' ? name.or(marker) : name;
    const layout = deps(deps.ordered([deps.relative(1), logger, user, tracker]));
    const [ns] = F.lookupModule(identity.and(layout), { initialize: true, cached: false, returnNamespace: true });
    return profileCallable(ns);
  }

  // Valenced's own in-app link action. Avoid selecting an arbitrary handleClick.
  function discordLinkHandler() {
    const U = valencedApi.unscoped, F = U.modules.finders;
    const deps = F.filters.withDependencies;
    if (!deps?.ordered || !deps.relative) return;
    const store = name => F.lookupModule(U.discord.flux.withStoreName(name))[1];
    const ids = [store('ChannelStore'), store('GuildStore'), store('MessageStore'),
      U.discord.common.importTracker.ImportTrackerModuleId];
    if (!ids.every(id => Number.isInteger(id) && id >= 0)) return;
    const layout = deps(deps.ordered([deps.relative(1), ids[0], ids[1], deps.relative(2), ids[2], ids[3]]));
    return F.lookupModule(F.filters.withProps('handleClick').and(layout),
      { initialize: true, cached: false })[0];
  }

  async function openProfileLink(id, context) {
    const href = 'https://discord.com/users/' + id;
    const type = profileTry(() => valencedApi.unscoped.discord.common.constants.Constants.LinkingTypes.USER_PROFILE);
    const route = async (name, ...args) => {
      if (!currentProfile(context)) return false;
      const target = importedAction('modules/links/native/' + name + '.tsx', [name, 'default']);
      if (!target) return false;
      try { return await target.call.apply(target.owner, args) !== false; }
      catch { return false; }
    };
    if (await route('handleSupportedURL', {
      payload: { type: type ?? 'user-profile', userId: id },
      safe: true, userProfileNavigationReplace: 'push',
    })) return true;
    if (await route('handleURL', href, { allowExternal: false })) return true;
    if (!currentProfile(context)) return false;
    const handler = profileTry(discordLinkHandler);
    if (typeof profileTry(() => handler?.handleClick) !== 'function') return false;
    let presented = false;
    const onConfirm = () => {
      if (presented || !currentProfile(context)) return;
      presented = true;
      return showProfileDetails(id, context);
    };
    try { return await handler.handleClick({ href, onConfirm }) !== false || presented; }
    catch { return presented; }
  }

  function profileData(entry, user, profile, source) {
    const id = entry.id;
    const string = value => typeof value === 'string' ? value.trim() : '';
    const username = string(user?.username);
    const display = string(user?.global_name) || string(user?.globalName) || username || string(entry.name) || id;
    const avatar = string(user?.avatar);
    const icon = /^[a-f0-9_]+$/i.test(avatar)
      ? 'https://cdn.discordapp.com/avatars/' + id + '/' + avatar + '.png?size=256'
      : !user && /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/avatars\//.test(entry.icon) ? entry.icon : null;
    const banner = string(profile?.banner ?? user?.banner);
    return {
      id, display, username, icon, source,
      banner: /^[a-f0-9_]+$/i.test(banner) ? 'https://cdn.discordapp.com/banners/' + id + '/' + banner + '.png?size=600' : null,
      pronouns: string(profile?.pronouns),
      bio: string(profile?.bio ?? user?.bio),
    };
  }

  function savedProfile(entry) {
    const user = profileTry(() => stores.UserStore.getUser(entry.id));
    const profile = profileTry(() => byStore('UserProfileStore')?.getUserProfile(entry.id));
    if (user?.id === entry.id) return profileData(entry, user, profile, 'Cached Discord profile');
    return profileData(entry, null, null, 'Saved notification details');
  }

  async function loadProfile(entry, context) {
    if (!currentProfile(context) || !/^\d{1,20}$/.test(entry.id)) return;
    const http = findHttpActions();
    if (typeof profileTry(() => http?.get) !== 'function') return;
    let timer;
    try {
      // Use the signed-in client's read-only request. Never save profile data
      // in notification history or assume that an inaccessible user is deleted.
      const result = await Promise.race([
        http.get({ url: '/users/' + entry.id + '/profile', failImmediatelyWhenRateLimited: true }),
        new Promise(resolve => { timer = clock.setTimeout(resolve, 7000); }),
      ]);
      if (!currentProfile(context) || !result || result.ok === false || result.status >= 400) return;
      const body = typeof result.body === 'string' ? JSON.parse(result.body) : result.body;
      if (body?.user?.id !== entry.id || typeof body.user.username !== 'string') return;
      return profileData(entry, body.user, body.user_profile, 'Discord profile');
    } catch { return; }
    finally { if (timer != null) clock.clearTimeout(timer); }
  }

  async function showProfileDetails(id, context) {
    if (!currentProfile(context)) return;
    if (context.present) return context.present();
    // Persistent notifications may be opened from chat with no settings page.
    const entry = context.entry ?? { id };
    const data = await loadProfile(entry, context) ?? savedProfile(entry);
    if (!currentProfile(context)) return;
    RN.Alert.alert(data.display, [data.username && '@' + data.username, data.pronouns,
      data.bio, 'User ID ' + id, data.source].filter(Boolean).join('\n\n'));
  }

  function ProfileActions({ entry, context, mention, colors, copyMention, button, text }) {
    const h = React.createElement;
    const Pressable = RN.Pressable ?? RN.TouchableOpacity;
    const [card, setCard] = React.useState(null);
    const [loading, setLoading] = React.useState(false);
    const mounted = React.useRef(true), request = React.useRef(0);
    React.useEffect(() => {
      mounted.current = true;
      return () => { mounted.current = false; request.current++; };
    }, []);
    const active = { ...context, mounted: () => mounted.current };
    function close() { request.current++; setCard(null); setLoading(false); }
    async function present() {
      if (!currentProfile(active)) return;
      const token = ++request.current;
      setCard(savedProfile(entry));
      setLoading(true);
      const live = await loadProfile(entry, active);
      if (!currentProfile(active) || token !== request.current) return;
      if (live) setCard(live);
      setLoading(false);
    }
    const copy = () => copyMention(mention);
    const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 };
    const show = () => openProfile(entry.id, { ...active, present });
    let details = null;
    if (card && currentProfile(active)) {
      const header = card.banner
        ? h(RN.Image, { source: { uri: card.banner }, style: { height: 100, width: '100%' } })
        : h(RN.View, { style: { height: 62, backgroundColor: colors.selected } });
      const avatarStyle = { width: 76, height: 76, marginTop: -38, backgroundColor: colors.inset,
        borderRadius: 38, borderWidth: 4, borderColor: colors.card, alignItems: 'center', justifyContent: 'center' };
      const panel = h(RN.View, { style: { width: '100%', maxWidth: 440, maxHeight: '90%', borderRadius: 20,
        overflow: 'hidden', backgroundColor: colors.card } },
        h(RN.ScrollView, { contentContainerStyle: { paddingBottom: 8 }, bounces: false },
          header,
          h(RN.View, { style: { paddingHorizontal: 18 } },
            card.icon ? h(RN.Image, { source: { uri: card.icon }, style: avatarStyle })
              : h(RN.View, { style: avatarStyle }, text(Array.from(card.display)[0], { fontSize: 24, lineHeight: 30, fontWeight: '800' })),
            text(card.display, { fontSize: 22, lineHeight: 30, marginTop: 6, fontWeight: '800' }, { selectable: true }),
            card.username ? text('@' + card.username, { color: colors.muted }, { selectable: true }) : null,
            card.pronouns ? text(card.pronouns, { color: colors.muted }) : null,
            card.bio ? text(card.bio, { marginTop: 12 }, { selectable: true }) : null,
            text('User ID  ' + card.id, { fontSize: 13, color: colors.muted, marginTop: 12 }, { selectable: true }),
            text(loading ? 'Loading Discord profile…' : card.source, { color: colors.accent, fontSize: 13, marginBottom: 16 },
              { accessibilityLiveRegion: 'polite' }),
            h(RN.View, { style: row }, button('Copy mention', copy, { accessibilityLabel: 'Copy profile mention' }),
              button('Close', close, { accessibilityLabel: 'Close profile', style: { backgroundColor: colors.selected } })))));
      details = RN.Modal ? h(RN.Modal, { visible: true, transparent: true, animationType: 'fade', onRequestClose: close },
        h(RN.View, { style: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0009', padding: 20 } }, panel)) : panel;
    }
    return h(RN.View, null,
      h(Pressable, { onPress: show, onLongPress: copy, accessibilityRole: 'button',
        accessibilityLabel: 'Open profile for ' + (entry.name || entry.id),
        accessibilityHint: 'Opens the Discord profile. Long-press to copy the user mention.',
        style: { paddingVertical: 10, minHeight: 44 } },
        text('User ID: ' + mention, { color: colors.accent, fontSize: 13 }, { selectable: true }),
        text('View profile ›', { color: colors.accent, fontWeight: '700', fontSize: 13 })),
      h(RN.View, { style: row },
        button('View here', present, { accessibilityLabel: 'View here for ' + (entry.name || entry.id) }),
        button('Copy mention', copy, { accessibilityLabel: 'Copy ' + mention })),
      details);
  }
