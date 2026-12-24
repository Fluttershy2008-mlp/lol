/* Read All Plus, GPL-3.0-or-later. See ../NOTICE.txt and ../LICENSE. */
"use strict";

function createReadAllEngine(env) {
    const pause = env.sleep || (ms => new Promise(resolve => setTimeout(resolve, ms)));
    let disposed = false;
    let cancelled = false;
    let busy = false;
    let progress = { phase: "idle", total: 0, sent: 0, confirmed: 0, unconfirmed: 0, failed: 0, skipped: 0 };

    const safe = (obj, name, ...args) => {
        try { return typeof obj?.[name] === "function" ? obj[name](...args) : undefined; }
        catch { return undefined; }
    };
    const sf = value => typeof value === "string" && /^\d{15,22}$/.test(value);
    const newerOrEqual = (a, b) => sf(a) && sf(b) && (a.length > b.length || (a.length === b.length && a >= b));
    const setting = () => env.getSettings() || {};
    const accountId = () => env.getAccountId() || "";
    const stores = () => env.getStores() || {};
    const accountSettings = () => setting().accounts?.[accountId()] || {};

    function update(patch) {
        progress = { ...progress, ...patch };
        try { env.onProgress?.({ ...progress }); } catch { /* UI must not interrupt a queue. */ }
    }

    function currentChannelId() {
        return safe(stores().SelectedChannelStore, "getChannelId");
    }

    function currentGuildId() {
        const s = stores();
        const channel = safe(s.ChannelStore, "getChannel", currentChannelId());
        return channel?.guild_id || channel?.guildId || safe(s.SelectedGuildStore, "getGuildId");
    }

    const isThread = channel => [10, 11, 12].includes(channel?.type);
    const parentId = channel => channel?.parent_id || channel?.parentId;
    const guildIdOf = channel => channel?.guild_id || channel?.guildId;
    const forumLike = channel => [15, 16].includes(channel?.type) || safe(channel, "isForumLikeChannel") === true;

    function postType(channel, parent) {
        if (!isThread(channel)) return null;
        if (parent?.type === 16) return "media";
        return forumLike(parent) || safe(channel, "isForumPost") === true ? "forum" : null;
    }

    // Discord 358.15 tracks NEW separately from replies. Before selecting
    // the parent, an unopened post can be newer than its tracked cursor.
    function postFlags(channel, s, type) {
        if (!type) return { newPost: false, unreadPost: false };
        const id = channel.id, parent = parentId(channel), rs = s.ReadStateStore;
        const gid = guildIdOf(channel);
        const guild = safe(s.GuildStore, "getGuild", gid) || safe(s.GuildStore, "getGuilds")?.[gid];
        let newPost = safe(rs, "isNewForumThread", id, parent, guild) === true;
        if (!newPost && safe(rs, "hasOpenedThread", id) === false) {
            const cursor = safe(rs, "getTrackedAckMessageId", parent);
            const joined = guild?.joinedAt == null ? NaN : new Date(guild.joinedAt).getTime();
            const created = Math.floor(Number(id) / 4194304) + 1420070400000;
            // A guild without a tracked forum cursor starts at its join date.
            const afterJoin = Number.isFinite(joined) && created > joined;
            newPost = sf(id) && (sf(cursor)
                ? !newerOrEqual(cursor, id) && (!Number.isFinite(joined) || afterJoin)
                : cursor === null && afterJoin);
        }
        return { newPost, unreadPost: safe(rs, "isForumPostUnread", id) === true };
    }

    function readInfo(channel, s = stores(), type = isThread(channel) ? postType(channel, safe(s.ChannelStore, "getChannel", parentId(channel))) : null) {
        const rs = s.ReadStateStore, id = channel.id;
        const m = safe(rs, "getMentionCount", id);
        const mentions = typeof m === "number" && Number.isFinite(m) ? Math.max(0, m) : null;
        const { newPost, unreadPost } = postFlags(channel, s, type);
        const unread = mentions > 0 || newPost || unreadPost || safe(rs, "hasUnread", id) === true;
        // The first message of a forum or media post has the same ID as the post.
        const ids = [safe(rs, "lastMessageId", id), channel.lastMessageId, channel.last_message_id];
        const messageId = isThread(channel)
            ? ids.filter(sf).reduce((last, value) => !last || newerOrEqual(value, last) ? value : last, type && sf(id) ? id : undefined)
            : ids.find(sf);
        return { unread, mentions, messageId, newPost, unreadPost };
    }

    function muted(channel, s = stores()) {
        const ns = s.UserGuildSettingsStore || s.NotificationSettingsStore;
        const gid = guildIdOf(channel);
        if (!gid) return safe(ns, "isChannelMuted", null, channel.id) === true;
        if (safe(ns, "isGuildMuted", gid) === true) return true;
        let id = channel.id;
        for (let i = 0; id && i < 8; i++) {
            if (safe(ns, "isGuildOrCategoryOrChannelMuted", gid, id) === true ||
                safe(ns, "isChannelMuted", gid, id) === true) return true;
            id = parentId(i ? safe(s.ChannelStore, "getChannel", id) : channel);
        }
        return false;
    }

    function excluded(channel, s = stores(), account = accountSettings()) {
        if (account.guilds?.includes(guildIdOf(channel))) return true;
        let id = channel.id;
        for (let i = 0; id && i < 8; i++) {
            if (account.channels?.includes(id)) return true;
            id = parentId(i ? safe(s.ChannelStore, "getChannel", id) : channel);
        }
        return false;
    }

    function reason(channel, options = setting(), s = stores(), info = readInfo(channel, s),
                    protectedChannel = excluded(channel, s), silenced = muted(channel, s)) {
        if (protectedChannel) return "Excluded";
        if (!options.includeThreads && isThread(channel)) return "Threads disabled";
        if (!options.includeMuted && silenced) return "Muted";
        if (options.protectMentions && info.mentions === null) return "Mention count unavailable";
        if (options.protectMentions && info.mentions > 0) return "Mentions protected";
        if (!info.messageId) return "Latest message unavailable";
        return null;
    }

    function visibleThread(channel, parent) {
        if (safe(channel, "isArchivedThread") === true ||
            (channel.threadMetadata?.archived ?? channel.thread_metadata?.archived ?? channel.archived) === true) return false;
        if (guildIdOf(parent) && guildIdOf(channel) && guildIdOf(parent) !== guildIdOf(channel)) return false;
        return !parent || env.canView?.(parent) !== false;
    }

    function collect() {
        const s = stores();
        const byId = new Map();
        const guilds = new Map();
        const parents = new Map(), scannedGuilds = new Set();
        const account = accountSettings(), options = setting();
        const seen = new WeakSet();
        let visited = 0;
        const gs = safe(s.GuildStore, "getGuilds");
        if (gs) for (const g of Object.values(gs)) if (g?.id) guilds.set(g.id, g);
        for (const id of safe(s.GuildStore, "getGuildIds") || []) {
            if (!guilds.has(id)) guilds.set(id, safe(s.GuildStore, "getGuild", id) || { id, name: "Server" });
        }

        function resolve(id, gid) {
            if (!sf(id) || byId.has(id)) return;
            const thread = safe(s.ChannelStore, "getChannel", id);
            if (isThread(thread)) walk(thread, gid, true);
        }

        function walk(node, guildHint, threadsOnly = false, depth = 0) {
            if (threadsOnly && typeof node === "string") return resolve(node, guildHint);
            if (!node || typeof node !== "object" || depth > 10 || seen.has(node) || visited++ > 120000) return;
            seen.add(node);
            if (typeof node.id === "string" && typeof node.type === "number") {
                if (threadsOnly && !isThread(node)) return;
                const isPrivate = node.type === 1 || node.type === 3;
                const gid = isPrivate ? undefined : (guildIdOf(node) || guildHint);
                if (!isPrivate && (!gid || (guilds.size && !guilds.has(gid)))) return;
                // Acknowledging a forum container could cover excluded posts.
                if (forumLike(node)) { parents.set(node.id, node); return; }
                if (![0, 1, 2, 3, 5, 10, 11, 12, 13].includes(node.type)) return;
                if (!isPrivate && env.canView?.(node) === false) return;
                byId.set(node.id, { channel: node, gid });
                return;
            }
            if (threadsOnly && (node.channel || node.thread)) {
                walk(node.channel || node.thread, guildHint, true, depth + 1);
                return;
            }
            if (node instanceof Set || Array.isArray(node)) {
                for (const value of node) walk(value, guildHint, threadsOnly, depth + 1);
            } else {
                const pairs = node instanceof Map ? node : Object.entries(node);
                for (const [key, value] of pairs) {
                    if (threadsOnly) resolve(key, guildHint);
                    walk(value, guildHint, threadsOnly, depth + 1);
                }
            }
        }

        walk(safe(s.ChannelStore, "getMutableGuildChannels"));
        walk(safe(s.ChannelStore, "getMutablePrivateChannels"));
        for (const id of safe(s.PrivateChannelSortStore, "getPrivateChannelIds") || []) walk(safe(s.ChannelStore, "getChannel", id));
        for (const gid of guilds.keys()) {
            walk(safe(s.ChannelStore, "getMutableGuildChannelsForGuild", gid), gid);
            walk(safe(s.GuildChannelStore, "getChannels", gid), gid);
            walk(safe(s.ActiveJoinedThreadsStore, "getActiveJoinedThreadsForGuild", gid), gid, true);
            walk(safe(s.ActiveJoinedThreadsStore, "getActiveUnjoinedThreadsForGuild", gid), gid, true);
            walk(safe(s.ActiveThreadsStore, "getThreadsForGuild", gid), gid, true);
            const threads = safe(s.ChannelStore, "getAllThreadsForGuild", gid);
            if (threads != null) {
                scannedGuilds.add(gid);
                walk(threads, gid, true);
            }
        }
        walk(safe(s.ChannelStore, "getChannel", currentChannelId()));
        // Inspect the loaded feed without changing its filters or fetching posts.
        walk(safe(s.ForumActivePostStore, "getCurrentThreadIds"), undefined, true);
        for (const parent of parents.values()) {
            const gid = guildIdOf(parent);
            walk(safe(s.ActiveThreadsStore, "getThreadsForParent", gid, parent.id), gid, true);
            walk(safe(s.ActiveJoinedThreadsStore, "getActiveJoinedThreadsForParent", gid, parent.id), gid, true);
            walk(safe(s.ActiveJoinedThreadsStore, "getActiveUnjoinedThreadsForParent", gid, parent.id), gid, true);
            if (!scannedGuilds.has(gid)) walk(safe(s.ChannelStore, "getAllThreadsForParent", parent.id), gid, true);
        }

        const entries = [];
        for (const { channel: raw, gid } of byId.values()) {
            const channel = !gid || guildIdOf(raw) ? raw : { ...raw, guild_id: gid };
            const pid = isThread(channel) ? parentId(channel) : undefined;
            const parent = pid && (safe(s.ChannelStore, "getChannel", pid) || parents.get(pid));
            if (isThread(channel) && !visibleThread(channel, parent)) continue;
            const type = postType(raw, parent);
            const kind = channel.type === 1 ? "dm" : channel.type === 3 ? "group" : [10, 11, 12].includes(channel.type) ? "thread" : "server";
            let name = channel.name;
            if (!name && kind === "dm") {
                const recipient = channel.recipients?.[0];
                const user = typeof recipient === "object" ? recipient : safe(s.UserStore, "getUser", recipient);
                name = user?.globalName || user?.global_name || user?.username;
            }
            if (!name && kind === "group") {
                name = (channel.recipients || []).slice(0, 4).map(r => {
                    const user = typeof r === "object" ? r : safe(s.UserStore, "getUser", r);
                    return user?.globalName || user?.global_name || user?.username;
                }).filter(Boolean).join(", ");
            }
            const info = readInfo(channel, s, type);
            const silenced = muted(channel, s), protectedChannel = excluded(channel, s, account);
            const skipReason = reason(channel, options, s, info, protectedChannel, silenced);
            entries.push({
                channel, id: channel.id, guildId: gid,
                guildName: gid ? guilds.get(gid)?.name || "Server" : "Direct messages",
                name: name || (kind === "group" ? "Group chat" : kind === "dm" ? "Direct message" : "Channel"),
                parentId: pid, parentName: parent?.name, postType: type,
                kind, ...info, muted: silenced, excluded: protectedChannel,
                skipReason, eligible: info.unread && !skipReason,
            });
        }
        entries.sort((a, b) => Number(b.unread) - Number(a.unread) || a.guildName.localeCompare(b.guildName) || a.name.localeCompare(b.name));
        return entries;
    }

    function makePlan(scope = "all", selectedIds, guildId) {
        if (disposed) throw new Error("Read All Plus is disabled.");
        if (!accountId()) throw new Error("Sign in to Discord first.");
        const s = stores();
        if (!s.ChannelStore || !s.ReadStateStore || typeof s.ReadStateStore.hasUnread !== "function") {
            throw new Error("Discord is still loading its channels. Open your channel list, then try again.");
        }
        const selected = new Set(selectedIds || []);
        const currentId = currentChannelId();
        const gid = guildId || currentGuildId();
        if (scope === "current" && !currentId) throw new Error("Open a channel or DM first.");
        if (scope === "guild" && !gid) throw new Error("Open a server first.");
        const matches = e => scope === "all" ||
            (scope === "servers" && Boolean(e.guildId)) ||
            (scope === "dms" && ["dm", "group"].includes(e.kind)) ||
            (scope === "groups" && e.kind === "group") ||
            (scope === "threads" && e.kind === "thread") ||
            (scope === "current" && (e.id === currentId || (e.postType && e.parentId === currentId))) ||
            (scope === "guild" && e.guildId === gid) ||
            (scope === "selected" && selected.has(e.id));
        const candidates = collect().filter(e => matches(e) && e.unread);
        const skipped = {};
        const targets = [];
        for (const entry of candidates) {
            if (!entry.eligible) skipped[entry.skipReason] = (skipped[entry.skipReason] || 0) + 1;
            else targets.push({
                id: entry.id, messageId: entry.messageId, guildId: entry.guildId, channel: entry.channel,
                kind: entry.kind, postType: entry.postType, parentId: entry.parentId,
                newPost: entry.newPost, unreadPost: entry.unreadPost,
            });
        }
        return {
            accountId: accountId(), createdAt: Date.now(), scope, currentId,
            total: targets.length, unreadInScope: candidates.length, skipped,
            guilds: new Set(targets.map(t => t.guildId).filter(Boolean)).size,
            dms: targets.filter(t => t.kind === "dm").length,
            groups: targets.filter(t => t.kind === "group").length,
            threads: targets.filter(t => t.kind === "thread").length,
            posts: targets.filter(t => t.postType).length,
            targets,
        };
    }

    function acknowledged(target) {
        const s = stores(), rs = s.ReadStateStore;
        if (target.kind === "thread") {
            const live = safe(s.ChannelStore, "getChannel", target.id) || target.channel;
            const info = readInfo(live, s, target.postType);
            // A false hasUnread or synthetic starter cursor can coexist with NEW.
            if (info.newPost) return false;
            if (info.unread && (info.messageId === target.messageId || !newerOrEqual(info.messageId, target.messageId))) return false;
            if (info.unreadPost) return newerOrEqual(safe(rs, "ackMessageId", target.id), target.messageId);
        }
        for (const name of ["ackMessageId", "getLastReadMessageId", "getAckMessageId"]) {
            const value = safe(rs, name, target.id);
            if (newerOrEqual(value, target.messageId)) return true;
        }
        return safe(rs, "hasUnread", target.id) === false && !(safe(rs, "getMentionCount", target.id) > 0);
    }

    function canSend(target, s = stores()) {
        const cs = s.ChannelStore;
        const live = safe(cs, "getChannel", target.id);
        if (typeof cs?.getChannel === "function" && !live) return false;
        const channel = live || target.channel;
        if (target.guildId && env.canView?.(channel) === false) return false;
        if (target.kind === "thread") {
            const parent = safe(cs, "getChannel", target.parentId);
            if (!isThread(channel) || parentId(channel) !== target.parentId ||
                (target.postType && !forumLike(parent)) || !visibleThread(channel, parent)) return false;
        }
        return !reason(channel, undefined, s, readInfo(channel, s, target.postType));
    }

    // NEW is a creation-time cursor on a forum, not the ID of its latest
    // reply. Only advance it for a complete, still-eligible preview. If
    // Discord cannot prove coverage, use exact post acknowledgements instead.
    function forumCutoff(plan, posts) {
        const { parentId: pid, guildId: gid } = posts[0];
        if (plan.scope === "selected" || (plan.scope === "current" && plan.currentId !== pid)) return;
        const s = stores(), rs = s.ReadStateStore;
        const parent = safe(s.ChannelStore, "getChannel", pid);
        if (!forumLike(parent) || guildIdOf(parent) !== gid || env.canView?.(parent) === false ||
            excluded(parent, s) || (!setting().includeMuted && muted(parent, s))) return;
        if (setting().protectMentions && safe(rs, "getMentionCount", pid) !== 0) return;
        if (safe(s.ActiveThreadsStore, "hasLoaded", gid) === false ||
            safe(s.ActiveJoinedThreadsStore, "getNewThreadCount", gid, pid) !== posts.length) return;
        const cursor = safe(rs, "getTrackedAckMessageId", pid);
        const children = safe(s.ChannelStore, "getAllThreadsForParent", pid);
        if (!Array.isArray(children) || (cursor !== null && !sf(cursor))) return;
        const ids = new Set();
        let cutoff;
        for (const t of posts) {
            if (!sf(t.id) || !t.newPost || t.unreadPost || !canSend(t, s)) return;
            const live = safe(s.ChannelStore, "getChannel", t.id);
            if (!live || guildIdOf(live) !== gid) return;
            const info = readInfo(live, s, t.postType);
            if (!info.newPost || info.unreadPost || info.mentions > 0 || safe(rs, "hasUnread", t.id) !== false) return;
            ids.add(t.id);
            if (!cutoff || newerOrEqual(t.id, cutoff)) cutoff = t.id;
        }
        if (newerOrEqual(cursor, cutoff)) return;
        const inRange = id => newerOrEqual(cutoff, id) && !newerOrEqual(cursor, id);
        for (const child of children) {
            if (!isThread(child) || parentId(child) !== pid) return;
            if (!ids.delete(child.id) && inRange(child.id) && safe(rs, "hasOpenedThread", child.id) !== true) return;
        }
        if (ids.size) return;
        for (const id of accountSettings().channels || []) {
            if (!inRange(id)) continue;
            const excludedChannel = safe(s.ChannelStore, "getChannel", id);
            if (!excludedChannel || parentId(excludedChannel) === pid) return;
        }
        return cutoff;
    }

    async function dispatchWithDeadline(payload) {
        const request = env.dispatch(payload);
        if (!request || typeof request.then !== "function") return request;
        let timer;
        try {
            return await Promise.race([
                request,
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error("Discord did not finish this batch in time.")), env.dispatchTimeoutMs || 5000);
                }),
            ]);
        } finally { clearTimeout(timer); }
    }

    async function run(plan) {
        if (busy) throw new Error("A read-all operation is already running.");
        if (disposed) throw new Error("Read All Plus is disabled.");
        if (!plan || plan.accountId !== accountId()) throw new Error("Your account changed. Preview this action again.");
        if (Date.now() - plan.createdAt > 5 * 60 * 1000) throw new Error("This preview has expired. Preview this action again.");
        if (!plan.total) return { phase: "done", total: 0, sent: 0, confirmed: 0, unconfirmed: 0, failed: 0, skipped: 0, cancelled: false };
        busy = true;
        cancelled = false;
        const sent = [], failedIds = [];
        const interrupted = () => disposed || cancelled || accountId() !== plan.accountId;
        update({ phase: "running", step: 0, individual: 0, total: plan.total, sent: 0, confirmed: 0, unconfirmed: 0, failed: 0, skipped: 0, cancelled: false, cancelling: false, scope: plan.scope, error: null, failedIds: [] });
        const skip = () => update({ skipped: progress.skipped + 1 });
        const record = targets => {
            sent.push(...targets);
            update({ sent: sent.length });
        };
        const fail = targets => {
            failedIds.push(...targets.map(t => t.id));
            update({ failed: failedIds.length, error: "Discord rejected one or more read actions." });
        };
        try {
            // Discord 358.15 filters BULK_ACK by hasUnreadOrMentions. An
            // unopened post can have a NEW badge and still fail that filter.
            const bulk = [], forums = new Map(), direct = [];
            const rs = stores().ReadStateStore;
            for (const t of plan.targets) {
                if (t.kind !== "thread" || safe(rs, "hasUnreadOrMentions", t.id, 0) !== false) bulk.push(t);
                else if (t.postType && t.newPost && !t.unreadPost) {
                    if (!forums.has(t.parentId)) forums.set(t.parentId, []);
                    forums.get(t.parentId).push(t);
                } else direct.push(t);
            }
            for (let i = 0; i < bulk.length; i += 25) {
                if (interrupted()) break;
                const batch = [];
                for (const target of bulk.slice(i, i + 25)) {
                    if (canSend(target) && !acknowledged(target)) batch.push(target);
                    else skip();
                }
                if (interrupted()) break;
                if (batch.length) {
                    try {
                        await dispatchWithDeadline({
                            type: "BULK_ACK", context: "APP",
                            channels: batch.map(t => ({ channelId: t.id, messageId: t.messageId, readStateType: 0 })),
                        });
                        record(batch);
                    } catch { fail(batch); }
                }
                if (i + 25 < bulk.length && !interrupted()) await pause(450);
            }
            const exactAck = (channelId, messageId) => dispatchWithDeadline({
                type: "CHANNEL_ACK", context: "APP", channelId, messageId, immediate: true, force: true,
            });
            let dispatched = false;
            const recount = new Map();
            if (!interrupted() && (forums.size || direct.length)) update({ phase: "threads" });
            for (const [pid, posts] of forums) {
                if (interrupted()) break;
                if (dispatched) {
                    await pause(200);
                    dispatched = false;
                }
                if (interrupted()) break;
                const cutoff = forumCutoff(plan, posts);
                if (!cutoff) { direct.push(...posts); continue; }
                dispatched = true;
                try {
                    await exactAck(pid, cutoff);
                    record(posts);
                } catch { direct.push(...posts); }
            }
            // Selected forums can keep their old cursor until the user leaves
            // the screen. Recheck the actual badge and retry each outstanding
            // thread once, using the original message ID even for a new reply.
            const retry = new Set();
            if (!interrupted()) {
                for (const t of sent) if (t.kind === "thread" && !acknowledged(t)) retry.add(t);
            }
            const individual = [...direct, ...retry];
            for (const [index, t] of individual.entries()) {
                if (interrupted()) break;
                update({ phase: "threads", step: index + 1, individual: individual.length });
                if (dispatched) {
                    await pause(200);
                    dispatched = false;
                }
                if (interrupted()) break;
                if (!canSend(t) || acknowledged(t)) {
                    if (!retry.has(t)) skip();
                    continue;
                }
                dispatched = true;
                try {
                    await exactAck(t.id, t.messageId);
                    if (t.newPost && !interrupted() && acknowledged(t)) recount.set(t.parentId, t.guildId);
                    if (!retry.has(t)) record([t]);
                } catch {
                    // A previously submitted action still needs verification.
                    if (!retry.has(t)) fail([t]);
                }
            }
            // On 358.15 an unjoined post's CHANNEL_ACK can leave the sidebar
            // count cached. BULK_ACK rebuilds those counts. No IDs or APP
            // context are supplied for this local-only refresh.
            if (!interrupted() && [...recount].some(([pid, gid]) =>
                safe(stores().ActiveJoinedThreadsStore, "getNewThreadCount", gid, pid) > 0)) {
                try { await dispatchWithDeadline({ type: "BULK_ACK", channels: [] }); }
                catch { /* Verify the actual post markers below. */ }
            }
            update({ phase: "checking" });
            let pending = accountId() === plan.accountId ? sent.filter(t => !acknowledged(t)) : sent.slice();
            update({ confirmed: sent.length - pending.length });
            for (let attempt = 0; attempt < 5 && pending.length && !interrupted(); attempt++) {
                await pause(attempt ? 650 : 200);
                if (interrupted()) break;
                pending = pending.filter(t => !acknowledged(t));
                update({ confirmed: sent.length - pending.length });
            }
            const didCancel = interrupted();
            const unprocessed = Math.max(0, plan.total - sent.length - failedIds.length - progress.skipped);
            update({
                phase: didCancel ? "cancelled" : "done", cancelled: didCancel,
                unconfirmed: pending.length, skipped: progress.skipped + unprocessed,
                failedIds, completedAt: Date.now(),
            });
            const result = { ...progress };
            if (!disposed && accountId() === plan.accountId) {
                try { env.onComplete?.(result); } catch { /* Saving history must not affect the result. */ }
            }
            return result;
        } finally {
            busy = false;
            update({ cancelling: false });
        }
    }

    return {
        collect, makePlan, run, reason, readInfo, currentChannelId, currentGuildId,
        cancel() { cancelled = true; update({ cancelling: true }); },
        dispose() { disposed = true; cancelled = true; },
        getProgress() { return { ...progress }; },
        isBusy() { return busy; },
    };
}

module.exports = { createReadAllEngine };
