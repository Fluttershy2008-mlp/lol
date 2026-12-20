/* SPDX-License-Identifier: CC0-1.0 */
// ChannelMessages can compute its history flags from first()/last(). Calling
// such getters on a filtered copy can invent another page at the live edge.
function preserveHistoryFlags(descriptors, source) {
  // Keep the two getters independent on Hermes builds with function-scoped loop bindings.
  ['hasMoreBefore', 'hasMoreAfter'].forEach(key => {
    if (key in source && !Object.prototype.hasOwnProperty.call(descriptors[key] ?? {}, 'value')) {
      descriptors[key] = { get: () => source[key], enumerable: descriptors[key]?.enumerable ?? false,
        configurable: true };
    }
  });
}

function createMobilePagination(V, messageStore, project, isChannelHidden, getChannel) {
  const read = fn => { try { return fn(); } catch {} };
  const store = name => read(() => V.metro.findByStoreName(name));
  const selected = store('SelectedChannelStore') ?? read(() => V.metro.findByProps('getChannelId', 'getVoiceChannelId'));
  const account = () => read(() => store('UserStore').getCurrentUser()?.id);
  const constants = read(() => valenced.discord.common.constants.Constants);
  const limit = constants?.MAX_MESSAGES_PER_CHANNEL ?? 50;
  const more = { before: 'hasMoreBefore', after: 'hasMoreAfter' };
  const cleanups = [];
  const atTip = new WeakMap();
  let stopped = false, depth = 0, actions, visible, tracked, timer, issuing, waiting;

  function runNative(fn) {
    depth++;
    try { return fn(); } finally { depth--; }
  }
  function runDisplay(fn) {
    const saved = depth;
    depth = 0;
    try { return fn(); } finally { depth = saved; }
  }
  function channel() {
    if (visible) return read(() => visible.getState().channelId);
    return read(() => selected.getCurrentlySelectedChannelId?.()) ?? read(() => selected.getChannelId());
  }
  function reset() {
    if (timer !== undefined) clearTimeout(timer);
    timer = tracked = waiting = undefined;
  }
  function current(id) {
    return !stopped && id && id === channel() && !isChannelHidden(id);
  }
  function canLoad(id) {
    const state = V.metro.common.ReactNative?.AppState?.currentState;
    if ((state && state !== 'active') || store('NetworkStore')?.getType?.() === 'none') return false;
    const ch = getChannel(id);
    if (!ch || !account()) return false;
    if (!(ch.guild_id ?? ch.guildId ?? ch.getGuildId?.())) return true;
    const permissions = store('PermissionStore');
    return permissions?.can?.(constants?.Permissions?.VIEW_CHANNEL ?? 1024n, ch) !== false
      && permissions?.can?.(constants?.Permissions?.READ_MESSAGE_HISTORY ?? 65536n, ch) !== false;
  }
  function loading(list) {
    return list.ready === false || list.loadingMore || list.loadingMoreBefore || list.loadingMoreAfter
      || list.loading || list.isLoading;
  }

  // Compare snowflakes as decimal strings. The cache is not always in display order.
  const earlier = (a, b) => a.length === b.length ? a < b : a.length < b.length;
  function bounds(list) {
    const rows = Array.isArray(list) ? list : list?._array;
    if (!Array.isArray(rows)) return;
    let before, after;
    for (const row of rows) {
      const id = row?.id;
      if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id)) continue;
      if (!before || earlier(id, before)) before = id;
      if (!after || earlier(after, id)) after = id;
    }
    return { before, after, empty: rows.length === 0 };
  }
  function historyView(id, list, view) {
    if (!list || list === view || Array.isArray(view) || list.hasMoreAfter !== true
      || list.ready !== true || loading(list) || list.error || list.jumpTargetId || list.jump || list.isSearch) return view;
    // Some builds cache a "more after" bit. Correct only a filtered tip
    // independently confirmed by both stores. Never change the source page.
    const ch = getChannel(id);
    const tip = ch?.lastMessageId ?? ch?.last_message_id;
    if (!tip || runNative(() => store('ReadStateStore')?.lastMessageId?.(id)) !== tip
      || bounds(list)?.after !== tip || bounds(view)?.after === tip) return view;
    if (!atTip.has(view)) {
      const descriptors = Object.getOwnPropertyDescriptors(view);
      descriptors.hasMoreAfter = { value: false, configurable: true, enumerable: true, writable: true };
      atTip.set(view, Object.create(Object.getPrototypeOf(view), descriptors));
    }
    return atTip.get(view);
  }
  function inspect(id, list = runNative(() => messageStore.getMessages(id)), view = historyView(id, list, project(list))) {
    const raw = bounds(list), shown = view === list ? raw : bounds(view);
    if (raw?.after && shown && (shown.after || shown.empty)) return { list: view, raw, shown };
  }
  function nextPage(state, info) {
    if (!info || state.pending || state.failed || state.pages >= 5) return;
    const { list, raw, shown } = info;
    if (loading(list) || list.error || list.jumpTargetId || list.jump || list.isSearch) return;
    // A hidden newest row can strand the bottom loader even when older rows
    // are still visible. Only start older history automatically on a blank chat.
    const direction = shown.empty && list.hasMoreAfter === false ? 'before'
      : state.direction ?? (list.hasMoreAfter === true ? 'after' : undefined);
    if (!direction || list[more[direction]] !== true || raw[direction] === shown[direction]) return;
    if (state.direction && state.display !== shown[direction]) return;
    const cursor = raw[direction];
    if (state.seen.has(direction + cursor) && state.cached !== cursor) return;
    return { direction, cursor };
  }
  function present(id, list, projected) {
    if (list === projected) return projected;
    const view = read(() => historyView(id, list, projected)) ?? projected;
    read(() => consider(id, list, view));
    return view;
  }
  function consider(id, list, view) {
    if (depth || !current(id)) return;
    if (!actions) { waiting = id; return; }
    const owner = account();
    if (tracked && (tracked.id !== id || tracked.owner !== owner)) reset();
    if (timer !== undefined || tracked?.pending) return;
    const state = tracked ??= { id, owner, pages: 0, seen: new Set() };
    const page = nextPage(state, inspect(id, list, view));
    if (!page || !canLoad(id)) return;
    // Never fetch inside a render or Flux dispatch. Recheck the live cache,
    // selected chat and account before following the hidden edge.
    timer = setTimeout(() => {
      timer = undefined;
      if (tracked !== state || !current(id) || owner !== account() || !read(() => canLoad(id))) return;
      const latest = read(() => nextPage(state, inspect(id)));
      if (!latest) return;
      state.pages++;
      issuing = { channelId: id, [latest.direction]: latest.cursor, limit };
      try { actions.fetchMessages(issuing); }
      catch { state.failed = true; }
      finally { issuing = undefined; }
    }, state.cached ? 1000 : 250);
  }
  function finish(state, request, failed) {
    if (tracked !== state || state.pending !== request) return;
    if (!current(state.id) || state.owner !== account()) { reset(); return; }
    state.pending = undefined;
    if (failed) state.failed = true;
    if (!state.failed) read(() => consider(state.id));
  }
  function boundary(options, info) {
    if (!info || options.jump || options.focus || options.around || options.messageId || options.jumpToMessageId
      || options.isSearch) return;
    const keys = ['before', 'after'].filter(key => options[key] != null);
    if (!keys.length && info.shown.empty) {
      for (const key of ['before', 'after']) {
        if (Object.prototype.hasOwnProperty.call(options, key) && info.list[more[key]] === true) keys.push(key);
      }
    }
    if (keys.length !== 1) return;
    const key = keys[0], cursor = options[key];
    if (cursor === info.raw[key] || cursor === info.shown[key] || (cursor == null && info.shown.empty)) return key;
  }
  function fetchPage(args, original) {
    const options = args[0], id = options?.channelId ?? options?.channel_id;
    const call = () => runNative(() => original.apply(this, args));
    if (!current(id) || depth || options.isPreload || options.forICYMI) return call();
    const info = read(() => inspect(id));
    const direction = boundary(options, info);
    if (!issuing || issuing.channelId !== id || issuing[direction] !== options[direction]) reset();
    if (!direction) {
      // An explicit anchor or jump belongs to Discord.
      if (options?.before || options?.after || options?.jump || options?.around || options?.focus
        || options?.messageId || options?.jumpToMessageId || options?.isSearch) tracked = { id, owner: account(), failed: true };
      return call();
    }
    const state = tracked ??= { id, owner: account(), pages: 0, seen: new Set() };
    const cursor = info.raw[direction];
    const request = { direction, cursor, skipCache: state.cached === cursor && state.direction === direction };
    state.pending = request;
    state.direction = direction;
    state.display = info.shown[direction];
    state.cached = undefined;
    state.seen.add(direction + cursor);
    if (options[direction] !== cursor) args = [{ ...options, [direction]: cursor }, ...args.slice(1)];
    let result;
    try { result = call(); }
    catch (error) { finish(state, request, true); throw error; }
    Promise.resolve(result).then(value => finish(state, request, value === false), () => finish(state, request, true));
    return result;
  }
  function checkCache(args, original) {
    const state = tracked, request = state?.pending, options = args[0];
    if (!request || (options?.channelId ?? options?.channel_id) !== state.id
      || options[request.direction] !== request.cursor || options.jump || options.focus) return original.apply(this, args);
    // A cache hit that leaves exactly the same filtered boundary gets one
    // delayed attempt through Discord's normal network path.
    if (request.skipCache) return false;
    const hit = original.apply(this, args);
    if (hit === true && state.display !== request.cursor) state.cached = request.cursor;
    return hit;
  }
  function observe(event) {
    if (['CHANNEL_SELECT', 'CONNECTION_OPEN', 'LOGOUT', 'LOAD_MESSAGES_AROUND_SUCCESS'].includes(event?.type)) {
      reset(); return;
    }
    const id = event?.channelId ?? event?.channel_id;
    if (!tracked || id !== tracked.id) return;
    if (event.type === 'LOAD_MESSAGES_FAILURE') tracked.failed = true;
    if (event.type === 'LOAD_MESSAGES_SUCCESS') consider(id);
  }

  function wrapLoader(params, key, direction) {
    const load = params[key], id = params.channelId;
    return function (...args) {
      const native = () => load.apply(this, args);
      if (!actions || !current(id) || !read(() => canLoad(id))) return native();
      const info = read(() => inspect(id));
      if (!info || typeof info.list[more[direction]] !== 'boolean') return native();
      if (info.raw[direction] === info.shown[direction] || info.list.jumpTargetId || info.list.isSearch) return native();
      if (loading(info.list) || !info.list[more[direction]]) return;
      const snapshot = params.messages, cursor = info.raw[direction];
      if (snapshot && !loading(snapshot) && snapshot[more[direction]] && bounds(snapshot)?.[direction] === cursor) return native();
      // Native callbacks capture a render's loading flag and cursor. A stale
      // one may return without ever reaching fetchMessages.
      if (tracked?.id === id && tracked.pending?.direction === direction) return;
      return actions.fetchMessages({ channelId: id, [direction]: cursor, limit });
    };
  }
  function attachScroll(module) {
    if (typeof module?.default !== 'function') return;
    own(V.patcher.instead('default', module, function (args, original) {
      const params = args[0];
      if (typeof params?.fetchMoreBefore !== 'function' || typeof params.fetchMoreAfter !== 'function')
        return original.apply(this, args);
      return original.apply(this, [{ ...params,
        fetchMoreBefore: wrapLoader(params, 'fetchMoreBefore', 'before'),
        fetchMoreAfter: wrapLoader(params, 'fetchMoreAfter', 'after'),
      }, ...args.slice(1)]);
    }));
  }
  function own(remove) { if (typeof remove === 'function') cleanups.push(remove); }
  function watch(path, callback) {
    own(read(() => V.metro.getModuleWithImportedPath?.(path, module => { if (!stopped) read(() => callback(module)); })));
  }
  function attachActions(module) {
    const target = typeof module?.default?.fetchMessages === 'function' ? module.default : module;
    if (!target || typeof target.fetchMessages !== 'function' || actions === target) return;
    own(V.patcher.instead('fetchMessages', target, fetchPage));
    actions = target;
    if (typeof target._tryFetchMessagesCached === 'function')
      own(V.patcher.instead('_tryFetchMessagesCached', target, checkCache));
    if (waiting) {
      const id = waiting;
      waiting = undefined;
      consider(id);
    }
  }
  function start() {
    watch('modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx', module => {
      const screen = module?.default ?? module;
      const update = () => {
        if (screen.getState?.()?.channelId) visible = screen;
        if (tracked && channel() !== tracked.id) reset();
      };
      own(screen.subscribe?.(update));
      update();
    });
    watch('actions/MessageActionCreators.tsx', attachActions);
    if (!actions) read(() => attachActions(V.metro.findByProps('fetchMessages', 'sendMessage') ?? V.metro.findByProps('fetchMessages')));
    watch('modules/messages/native/hooks/useScrollHandlers.tsx', attachScroll);
  }
  return { start, present, observe, runDisplay, isNative: () => depth > 0, reset, stop() {
    stopped = true;
    reset();
    for (const remove of cleanups.splice(0).reverse()) read(remove);
  } };
}
