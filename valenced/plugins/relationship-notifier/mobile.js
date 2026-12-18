  // SPDX-License-Identifier: GPL-3.0-or-later
  let nextCheckAt;

  function deliver(events, options) {
    if (!running || !events.length) return;
    const single = events.length === 1 ? events[0] : null;
    const body = single ? formatNotification(single) : `${events.length} relationship changes. See your notification history for details.`;
    const owner = currentUserId();
    const run = generation;
    const isCurrent = () => running && generation === run && owner === currentUserId();
    const key = 'dev.fluttershy2008.relationship-notifier.alert';
    let shown = false;

    try {
      const toast = valencedApi.unscoped.discord.actions?.ToastActionCreators;
      if (typeof toast?.open === 'function') {
        if (toast.open.length === 1) {
          toast.open({ key, content: body, icon, toastDurationMs: 5000 });
        } else {
          const picture = single?.icon;
          const nativeIcon = typeof picture === 'string' && picture.startsWith('https://')
            ? single.category === 'guilds'
              ? { type: 'guild', name: single.name, src: picture }
              : { type: 'avatar', alt: single.name, src: picture }
            : undefined;
          toast.open(key, { text: body, icon: nativeIcon, duration: 5000 });
        }
        shown = true;
      }
    } catch (error) { log(error); }

    if (!shown) {
      try {
        if (typeof RN.ToastAndroid?.show === 'function' && typeof V.ui?.toasts?.showToast === 'function') {
          V.ui.toasts.showToast(body, icon);
          shown = true;
        }
      } catch (error) { log(error); }
    }
    if (!options.notices && shown) return;

    const actions = [{ text: 'Close', style: 'cancel' }];
    if (events.some(event => event.id)) {
      actions.push({ text: 'View History', onPress: () => {
        if (!isCurrent()) return;
        try {
          byProps('getRootNavigationRef')?.getRootNavigationRef?.()?.navigate(V.plugin.id);
        } catch (error) { log(error); }
      } });
    }
    if (single && userMention(single)) {
      actions.push({ text: 'View Profile', onPress: () => {
        if (isCurrent()) return openProfile(single.id, { run, owner, entry: single });
      } });
    }
    const remaining = events.length - 5;
    const detail = events.slice(0, 5).map(formatNotification).join('\n\n')
      + (remaining > 0 ? `\n\nAnd ${remaining} more. See notification history.` : '');
    try { RN.Alert.alert('RelationshipNotifier', detail, actions, { cancelable: false }); }
    catch (error) { log(error); }
  }

  function schedule(delay = 750) {
    if (!running) return;
    const now = clock.now();
    const due = Math.max(now + delay, readyAfter);
    if (timer != null && nextCheckAt <= due) return;
    if (timer != null) clock.clearTimeout(timer);
    nextCheckAt = due;
    const run = generation;
    timer = clock.setTimeout(() => {
      timer = null;
      if (running && run === generation) check();
    }, due - now);
  }

  function syncAccount(owner) {
    const next = owner ? String(owner) : null;
    if (next === activeAccount) return;
    activeAccount = next;
    tracker.select(activeAccount);
    offlinePending = new Set(['friends', 'requests', 'guilds', 'groups']);
    readyAfter = Math.max(readyAfter, clock.now() + 5000);
    unavailable.clear();
    setStatus('Waiting for Discord to connect…');
  }

  function findHttpActions() {
    try {
      const finders = valencedApi.unscoped.modules.finders;
      const lookup = (...keys) => finders.lookupModule(finders.filters.withProps(...keys), { initialize: false })[0];
      // Patch the underlying methods. The compatibility bridge returns bound
      // functions through a proxy, which is suitable for calls, not patching.
      return V.metro.findByImportedPath?.('../discord_common/js/packages/http-utils/HTTPUtils.tsx')?.HTTP
        ?? lookup('HTTP')?.HTTP
        ?? lookup('getAPIBaseURL', 'get')
        ?? lookup('get', 'post', 'del')
        ?? lookup('get', 'post', 'delete');
    } catch (error) { log(error); }
  }

  function observedGuildMembership(guild, id, owner, previous) {
    if (guild.isMember === false || guild.isPreview === true) return false;
    if (previous || guild.isMember === true) return true;
    try { return stores.GuildMemberStore?.isMember?.(id, owner) !== false; }
    catch { return true; }
  }
