function verificationFieldText(node, depth = 0) {
    if (depth > 8 || node == null) return '';
    if (typeof node === 'string') return node;
    if (Array.isArray(node)) return node.map(child => verificationFieldText(child, depth + 1)).join('');
    if (node.type === 'br' || node.type === 'newline') return '\n';
    return verificationFieldText(node.content, depth + 1);
}

function verificationFieldHint(fields) {
    if (!Array.isArray(fields)) return;
    let userField, idField;
    for (const field of fields) {
        const label = verificationFieldText(field?.rawName ?? field?.name).trim().toLowerCase();
        if (label === 'user') {
            if (userField) return;
            userField = field;
        } else if (label === 'user id') {
            if (idField) return;
            idField = field;
        }
    }
    if (!userField || !idField) return;
    const id = verificationFieldText(idField.rawValue ?? idField.value).trim();
    if (!validId(id)) return;
    const handleAndMention = /^@?([a-z0-9._]{2,32})\s*\(\s*`?<@!?([1-9]\d{16,19})>`?\s*\)$/i;
    const match = handleAndMention.exec(verificationFieldText(userField.rawValue).trim())
        ?? handleAndMention.exec(verificationFieldText(userField.value).trim());
    if (match?.[2] === id) return { field: userField, id, name: match[1] };
}

// Project names into Discord's native render data, leaving cached ASTs and messages intact.
function projectValidUserLabels(model, username) {
    const mentionToken = /<@!?([1-9]\d{16,19})>/g;
    const displayFields = ['content', 'children', 'embeds', 'fields', 'title', 'description', 'name', 'value',
        'footer', 'author', 'text', 'label', 'components', 'accessory', 'items', 'referencedMessage',
        'threadEmbed', 'message'];
    const literalBranches = new Set(['embeds', 'fields', 'components', 'footer', 'accessory']);
    const opaqueNodes = new Set(['text', 'inlineCode', 'codeBlock', 'code', 'link', 'url', 'autolink']);

    function replaceTokens(text, hint) {
        if (typeof text !== 'string' || !text.includes('<@')) return text;
        return text.replace(mentionToken, (token, id) => {
            if (hint && id !== hint.id) return token;
            const name = username(id) ?? hint?.name;
            return name ? '@' + name : token;
        });
    }

    function visit(node, literal, depth, hint) {
        if (depth > 24 || node == null) return node;
        if (typeof node === 'string') return literal ? replaceTokens(node, hint) : node;
        if (typeof node !== 'object') return node;
        if (Array.isArray(node)) {
            let updated;
            node.forEach((child, index) => {
                const next = visit(child, literal, depth + 1, hint);
                if (next !== child) (updated ??= node.slice())[index] = next;
            });
            return updated ?? node;
        }
        if (hint?.field === node) {
            const value = visit(node.value, true, depth + 1, { id: hint.id, name: hint.name });
            return value === node.value ? node : { ...node, value };
        }
        if (hint?.field) hint = undefined;
        if (node.type === 'mention') {
            if (node.roleId != null || node.roleName != null) return node;
            const id = node.parsedUserId ?? node.userId;
            const label = node.content?.[0];
            if (!validId(id) || !Array.isArray(node.content) || node.content.length !== 1 || label?.type !== 'text') return node;
            // Preserve names Discord already rendered, including guild nicknames.
            if (node.userId && label.content !== `<@${id}>` && label.content !== `<@!${id}>`) return node;
            const resolved = username(id);
            const name = resolved ?? (id === hint?.id ? hint.name : undefined);
            if (!name) return node;
            // An embed label is useful even if Discord won't return the profile.
            // Keep its existing parsed user ID and let profile taps resolve normally.
            return { ...node, ...(resolved ? { userId: id } : {}), content: [{ ...label, content: '@' + name }] };
        }
        if (hint && (node.type === 'text' || node.type === 'inlineCode')) {
            const content = replaceTokens(node.content, hint);
            return content === node.content ? node : { ...node, content };
        }
        if (opaqueNodes.has(node.type)) return node;

        let updated;
        for (const key of displayFields) {
            if (key === 'author' && !literal) continue;
            // Plain display fields can contain literal tokens, but AST text nodes are
            // already parsed and may be escaped Markdown or examples.
            const value = node[key];
            const next = visit(value, literal || literalBranches.has(key), depth + 1,
                key === 'fields' ? verificationFieldHint(value) : hint);
            if (next !== value) (updated ??= { ...node })[key] = next;
        }
        return updated ?? node;
    }
    return visit(model, false, 0);
}

function recentValidUserMessages(messages) {
    if (!Array.isArray(messages)) return [];
    // Compare snowflakes as strings to avoid losing precision with Number.
    return messages.slice().sort((a, b) => {
        const left = validId(a?.id) ? a.id : '', right = validId(b?.id) ? b.id : '';
        return right.length - left.length || (left < right ? 1 : left > right ? -1 : 0);
    }).slice(0, 80);
}

