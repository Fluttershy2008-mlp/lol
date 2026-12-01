(function () {
    'use strict';

    const editorAlert = 'dev.fluttershy2008.friend-tags.editor';
    const emptyTags = Object.freeze([]);
    const noFlags = Object.freeze({ favourite: false, hidden: false });
    const labelLimit = 28;
    const colors = [
        ['Red', '#E95B65'], ['Peach', '#FFA36B'], ['Gold', '#F1C552'],
        ['Green', '#59CC85'], ['Mint', '#53C9BA'], ['Sky', '#58B6F4'],
        ['Blue', '#6C85F5'], ['Lavender', '#A790F5'], ['Purple', '#A060DF'],
        ['Pink', '#F580BA'], ['Silver', '#ADB5C3'], ['Slate', '#4C5465'],
    ];
    const defaultColor = colors[7][1];
    const views = [['all', 'All'], ['tagged', 'Tagged'], ['favourites', 'Favourites'], ['hidden', 'Hidden']];
    const sortOptions = [['az', 'A–Z'], ['za', 'Z–A'], ['status', 'Online first']];
    const statuses = {
        online: ['Online', '#57C784'], idle: ['Idle', '#E8A940'],
        dnd: ['Do Not Disturb', '#E46A76'], offline: ['Offline', '#9298A4'],
    };
    const statusRank = { online: 0, idle: 1, dnd: 2, offline: 3 };

    var activeSession;
    var writes = Promise.resolve();
    var revision = 0;
    const listeners = new Set();

    function publish() {
        revision++;
        for (const listener of listeners) listener();
    }

    function subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    const snapshot = () => revision;
    const isId = value => typeof value === 'string' && /^\d{15,20}$/.test(value);
    const tagKey = label => label.toLowerCase();

    function parseId(value) {
        const text = value.trim();
        const id = /^<@!?(\d+)>$/.exec(text)?.[1] ?? text;
        return isId(id) ? id : null;
    }

    function colorValue(value) {
        if (typeof value !== 'string') return null;
        const hex = value.trim().replace(/^#/, '');
        if (/^[\da-f]{6}$/i.test(hex)) return '#' + hex.toUpperCase();
        if (/^[\da-f]{3}$/i.test(hex)) return '#' + [...hex.toUpperCase()].map(digit => digit.repeat(2)).join('');
        return null;
    }

    function labelValue(value) {
        return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
    }

    function normalize(value) {
        const accounts = {};
        for (const [accountId, entries] of Object.entries(value?.accounts ?? {})) {
            if (!isId(accountId)) continue;
            const users = {};
            for (const [userId, records] of Object.entries(entries ?? {})) {
                if (!isId(userId) || !Array.isArray(records)) continue;
                const tags = new Map();
                for (const record of records) {
                    const label = labelValue(record?.label);
                    const color = colorValue(record?.color);
                    if (label && label.length <= labelLimit && color) tags.set(tagKey(label), { label, color });
                }
                if (tags.size) users[userId] = [...tags.values()];
            }
            if (Object.keys(users).length) accounts[accountId] = users;
        }
        const organiser = {};
        for (const [accountId, entries] of Object.entries(value?.organiser ?? {})) {
            if (!isId(accountId)) continue;
            const people = {};
            for (const [userId, flags] of Object.entries(entries ?? {})) {
                if (!isId(userId)) continue;
                const favourite = flags?.favourite === true;
                const hidden = flags?.hidden === true;
                if (favourite || hidden) people[userId] = { favourite, hidden };
            }
            if (Object.keys(people).length) organiser[accountId] = people;
        }
        return { accounts, organiser };
    }

    function accountId(session) {
        const id = session.stores.UserStore?.getCurrentUser?.()?.id;
        return isId(id) ? id : null;
    }

    function targetId(props) {
        const id = props?.user?.id ?? props?.userId ?? props?.displayProfile?.userId ??
            props?.profile?.userId ?? props?.userProfile?.userId;
        return isId(id) ? id : null;
    }

    const current = session => activeSession === session;
    const tagsFor = (session, account, id) => session?.data?.accounts?.[account]?.[id] ?? emptyTags;
    const flagsFor = (session, account, id) => session?.data?.organiser?.[account]?.[id] ?? noFlags;

    function friendIds(relationships) {
        const direct = relationships?.getFriendIDs?.() ?? relationships?.getFriendIds?.();
        if (Array.isArray(direct) || direct instanceof Set) return [...direct].filter(isId);
        const all = relationships?.getRelationships?.() ?? relationships?.getMutableRelationships?.();
        const entries = all instanceof Map ? [...all] : Object.entries(all ?? {});
        return entries.filter(([id, value]) => isId(id) && (typeof relationships?.isFriend === 'function'
            ? relationships.isFriend(id) : Number(value?.type ?? value) === 1)).map(([id]) => id);
    }

    function displayName(user, userId) {
        return user?.globalName || user?.global_name || user?.username || userId;
    }

    function nameFor(session, userId) {
        return displayName(session.stores.UserStore?.getUser?.(userId), userId);
    }

    function foreground(color) {
        const rgb = color.slice(1).match(/../g).map(pair => parseInt(pair, 16) / 255);
        const [r, g, b] = rgb.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#FFFFFF';
    }

    function theme(session) {
        return session?.stores.ThemeStore?.theme === 'light'
            ? { field: '#E9EAEE', text: '#1E2128', hint: '#5C626E', outline: '#242732' }
            : { field: '#25262E', text: '#F1F2F5', hint: '#ACAFBA', outline: '#F1F2F5' };
    }

    function tagCategories(groups) {
        const categories = new Map();
        for (const tags of groups) {
            for (const tag of tags) {
                const key = tagKey(tag.label);
                const category = categories.get(key);
                if (category) category.count++;
                else categories.set(key, { ...tag, key, count: 1 });
            }
        }
        return [...categories.values()].sort((a, b) => a.label.localeCompare(b.label));
    }

    function putPerson(accounts, account, id, value) {
        const users = { ...accounts[account] };
        if (value) users[id] = value;
        else delete users[id];
        const next = { ...accounts };
        if (Object.keys(users).length) next[account] = users;
        else delete next[account];
        return next;
    }

    function savePerson(session, editor, change) {
        const task = writes.then(async () => {
            const { account, userId } = editor;
            if (!current(session) || session.editor !== editor || accountId(session) !== account) {
                return 'Reopen Friend Tags to make changes.';
            }
            const tags = tagsFor(session, account, userId);
            const flags = flagsFor(session, account, userId);
            const updated = change(tags, flags);
            if (typeof updated === 'string') return updated;
            if (!updated) return null;
            const next = {
                accounts: updated.tags === undefined ? session.data.accounts :
                    putPerson(session.data.accounts, account, userId, updated.tags.length && updated.tags),
                organiser: updated.flags === undefined ? session.data.organiser : putPerson(
                    session.data.organiser, account, userId, (updated.flags.favourite || updated.flags.hidden) && updated.flags,
                ),
            };
            const storage = session.api.jsonStorage;
            await storage.set(next, true);
            // JsonStorage.set can log a disk write error without rejecting.
            const stored = await storage.get();
            if (!stored || JSON.stringify(normalize(stored)) !== JSON.stringify(next)) {
                throw new Error('Friend Tags storage could not be verified.');
            }
            session.data = next;
            if (current(session)) publish();
            return null;
        });
        writes = task.catch(() => {});
        return task;
    }

    function saveTag(session, editor, key, tag, direction = 0) {
        return savePerson(session, editor, tags => {
            const index = key === null ? -1 : tags.findIndex(entry => tagKey(entry.label) === key);
            if (key !== null && index === -1) return 'That tag has already been removed.';
            if (tag && tags.some((entry, i) => i !== index && tagKey(entry.label) === tagKey(tag.label))) {
                return 'This person already has that tag.';
            }
            const next = tags.slice();
            if (direction) {
                const position = index + direction;
                if (index < 0 || position < 0 || position >= next.length) return null;
                [next[index], next[position]] = [next[position], next[index]];
            } else if (index === -1) next.push(tag);
            else if (tag) next[index] = tag;
            else next.splice(index, 1);
            return { tags: next };
        });
    }

    function saveFlag(session, editor, flag) {
        return savePerson(session, editor, (_, flags) => ({ flags: { ...flags, [flag]: !flags[flag] } }));
    }

    function closeEditor(session, editor) {
        if (!editor || session.editor !== editor) return;
        session.editor = null;
        session.alerts.dismissAlert(editorAlert);
    }

    function openEditor(session, userId, tag, overview = false) {
        if (!current(session) || !session.data || !isId(userId)) return;
        const account = accountId(session);
        if (!account || !session.Design?.AlertModal || !session.alerts?.openAlert || !session.alerts.dismissAlert) return;
        session.RN.Keyboard?.dismiss();
        const editor = { account, userId, tag, overview };
        session.editor = editor;
        session.alerts.openAlert(editorAlert, session.React.createElement(TagEditor, {
            key: ++session.editorSequence, session, editor,
        }));
    }

    function field(React, RN, palette, props) {
        return React.createElement(RN.TextInput, {
            autoCapitalize: 'none',
            autoCorrect: false,
            placeholderTextColor: palette.hint,
            style: {
                color: palette.text, backgroundColor: palette.field, borderRadius: 8,
                paddingHorizontal: 12, minHeight: 46, fontSize: 16,
            },
            ...props,
        });
    }

    function option(session, palette, title, onPress, options = {}) {
        const { React, RN } = session;
        const h = React.createElement;
        const { key = title, selected, color, disabled } = options;
        return h(RN.Pressable, {
            key, onPress, disabled, accessibilityRole: 'button', accessibilityLabel: title,
            accessibilityState: { selected, disabled },
            style: {
                minHeight: 42, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row',
                alignItems: 'center', gap: 6, borderWidth: 1, opacity: disabled ? 0.45 : 1,
                borderColor: selected ? palette.outline : 'transparent',
                backgroundColor: selected ? palette.outline : palette.field,
            },
        }, color ? h(RN.View, { style: { width: 9, height: 9, borderRadius: 5, backgroundColor: color } }) : null,
        h(RN.Text, { style: { color: selected ? palette.field : palette.text, fontWeight: '600', fontSize: 13 } }, title));
    }

    function Pills({ session, tags, onTagPress }) {
        const { React, RN } = session;
        const h = React.createElement;
        return h(RN.View, {
            style: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, flexShrink: 1, minWidth: 0, maxWidth: '100%' },
        }, tags.map(tag => {
            const text = h(RN.Text, {
                numberOfLines: 1, maxFontSizeMultiplier: 1.5,
                style: { color: foreground(tag.color), fontSize: 12, fontWeight: '700' },
            }, tag.label);
            const press = onTagPress && (() => onTagPress(tag));
            return h(press ? RN.Pressable : RN.View, {
                key: tagKey(tag.label),
                ...(press ? { onPress: press, accessibilityRole: 'button', accessibilityLabel: 'Edit tag ' + tag.label, hitSlop: 3 } : {}),
                style: { backgroundColor: tag.color, borderRadius: 6, maxWidth: '100%', paddingHorizontal: 7, paddingVertical: press ? 6 : 3 },
            }, text);
        }));
    }

    function TagEditor({ session, editor }) {
        const { React, RN, Design } = session;
        const { account, userId } = editor;
        const h = React.createElement;
        React.useSyncExternalStore(subscribe, snapshot, snapshot);
        const tags = tagsFor(session, account, userId);
        const flags = flagsFor(session, account, userId);
        const [editing, setEditing] = React.useState(() => editor.tag
            ? { key: tagKey(editor.tag.label) }
            : tags.length || editor.overview ? null : { key: null });
        const [label, setLabel] = React.useState(editor.tag?.label ?? '');
        const [hex, setHex] = React.useState(editor.tag?.color ?? defaultColor);
        const [busy, setBusy] = React.useState(false);
        const [error, setError] = React.useState('');
        const saving = React.useRef(false);
        if (!current(session) || session.editor !== editor || accountId(session) !== account) return null;

        const palette = theme(session);
        const color = colorValue(hex);
        const position = editing?.key == null ? -1 : tags.findIndex(tag => tagKey(tag.label) === editing.key);
        const button = (text, variant, onPress, loading = false) =>
            h(Design.Button, { text, variant, onPress, loading, disabled: busy });
        const startEditing = tag => {
            setLabel(tag?.label ?? '');
            setHex(tag?.color ?? defaultColor);
            setError('');
            setEditing({ key: tag ? tagKey(tag.label) : null });
        };

        async function commit(write, finishEditing = false) {
            if (saving.current) return;
            setError('');
            setBusy(true);
            saving.current = true;
            try {
                const issue = await write();
                if (!current(session) || session.editor !== editor) return;
                if (issue) return setError(issue);
                if (finishEditing) {
                    RN.Keyboard?.dismiss();
                    setEditing(null);
                }
            } catch (failure) {
                if (current(session) && session.editor === editor) setError('Could not save the change. Try again.');
                session.api.logger?.warn?.('Could not save Friend Tags', failure);
            } finally {
                saving.current = false;
                if (current(session) && session.editor === editor) setBusy(false);
            }
        }

        function submit(remove) {
            if (!editing) return;
            const cleanLabel = labelValue(label);
            if (!remove && !cleanLabel) return setError('Enter a tag name.');
            if (!remove && cleanLabel.length > labelLimit) return setError('Use up to ' + labelLimit + ' characters.');
            if (!remove && !color) return setError('Enter a hex colour like #A790F5 or choose a swatch.');
            const tag = remove ? null : { label: cleanLabel, color };
            return commit(() => saveTag(session, editor, editing.key, tag), true);
        }

        const swatches = colors.map(([name, value]) => h(RN.Pressable, {
            key: value, accessibilityLabel: name + ', ' + value, accessibilityRole: 'button',
            accessibilityState: { selected: color === value, disabled: busy }, disabled: busy,
            onPress: () => { setHex(value); setError(''); },
            style: {
                width: 40, height: 40, borderRadius: 20, borderWidth: 2,
                borderColor: color === value ? palette.outline : 'transparent',
                alignItems: 'center', justifyContent: 'center',
            },
        }, h(RN.View, {
            style: { width: 30, height: 30, borderRadius: 15, backgroundColor: value, alignItems: 'center', justifyContent: 'center' },
        }, color === value ? h(RN.Text, { style: { color: foreground(value), fontWeight: '700' } }, '✓') : null)));

        const available = editing ? [] : tagCategories(Object.values(session.data.accounts[account] ?? {}))
            .filter(category => !tags.some(tag => tagKey(tag.label) === category.key));
        const row = { flexDirection: 'row', flexWrap: 'wrap', gap: 6 };
        const form = editing ? h(React.Fragment, null,
            field(React, RN, palette, {
                accessibilityLabel: 'Tag name', placeholder: 'Tag name (e.g. Best Friend)', value: label,
                autoCapitalize: 'sentences', maxLength: labelLimit, editable: !busy,
                onChangeText: value => { setLabel(value); setError(''); },
            }),
            h(Design.Text, { color: 'text-default', variant: 'text-sm/semibold' }, 'Tag colour'),
            h(RN.View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 } }, swatches),
            h(RN.View, { style: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 } },
                field(React, RN, palette, {
                    accessibilityLabel: 'Custom hex colour', placeholder: '#A790F5', value: hex,
                    autoCapitalize: 'characters', maxLength: 7, editable: !busy,
                    onChangeText: value => { setHex(value); setError(''); },
                    style: { minWidth: 116, minHeight: 44, paddingHorizontal: 10, borderRadius: 8, color: palette.text, backgroundColor: palette.field, fontSize: 16 },
                }),
                h(Pills, { session, tags: [{ label: labelValue(label) || 'Preview', color: color ?? defaultColor }] })),
            position >= 0 && tags.length > 1 ? h(RN.View, { style: row },
                option(session, palette, 'Move earlier', () => commit(() => saveTag(session, editor, editing.key, null, -1)),
                    { disabled: busy || position === 0 }),
                option(session, palette, 'Move later', () => commit(() => saveTag(session, editor, editing.key, null, 1)),
                    { disabled: busy || position === tags.length - 1 })) : null,
        ) : h(React.Fragment, null,
            tags.length ? h(Pills, { session, tags, onTagPress: busy ? undefined : startEditing })
                : h(Design.Text, { color: 'text-default' }, 'No tags yet.'),
            h(RN.View, { style: row },
                option(session, palette, flags.favourite ? 'Remove favourite' : 'Add to favourites',
                    () => commit(() => saveFlag(session, editor, 'favourite')), { selected: flags.favourite, disabled: busy }),
                option(session, palette, flags.hidden ? 'Show in list' : 'Hide from list',
                    () => commit(() => saveFlag(session, editor, 'hidden')), { selected: flags.hidden, disabled: busy })),
            available.length ? h(React.Fragment, null,
                h(Design.Text, { color: 'text-default', variant: 'text-sm/semibold' }, 'Reuse a tag'),
                h(RN.View, { style: row }, available.map(category => option(session, palette, category.label,
                    () => commit(() => saveTag(session, editor, null, { label: category.label, color: category.color })),
                    { key: category.key, color: category.color, disabled: busy })))) : null,
        );

        return h(Design.AlertModal, {
            title: editing ? (editing.key === null ? 'Add a tag' : 'Edit tag') : 'Friend Tags',
            content: h(Design.Text, { color: 'text-default', selectable: true }, nameFor(session, userId)),
            extraContent: h(RN.ScrollView, {
                style: { maxHeight: 300 }, contentContainerStyle: { gap: 8 },
                keyboardShouldPersistTaps: 'handled',
            }, form, error ? h(Design.Text, { accessibilityLiveRegion: 'polite', color: 'text-feedback-critical' }, error) : null),
            actions: editing ? h(React.Fragment, null,
                button('Save tag', 'primary', () => submit(false), busy),
                editing.key !== null ? button('Remove tag', 'destructive', () => submit(true)) : null,
                button('Back', 'secondary', () => { RN.Keyboard?.dismiss(); setEditing(null); }),
            ) : h(React.Fragment, null,
                button('Add a tag', 'primary', () => startEditing(null)),
                button('Done', 'secondary', () => closeEditor(session, editor)),
            ),
        });
    }

    function ProfileTags({ session, original, userId }) {
        const { React, RN } = session;
        const read = () => current(session) ? tagsFor(session, session.account, userId) : emptyTags;
        const tags = React.useSyncExternalStore(subscribe, read, read);
        if (!tags.length) return original;
        const h = React.createElement;
        return h(RN.View, {
            style: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 5, flexShrink: 1, minWidth: 0 },
        }, original, h(Pills, { session, tags, onTagPress: tag => openEditor(session, userId, tag) }));
    }

    function insertMenuItem(React, tree, item) {
        if (Array.isArray(tree)) {
            for (let i = 0; i < tree.length; i++) {
                const child = insertMenuItem(React, tree[i], item);
                if (child !== tree[i]) {
                    const next = tree.slice();
                    next[i] = child;
                    return next;
                }
            }
            return tree;
        }
        if (!React.isValidElement(tree)) return tree;
        const { items, children } = tree.props;
        if (Array.isArray(items)) {
            if (items.flat().some(entry => entry?.label === item.label)) return tree;
            const group = items.findIndex(Array.isArray);
            const next = group < 0 ? [...items, item] : items.map((entry, i) => i === group ? [...entry, item] : entry);
            return React.cloneElement(tree, { items: next });
        }
        const next = insertMenuItem(React, children, item);
        return next === children ? tree : React.cloneElement(tree, { children: next });
    }

    function patchMenu(session, exports, name) {
        const { api, React } = session;
        let holder = exports;
        let method = exports?.default ? 'default' : name;
        let isClass = false;
        for (let depth = 0; depth < 5; depth++) {
            const type = holder?.[method];
            if (type?.$$typeof === Symbol.for('react.memo')) {
                holder = type;
                method = 'type';
            } else if (type?.$$typeof === Symbol.for('react.forward_ref')) {
                holder = type;
                method = 'render';
            } else if (type?.prototype?.isReactComponent) {
                holder = type.prototype;
                method = 'render';
                isClass = true;
                break;
            } else break;
        }
        if (typeof holder?.[method] !== 'function') return;
        api.cleanup(api.unscoped.patcher.instead(holder, method, function (args, original) {
            const tree = Reflect.apply(original, this, args);
            if (!current(session) || !session.data || !session.account) return tree;
            const id = targetId(isClass ? this.props : args[0]);
            if (!id) return tree;
            return insertMenuItem(React, tree, {
                label: 'Friend Tags',
                action: () => openEditor(session, id, undefined, true),
            });
        }));
    }

    function installBadgeHook(session) {
        const { api, React } = session;
        const { modules, react } = api.unscoped;
        const finders = modules?.finders;
        if (!finders?.getModules || !finders.filters?.withProps || !react.jsxRuntime?.afterJSX) return;
        const unwatch = finders.getModules(finders.filters.withProps('ProfileBadgeRows'), function (exports) {
            const type = exports?.ProfileBadgeRows;
            if (!current(session) || !type) return;
            const unpatch = react.jsxRuntime.afterJSX(type, function (original) {
                if (!current(session) || !original) return original;
                const userId = targetId(original.props);
                return userId ? React.createElement(ProfileTags, {
                    key: original.key ?? undefined, session, original, userId,
                }) : original;
            });
            if (typeof unpatch === 'function') api.cleanup(unpatch);
        }, { max: 1 });
        if (typeof unwatch === 'function') api.cleanup(unwatch);
    }

    function installMenuHook(session, name) {
        const { api } = session;
        const { discord, patcher } = api.unscoped;
        const imported = discord.utils?.modules?.finders;
        if (!imported?.getModuleWithImportedPath || !patcher?.instead) return;
        const unwatch = imported.getModuleWithImportedPath('modules/user_profile/native/' + name + '.tsx', function (exports) {
            if (!current(session)) return;
            try {
                patchMenu(session, exports, name);
            } catch (error) {
                api.logger?.warn?.('Could not add Friend Tags to a profile menu', error);
            }
        });
        if (typeof unwatch === 'function') api.cleanup(unwatch);
    }

    async function start(api) {
        const { react, discord } = api.unscoped;
        const session = {
            api, React: react.React, RN: react.ReactNative,
            Design: discord.design.Design, alerts: discord.actions?.AlertActionCreators,
            stores: discord.flux.Stores, editorSequence: 0,
        };
        activeSession = session;
        session.account = accountId(session);
        api.cleanup(() => {
            if (!current(session)) return;
            activeSession = undefined;
            try { closeEditor(session, session.editor); }
            finally { publish(); }
        });

        const userStore = session.stores.UserStore;
        if (userStore?.addChangeListener && userStore.removeChangeListener) {
            const onChange = () => {
                if (!current(session)) return;
                const account = accountId(session);
                if (account !== session.account) {
                    session.account = account;
                    closeEditor(session, session.editor);
                }
                publish();
            };
            userStore.addChangeListener(onChange);
            api.cleanup(() => userStore.removeChangeListener(onChange));
        }

        const themeStore = session.stores.ThemeStore;
        if (themeStore?.addChangeListener && themeStore.removeChangeListener) {
            themeStore.addChangeListener(publish);
            api.cleanup(() => themeStore.removeChangeListener(publish));
        }

        try {
            await writes;
            if (!current(session)) return;
            const stored = await api.jsonStorage.get();
            if (!current(session)) return;
            if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('Invalid Friend Tags storage.');
            session.data = normalize(stored);
        } catch (error) {
            session.storageError = true;
            api.logger?.warn?.('Could not load Friend Tags', error);
        }
        if (!current(session)) return;
        publish();

        try {
            installBadgeHook(session);
        } catch (error) {
            api.logger?.warn?.('Could not attach Friend Tags to profiles', error);
        }
        try {
            installMenuHook(session, 'UserProfileOverflowMenu');
            installMenuHook(session, 'BotUserProfileOverflowMenu');
        } catch (error) {
            api.logger?.warn?.('Could not register the Friend Tags profile menu', error);
        }
    }

    function watchListStores(session) {
        if (!session) return;
        const removers = [];
        let timer;
        let disposed = false;
        function changed() {
            if (disposed || timer !== undefined || !current(session)) return;
            timer = setTimeout(() => {
                timer = undefined;
                if (current(session)) publish();
            }, 80);
        }
        ['RelationshipStore', 'PresenceStore'].forEach(name => {
            function attach(store) {
                if (disposed || !store?.addChangeListener || !store.removeChangeListener) return;
                store.addChangeListener(changed);
                removers.push(() => store.removeChangeListener(changed));
                changed();
            }
            const store = session.stores[name];
            if (store) attach(store);
            else {
                const wait = session.api.unscoped.discord.flux.getStore?.(name, attach);
                if (typeof wait === 'function') removers.push(wait);
            }
        });
        return () => {
            disposed = true;
            clearTimeout(timer);
            removers.forEach(remove => remove());
        };
    }

    function peopleFor(session) {
        if (!session?.data || !session.account) return [];
        const { account, data, stores } = session;
        const ids = new Set([
            ...friendIds(stores.RelationshipStore),
            ...Object.keys(data.accounts[account] ?? {}),
            ...Object.keys(data.organiser[account] ?? {}),
        ]);
        ids.delete(account);
        return [...ids].map(id => {
            const user = stores.UserStore?.getUser?.(id);
            const status = stores.PresenceStore?.getStatus?.(id);
            return {
                id, name: displayName(user, id), username: user?.username,
                tags: tagsFor(session, account, id), flags: flagsFor(session, account, id),
                status: Object.prototype.hasOwnProperty.call(statuses, status) ? status : null,
            };
        });
    }

    function viewLists(people) {
        const all = people.filter(person => !person.flags.hidden);
        return {
            all,
            tagged: all.filter(person => person.tags.length),
            favourites: all.filter(person => person.flags.favourite),
            hidden: people.filter(person => person.flags.hidden),
        };
    }

    function tagTerms(query) {
        return query.slice(1).split(',').map(value => value.trim()).filter(value => value && value !== '!')
            .map(value => {
                const excluded = value[0] === '!';
                return { key: labelValue(excluded ? value.slice(1) : value), excluded };
            }).filter(term => term.key);
    }

    function filterPeople(people, input, selected, sort) {
        const query = input.trim().toLowerCase();
        const id = parseId(query);
        const tagSearch = query.startsWith('&');
        const terms = tagSearch ? tagTerms(query) : [];
        return people.filter(person => {
            const keys = person.tags.map(tag => tagKey(tag.label));
            if (!selected.every(tag => keys.includes(tag))) return false;
            if (tagSearch) return terms.length
                ? terms.every(term => keys.some(key => key.includes(term.key)) !== term.excluded)
                : keys.length > 0;
            return !query || person.id.includes(id ?? query) || person.name.toLowerCase().includes(query) ||
                person.username?.toLowerCase().includes(query) || keys.some(key => key.includes(query));
        }).sort((a, b) => {
            const byName = a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
            if (sort === 'status') {
                return (statusRank[a.status] ?? 4) - (statusRank[b.status] ?? 4) || byName;
            }
            return sort === 'za' ? -byName : byName;
        });
    }

    function SettingsComponent({ api }) {
        const { React, ReactNative: RN } = api.unscoped.react;
        const { Design } = api.unscoped.discord.design;
        const h = React.createElement;
        const change = React.useSyncExternalStore(subscribe, snapshot, snapshot);
        const [input, setInput] = React.useState('');
        const [view, setView] = React.useState('all');
        const [sort, setSort] = React.useState('az');
        const [filters, setFilters] = React.useState([]);
        const session = activeSession;
        const account = session?.account;
        const ready = Boolean(session?.data && account);
        React.useEffect(() => watchListStores(session), [session]);
        React.useEffect(() => {
            setInput('');
            setView('all');
            setFilters([]);
        }, [account]);

        const palette = theme(session);
        const id = parseId(input);
        const lists = React.useMemo(() => viewLists(peopleFor(session)), [session, change]);
        const active = lists[view];
        const categories = React.useMemo(() => tagCategories(active.map(person => person.tags)), [active]);
        const results = filterPeople(active, input, filters, sort);
        const filtered = Boolean(input.trim() || filters.length);
        const groupStyle = { flexDirection: 'row', flexWrap: 'wrap', gap: 6 };

        let empty = filtered ? 'No matching people.' : 'No people in this list yet.';
        if (session?.storageError) empty = 'Could not load your tags. Restart Discord to try again.';
        else if (!session?.data) empty = 'Loading Friend Tags…';
        else if (!account) empty = 'Sign in to manage tags.';

        return h(RN.FlatList, {
            data: results,
            keyExtractor: person => person.id,
            keyboardShouldPersistTaps: 'handled',
            contentContainerStyle: { padding: 16, paddingBottom: 36, gap: 8 },
            ListHeaderComponent: h(RN.View, { style: { gap: 10, paddingBottom: 4 } },
                field(React, RN, palette, {
                    accessibilityLabel: 'Search or paste a user ID', placeholder: 'Search names, tags or user IDs',
                    value: input, onChangeText: setInput, maxLength: 160,
                }),
                ready && id ? h(Design.Button, {
                    text: 'Manage tags for this user ID', variant: 'primary',
                    onPress: () => openEditor(session, id),
                }) : null,
                ready ? h(React.Fragment, null,
                    h(RN.View, { style: groupStyle }, views.map(([key, title]) => option(
                        session, palette, title + ' ' + lists[key].length, () => { setView(key); setFilters([]); },
                        { key, selected: view === key },
                    ))),
                    h(RN.View, { style: groupStyle }, sortOptions.map(([key, title]) => option(
                        session, palette, title, () => setSort(key), { key, selected: sort === key },
                    ))),
                    categories.length || filters.length ? h(RN.ScrollView, {
                        horizontal: true, keyboardShouldPersistTaps: 'handled', showsHorizontalScrollIndicator: false,
                        contentContainerStyle: { gap: 6 },
                    },
                    filters.length ? option(session, palette, 'Clear tag filters', () => setFilters([])) : null,
                    categories.map(category => option(
                        session, palette, category.label + ' ' + category.count,
                        () => setFilters(previous => previous.includes(category.key)
                            ? previous.filter(key => key !== category.key) : [...previous, category.key]),
                        { key: category.key, color: category.color, selected: filters.includes(category.key) },
                    ))) : null,
                    input.trim().startsWith('&') ? h(Design.Text, { color: 'text-default', variant: 'text-xs/normal' },
                        'Use &Best Friend, !School to include one tag and exclude another.') : null,
                    filtered ? h(Design.Text, { color: 'text-default', variant: 'text-xs/normal', accessibilityLiveRegion: 'polite' },
                        results.length + (results.length === 1 ? ' result' : ' results')) : null,
                ) : null),
            ListEmptyComponent: h(Design.Text, { color: session?.storageError ? 'text-feedback-critical' : 'text-default' }, empty),
            renderItem: ({ item }) => {
                const presence = statuses[item.status];
                const handle = item.username ? '@' + item.username : item.name !== item.id ? item.id : null;
                return h(RN.Pressable, {
                    accessibilityRole: 'button',
                    accessibilityLabel: [item.name, presence?.[0], item.flags.favourite ? 'Favourite' : null,
                        ...item.tags.map(tag => tag.label)].filter(Boolean).join(', '),
                    accessibilityHint: 'Manage Friend Tags',
                    onPress: () => openEditor(session, item.id, undefined, true),
                    style: { borderRadius: 10, padding: 12, gap: 5, backgroundColor: palette.field },
                },
                h(RN.View, { style: { flexDirection: 'row', alignItems: 'center', gap: 6 } },
                    item.flags.favourite ? h(RN.Text, { style: { color: '#D69212', fontSize: 15 } }, '★') : null,
                    h(Design.Text, { color: 'text-default', variant: 'text-md/semibold', numberOfLines: 1 }, item.name)),
                handle || presence ? h(RN.View, { style: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 } },
                    handle ? h(Design.Text, { color: 'text-default', variant: 'text-xs/normal' }, handle) : null,
                    presence ? h(React.Fragment, null,
                        h(RN.View, { style: { width: 7, height: 7, backgroundColor: presence[1], borderRadius: 4 } }),
                        h(Design.Text, { color: 'text-default', variant: 'text-xs/normal' }, presence[0])) : null) : null,
                item.tags.length ? h(Pills, { session, tags: item.tags }) : null);
            },
        });
    }

    return { default: plugin({ jsonStorage: { default: { accounts: {}, organiser: {} } }, start, SettingsComponent }) };
})();
