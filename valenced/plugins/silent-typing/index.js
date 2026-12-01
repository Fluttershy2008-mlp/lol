(() => {
    // SPDX-License-Identifier: GPL-3.0-or-later
    'use strict';

    const id = 'dev.fluttershy2008.silent-typing';
    const rightActions = 'modules/chat_input/native/action_buttons/ChatInputRightActions.tsx';
    const defaults = { enabled: true, showButton: true, channelIds: [] };
    const validId = value => typeof value === 'string' && /^\d{15,22}$/.test(value);
    const listeners = new Set();
    let current;
    let writes = Promise.resolve();

    function subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    function publish() {
        for (const listener of listeners) listener();
    }

    function save(session, update) {
        if (current !== session) return;
        const settings = { ...session.settings, ...update };
        session.settings = settings;
        if (update.channelIds) session.exceptions = new Set(update.channelIds);
        publish();
        const saved = writes.then(() => session.api.jsonStorage.set(settings, true));
        writes = saved
            .catch(error => session.api.logger?.warn?.('Could not save Silent Typing settings', error));
        return saved;
    }

    function insertButton(React, node, button) {
        if (!React.isValidElement(node)) return node;
        const children = node.props.children;
        if (Array.isArray(children)) {
            if (children.some(child => child?.key === id)) return node;
            return React.cloneElement(node, { children: [button, ...children] });
        }
        const nested = insertButton(React, children, button);
        return nested === children ? node : React.cloneElement(node, { children: nested });
    }

    function attachComposer(api, session, own) {
        const U = api.unscoped;
        const { React, ReactNative: RN } = U.react;
        const h = React.createElement;
        const snapshot = () => current === session ? session.settings : null;
        const iconAsset = U.assets.getAssetIdByName('KeyboardIcon');

        function KeyboardIcon({ style } = {}) {
            const settings = React.useSyncExternalStore(subscribe, snapshot);
            return h(RN.View, { accessible: false, style: { width: 24, height: 24 } },
                h(RN.Image, { source: iconAsset, style: [{ width: 24, height: 24, tintColor: '#A9ADB8' }, style] }),
                settings?.enabled ? h(RN.View, { style: { position: 'absolute', right: 0, top: 0,
                    width: 7, height: 7, borderRadius: 4, backgroundColor: '#5865F2' } }) : null);
        }

        function SilentTypingButton() {
            const settings = React.useSyncExternalStore(subscribe, snapshot);
            if (!settings?.showButton) return null;
            return h(RN.Pressable, {
                accessibilityLabel: 'Silent Typing', accessibilityRole: 'switch',
                accessibilityState: { checked: settings.enabled },
                chatButtonsId: id, chatButtonsLabel: 'Silent Typing', IconComponent: KeyboardIcon,
                onPress: () => { save(session, { enabled: !session.settings.enabled }); },
                style: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
            }, h(KeyboardIcon));
        }

        const button = h(SilentTypingButton, { key: id });
        const finders = U.discord.utils?.modules?.finders;
        if (!finders?.getModuleWithImportedPath) return;
        own(finders.getModuleWithImportedPath(rightActions, module => {
            if (current !== session) return;
            let holder = module, key = 'default';
            while (holder?.[key]?.$$typeof === Symbol.for('react.memo')) {
                holder = holder[key];
                key = 'type';
            }
            if (holder?.[key]?.$$typeof === Symbol.for('react.forward_ref')) {
                holder = holder[key];
                key = 'render';
            }
            if (typeof holder?.[key] === 'function') {
                own(U.patcher.after(holder, key, tree => current === session
                    ? insertButton(React, tree, button) : tree));
            }
        }));
    }

    function SettingsForm({ session }) {
        const { React, ReactNative: RN } = session.api.unscoped.react;
        const { Design } = session.api.unscoped.discord.design;
        const h = React.createElement;
        const [input, setInput] = React.useState(() => session.settings.channelIds.join(', '));
        const [error, setError] = React.useState('');
        const [notice, setNotice] = React.useState('');
        const settings = React.useSyncExternalStore(subscribe, () => session.settings);
        async function saveExceptions() {
            const ids = input.split(/[\s,]+/).filter(Boolean);
            if (!ids.every(validId)) {
                setError('Enter Discord channel IDs separated by commas.');
                return;
            }
            const channelIds = [...new Set(ids)];
            setInput(channelIds.join(', '));
            try {
                await save(session, { channelIds });
                if (current === session) setNotice('Exceptions saved');
            } catch {
                if (current === session) setError('Could not save exceptions. Try again.');
            }
        }
        return h(RN.ScrollView, { keyboardShouldPersistTaps: 'handled', contentContainerStyle: { padding: 16 } },
            h(Design.Stack, { spacing: 16 },
                h(Design.TableRowGroup, null,
                    h(Design.TableSwitchRow, { label: 'Silent Typing', value: settings.enabled,
                        subLabel: 'Hide your typing indicator from others.',
                        onValueChange: enabled => save(session, { enabled }) }),
                    h(Design.TableSwitchRow, { label: 'Show composer toggle', value: settings.showButton,
                        onValueChange: showButton => save(session, { showButton }) })),
                h(Design.TextInput, { label: 'Always show typing in', value: input,
                    placeholder: 'Comma-separated channel IDs', autoCorrect: false, autoCapitalize: 'none',
                    status: error ? 'error' : 'default', errorMessage: error || undefined,
                    onChange: value => { setInput(value); setError(''); setNotice(''); } }),
                h(Design.Button, { text: 'Save exceptions', onPress: saveExceptions }),
                notice ? h(Design.Text, { variant: 'text-sm/medium', accessibilityLiveRegion: 'polite' }, notice) : null));
    }

    function SettingsComponent({ api }) {
        const { React } = api.unscoped.react;
        const session = React.useSyncExternalStore(subscribe, () => current);
        return session ? React.createElement(SettingsForm, { session }) : null;
    }

    async function start(api) {
        let active = true;
        const removers = [];
        const own = remove => {
            if (typeof remove !== 'function') return;
            if (active) removers.push(remove);
            else remove();
        };
        const session = { api, settings: defaults, exceptions: new Set() };
        api.cleanup(() => {
            active = false;
            for (const remove of removers.reverse()) remove();
            if (current === session) { current = undefined; publish(); }
        });

        await writes;
        if (!active) return;
        const stored = api.jsonStorage.loaded ? api.jsonStorage.cache : await api.jsonStorage.get();
        if (!active) return;
        const channelIds = Array.isArray(stored?.channelIds) ? stored.channelIds.filter(validId) : [];
        session.settings = { enabled: stored?.enabled !== false, showButton: stored?.showButton !== false, channelIds };
        session.exceptions = new Set(channelIds);
        const flux = api.unscoped.discord.flux;
        own(flux.onFluxEventDispatched('TYPING_START_LOCAL', payload => {
            if (!active || !session.settings.enabled || session.exceptions.has(payload.channelId ?? payload.channel_id)) return payload;
            return undefined;
        }));
        current = session;
        publish();
        try {
            attachComposer(api, session, own);
        } catch (error) {
            api.logger?.warn?.('Silent Typing composer toggle is unavailable', error);
        }
    }

    return { default: { jsonStorage: { load: true, default: defaults }, start, SettingsComponent } };
})()
