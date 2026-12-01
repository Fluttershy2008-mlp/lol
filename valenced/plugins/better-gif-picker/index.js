(() => {
    // SPDX-License-Identifier: GPL-3.0-or-later
    'use strict';

    const path = 'modules/gif_picker/native/';
    const emptyAccount = { openFavorites: true, categories: [], assignments: {} };
    const idPattern = /^\d{15,22}$/;
    let current;
    let pendingWrite = Promise.resolve();

    function gifKey(gif) {
        const url = gif?.url || gif?.gif_src || gif?.src;
        if (typeof url !== 'string' || !url) return '';
        // Discord can renew the signing query without changing the attachment.
        const stable = /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/attachments\//i.test(url)
            ? url.split('?')[0].replace('media.discordapp.net', 'cdn.discordapp.com') : url;
        return 'gif:' + stable;
    }

    function cover(gif) {
        return [gif?.src, gif?.gif_src, gif?.url].find(url => typeof url === 'string' && /^https:\/\//i.test(url));
    }

    function readSettings(saved) {
        const accounts = {};
        for (const [id, account] of Object.entries(saved?.accounts ?? {})) {
            if (!idPattern.test(id) || !account) continue;
            const categories = (Array.isArray(account.categories) ? account.categories : []).filter(item =>
                typeof item?.id === 'string' && /^\d+$/.test(item.id) && typeof item.name === 'string' && item.name.trim());
            const ids = new Set(categories.map(item => item.id));
            const assignments = Object.fromEntries(Object.entries(account.assignments ?? {}).filter(([key, folder]) =>
                key.startsWith('gif:') && ids.has(folder)));
            accounts[id] = { openFavorites: account.openFavorites !== false, categories, assignments };
        }
        return { accounts };
    }

    function update(session, accountId, change) {
        if (current !== session || session.accountId() !== accountId || !accountId) return false;
        const account = session.settings.accounts[accountId] ?? emptyAccount;
        const settings = { accounts: { ...session.settings.accounts, [accountId]: change(account) } };
        session.settings = settings;
        session.publish();
        pendingWrite = pendingWrite.then(() => session.storage.set(settings, true)).catch(error =>
            session.logger?.warn?.('Could not save GIF categories', error));
        return true;
    }

    function saveCategory(session, accountId, categoryId, name, selected) {
        return update(session, accountId, account => {
            const id = categoryId ?? String(1 + Math.max(0, ...account.categories.map(item => Number(item.id))));
            const category = { id, name };
            const categories = categoryId ? account.categories.map(item => item.id === id ? category : item) : [...account.categories, category];
            const assignments = Object.fromEntries(Object.entries(account.assignments).filter(([, owner]) => owner !== id));
            for (const key of selected) assignments[key] = id;
            return { ...account, categories, assignments };
        });
    }

    function removeCategory(session, accountId, categoryId) {
        return update(session, accountId, account => ({ ...account,
            categories: account.categories.filter(item => item.id !== categoryId),
            assignments: Object.fromEntries(Object.entries(account.assignments).filter(([, owner]) => owner !== categoryId)),
        }));
    }

    function createPickerUI(session, { React, ReactNative: RN }, Design) {
        const h = React.createElement;
        const text = (value, variant = 'text-sm/medium', props = {}) => h(Design.Text, { variant, ...props }, value);
        const action = (label, onPress, color) => h(RN.Pressable, {
            accessibilityRole: 'button', accessibilityLabel: label, onPress, hitSlop: 5,
            style: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 10 },
        }, text(label, 'text-sm/semibold', { color }));
        const empty = label => h(RN.View, { style: { alignItems: 'center', padding: 24 } }, text(label, undefined, { color: 'text-muted' }));
        const header = (title, back, right) => h(RN.View, { style: {
            flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, minHeight: 48,
        } }, action('Back', back), h(RN.View, { style: { flex: 1 } }, text(title, 'text-md/semibold', { numberOfLines: 1 })), right);

        function Editor({ account, accountId, category, favorites, onBack, onSaved, onDeleted }) {
            const [name, setName] = React.useState(category?.name ?? '');
            const [selected, setSelected] = React.useState(() => new Set(category ? Object.keys(account.assignments)
                .filter(key => account.assignments[key] === category.id) : []));
            const [error, setError] = React.useState('');
            const [confirmDelete, setConfirmDelete] = React.useState(false);
            const labels = new Map(account.categories.map(item => [item.id, item.name]));
            function toggle(key) {
                setSelected(previous => {
                    const next = new Set(previous);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                });
            }
            function save() {
                const title = name.trim();
                if (!title) { setError('Enter a category name.'); return; }
                if (saveCategory(session, accountId, category?.id, title, selected)) onSaved();
            }
            if (confirmDelete && category) {
                return h(RN.ScrollView, { style: { flex: 1 }, contentContainerStyle: { padding: 16, gap: 8 } },
                    text('Delete category?', 'text-md/semibold'),
                    text(`GIFs in “${category.name}” will return to Favorites.`, undefined, { color: 'text-muted' }),
                    action('Delete and return GIFs to Favorites', () => {
                        if (removeCategory(session, accountId, category.id)) onDeleted();
                    }, 'text-feedback-critical'),
                    action('Cancel', () => setConfirmDelete(false)));
            }
            return h(RN.View, { style: { flex: 1 } },
                header(category ? 'Edit category' : 'New GIF category', onBack, action('Save', save, 'text-link')),
                category ? h(RN.View, { style: { paddingHorizontal: 8 } }, action('Delete category', () => {
                    RN.Keyboard?.dismiss();
                    setConfirmDelete(true);
                }, 'text-feedback-critical')) : null,
                h(RN.View, { style: { paddingHorizontal: 12, paddingBottom: 8, gap: 6 } },
                    h(Design.TextInput, { label: 'Category name', value: name, maxLength: 48, autoCorrect: false,
                        placeholder: 'e.g. Reactions', onChange: value => { setName(value); setError(''); },
                        status: error ? 'error' : 'default', errorMessage: error || undefined }),
                    text(`${selected.size} selected · Tap GIFs to move them here`, undefined, { color: 'text-muted' })),
                h(RN.FlatList, { data: favorites, numColumns: 3, keyboardShouldPersistTaps: 'handled',
                    keyExtractor: item => gifKey(item), extraData: selected,
                    contentContainerStyle: { paddingHorizontal: 8 },
                    ListEmptyComponent: empty('Save a GIF in Discord to add it here.'),
                    renderItem: ({ item, index }) => {
                        const key = gifKey(item);
                        const checked = selected.has(key);
                        const owner = labels.get(account.assignments[key]);
                        const label = item.title?.trim?.() || `GIF ${index + 1}`;
                        const image = cover({ ...item, src: item.gif_src || item.preview || item.src });
                        const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 };
                        const preview = item.format != null && session.tile && cover(item)
                            ? h(RN.View, { pointerEvents: 'none', importantForAccessibility: 'no-hide-descendants', style: fill },
                                h(session.tile, { item: { type: 'preview', name: '', src: cover(item), format: item.format } }))
                            : image ? h(RN.Image, { source: { uri: image }, resizeMode: 'cover', accessible: false, style: fill }) : null;
                        return h(RN.Pressable, { onPress: () => toggle(key), accessibilityRole: 'checkbox',
                            accessibilityLabel: owner ? `${label}, ${owner}` : label, accessibilityState: { checked },
                            style: { width: '33.33%', padding: 4 } },
                            h(RN.View, { style: { height: 88, borderRadius: 7, overflow: 'hidden', justifyContent: 'center',
                                alignItems: 'center', backgroundColor: '#343740', borderWidth: checked ? 2 : 0, borderColor: '#949CFF' } },
                                text(label, undefined, { numberOfLines: 1, color: 'text-overlay-light' }),
                                preview,
                                checked || owner ? h(RN.View, { style: { position: 'absolute', left: 0, right: 0, bottom: 0,
                                    paddingHorizontal: 4, paddingVertical: 3, backgroundColor: '#11131DCC' } },
                                    text(checked ? '✓ Selected' : owner, 'text-xs/semibold', { numberOfLines: 1, color: 'text-overlay-light' })) : null));
                    },
                }));
        }

        function Picker({ tree, mobile, canOrganize, accountId }) {
            const snapshot = React.useSyncExternalStore(session.subscribe, session.snapshot);
            const [folderId, setFolderId] = React.useState(null);
            const [editor, setEditor] = React.useState(false);
            const opened = React.useRef(false);
            const account = snapshot.accounts[accountId] ?? emptyAccount;
            const { children } = tree.props;
            const categories = children.find(child => React.isValidElement(child) &&
                Object.prototype.hasOwnProperty.call(child.props, 'favoritesCategory') && typeof child.props.onSelectCategory === 'function');
            const nativeHeader = children.find(child => React.isValidElement(child) &&
                typeof child.props.onQueryClear === 'function');
            const results = children.find(child => React.isValidElement(child) &&
                Array.isArray(child.props.resultItems) && typeof child.props.onPressGIF === 'function');
            const favoriteTile = categories?.props.favoritesCategory ?? mobile?.favoritesCategory;
            const select = categories?.props.onSelectCategory;
            const favorites = [];
            const seen = new Set();
            for (const gif of mobile?.favorites ?? []) {
                const key = gifKey(gif);
                if (!key || seen.has(key)) continue;
                seen.add(key);
                favorites.push(gif);
            }
            const folder = account.categories.find(item => item.id === folderId);
            const clear = () => {
                setEditor(false);
                setFolderId(null);
                nativeHeader?.props.onQueryClear();
            };
            const columns = categories?.props.columns === 3 ? 3 : 2;
            const canShowTiles = canOrganize && accountId && session.categoryPageReady && Array.isArray(mobile?.favorites);
            React.useLayoutEffect(() => {
                if (!session.active || opened.current) return;
                opened.current = true;
                if (!canOrganize || !account.openFavorites || !categories?.props.favoritesCategory) return;
                try {
                    select(favoriteTile.type, favoriteTile.name);
                } catch (error) {
                    session.logger?.warn?.('Could not open GIF Favorites', error);
                }
            }, [canOrganize, account.openFavorites, categories, favoriteTile, select]);
            if (!session.active || !canOrganize) return tree;
            if (editor && canShowTiles) {
                return React.cloneElement(tree, undefined, h(Editor, { key: folder?.id ?? 'new', account, accountId,
                    category: folder, favorites, onBack: () => setEditor(false), onSaved: () => setEditor(false), onDeleted: clear }));
            }
            const showingFavorites = favoriteTile?.type != null && nativeHeader?.props.categoryType === favoriteTile.type;
            if (folder && canShowTiles) {
                const gifs = showingFavorites && results
                    ? results.props.resultItems.filter(gif => account.assignments[gifKey(gif)] === folder.id) : [];
                return React.cloneElement(tree, undefined,
                    header(folder.name, clear, action('Edit', () => setEditor(true))),
                    gifs.length ? React.cloneElement(results, { resultItems: gifs }) : empty('This category has no GIFs yet.'));
            }
            if (categories && canShowTiles) {
                const covers = new Map();
                for (const gif of favorites) {
                    const id = account.assignments[gifKey(gif)];
                    if (id && !covers.has(id) && cover(gif)) covers.set(id, gif);
                }
                const tiles = account.categories.map(item => {
                    const gif = covers.get(item.id);
                    return { type: item.id, name: item.name, src: cover(gif), format: gif?.format };
                });
                tiles.push({ type: 'new', name: '+ New category' });
                const categoryActions = { tiles, columns, select: type => {
                    if (!session.active || session.accountId() !== accountId) return;
                    if (type === 'new') { setFolderId(null); setEditor(true); return; }
                    setFolderId(type);
                    if (favoriteTile) select(favoriteTile.type, favoriteTile.name);
                } };
                const updated = React.cloneElement(categories, { valencedGifCategories: categoryActions });
                return React.cloneElement(tree, undefined, ...children.map(child => child === categories ? updated : child));
            }
            if (showingFavorites && results && canShowTiles) {
                const unfiled = results.props.resultItems.filter(gif => !account.assignments[gifKey(gif)]);
                if (unfiled.length === results.props.resultItems.length) return tree;
                const updated = unfiled.length ? React.cloneElement(results, { resultItems: unfiled }) : empty('No unfiled GIFs here.');
                return React.cloneElement(tree, undefined, ...children.map(child => child === results ? updated : child));
            }
            return tree;
        }

        function tile(item, choose) {
            if (item.src && item.format != null && session.tile) {
                return h(session.tile, { key: item.type, item, onSelectCategory: choose });
            }
            return h(RN.Pressable, { key: item.type, accessibilityRole: 'button', accessibilityLabel: item.name,
                onPress: () => choose(item.type), style: { flex: 1, margin: 4, borderRadius: 7, justifyContent: 'center',
                    alignItems: 'center', backgroundColor: '#343740', minHeight: 52 } },
                text(item.name, 'text-md/semibold', { color: 'text-overlay-light', numberOfLines: 2 }));
        }
        function PickerWithAccount(props) {
            const accountId = React.useSyncExternalStore(session.subscribeUser, session.accountId);
            return h(Picker, { ...props, key: accountId ?? 'anonymous', accountId });
        }
        return { PickerWithAccount, tile };
    }

    async function start({ unscoped: U, cleanup, jsonStorage, logger }) {
        const finders = U.discord.utils?.modules?.finders;
        if (!finders?.getModuleWithImportedPath) return;
        const removers = [], listeners = new Set();
        const userStore = U.discord.flux?.Stores?.UserStore;
        const session = { active: true, categoryPageReady: false, storage: jsonStorage, logger, settings: { accounts: {} },
            accountId() {
                const id = userStore?.getCurrentUser()?.id;
                return typeof id === 'string' && idPattern.test(id) ? id : null;
            },
            subscribeUser(listener) {
                userStore?.addChangeListener?.(listener);
                return () => userStore?.removeChangeListener?.(listener);
            },
            snapshot() { return session.settings; },
            subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
            publish() { for (const listener of listeners) listener(); },
        };
        cleanup(() => {
            session.active = false;
            for (const remove of removers.reverse()) remove();
            if (current === session) current = undefined;
        });
        await pendingWrite;
        if (!session.active) return;
        const saved = jsonStorage.loaded ? jsonStorage.cache : await jsonStorage.get();
        if (!session.active) return;
        session.settings = readSettings(saved);
        current = session;
        const { React } = U.react;
        const { PickerWithAccount, tile } = createPickerUI(session, U.react, U.discord.design.Design);
        let capture;
        function own(remove) {
            if (typeof remove === 'function') removers.push(remove);
        }
        function watch(moduleName, attach) {
            own(finders.getModuleWithImportedPath(path + moduleName, exports => {
                if (session.active) attach(exports);
            }));
        }
        function patchComponent(exports, hook) {
            const picker = exports?.default;
            const memo = picker?.$$typeof === Symbol.for('react.memo');
            const holder = memo ? picker : exports;
            const key = memo ? 'type' : 'default';
            if (typeof holder?.[key] !== 'function') return false;
            own(U.patcher.instead(holder, key, hook));
            return true;
        }
        watch('GIFPickerUtils.tsx', exports => {
            if (typeof exports?.useFavoriteGIFsMobile !== 'function') return;
            // Capture the picker’s full native favorites before its search filters them.
            own(U.patcher.after(exports, 'useFavoriteGIFsMobile', result => {
                if (capture && Array.isArray(result?.favorites)) capture.mobile = result;
                return result;
            }));
        });
        watch('GIFPickerCategoryView.tsx', exports => { session.tile = exports?.default; });
        watch('GIFPickerCategoriesPage.tsx', exports => {
            session.categoryPageReady = patchComponent(exports, function (args, render) {
                const list = Reflect.apply(render, this, args);
                const extra = args[0]?.valencedGifCategories;
                const props = list?.props;
                if (!extra || !React.isValidElement(list) || typeof props.renderItem !== 'function' ||
                    props.sections?.length !== 1 || !Number.isInteger(props.sections[0]) || props.sections[0] < 1) return list;
                const rowCount = Math.ceil(extra.tiles.length / extra.columns);
                return React.cloneElement(list, { sections: [props.sections[0] + rowCount],
                    renderItem(section, row, ...rest) {
                        if (row >= rowCount) return props.renderItem(section, row - rowCount, ...rest);
                        const template = props.renderItem(section, 0, ...rest);
                        if (!React.isValidElement(template)) return template;
                        const start = row * extra.columns;
                        const items = extra.tiles.slice(start, start + extra.columns).map(item => tile(item, extra.select));
                        const { View } = U.react.ReactNative;
                        while (items.length < extra.columns) items.push(React.createElement(View, { key: items.length, style: { flex: 1 } }));
                        return React.cloneElement(template, undefined, ...items);
                    },
                });
            });
        });
        watch('GIFPicker.tsx', exports => {
            patchComponent(exports, function (args, render) {
                const renderState = {};
                const parent = capture;
                capture = renderState;
                let tree;
                try {
                    tree = Reflect.apply(render, this, args);
                } finally {
                    capture = parent;
                }
                if (!React.isValidElement(tree) || !Array.isArray(tree.props.children)) return tree;
                const props = args[0];
                const canOrganize = !props?.hideFavorites && !(typeof props?.initialQuery === 'string' && props.initialQuery.trim());
                return React.createElement(PickerWithAccount, { tree, mobile: renderState.mobile, canOrganize });
            });
        });
    }

    function SettingsComponent({ api }) {
        const { React } = api.unscoped.react;
        const { Design } = api.unscoped.discord.design;
        return current ? React.createElement(Settings, { session: current, React, Design }) : null;
    }

    function Settings({ session, React, Design }) {
        const settings = React.useSyncExternalStore(session.subscribe, session.snapshot);
        const accountId = React.useSyncExternalStore(session.subscribeUser, session.accountId);
        const account = settings.accounts[accountId] ?? emptyAccount;
        return React.createElement(Design.TableRowGroup, null, React.createElement(Design.TableSwitchRow, {
            label: 'Open Favorites first', subLabel: 'Turn this off to open the GIF category grid first.',
            disabled: !accountId, value: account.openFavorites,
            onValueChange: value => update(session, accountId, old => ({ ...old, openFavorites: value })),
        }));
    }

    return { default: { jsonStorage: { default: { accounts: {} } }, start, SettingsComponent } };
})()
