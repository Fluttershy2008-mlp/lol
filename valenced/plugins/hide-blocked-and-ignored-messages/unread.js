/* SPDX-License-Identifier: CC0-1.0 */
function installHiddenUnreadDots(V, filter, getChannel, getMessages, hasPresent) {
  const { React } = V.metro.common;
  const jsxRuntime = valenced.react.jsxRuntime;
  const Channel = React.createContext(null);
  const windows = new Map(), listeners = new Set(), disposers = [];
  let active = true, readState, timer;

  const snowflake = id => typeof id === 'string' && /^[1-9]\d{0,19}$/.test(id) ? id : null;
  const after = (a, b) => a.length === b.length ? a > b : a.length > b.length;
  const isGuildText = channel => channel?.type === 0 || channel?.type === 5;
  const resets = new Set(['CONNECTION_OPEN', 'CONNECTION_RESUMED', 'BACKGROUND_SYNC',
    'BACKGROUND_SYNC_CHANNEL_MESSAGES', 'CACHE_LOADED', 'LOGOUT']);

  // A latest message alone cannot explain an existing dot. Keep the contiguous
  // tail we saw arrive, anchored to the native latest message before it arrived.
  function recordMessage(channelId, message, id) {
    const before = snowflake(readState.lastMessageId(channelId));
    let window = windows.get(channelId);
    if ((before && !after(id, before)) || (window && !after(id, window.last))) {
      windows.delete(channelId);
      return;
    }
    // Another create can be queued while Flux is still applying this tail.
    if (!window || (window.last !== before && window.before !== before && !window.messages.has(before))) {
      window = { before, ack: snowflake(readState.ackMessageId(channelId)),
        startedRead: readState.hasUnread?.(channelId) === false, messages: new Map() };
    }
    window.last = id;
    window.messages.set(id, message);
    if (window.messages.size > 100) {
      window.before = window.messages.keys().next().value;
      window.messages.delete(window.before);
      window.startedRead = false;
    }
    windows.delete(channelId);
    windows.set(channelId, window);
    if (windows.size > 100) windows.delete(windows.keys().next().value);
  }

  function hiddenInLiveWindow(channelId, ack, last) {
    const window = windows.get(channelId);
    if (window?.last !== last) return;
    const caughtUp = ack && window.before && !after(window.before, ack);
    if (!caughtUp && !(window.startedRead && window.ack === ack)) return;
    let found = false;
    for (const [id, message] of window.messages) {
      if (ack && !after(id, ack)) continue;
      if (!filter.shouldHide(message)) return false;
      found = true;
    }
    return found;
  }

  function hiddenInHistory(channelId, ack, last) {
    if (hasPresent(channelId) === false) return false;
    const history = getMessages(channelId);
    if (history?.ready !== true || history.hasMoreAfter !== false || !Array.isArray(history._array)) return false;
    // The loaded range has to reach both the read boundary and the native tip.
    let reachedAck = history.hasMoreBefore === false, reachedLast = false;
    for (const message of history._array) {
      const id = snowflake(message?.id);
      if (!id || after(id, last)) return false;
      if (ack && !after(id, ack)) {
        reachedAck = true;
        continue;
      }
      if (!filter.shouldHide(message)) return false;
      if (id === last) reachedLast = true;
    }
    return reachedAck && reachedLast;
  }

  function allUnreadHidden(channelId) {
    if (!active || !channelId || !readState) return false;
    try {
      const ack = snowflake(readState.ackMessageId(channelId));
      const last = snowflake(readState.lastMessageId(channelId));
      if (!last || (ack && !after(last, ack))) return false;
      return hiddenInLiveWindow(channelId, ack, last) ?? hiddenInHistory(channelId, ack, last);
    } catch { return false; }
  }

  function refresh() { for (const listener of listeners) listener(); }
  function scheduleRefresh() {
    if (listeners.size && timer === undefined) timer = setTimeout(() => {
      timer = undefined;
      refresh();
    }, 0);
  }
  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function ChannelScope({ element, channelId }) {
    return React.createElement(Channel.Provider, { value: channelId }, element);
  }
  function UnreadDot({ element }) {
    const channelId = React.useContext(Channel);
    const hidden = React.useSyncExternalStore(subscribe, () => allUnreadHidden(channelId));
    return hidden ? React.cloneElement(element, { unread: false }) : element;
  }

  function observe(event) {
    if (!readState) return;
    const { type, message } = event ?? {};
    const channelId = event?.channelId ?? event?.channel_id ?? message?.channel_id ?? message?.channelId;
    if (resets.has(type)) {
      windows.clear();
    } else if (type === 'MESSAGE_CREATE') {
      const id = snowflake(message?.id);
      if (!id || !isGuildText(getChannel(channelId))) return;
      recordMessage(channelId, message, id);
    } else if (type === 'MESSAGE_UPDATE') {
      const messages = windows.get(channelId)?.messages;
      const previous = messages?.get(message?.id);
      if (previous) messages.set(message.id, { ...previous, ...message });
    } else if (type === 'MESSAGE_DELETE') {
      windows.get(channelId)?.messages.delete(event.id ?? event.messageId);
    } else if (type === 'MESSAGE_DELETE_BULK' || type === 'CHANNEL_DELETE') {
      windows.delete(channelId ?? event.channel?.id);
    } else if (type !== 'LOAD_MESSAGES_SUCCESS' && type !== 'LOAD_MESSAGES_AROUND_SUCCESS') {
      return;
    }
    // Flux has not processed this action yet. Read its final state on the next tick.
    scheduleRefresh();
  }

  function attachReadState(module) {
    const store = module?.default ?? module;
    if (readState || typeof store?.lastMessageId !== 'function' || typeof store.ackMessageId !== 'function') return;
    readState = store;
    if (store.addChangeListener && store.removeChangeListener) {
      store.addChangeListener(scheduleRefresh);
      disposers.push(() => store.removeChangeListener(scheduleRefresh));
    }
    scheduleRefresh();
  }
  function watch(path, attach) {
    const remove = V.metro.getModuleWithImportedPath?.(path, module => {
      if (active) attach(module);
    });
    if (typeof remove === 'function') disposers.push(remove);
  }
  function watchComponent(path, wrap) {
    watch(path, module => {
      if (module?.default) disposers.push(jsxRuntime.afterJSX(module.default, element =>
        active && element ? wrap(element) : element));
    });
  }
  function scopeRow(element) {
    const props = element.props?.channel;
    const channel = props?.channel ?? props;
    return isGuildText(channel) && channel.id
      ? { ...element, type: ChannelScope, props: { element, channelId: channel.id } } : element;
  }
  function scopeDot(element) {
    return element.props?.unread ? { ...element, type: UnreadDot, props: { element } } : element;
  }
  function stop() {
    active = false;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    for (const dispose of disposers.splice(0).reverse()) { try { dispose(); } catch {} }
    windows.clear();
    refresh();
    listeners.clear();
  }
  if (jsxRuntime?.afterJSX) {
    try {
      attachReadState(V.metro.findByStoreName?.('ReadStateStore'));
      if (!readState) watch('stores/ReadStateStore.tsx', attachReadState);
      watchComponent('modules/channel_list_v2/native/items/TextChannel.tsx', scopeRow);
      watchComponent('modules/guild_sidebar/native/ChannelItem.tsx', scopeRow);
      watchComponent('modules/channel_list_v2/native/components/StaticChannelIndicator.tsx', scopeDot);
      watchComponent('modules/guild_sidebar/native/BaseChannelItem.tsx', scopeDot);
    } catch (error) { stop(); throw error; }
  }
  return { observe, refresh, stop };
}