const validUserLookupSpacing = 500;

function installValidUserLabels(V, { users, getChannel, getAccount, autoResolve, lookup }) {
    const { React } = V.metro.common;
    const h = React.createElement;
    const cleanups = [], patchedRows = new WeakSet(), patchedHooks = new WeakSet();
    const listeners = new Set(), rows = new Map(), pending = new Map(), retryAfter = new Map();
    let active = true, channelId, accountId, manager, repaintTimer, revision = 0;
    let lookupTimer, lookupJob, nextAutoAt = 0, blockedUntil = 0;
    const optional = fn => { try { return fn(); } catch {} };
    const own = remove => { if (typeof remove === 'function') cleanups.push(remove); };
    const username = id => {
        if (!active || !validId(getAccount())) return;
        const user = optional(() => users.getUser(id));
        if (usableUser(user, id)) return user.username;
    };
    const signature = ids => JSON.stringify(ids.map(username));
    const hasName = ids => ids.some(id => username(id));

    function syncSession() {
        const channel = getChannel(), account = getAccount();
        if (account !== accountId || channel !== channelId) {
            rows.clear(); pending.clear(); manager = undefined;
            if (account !== accountId) {
                lookupJob = undefined;
                nextAutoAt = blockedUntil = 0;
                retryAfter.clear();
                clearTimeout(lookupTimer); lookupTimer = undefined;
            }
            channelId = channel; accountId = account;
        }
        return validId(account) && validId(channel);
    }
    function notifyViews() {
        revision++;
        for (const fn of [...listeners]) fn();
    }
    function redraw(ids) {
        if (!ids.size || !manager?.chatRef?.current || manager.channelId !== getChannel()) return;
        return optional(() => {
            manager.updateRows({ updateMessageIds: ids, isAnimated: false });
            return true;
        });
    }
    function schedule() {
        if (!active || repaintTimer != null) return;
        repaintTimer = setTimeout(() => {
            repaintTimer = undefined;
            if (syncSession()) {
                const changed = new Set();
                for (const [id, entry] of rows) {
                    if (entry.signature !== signature(entry.ids)
                        && (entry.signature != null || entry.hasVerificationLabel || hasName(entry.ids))) changed.add(id);
                }
                if (redraw(changed)) {
                    for (const id of changed) {
                        const entry = rows.get(id);
                        if (entry?.signature == null) entry.signature = signature(entry.ids);
                    }
                }
            }
            notifyViews();
        }, 16);
    }

    // Keep history outside the shared resolver so a profile tap can use its next
    // available request. New messages and native text get first pick of auto work.
    function scheduleLookup() {
        if (!active || lookupTimer != null || lookupJob || !pending.size) return;
        const delay = Math.max(0, nextAutoAt - Date.now(), blockedUntil - Date.now());
        lookupTimer = setTimeout(() => {
            lookupTimer = undefined;
            syncSession();
            if (active && autoResolve() && validId(accountId)) {
                if (blockedUntil > Date.now()) scheduleLookup();
                else void lookupNext();
            } else pending.clear();
        }, Math.min(delay, 0x7fffffff));
    }
    async function lookupNext() {
        let id, priority = -1;
        for (const [candidate, rank] of pending) {
            if (username(candidate)) pending.delete(candidate);
            else if (rank > priority) { id = candidate; priority = rank; }
        }
        if (!id) return;
        pending.delete(id);
        const job = { id, channelId, requested: false };
        lookupJob = job;
        try {
            const result = await lookup(id);
            if (lookupJob === job) {
                if (result?.status === 'rate-limited') {
                    blockedUntil = result.until;
                    if (job.channelId === getChannel() && pending.size < 100) pending.set(id, priority);
                }
                else if (result?.until > Date.now()) {
                    if (retryAfter.size >= 400) retryAfter.delete(retryAfter.keys().next().value);
                    retryAfter.set(id, result.until);
                }
            }
        } catch {} finally {
            if (lookupJob === job) {
                lookupJob = undefined;
                if (job.requested) nextAutoAt = Date.now() + validUserLookupSpacing;
                scheduleLookup();
            }
        }
    }
    function onRequest(id) {
        if (lookupJob?.id === id) lookupJob.requested = true;
    }
    function queue(ids, priority) {
        if (!active || !autoResolve() || !validId(getAccount())) return;
        syncSession();
        for (const id of ids) {
            if (id === lookupJob?.id || retryAfter.get(id) > Date.now() || username(id)) continue;
            const previous = pending.get(id);
            if (previous != null) {
                if (priority > previous) pending.set(id, priority);
                continue;
            }
            if (pending.size >= 100) {
                const deferred = [...pending].reverse().find(([, rank]) => rank < priority);
                if (!deferred) continue;
                pending.delete(deferred[0]);
            }
            pending.set(id, priority);
        }
        scheduleLookup();
    }
    function remember(id, entry) {
        if (rows.size >= 400 && !rows.has(id)) rows.delete(rows.keys().next().value);
        rows.set(id, entry);
    }
    function observe(message, channel, ids) {
        const id = message.id;
        if (!ids.length || !syncSession() || channel !== channelId || !validId(id) || rows.has(id)) return;
        const hasVerificationLabel = Array.isArray(message.embeds)
            && message.embeds.some(embed => verificationFieldHint(embed.fields));
        remember(id, { ids, hasVerificationLabel });
        if (hasVerificationLabel || hasName(ids)) schedule();
    }
    function projectRow(row, depth = 0) {
        if (depth > 8 || !row) return row;
        if ((row.type === 2 || row.type === 6) && Array.isArray(row.content)) {
            const content = row.content.map(child => projectRow(child, depth + 1));
            return content.some((child, i) => child !== row.content[i]) ? { ...row, content } : row;
        }
        if (row.type !== 1 || !row.message) return row;
        const model = row.message, ids = new Set();
        const next = projectValidUserLabels(model, id => { ids.add(id); return username(id); });
        if (syncSession() && model.channelId === channelId && validId(model.id)) {
            const observed = [...ids], prior = rows.get(model.id), key = signature(observed), projected = next !== model;
            if (ids.size || prior) remember(model.id, { ids: observed, signature: key, projected });
            queue(observed, row.changeType === 0 ? 0 : 1);
            // Native chat can reuse a NOOP row even when its rendered mention changed.
            if (row.changeType === 0 && (projected || prior?.projected)
                && (prior?.signature !== key || prior?.projected !== projected)) {
                return { ...row, message: next, changeType: 2 };
            }
        }
        return next !== model ? { ...row, message: next } : row;
    }
    function attachRows(module) {
        const prototype = (module?.default ?? module?.ChatManager ?? module)?.prototype;
        if (typeof prototype?.createRow !== 'function' || patchedRows.has(prototype)) return;
        const remove = optional(() => V.patcher.before('createRow', prototype, args => {
            if (active) args[0] = optional(() => projectRow(args[0])) ?? args[0];
        }));
        if (typeof remove === 'function') { patchedRows.add(prototype); own(remove); }
    }
    function attachRowManager(module) {
        if (typeof module?.default !== 'function' || patchedHooks.has(module)) return;
        const remove = optional(() => V.patcher.after('default', module, ([options], result) => {
            if (!active || !syncSession() || options?.channelId !== channelId || typeof result?.updateRows !== 'function') return;
            const first = !manager || manager.chatRef !== options.chatRef;
            manager = { channelId, chatRef: options.chatRef, updateRows: result.updateRows };
            if (first) schedule();
        }));
        if (typeof remove === 'function') { patchedHooks.add(module); own(remove); }
    }
    function watch(path, attach) {
        optional(() => attach(V.metro.findByImportedPath?.(path)));
        own(optional(() => V.metro.getModuleWithImportedPath?.(path, module => { if (active) attach(module); })));
    }

    function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
    const snapshot = () => revision;
    function LabelledTextDisplay({ element, model, ids }) {
        React.useSyncExternalStore(subscribe, snapshot, snapshot);
        React.useEffect(() => { queue(ids, 1); }, [ids]);
        const updated = projectValidUserLabels(model, username);
        return updated === model ? element : React.cloneElement(element, { model: JSON.stringify(updated) });
    }
    function decorate(element) {
        const props = element?.props;
        if (!active || !React.useSyncExternalStore || !props?.markdownTextRenderOptions || typeof props.model !== 'string'
            || !props.model.includes('parsedUserId')) return element;
        return optional(() => {
            const model = JSON.parse(props.model), ids = new Set();
            projectValidUserLabels(model, id => { ids.add(id); });
            return ids.size ? h(LabelledTextDisplay, { key: element.key, element, model, ids: [...ids] }) : element;
        }) ?? element;
    }

    optional(() => attachRows(V.metro.findByName?.('ChatManager')));
    optional(() => attachRowManager(V.metro.findByName?.('useRowManager', false)));
    watch('modules/messages/native/renderer/ChatManager.tsx', attachRows);
    watch('modules/messages/native/hooks/useRowManager.tsx', attachRowManager);
    if (typeof users.addChangeListener === 'function' && typeof users.removeChangeListener === 'function') {
        optional(() => { users.addChangeListener(schedule); own(() => users.removeChangeListener(schedule)); });
    }
    return { observe, queue, onRequest, decorate, refresh: schedule, stop() {
        active = false;
        clearTimeout(repaintTimer); clearTimeout(lookupTimer); lookupJob = undefined;
        for (const remove of cleanups.splice(0).reverse()) optional(remove);
        redraw(new Set([...rows].filter(([, entry]) => entry.projected).map(([id]) => id)));
        notifyViews();
        listeners.clear(); rows.clear(); pending.clear(); retryAfter.clear(); manager = undefined;
    } };
}
