(() => {
    // SPDX-License-Identifier: MIT
    const actionsPath = 'actions/MessageActionCreators.tsx';
    const visibleChannelPath = 'modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx';
    const delays = [1500, 4500];

    function read(getValue) {
        try { return getValue(); } catch { return undefined; }
    }

    function start(api) {
        const { discord, modules, patcher, react } = api.unscoped;
        const stores = discord.flux.Stores;
        const paths = discord.utils?.modules?.finders;
        const appState = react.ReactNative.AppState;
        const permissions = read(() => discord.common.constants.Constants.Permissions);
        let foreground = appState?.currentState == null || appState.currentState === 'active';
        let active = true;
        let visibleChannelStore;
        let actions;
        let recovery;

        const accountId = () => read(() => stores.UserStore.getCurrentUser()?.id);
        const channelId = () => read(() => visibleChannelStore?.getState()?.channelId)
            ?? read(() => stores.SelectedChannelStore.getCurrentlySelectedChannelId?.())
            ?? read(() => stores.SelectedChannelStore.getChannelId?.());
        const offline = () => read(() => stores.NetworkStore.getType()) === 'none';

        function clearTimer(state) {
            if (state.timer == null) return;
            clearTimeout(state.timer);
            state.timer = undefined;
        }

        function reset() {
            if (recovery) clearTimer(recovery);
            recovery = undefined;
        }

        function refreshScope() {
            if (recovery && (recovery.channelId !== channelId() || recovery.accountId !== accountId())) reset();
        }

        function watch(store, listener) {
            if (!store?.addChangeListener || !store.removeChangeListener) return;
            store.addChangeListener(listener);
            api.cleanup(() => store.removeChangeListener(listener));
        }

        function canRetry(state) {
            const channel = read(() => stores.ChannelStore.getChannel(state.channelId));
            if (!channel) return false;
            const guildId = channel.guild_id ?? channel.guildId ?? read(() => channel.getGuildId?.());
            if (!guildId) return true;
            return read(() => stores.PermissionStore.can(permissions?.VIEW_CHANNEL ?? 1024n, channel)) !== false
                && read(() => stores.PermissionStore.can(permissions?.READ_MESSAGE_HISTORY ?? 65536n, channel)) !== false;
        }

        function schedule() {
            if (!active) return;
            refreshScope();
            const state = recovery;
            if (!state?.failed) return;
            if (!foreground || offline()) {
                clearTimer(state);
                return;
            }
            if (state.timer != null || state.attempt >= delays.length) return;
            state.timer = setTimeout(() => {
                state.timer = undefined;
                refreshScope();
                if (!active || recovery !== state || !foreground || offline()) return;
                const messages = read(() => stores.MessageStore.getMessages(state.channelId));
                if (messages?.error !== true || !canRetry(state)) {
                    reset();
                    return;
                }
                if (messages.loadingMore) return;

                state.attempt++;
                state.failed = false;
                try {
                    actions.fetchMessages(...state.args);
                } catch (error) {
                    reset();
                    api.logger?.warn?.('Could not retry message loading', error);
                }
            }, delays[state.attempt]);
        }

        function install(module) {
            const target = typeof module?.default?.fetchMessages === 'function' ? module.default : module;
            if (!active || actions || typeof target?.fetchMessages !== 'function') return;
            api.cleanup(patcher.instead(target, 'fetchMessages', function (args, original) {
                const options = args[0];
                const account = accountId();
                const id = options?.channelId;
                const eligible = active && account && id && id === channelId()
                    && !options.isPreload && !options.forICYMI;
                const result = Reflect.apply(original, this, args);
                if (!eligible || typeof result?.then !== 'function') return result;
                if (recovery?.channelId !== id || recovery.accountId !== account) reset();
                const state = recovery ?? { accountId: account, channelId: id, attempt: 0 };
                recovery = state;
                clearTimer(state);
                state.failed = false;
                // The fetch key and Nitro prefetch key belong to the original request.
                state.args = [{ ...options, fetchKey: undefined, nitroPrefetchKey: undefined }, ...args.slice(1)];
                state.request = result;
                // Mobile's native loader resolves false after recording LOAD_MESSAGES_FAILURE.
                Promise.resolve(result).then(loaded => {
                    if (!active || recovery !== state || state.request !== result) return;
                    if (loaded !== false) {
                        reset();
                        return;
                    }
                    state.failed = true;
                    schedule();
                }, () => {
                    if (recovery === state && state.request === result) reset();
                });
                return result;
            }));
            actions = target;
        }

        api.cleanup(() => {
            active = false;
            reset();
        });
        watch(read(() => stores.UserStore), refreshScope);
        watch(read(() => stores.SelectedChannelStore), refreshScope);
        const networkStore = read(() => stores.NetworkStore);
        if (networkStore) watch(networkStore, schedule);
        else if (discord.flux.getStore) api.cleanup(discord.flux.getStore('NetworkStore', store => {
            if (active) watch(store, schedule);
        }));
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
                if (typeof target.subscribe === 'function') api.cleanup(target.subscribe(refreshScope));
                refreshScope();
            }));
            api.cleanup(paths.getModuleWithImportedPath(actionsPath, install));
        }
        if (!actions && modules.finders.getModules) {
            const filter = modules.finders.filters.withProps('fetchMessages', 'fetchMessage', 'jumpToMessage');
            api.cleanup(modules.finders.getModules(filter, install, { max: 1, initialize: false }));
        }
    }

    return { default: { start } };
})()
