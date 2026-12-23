/* SPDX-License-Identifier: CC0-1.0 */
// Discord 358.15 keeps message totals and per-emoji users in separate stores.
// Keep the user's view local. Never remove a reaction or edit a Flux payload.
function installHiddenReactions(V, isFilteredUser, getMessage, refreshMessages) {
  const storage = V.plugin.storage;
  const store = name => { try { return V.metro.findByStoreName?.(name); } catch {} };
  const selected = store('SelectedChannelStore'), users = store('UserStore');
  const relationships = store('RelationshipStore');
  const foreground = () => {
    const state = V.metro.common.ReactNative?.AppState?.currentState;
    return !state || state === 'active';
  };
  const enabled = () => active && storage.hideReactions !== false
    && (storage.blocked !== false || storage.ignored !== false);
  const disposers = [], attached = new WeakSet(), records = new Map(), queue = new Map();
  const pending = new Map();
  let active = true, source, timer, nextRead = 0, views = new WeakMap();
  let account, needsLists;
  function hasTargets() {
    if (needsLists !== undefined) return needsLists;
    try {
      const blocked = storage.blocked === false ? [] : relationships?.getBlockedIDs?.();
      const ignored = storage.ignored === false ? [] : relationships?.getIgnoredIDs?.();
      if (Array.isArray(blocked) && Array.isArray(ignored)) {
        needsLists = blocked.some(isFilteredUser) || ignored.some(isFilteredUser);
        return needsLists;
      }
    } catch {}
    return true;
  }
  const userId = user => typeof user === 'string' ? user : user?.userId ?? user?.user_id ?? user?.user?.id ?? user?.id;
  const emojiKey = emoji => emoji?.id ? 'id:' + emoji.id : emoji?.name ? 'name:' + emoji.name.replace(/\uFE0F/g, '') : '';
  const keyOf = (id, emoji, type) => {
    const key = emojiKey(emoji);
    return id && key && (type === 0 || type === 1) ? id + '/' + type + '/' + key : undefined;
  };
  function record(key) {
    let value = records.get(key);
    if (!value) {
      value = { ids: new Set(), requested: false };
      records.set(key, value);
      if (records.size > 1500) records.delete(records.keys().next().value);
    }
    return value;
  }
  function remember(key, value) {
    const id = userId(value);
    if (!key || typeof id !== 'string' || !id) return false;
    const { ids } = record(key);
    if (ids.has(id)) return false;
    ids.add(id);
    return isFilteredUser(id);
  }
  function fromUsers(key, list) {
    let changed = false;
    if (!key || !list || typeof list.forEach !== 'function') return false;
    list.forEach((value, id) => {
      if (remember(key, userId(value) ?? id)) changed = true;
    });
    return changed;
  }
  function redraw() {
    if (active) refreshMessages(true); // Don't reset history pagination.
  }
  function cancelReads() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    queue.clear();
    pending.clear();
  }
  function reset() {
    cancelReads();
    records.clear();
    needsLists = undefined;
    views = new WeakMap();
  }
  function observe(event) {
    if (!active || !event) return;
    const { type } = event;
    if (type === 'LOGOUT' || type === 'CONNECTION_OPEN') return reset();
    if (type === 'CHANNEL_SELECT') { queue.clear(); return; }
    if (!type?.startsWith('MESSAGE_REACTION_') && type !== 'MESSAGE_DELETE') return;
    const id = event.messageId ?? event.message_id ?? event.id;
    if (!id) return;
    if (type === 'MESSAGE_REACTION_REMOVE_ALL' || type === 'MESSAGE_DELETE') {
      for (const key of records.keys()) if (key.startsWith(id + '/')) records.delete(key);
      for (const items of [pending, queue]) for (const key of items.keys()) if (key.startsWith(id + '/')) items.delete(key);
      return;
    }
    if (type === 'MESSAGE_REACTION_REMOVE_EMOJI') {
      for (const kind of [0, 1]) {
        const key = keyOf(id, event.emoji, kind);
        records.delete(key); pending.delete(key); queue.delete(key);
      }
      return;
    }
    if (type === 'MESSAGE_REACTION_ADD_MANY') {
      for (const item of event.reactions ?? []) observe({ ...item, type: 'MESSAGE_REACTION_ADD', messageId: id });
      return;
    }
    const kind = event.reactionType ?? event.reaction_type ?? (event.burst ? 1 : 0);
    const key = keyOf(id, event.emoji, kind);
    if (!key) return; // Poll votes and sound reactions are unrelated.
    const reactor = event.userId ?? event.user_id ?? event.user?.id;
    if (type === 'MESSAGE_REACTION_ADD_USERS') {
      pending.delete(key);
      if (fromUsers(key, event.users) && enabled()) redraw();
    } else if (type === 'MESSAGE_REACTION_ADD') {
      if (remember(key, reactor) && enabled()) redraw();
    } else if (type === 'MESSAGE_REACTION_REMOVE') {
      if (records.get(key)?.ids.delete(reactor) && enabled() && isFilteredUser(reactor)) redraw();
    }
  }

  // getReactions returns a Map which Discord fills asynchronously. Observe
  // only pending pages, including builds that use a private Flux dispatcher.
  function onUsersChanged() {
    let changed = false;
    for (const [key, list] of pending) {
      if (fromUsers(key, list)) changed = true;
      if (list.size || list.length) pending.delete(key);
    }
    if (changed && enabled()) redraw();
  }
  function attach(module) {
    if (!active) return;
    try {
      const target = module?.default ?? module?.MessageReactionsStore ?? module;
      if (typeof target?.getReactions !== 'function' || attached.has(target)) return;
      const off = V.patcher.after('getReactions', target, (args, list) => {
        try {
          const key = keyOf(args[1], args[2], args[4] ?? 0);
          if (!key || !list || !enabled()) return;
          if (fromUsers(key, list)) redraw();
          if (Array.isArray(list)) {
            const result = list.filter(user => !isFilteredUser(userId(user)));
            return result.length === list.length ? list : result;
          }
          if (typeof list.entries !== 'function' || typeof list.get !== 'function') return;
          let result;
          for (const [id, user] of list.entries()) {
            if (!isFilteredUser(userId(user) ?? id)) continue;
            if (!result) result = new Map(list);
            result.delete(id);
          }
          return result;
        } catch { return list; }
      });
      disposers.push(off);
      attached.add(target);
      source = target;
      if (target.addChangeListener && target.removeChangeListener) {
        target.addChangeListener(onUsersChanged);
        disposers.push(() => target.removeChangeListener(onUsersChanged));
      }
    } catch {} // The live event path still works if this module is unavailable.
  }

  // Older messages arrive with totals alone. Use the same first page as the
  // reactor sheet, spaced out and only for rows in the currently open chat.
  function schedule() {
    if (timer !== undefined || !queue.size) return;
    timer = setTimeout(pump, Math.max(180, nextRead - Date.now()));
  }
  function pump() {
    timer = undefined;
    if (!enabled() || !source || !foreground() || !hasTargets()) return cancelReads();
    try {
      const current = selected?.getChannelId?.(), me = users?.getCurrentUser?.()?.id;
      while (queue.size) {
        const [key, task] = queue.entries().next().value;
        queue.delete(key);
        if (!me || me !== task.account || task.channel !== current) continue;
        const data = record(key);
        if (data.requested || data.ids.size >= task.count) continue;
        const original = getMessage(task.channel, task.id);
        if (!original?.reactions?.some(r => emojiKey(r.emoji) === emojiKey(task.emoji))) continue;
        data.requested = true;
        nextRead = Date.now() + 1200;
        const list = source.getReactions(task.channel, task.id, task.emoji, 100, task.type);
        if (typeof list?.catch === 'function') list.catch(() => {});
        if (list && typeof list.forEach === 'function' && !list.size && !list.length) {
          pending.set(key, list);
          if (pending.size > 16) pending.delete(pending.keys().next().value);
        }
        break;
      }
    } catch {} finally { schedule(); }
  }
  function requestUnknown(message) {
    const channel = message.channelId ?? message.channel_id, id = message.id;
    if (!source || !id || !channel || selected?.getChannelId?.() !== channel) return;
    const account = users?.getCurrentUser?.()?.id;
    if (!account || !foreground() || !hasTargets()) return;
    for (const reaction of message.reactions) {
      if (reaction?.me_vote != null || reaction?.count_details?.vote > 0) continue;
      const { emoji } = reaction;
      for (const type of [0, 1]) {
        const count = type ? reaction.burst_count : reaction.count;
        const mine = type ? reaction.me_burst : reaction.me;
        const key = keyOf(id, emoji, type);
        if (!key || !Number.isInteger(count) || count <= (mine ? 1 : 0)) continue;
        const data = records.get(key);
        if (data?.requested || data?.ids.size >= count || queue.has(key)) continue;
        queue.set(key, { account, channel, id, emoji, type, count });
        if (queue.size > 40) queue.delete(queue.keys().next().value);
      }
    }
    schedule();
  }

  function projectReaction(id, reaction) {
    if (!reaction?.emoji || reaction.me_vote != null || reaction.count_details?.vote > 0) return reaction;
    const normalKey = keyOf(id, reaction.emoji, 0), burstKey = keyOf(id, reaction.emoji, 1);
    fromUsers(normalKey, reaction.users);
    fromUsers(burstKey, reaction.burst_users);
    const hidden = key => {
      let n = 0;
      for (const uid of records.get(key)?.ids ?? []) if (isFilteredUser(uid)) n++;
      return n;
    };
    const normal = hidden(normalKey), burst = hidden(burstKey);
    if (!normal && !burst) return reaction;
    const details = reaction.count_details;
    // Mobile models store normal and burst totals separately. API-shaped
    // rows without burst_count may have a combined count instead.
    const combined = reaction.burst_count == null && Number.isInteger(details?.normal) && Number.isInteger(details?.burst);
    const n = combined ? details.normal : reaction.count, b = reaction.burst_count ?? details?.burst ?? 0;
    if (!Number.isInteger(n) || !Number.isInteger(b)) return reaction;
    const count = Math.max(reaction.me ? 1 : 0, n - normal);
    const supers = Math.max(reaction.me_burst ? 1 : 0, b - burst);
    if (count === n && supers === b) return reaction;
    if (!count && !supers) return null;
    const next = { ...reaction, count: combined ? count + supers : count };
    if (reaction.burst_count != null) next.burst_count = supers;
    if (details) next.count_details = { ...details, normal: count, burst: supers };
    if (Array.isArray(reaction.users)) next.users = reaction.users.filter(u => !isFilteredUser(userId(u)));
    if (Array.isArray(reaction.burst_users)) next.burst_users = reaction.burst_users.filter(u => !isFilteredUser(userId(u)));
    return next;
  }
  function project(message) {
    try {
      if (!enabled() || !message?.id || !Array.isArray(message.reactions) || !message.reactions.length) return message;
      const visible = [];
      let changed = false;
      for (const reaction of message.reactions) {
        const next = projectReaction(message.id, reaction);
        if (next !== reaction) changed = true;
        if (next !== null) visible.push(next);
      }
      if (!changed) return message;
      const last = views.get(message);
      const props = Object.getOwnPropertyDescriptors(message);
      const keys = Reflect.ownKeys(props);
      if (last && last.original === message.reactions && last.visible.length === visible.length &&
        keys.length === last.keys.length && keys.every(key => {
          const a = props[key], b = last.props[key];
          return b && a.value === b.value && a.get === b.get && a.set === b.set;
        }) &&
        visible.every((item, i) => item.emoji === last.visible[i].emoji && item.count === last.visible[i].count
          && item.burst_count === last.visible[i].burst_count && item.me === last.visible[i].me
          && item.me_burst === last.visible[i].me_burst)) return last.view;
      const sourceProps = { ...props };
      props.reactions = { value: visible, writable: true, configurable: true, enumerable: true };
      const view = Object.create(Object.getPrototypeOf(message), props);
      views.set(message, { original: message.reactions, visible, view, keys, props: sourceProps });
      return view;
    } catch { return message; }
  }
  function nativeRow(row, manager) {
    if (row?.type !== 1 || !Array.isArray(row.message?.reactions)) return row;
    const { id, channelId, reactions } = row.message;
    const raw = getMessage(channelId, id) ?? row.message;
    // Always derive from the untouched record. Native rows may already carry
    // projected totals, and their emoji image/accessibility data must survive.
    let next = reactions;
    if (enabled() && Array.isArray(raw?.reactions) && raw.reactions.length) {
      requestUnknown(raw);
      const view = project(raw);
      if (view !== raw) {
        next = reactions.flatMap(r => {
          const matches = x => emojiKey(x.emoji) === emojiKey(r.emoji);
          if (!raw.reactions.some(matches)) return [r];
          const shown = view.reactions.find(matches);
          if (!shown) return [];
          if (shown.count === r.count && shown.burst_count === r.burst_count) return [r];
          const copy = { ...r, count: shown.count };
          if (shown.burst_count != null) copy.burst_count = shown.burst_count;
          if (shown.count_details) copy.count_details = shown.count_details;
          return [copy];
        });
        if (next.length === reactions.length && next.every((item, i) => item === reactions[i])) next = reactions;
      }
    }
    const previous = manager?.getPreviousRows?.()?.[manager.rows?.length]?.message;
    const old = previous?.id === id && previous.reactions;
    const rebind = row.changeType === 0 && Array.isArray(old) && (old.length !== next.length ||
      next.some((r, i) => r.count !== old[i]?.count || r.burst_count !== old[i]?.burst_count
        || emojiKey(r.emoji) !== emojiKey(old[i]?.emoji)));
    if (!rebind && next === reactions) return row;
    return { ...row, changeType: row.changeType === 0 ? 2 : row.changeType, message: { ...row.message, reactions: next } };
  }
  function refresh() {
    views = new WeakMap();
    needsLists = undefined;
    if (!enabled() || !hasTargets()) cancelReads();
    try { source?.emitChange?.(); } catch {}
  }
  function stop() {
    active = false;
    reset();
    for (const dispose of disposers.splice(0).reverse()) try { dispose?.(); } catch {}
    try { source?.emitChange?.(); } catch {}
    source = undefined;
  }
  try {
    account = users?.getCurrentUser?.()?.id;
    if (users?.addChangeListener && users?.removeChangeListener) {
      const switched = () => {
        const current = users.getCurrentUser?.()?.id;
        if (account === current) return;
        account = current;
        reset();
      };
      users.addChangeListener(switched);
      disposers.push(() => users.removeChangeListener(switched));
    }
  } catch {}
  attach(store('MessageReactionsStore'));
  try {
    const cancel = V.metro.getModuleWithImportedPath?.('stores/MessageReactionsStore.tsx', attach);
    if (cancel) disposers.push(cancel);
  } catch {}
  return { project, nativeRow, observe, refresh, stop };
}
