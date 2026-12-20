/* SPDX-License-Identifier: CC0-1.0 */
// A notification opens one message, never an author. Nothing is written to
// settings, RelationshipStore, the message cache or the notification inbox.
function installNotificationJump(V, getMessage, serverHidden, names, refresh) {
  const safe = read => { try { return read(); } catch {} };
  const store = name => safe(() => V.metro.findByStoreName(name));
  const owner = () => safe(() => store('UserStore').getCurrentUser()?.id);
  const { React, ReactNative } = V.metro.common;
  const disposers = [], patched = new WeakMap();
  let active = true, target, timer, pressing = false, visibleScreen;

  function own(remove) { if (typeof remove === 'function') disposers.push(remove); }
  function patch(object, key, kind, callback) {
    if (!object || typeof object[key] !== 'function') return;
    const keys = patched.get(object) ?? new Set();
    if (keys.has(key)) return;
    const remove = safe(() => V.patcher[kind](key, object, callback));
    if (!remove) return;
    keys.add(key); patched.set(object, keys); own(remove);
  }
  function watch(path, fn) {
    own(safe(() => V.metro.getModuleWithImportedPath?.(path, module => {
      if (active) safe(() => fn(module));
    })));
  }
  function listen(source, callback) {
    if (!source?.addChangeListener || !source.removeChangeListener) return;
    source.addChangeListener(callback);
    own(() => source.removeChangeListener(callback));
  }
  function reset() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (!target) return;
    target = undefined;
    if (active) refresh();
  }

  function direct(message, account) {
    const content = message?.content;
    const token = typeof content === 'string'
      && (content.includes('<@' + account + '>') || content.includes('<@!' + account + '>'));
    // Discord includes the replied-to user in mentions even without an @ tag.
    if ((message?.type === 19 || message?.type === 'REPLY') && !token) return false;
    const mentions = message?.mentions;
    if (Array.isArray(mentions)) return mentions.some(m => (typeof m === 'string' ? m : m?.id) === account);
    return token;
  }
  function address(entry) {
    if (!entry || typeof entry !== 'object') return;
    const message = entry.message ?? entry;
    // A notification's own ID is not a message ID. RecentMentionsStore
    // also returns plain messages, which do have a usable top-level ID.
    const id = entry.message_id ?? entry.messageId ?? entry.message?.id
      ?? (entry.content != null || entry.mentions ? entry.id : undefined);
    const channelId = entry.message_channel_id ?? entry.messageChannelId ?? message.channel_id
      ?? message.channelId ?? entry.channel_id ?? entry.channelId;
    if (!isDiscordUserId(id) || !isDiscordUserId(channelId)) return;
    if (entry.message && ((message.id && message.id !== id)
      || ((message.channel_id ?? message.channelId) && (message.channel_id ?? message.channelId) !== channelId))) return;
    return { id, channelId };
  }
  function same(a, b) { return a && b && a.id === b.id && a.channelId === b.channelId; }
  function inboxEntry(ref) {
    const items = store('NotificationCenterItemsStore')
      ?? V.metro.findByImportedPath?.('modules/notification_center/NotificationCenterItemsStore.tsx');
    const recent = store('RecentMentionsStore')
      ?? V.metro.findByImportedPath?.('modules/inbox/RecentMentionsStore.tsx');
    const center = items?.default ?? items, mentions = recent?.default ?? recent;
    for (const read of [() => center?.items, () => center?.getItems?.(), () => mentions?.getMentions?.()]) {
      const rows = safe(read);
      if (!rows || typeof rows !== 'object') continue;
      const entries = typeof rows.values === 'function' ? rows.values() : Object.values(rows);
      for (const item of entries) if (same(address(item), ref)) return item;
    }
  }
  function navigation() {
    return safe(() => V.metro.findByProps('getRootNavigationRef')?.getRootNavigationRef());
  }
  function inNotifications() {
    const name = safe(() => navigation()?.getCurrentRoute?.()?.name);
    return typeof name === 'string' && /^(notifications|notificationcenter|recentmentions)(screen)?$/i.test(name);
  }
  function open(entry) {
    reset();
    const ref = address(entry), account = owner();
    if (!active || !ref || !account || serverHidden(ref) || serverHidden(entry)) return;
    if (/reaction|friend|follow|invite|scheduled|quest/i.test(String(entry.notification_type ?? entry.type))) return;
    const known = entry.message ?? entry;
    const confirmed = direct(known, account);
    if (!confirmed && (Array.isArray(known.mentions) || known.type === 19 || known.type === 'REPLY')) return;
    const ticket = { ...ref, account, direct: confirmed, seen: false };
    target = ticket;
    // A cancelled transition must not leave a future exception behind.
    timer = setTimeout(() => { if (target === ticket && !ticket.seen) reset(); }, 15000);
    refresh();
    return ticket;
  }
  function matches(message, collection) {
    if (!target || message?.id !== target.id || (message.channel_id ?? message.channelId) !== target.channelId
      || owner() !== target.account || serverHidden(message)) return false;
    if (collection?.jumpTargetId && collection.jumpTargetId !== target.id) return false;
    if (!target.direct) {
      // Native ChatManager rows may contain only authorId. Verify a metadata-only
      // click against the actual message once Discord supplies the page.
      if (!direct(message, target.account)) {
        const record = safe(() => getMessage(target.channelId, target.id));
        if (!same(address(record), target) || !direct(record, target.account)) return false;
      }
      target.direct = true;
    }
    if (!target.seen) {
      target.seen = true;
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    }
    return true;
  }
  function invoke(entry, callback) {
    if (!active || pressing) return callback();
    const ticket = safe(() => open(entry));
    const cancel = () => { if (ticket && target === ticket) reset(); };
    pressing = true;
    try {
      const result = callback();
      if (result === false) cancel();
      else if (typeof result?.then === 'function') Promise.resolve(result).then(ok => { if (ok === false) cancel(); }, cancel);
      return result;
    } catch (error) { cancel(); throw error; }
    finally { pressing = false; }
  }

  // Only decorate actual inbox controls. Reading the list, receiving a ping
  // and tapping a username elsewhere must never create an exception.
  function entryKey(props) {
    if (props.notificationCenterItem) return 'notificationCenterItem';
    if (props.notifCenterItem) return 'notifCenterItem';
    if (props.notification) return 'notification';
    if (props.notificationItem) return 'notificationItem';
    const item = props.item;
    if (item?.message_channel_id || item?.messageChannelId) return 'item';
  }
  function withTap(element, entry) {
    const props = element.props;
    const account = owner();
    return React.cloneElement(element, { onPress: function (...args) {
      const call = () => props.onPress.apply(this, args);
      return account && owner() === account ? invoke(entry, call) : call();
    } });
  }
  function decorate(_args, element) {
    const props = element?.props;
    if (!props) return;
    const key = entryKey(props);
    if (!key || !address(props[key])) return;
    const entry = props[key];
    const view = names.render(element, entry, key);
    return typeof props.onPress === 'function' ? withTap(view, entry) : view;
  }
  // Some Android rows receive only an inbox item and construct the press
  // handler inside their render function. Follow only the single outer
  // control, never descend into a list of avatar, menu or reaction buttons.
  function rowControl(element, entry, depth) {
    if (!React.isValidElement(element) || depth > 4) return;
    if (typeof element.props.onPress === 'function') return withTap(element, entry);
    const child = rowControl(element.props.children, entry, depth + 1);
    if (child) return React.cloneElement(element, undefined, child);
  }
  function attachRow(module) {
    function rendered([props], element) {
      if (!props) return;
      const entry = props[entryKey(props)] ?? props.item ?? props.message;
      if (!address(entry)) return;
      const view = names.render(element, entry);
      return rowControl(view, entry, 0) ?? view;
    }
    for (const key of Object.keys(module ?? {})) {
      if (key !== 'default' && !/(notification|mention).*?(item|row)$/i.test(key)) continue;
      const component = module[key];
      if (component?.type?.render) patch(component.type, 'render', 'after', rendered);
      else if (component?.type) patch(component, 'type', 'after', rendered);
      else if (component?.render) patch(component, 'render', 'after', rendered);
      else if (!component?.prototype?.render) patch(module, key, 'after', rendered);
    }
  }
  function transition(ref, callback) {
    if (pressing) return callback();
    if (ref && inNotifications()) {
      const entry = safe(() => inboxEntry(ref));
      if (entry) return invoke(entry, callback);
    }
    if (target && (target.seen || !same(ref, target))) reset();
    return callback();
  }
  function attachRouter(module) {
    const router = module?.default?.transitionToGuild ? module.default : module;
    patch(router, 'transitionToGuild', 'instead', function (args, original) {
      const ref = address({ channelId: args[1], messageId: args[2] });
      return transition(ref, () => original.apply(this, args));
    });
    patch(router, 'transitionToChannel', 'instead', function (args, original) {
      const ref = address(typeof args[0] === 'object' ? args[0] : { channelId: args[0], messageId: args[1] });
      return transition(ref, () => original.apply(this, args));
    });
  }
  function attachActions(module) {
    const actions = module?.default?.jumpToMessage ? module.default : module;
    patch(actions, 'jumpToMessage', 'instead', function (args, original) {
      const call = () => original.apply(this, args);
      // A channel can finish a jump asynchronously after the tab has changed.
      // Only a jump originating in the inbox can start an exception here.
      if (pressing || !inNotifications()) return call();
      const ref = address(typeof args[0] === 'object' ? args[0] : { channelId: args[0], messageId: args[1] });
      const entry = ref && safe(() => inboxEntry(ref));
      return entry ? invoke(entry, call) : call();
    });
  }
  function observe(event) {
    const type = event?.type;
    if (type === 'NOTIFICATION_CENTER_ITEM_CLICKED' || type === 'NOTIFICATION_CLICK' || type === 'NOTIFICATION_PRESS') {
      if (!pressing) open(event.item ?? event.notification ?? event);
      return;
    }
    if (!target) return;
    const channel = event.channelId ?? event.channel_id;
    if (type === 'LOGOUT' || type === 'CONNECTION_OPEN' || type === 'JUMP_TO_PRESENT'
      || type === 'MESSAGE_JUMP_TO_PRESENT' || type === 'CHANNEL_DELETE' && (event.channel?.id ?? channel) === target.channelId
      || type === 'CHANNEL_SELECT' && (channel !== target.channelId ||
        (!pressing && target.seen && event.messageId !== target.id))
      || type === 'MESSAGE_JUMP' && (channel !== target.channelId
        || (event.messageId ?? event.message_id ?? event.id) !== target.id)
      || type === 'MESSAGE_DELETE' && (event.id ?? event.messageId) === target.id
      || type === 'MESSAGE_DELETE_BULK' && event.ids?.includes(target.id)) reset();
  }
  function stop() {
    active = false;
    reset();
    for (const remove of disposers.splice(0).reverse()) safe(remove);
  }
  try {
    const runtime = valenced.react.ReactJSXRuntime ?? safe(() => V.metro.findByProps('jsx', 'jsxs'));
    for (const key of ['jsx', 'jsxs', 'jsxDEV']) patch(runtime, key, 'after', decorate);
    patch(React, 'createElement', 'after', decorate);
    watch('modules/notification_center/native/NotificationCenterItem.tsx', attachRow);
    watch('modules/notification_center/native/components/NotificationCenterItem.tsx', attachRow);
    watch('modules/inbox/native/RecentMentionRow.tsx', attachRow);
    // Imported paths vary between builds. Wait for the row's own factory
    // to finish, without initialising any other modules.
    own(safe(() => valenced.discord.utils.modules.metro.subscriptions.onModuleFinishedImporting((id, path) => {
      if (!active || !/^modules\/(notification_center|inbox)\/.*(item|row)(\.native)?\.tsx$/i.test(path)) return;
      own(safe(() => valenced.modules.metro.onModuleInitialized(id, (_, module) => {
        if (active) safe(() => attachRow(module));
      })));
    })));
    watch('modules/routing/router_utils.tsx', attachRouter);
    safe(() => attachRouter(V.metro.findByProps('transitionToGuild')));
    watch('actions/MessageActionCreators.tsx', attachActions);
    safe(() => attachActions(V.metro.findByProps('fetchMessages', 'jumpToMessage')));
    watch('modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx', module => {
      const screen = module?.default ?? module;
      const changed = () => {
        const channel = screen.getState?.()?.channelId;
        if (target && visibleScreen === target.channelId && channel !== visibleScreen) reset();
        visibleScreen = channel;
      };
      own(screen.subscribe?.(changed));
      changed();
    });
    listen(store('UserStore'), () => { if (target && owner() !== target.account) reset(); });
    const selected = store('SelectedChannelStore');
    listen(selected, () => {
      const channel = selected.getCurrentlySelectedChannelId?.() ?? selected.getChannelId?.();
      if (target && !pressing && channel !== target.channelId) reset();
    });
    own(safe(() => navigation()?.addListener?.('state', () => {
      if (target?.seen && !pressing && inNotifications()) reset();
    })));
    const app = safe(() => ReactNative.AppState?.addEventListener('change', state => {
      if (state === 'background') reset();
    }));
    if (app) own(() => app.remove());
  } catch (error) { stop(); throw error; }
  return { matches, observe, reset, stop };
}
