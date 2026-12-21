(() => {
    // SPDX-License-Identifier: MIT
    const method = 'dev.fluttershy2008.seamless-status-bar.configure';
    const defaults = { mode: 'auto', colour: '#101F34', extend: true };
    const modes = [
        ['auto', 'Automatic', 'Keep the wallpaper visible. Fill a remaining strip with the header colour when available.'],
        ['clear', 'Transparent', 'Let Discord draw behind the clock without a colour fill.'],
        ['colour', 'Solid colour', 'Use a colour of your choice behind the status icons.'],
    ];
    const colour = value => typeof value === 'string' && /^#?[a-f0-9]{6}$/i.test(value.trim())
        ? '#' + value.trim().replace(/^#/, '').toUpperCase() : null;
    function preferences(raw) {
        return {
            mode: modes.some(([id]) => raw?.mode === id) ? raw.mode : 'auto',
            colour: colour(raw?.colour) ?? defaults.colour,
            extend: raw?.extend !== false,
        };
    }

    let stop, ready = null;
    const listeners = new Set();
    const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
    const snapshot = () => ready;
    function notify(next) {
        if (ready === next) return;
        ready = next;
        for (const redraw of listeners) redraw();
    }

    async function start(api) {
        stop?.();
        const { react: { ReactNative: RN }, modules } = api.unscoped;
        if (RN.Platform.OS !== 'android') return;
        const storage = api.jsonStorage;
        let alive = true, entry, subscription, unsubscribe, revision = 0;
        const bar = RN.StatusBar;
        const clearStack = () => {
            if (entry != null) bar.popStackEntry(entry);
            entry = undefined;
        };
        const cleanup = () => {
            if (!alive) return;
            alive = false;
            unsubscribe?.();
            subscription?.remove();
            clearStack();
            notify(null);
            if (stop === cleanup) stop = undefined;
        };
        stop = cleanup;
        api.cleanup(cleanup);
        if (!storage.loaded) await storage.get();
        if (!alive) return;

        async function apply() {
            const turn = ++revision;
            const options = preferences(storage.cache);
            let ok = false;
            try {
                ok = await modules.native.callNativeMethod(method, [options.mode, options.colour, options.extend]) === true;
            } catch {}
            if (!alive || revision !== turn) return;
            notify(ok);
            // Old Android releases also let React Native manage the bar. Add a
            // removable stack entry so normal status-bar updates keep working.
            if ((RN.Platform.Version < 35 || !ok) && bar?.pushStackEntry && bar.popStackEntry) {
                const props = { animated: false, backgroundColor: options.mode === 'colour' && !ok
                    ? options.colour : 'transparent' };
                if (options.extend) props.translucent = true;
                if (entry != null && bar.replaceStackEntry) entry = bar.replaceStackEntry(entry, props);
                else { clearStack(); entry = bar.pushStackEntry(props); }
            } else clearStack();
        }
        unsubscribe = storage.subscribe(() => { if (alive) apply(); });
        subscription = RN.AppState?.addEventListener?.('change', state => {
            if (alive && state === 'active') apply();
        });
        await apply();
    }

    function SettingsComponent({ api }) {
        const { React: R, ReactNative: RN } = api.unscoped.react;
        const h = R.createElement;
        const settings = preferences(api.jsonStorage.use());
        const native = R.useSyncExternalStore(subscribe, snapshot, snapshot);
        const scheme = RN.useColorScheme?.();
        const light = (api.unscoped.discord.flux.Stores.ThemeStore?.theme ?? scheme) === 'light';
        const [draft, setDraft] = R.useState(settings.colour);
        const [error, setError] = R.useState('');
        const selected = colour(draft);
        const ink = light ? '#182236' : '#F2F5FC', muted = light ? '#4D5C73' : '#B1BCD0';
        const accent = light ? '#5143BF' : '#C6BDFF', card = light ? '#FFFFFF' : '#202634';
        const line = light ? '#DFE4EE' : '#394256';
        const text = (value, style, props) => h(RN.Text, { ...props, style: { color: ink, fontSize: 15, lineHeight: 21, ...style } }, value);
        const detail = value => text(value, { color: muted, fontSize: 13, lineHeight: 18, marginTop: 3 });
        const row = { minHeight: 54, padding: 15, flexDirection: 'row', alignItems: 'center' };
        const panel = { backgroundColor: card, borderRadius: 18, marginTop: 14, overflow: 'hidden' };
        const label = (title, description) => h(RN.View, { style: { flex: 1, marginRight: 14 } },
            text(title, { fontWeight: '700' }), detail(description));
        const save = async changes => {
            try {
                setError('');
                await api.jsonStorage.set({ ...api.jsonStorage.cache, ...changes }, true);
            } catch { setError('Could not save the change. Try again.'); }
        };
        if (RN.Platform.OS !== 'android') return text('Seamless Status Bar is available on Android.', { padding: 18 });
        return h(RN.ScrollView, { keyboardShouldPersistTaps: 'handled',
            contentContainerStyle: { padding: 16, paddingBottom: 72, width: '100%', maxWidth: 620, alignSelf: 'center' } },
            text('Seamless Status Bar', { fontSize: 23, fontWeight: '800', lineHeight: 30 }, { accessibilityRole: 'header' }),
            detail('Keep your clock, battery and notification icons visible.'),
            native === false ? text('The Android component is unavailable. Fully close and reopen Discord.', { color: accent, marginTop: 12 }) : null,
            h(RN.View, { style: panel, accessibilityRole: 'radiogroup' }, ...modes.map(([id, title, description], i) => {
                const checked = settings.mode === id;
                return h(RN.Pressable, { key: id, accessibilityRole: 'radio', accessibilityState: { checked },
                    accessibilityLabel: title, accessibilityHint: description, onPress: () => save({ mode: id }),
                    style: ({ pressed }) => [row, i > 0 && { borderTopColor: line, borderTopWidth: 1 }, pressed && { opacity: 0.65 }] },
                    label(title, description), h(RN.View, { style: { width: 21, height: 21, borderRadius: 11,
                        alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: checked ? accent : muted } },
                        checked ? h(RN.View, { style: { width: 11, height: 11, borderRadius: 6, backgroundColor: accent } }) : null));
            })),
            settings.mode === 'clear' ? null : h(RN.View, { style: [panel, { padding: 15 }] },
                text(settings.mode === 'auto' ? 'Fallback colour' : 'Status bar colour', { fontWeight: '700' }),
                detail('Enter a six-digit hex colour. Rainbow Skies uses #101F34.'),
                h(RN.View, { style: { flexDirection: 'row', marginTop: 10, alignItems: 'center' } },
                    h(RN.View, { style: { width: 32, height: 32, borderRadius: 10, marginRight: 10,
                        borderColor: line, borderWidth: 1, backgroundColor: selected ?? settings.colour } }),
                    h(RN.TextInput, { accessibilityLabel: 'Hex colour', autoCapitalize: 'characters', autoCorrect: false,
                        style: { flex: 1, color: ink, fontSize: 16, minHeight: 48, paddingHorizontal: 9,
                            borderRadius: 12, borderWidth: 1, borderColor: line },
                        value: draft, onChangeText: setDraft }),
                    h(RN.Pressable, { accessibilityRole: 'button', accessibilityLabel: 'Apply colour', disabled: !selected,
                        onPress: () => selected && save({ colour: selected }),
                        style: { padding: 12, minHeight: 48, justifyContent: 'center' } },
                        text('Apply', { fontWeight: '700', color: selected ? accent : muted }))),
                !selected ? detail('Use six digits from 0–9 or A–F.') : null),
            h(RN.View, { style: [panel, row] }, label('Fix extra top spacing', 'Turn off if the header overlaps your clock.'),
                h(RN.Switch, { accessibilityLabel: 'Fix extra top spacing', value: settings.extend,
                    onValueChange: extend => save({ extend }), trackColor: { false: '#737F94', true: '#7767DF' } })),
            error ? text(error, { marginTop: 10 }, { accessibilityLiveRegion: 'polite' }) : null);
    }
    return { default: { jsonStorage: { load: true, default: defaults }, start, stop() { stop?.(); }, SettingsComponent } };
})()
