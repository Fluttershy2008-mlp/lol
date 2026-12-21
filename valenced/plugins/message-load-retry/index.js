(() => {
    // SPDX-License-Identifier: MIT
    const actionsPath = 'actions/MessageActionCreators.tsx';
    const visibleChannelPath = 'modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx';
    const scrollHandlersPath = 'modules/messages/native/hooks/useScrollHandlers.tsx';
    const historyKey = Symbol.for('dev.fluttershy2008.history.v1');
    const shortPage = 8;
    const delays = [1500, 4500];
    const edges = {
        before: { more: 'hasMoreBefore', end: 'first', callback: 'fetchMoreBefore' },
        after: { more: 'hasMoreAfter', end: 'last', callback: 'fetchMoreAfter' },
    };

    function read(getValue) {
        try { return getValue(); } catch { return undefined; }
    }

    const rowsOf = messages => Array.isArray(messages) ? messages : messages?._array;
    const count = messages => rowsOf(messages)?.length ?? messages?.length;
    const anchored = value => value?.jumpTargetId || value?.jump || value?.isSearch || value?.around
        || value?.focus || value?.messageId || value?.jumpToMessageId;
    const loading = messages => messages?.loadingMore || messages?.loadingMoreBefore || messages?.loadingMoreAfter
        || messages?.loading || (typeof messages?.isLoading === 'function' ? read(() => messages.isLoading()) : messages?.isLoading);

    function pageCursor(messages, direction, history) {
        if (history?.[direction]) return history[direction];
        const rows = rowsOf(messages);
        if (!Array.isArray(rows)) return read(() => messages[edges[direction].end]()?.id);
        // Some Android caches aren't in display order. Snowflakes exceed the
        // precision of JS numbers, even for two messages a millisecond apart.
        let cursor;
        for (const row of rows) {
            const id = row?.id;
            if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id)) continue;
            if (!cursor || (id.length === cursor.length ? id < cursor : id.length < cursor.length)
                === (direction === 'before')) cursor = id;
        }
        return cursor;
    }

    function hasPage(messages, direction, cursor, history) {
        return messages?.[edges[direction].more] === true
            && (cursor != null || count(messages) === 0)
            && pageCursor(messages, direction, history) === (cursor ?? undefined);
    }

    function requestedPage(options, messages) {
        if (anchored(options) || (options.before != null && options.after != null)) return;
        if (options.before != null) return 'before';
        if (options.after != null) return 'after';
        if (count(messages) === 0) {
            if (Object.prototype.hasOwnProperty.call(options, 'before')) return 'before';
            if (Object.prototype.hasOwnProperty.call(options, 'after')) return 'after';
        }
    }

    function start(api) {
        const { discord, modules, patcher, react } = api.unscoped;
        const stores = discord.flux.Stores;
        const paths = discord.utils?.modules?.finders;
        const appState = react.ReactNative.AppState;
        const constants = read(() => discord.common.constants.Constants);
        const permissions = constants?.Permissions;
        const limit = constants?.MAX_MESSAGES_PER_CHANNEL ?? 25;
        let foreground = appState?.currentState == null || appState.currentState === 'active';
        let active = true;
        let visibleChannelStore;
        let tracksVisibility = false;
        let actions;
        let recovery;
        let autoAttempt;
        let tap;
        let replaying;

        const accountId = () => read(() => stores.UserStore.getCurrentUser()?.id);
        const channelId = () => tracksVisibility
            ? read(() => visibleChannelStore.getState()?.channelId)
            : read(() => stores.SelectedChannelStore.getCurrentlySelectedChannelId?.())
                ?? read(() => stores.SelectedChannelStore.getChannelId?.());
        const offline = () => read(() => stores.NetworkStore.getType()) === 'none';
        const messagesFor = id => read(() => stores.MessageStore.getMessages(id));
        // Hide Blocked supplies the unfiltered boundaries and handles short
        // pages when installed. Resolve on each use, including after hot reload.
        const historyFor = id => read(() => stores.MessageStore[historyKey]?.(id));
        const isCurrent = state => state.channelId === channelId() && state.accountId === accountId();

        function clearTimer(state) {
            if (state?.timer == null) return;
            clearTimeout(state.timer);
            state.timer = undefined;
        }

        function cancelTap() {
            clearTimer(tap);
            tap = undefined;
        }

        function reset() {
            clearTimer(recovery);
            recovery = undefined;
        }

        function watch(store, listener) {
            if (!store?.addChangeListener || !store.removeChangeListener) return;
            store.addChangeListener(listener);
            api.cleanup(() => store.removeChangeListener(listener));
        }

        function watchStore(name) {
            const store = read(() => stores[name]);
            if (store) watch(store, schedule);
            else if (discord.flux.getStore) api.cleanup(discord.flux.getStore(name, store => {
                if (active) watch(store, schedule);
            }));
        }

        function canReadHistory(id) {
            const channel = read(() => stores.ChannelStore.getChannel(id));
            if (!channel) return false;
            const guildId = channel.guild_id ?? channel.guildId ?? read(() => channel.getGuildId?.());
            if (!guildId) return true;
            return read(() => stores.PermissionStore.can(permissions?.VIEW_CHANNEL ?? 1024n, channel)) !== false
                && read(() => stores.PermissionStore.can(permissions?.READ_MESSAGE_HISTORY ?? 65536n, channel)) !== false;
        }

        function initialPage(id, messages, history) {
            if (messages?.ready !== true || anchored(messages) || loading(messages)) return;
            // A failed page may already be in the store when we start. The
            // filter never auto-pages on error, so Retry owns that recovery.
            if (history?.hidden || (history && !messages.error)) return;
            const length = count(messages);
            if (length === 0) return messages.hasMoreBefore ? 'before' : 'after';
            if (!(length > 0 && length <= shortPage) || messages.hasMoreBefore !== true) return;
            if (messages.hasMoreAfter === false || (messages.hasMoreAfter == null
                && read(() => stores.MessageStore.hasPresent?.(id)) === true)) return 'before';
        }

        function needsRetry(state, messages) {
            const history = historyFor(state.channelId);
            if (history?.hidden) return false;
            // A late mount of Hide Blocked supersedes a pending first fill.
            if (state.initial && initialPage(state.channelId, messages, history) !== state.direction) return false;
            if (!state.direction) return messages?.error === true;
            return !anchored(messages) && hasPage(messages, state.direction, state.args[0][state.direction], history);
        }

        function queueInitialPage(id, account, messages) {
            if (autoAttempt || count(messages) > shortPage) return;
            const history = historyFor(id);
            const direction = initialPage(id, messages, history);
            if (!direction) return;
            const cursor = pageCursor(messages, direction, history);
            if (!hasPage(messages, direction, cursor, history) || !canReadHistory(id)) return;
            recovery = {
                accountId: account, channelId: id, direction, failed: true, attempt: 0, initial: true,
                args: [{ channelId: id, [direction]: cursor, limit }],
            };
        }

        function schedule() {
            if (!active) return;
            if (tap && !isCurrent(tap)) cancelTap();
            if (recovery && !isCurrent(recovery)) reset();
            if (autoAttempt && !isCurrent(autoAttempt)) autoAttempt = undefined;
            if (!foreground || offline()) {
                cancelTap();
                clearTimer(recovery);
                return;
            }
            const id = channelId();
            const account = accountId();
            if (!actions || !id || !account || (recovery && !recovery.failed)) return;
            const messages = messagesFor(id);
            if (recovery?.initial && !needsRetry(recovery, messages)) reset();
            if (!recovery) queueInitialPage(id, account, messages);
            const state = recovery;
            if (!state || loading(messages) || state.timer != null || state.attempt >= delays.length) return;
            if (!needsRetry(state, messages) || !canReadHistory(id)) {
                reset();
                return;
            }
            state.timer = setTimeout(() => {
                state.timer = undefined;
                if (!active || recovery !== state || !isCurrent(state) || !foreground || offline()) return;
                const current = messagesFor(id);
                if (loading(current)) return;
                if (!needsRetry(state, current) || !canReadHistory(id)) {
                    reset();
                    return;
                }

                if (state.initial) {
                    autoAttempt = { accountId: account, channelId: id };
                    state.initial = false;
                } else state.attempt++;
                replaying = state;
                try {
                    actions.fetchMessages(...state.args);
                } catch (error) {
                    reset();
                    api.logger?.warn?.('Could not retry message loading', error);
                } finally {
                    replaying = undefined;
                }
            }, delays[state.attempt]);
        }

        function wrapPageLoader(params, direction) {
            const load = params[edges[direction].callback];
            return function (...args) {
                const nativeLoad = () => Reflect.apply(load, this, args);
                const id = params.channelId ?? params.channel?.id ?? params.messages?.channelId;
                const account = accountId();
                if (!active || !actions || !foreground || offline() || !account || !id || id !== channelId()) {
                    return nativeLoad();
                }
                const current = messagesFor(id);
                // Let the filtered loader own the tap. Calling the next handler
                // in the chain works in either plugin start order.
                if (historyFor(id) || anchored(current) || anchored(params)) return nativeLoad();
                const hasMore = current?.[edges[direction].more];
                if (typeof hasMore !== 'boolean' || !canReadHistory(id)) return nativeLoad();
                if (loading(current) || current.ready === false || !hasMore) return;
                const cursor = pageCursor(current, direction);
                if (cursor == null && count(current) !== 0) return nativeLoad();
                if (recovery && !recovery.failed) return;
                if (!loading(params.messages) && hasPage(params.messages, direction, cursor)) {
                    cancelTap();
                    const ticket = tap = { channelId: id, accountId: account };
                    const result = nativeLoad();
                    // Some current-looking callbacks silently return. Wait for
                    // native work to start, then re-check the same boundary.
                    const fallback = () => {
                        if (ticket !== tap) return;
                        ticket.timer = setTimeout(() => {
                            if (ticket !== tap) return;
                            tap = undefined;
                            if (!active || !foreground || offline() || !isCurrent(ticket) || historyFor(id) || !canReadHistory(id)) return;
                            const latest = messagesFor(id);
                            if (loading(latest) || latest?.ready === false || anchored(latest)
                                || !hasPage(latest, direction, cursor) || (recovery && !recovery.failed)) return;
                            read(() => actions.fetchMessages({ channelId: id, [direction]: cursor, limit }));
                        }, 250);
                    };
                    if (result?.then) Promise.resolve(result).then(fallback, () => {});
                    else fallback();
                    return result;
                }
                return actions.fetchMessages({ channelId: id, [direction]: cursor, limit });
            };
        }

        function installScrollHandlers(module) {
            const key = typeof module?.useScrollHandlers === 'function' ? 'useScrollHandlers' : 'default';
            if (!active || typeof module?.[key] !== 'function') return;
            const unpatch = read(() => patcher.instead(module, key, function (args, original) {
                const params = args[0];
                const before = typeof params?.fetchMoreBefore === 'function', after = typeof params?.fetchMoreAfter === 'function';
                if (!before && !after) return Reflect.apply(original, this, args);
                const next = { ...params };
                if (before) next.fetchMoreBefore = wrapPageLoader(params, 'before');
                if (after) next.fetchMoreAfter = wrapPageLoader(params, 'after');
                return Reflect.apply(original, this, [next, ...args.slice(1)]);
            }));
            if (unpatch) api.cleanup(unpatch);
        }

        function install(module) {
            const target = typeof module?.default?.fetchMessages === 'function' ? module.default : module;
            if (!active || actions || typeof target?.fetchMessages !== 'function') return;
            if (typeof target._tryFetchMessagesCached === 'function') {
                const unpatch = read(() => patcher.instead(target, '_tryFetchMessagesCached', function (args, original) {
                    const request = args[0];
                    const options = replaying?.args[0];
                    if (replaying?.skipCachedPage && request?.channelId === options.channelId
                        && request.before === options.before && request.after === options.after
                        && request.limit === options.limit && request.jump == null && request.focus == null) return false;
                    return Reflect.apply(original, this, args);
                }));
                if (unpatch) api.cleanup(unpatch);
            }
            // Run inside cursor repair so we always retain the ID Discord used.
            api.cleanup(patcher.instead(target, 'fetchMessages', function (args, original) {
                const options = args[0];
                const account = accountId();
                const id = options?.channelId ?? options?.channel_id;
                if (!active || !account || !id || id !== channelId() || options.isPreload || options.forICYMI) {
                    return Reflect.apply(original, this, args);
                }
                cancelTap();
                const history = historyFor(id);
                if (history?.hidden || options.isSearch || options.around || (options.before != null && options.after != null)) {
                    reset();
                    return Reflect.apply(original, this, args);
                }
                const messages = messagesFor(id);
                const direction = requestedPage(options, messages);
                const retry = replaying?.args[0] === options ? replaying : undefined;
                const state = retry ?? {
                    accountId: account, channelId: id, attempt: 0,
                    direction: direction && hasPage(messages, direction, options[direction], history) ? direction : undefined,
                };
                reset();
                recovery = state;
                state.failed = false;
                if (direction || anchored(options)) autoAttempt = { accountId: account, channelId: id };
                // The fetch key and Nitro prefetch key belong to the original request.
                state.args = [{ ...options, fetchKey: undefined, nitroPrefetchKey: undefined }, ...args.slice(1)];
                let result;
                try {
                    result = Reflect.apply(original, this, args);
                } catch (error) {
                    if (recovery === state) reset();
                    throw error;
                }
                const complete = loaded => {
                    if (!active || recovery !== state) return;
                    if (loaded !== false && !state.direction) {
                        reset();
                        schedule();
                        return;
                    }
                    // Cache hits may return no promise. Check whether the page actually moved.
                    state.skipCachedPage = Boolean(state.direction && loaded !== false);
                    state.failed = true;
                    schedule();
                };
                Promise.resolve(result).then(complete, () => complete(false));
                return result;
            }, { priority: -10 }));
            actions = target;
            schedule();
        }

        api.cleanup(() => {
            active = false;
            cancelTap();
            autoAttempt = undefined;
            reset();
        });
        watchStore('UserStore');
        watchStore('SelectedChannelStore');
        watchStore('MessageStore');
        watchStore('NetworkStore');
        const subscription = appState?.addEventListener?.('change', state => {
            foreground = state === 'active';
            schedule();
        });
        if (subscription) api.cleanup(() => subscription.remove());

        if (paths?.getModuleWithImportedPath) {
            api.cleanup(paths.getModuleWithImportedPath(visibleChannelPath, module => {
                const target = module?.default ?? module;
                if (!active || typeof target?.getState !== 'function') return;
                visibleChannelStore = target;
                const visibilityChanged = () => {
                    if (target.getState()?.channelId) tracksVisibility = true;
                    schedule();
                };
                if (typeof target.subscribe === 'function') api.cleanup(target.subscribe(visibilityChanged));
                visibilityChanged();
            }));
            api.cleanup(paths.getModuleWithImportedPath(actionsPath, install));
            api.cleanup(paths.getModuleWithImportedPath(scrollHandlersPath, installScrollHandlers));
        }
        if (!actions && modules.finders.getModules) {
            const filter = modules.finders.filters.withProps('fetchMessages', 'fetchMessage', 'jumpToMessage');
            api.cleanup(modules.finders.getModules(filter, install, { max: 1, initialize: false }));
        }
    }

    return { default: { start } };
})()
