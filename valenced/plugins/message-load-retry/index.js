(() => {
    // SPDX-License-Identifier: MIT
    const actionsPath = 'actions/MessageActionCreators.tsx';
    const visibleChannelPath = 'modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx';
    const scrollHandlersPath = 'modules/messages/native/hooks/useScrollHandlers.tsx';
    const delays = [1500, 4500];
    const edges = {
        before: { more: 'hasMoreBefore', end: 'first', callback: 'fetchMoreBefore' },
        after: { more: 'hasMoreAfter', end: 'last', callback: 'fetchMoreAfter' },
    };

    function read(getValue) {
        try { return getValue(); } catch { return undefined; }
    }

    function pageCursor(messages, direction) {
        return read(() => messages[edges[direction].end]()?.id);
    }

    function hasPage(messages, direction, cursor) {
        return messages?.[edges[direction].more] === true
            && (cursor != null || messages.length === 0)
            && pageCursor(messages, direction) === (cursor ?? undefined);
    }

    function requestedPage(options, messages) {
        if (options.jump || options.focus) return;
        if (options.before != null) return 'before';
        if (options.after != null) return 'after';
        if (messages?.length === 0) {
            if (Object.hasOwn(options, 'before')) return 'before';
            if (Object.hasOwn(options, 'after')) return 'after';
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
        let emptyAttempt;
        let replaying;

        const accountId = () => read(() => stores.UserStore.getCurrentUser()?.id);
        const channelId = () => tracksVisibility
            ? read(() => visibleChannelStore.getState()?.channelId)
            : read(() => stores.SelectedChannelStore.getCurrentlySelectedChannelId?.())
                ?? read(() => stores.SelectedChannelStore.getChannelId?.());
        const offline = () => read(() => stores.NetworkStore.getType()) === 'none';
        const messagesFor = id => read(() => stores.MessageStore.getMessages(id));
        const isCurrent = state => state.channelId === channelId() && state.accountId === accountId();

        function clearTimer(state) {
            if (state?.timer == null) return;
            clearTimeout(state.timer);
            state.timer = undefined;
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

        function needsRetry(state, messages) {
            return state.direction
                ? hasPage(messages, state.direction, state.args[0][state.direction])
                : messages?.error === true;
        }

        function queueEmptyPage(id, account, messages) {
            if (emptyAttempt || messages?.ready !== true || messages.length !== 0 || messages.loadingMore) return;
            const direction = messages.hasMoreBefore ? 'before' : 'after';
            if (!hasPage(messages, direction, undefined) || !canReadHistory(id)) return;
            emptyAttempt = { accountId: account, channelId: id };
            recovery = {
                ...emptyAttempt, direction, failed: true, attempt: 0,
                args: [{ channelId: id, [direction]: undefined, limit }],
            };
        }

        function schedule() {
            if (!active) return;
            if (recovery && !isCurrent(recovery)) reset();
            if (emptyAttempt && !isCurrent(emptyAttempt)) emptyAttempt = undefined;
            if (!foreground || offline()) {
                clearTimer(recovery);
                return;
            }
            const id = channelId();
            const account = accountId();
            if (!actions || !id || !account || (recovery && !recovery.failed)) return;
            const messages = messagesFor(id);
            if (!recovery) queueEmptyPage(id, account, messages);
            const state = recovery;
            if (!state || messages?.loadingMore || state.timer != null || state.attempt >= delays.length) return;
            if (!needsRetry(state, messages) || !canReadHistory(id)) {
                reset();
                return;
            }
            state.timer = setTimeout(() => {
                state.timer = undefined;
                if (!active || recovery !== state || !isCurrent(state) || !foreground || offline()) return;
                const current = messagesFor(id);
                if (current?.loadingMore) return;
                if (!needsRetry(state, current) || !canReadHistory(id)) {
                    reset();
                    return;
                }

                state.attempt++;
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
                const id = params.channelId;
                if (!active || !actions || !foreground || offline() || !accountId() || id !== channelId()) {
                    return nativeLoad();
                }
                const current = messagesFor(id);
                const hasMore = current?.[edges[direction].more];
                if (typeof hasMore !== 'boolean' || !canReadHistory(id)) return nativeLoad();
                if (current.loadingMore || !hasMore) return;
                const cursor = pageCursor(current, direction);
                if (cursor == null && current.length !== 0) return nativeLoad();
                // The native callback closes over the collection from its last render.
                if (!params.messages?.loadingMore && hasPage(params.messages, direction, cursor)) return nativeLoad();
                if (recovery && !recovery.failed) return;
                return actions.fetchMessages({ channelId: id, [direction]: cursor, limit });
            };
        }

        function installScrollHandlers(module) {
            if (!active || typeof module?.default !== 'function') return;
            const unpatch = read(() => patcher.instead(module, 'default', function (args, original) {
                const params = args[0];
                if (typeof params?.fetchMoreBefore !== 'function' || typeof params.fetchMoreAfter !== 'function') {
                    return Reflect.apply(original, this, args);
                }
                return Reflect.apply(original, this, [{ ...params,
                    fetchMoreBefore: wrapPageLoader(params, 'before'),
                    fetchMoreAfter: wrapPageLoader(params, 'after'),
                }, ...args.slice(1)]);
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
            api.cleanup(patcher.instead(target, 'fetchMessages', function (args, original) {
                const options = args[0];
                const account = accountId();
                const id = options?.channelId;
                if (!active || !account || !id || id !== channelId() || options.isPreload || options.forICYMI) {
                    return Reflect.apply(original, this, args);
                }
                const messages = messagesFor(id);
                const direction = requestedPage(options, messages);
                const retry = replaying?.args[0] === options ? replaying : undefined;
                const state = retry ?? {
                    accountId: account, channelId: id, attempt: 0,
                    direction: direction && hasPage(messages, direction, options[direction]) ? direction : undefined,
                };
                reset();
                recovery = state;
                state.failed = false;
                if (messages?.length === 0 && messages.ready === true) emptyAttempt = { accountId: account, channelId: id };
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
            }));
            actions = target;
            schedule();
        }

        api.cleanup(() => {
            active = false;
            emptyAttempt = undefined;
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
