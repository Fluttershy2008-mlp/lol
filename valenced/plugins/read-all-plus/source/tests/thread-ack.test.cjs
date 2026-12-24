"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fixture, id, message } = require("./fixtures.cjs");
const { pluginFixture } = require("./plugin-fixture.cjs");

// Mirror the relevant Discord Android 358.15 read actions. NEW lives on the
// forum timeline, separate from the read state of replies in a thread.
function android(f = fixture()) {
    f.unread.clear();
    const s = f.stores, rs = s.ReadStateStore;
    const opened = new Set(), snapshot = new Map();
    const threads = () => [...f.channels.values()].filter(c => [10, 11, 12].includes(c.type));
    const children = pid => threads().filter(c => c.parent_id === pid);
    const parent = key => [15, 16].includes(f.channels.get(key)?.type);
    const post = (n, forum = f.forum) => {
        const channel = f.add(n, 11, forum.guild_id, { parent_id: forum.id });
        f.unread.delete(channel.id);
        f.latest.delete(channel.id);
        return channel;
    };
    s.ChannelStore.getAllThreadsForGuild = gid => threads().filter(c => c.guild_id === gid);
    s.ChannelStore.getAllThreadsForParent = children;
    s.ActiveThreadsStore = {
        hasLoaded: () => true,
        getThreadsForParent: (gid, pid) => Object.fromEntries(children(pid).map(t => [t.id, t])),
    };
    rs.hasUnreadOrMentions = key => f.unread.has(key) || f.mentions.get(key) > 0;
    rs.hasOpenedThread = key => opened.has(key);
    rs.getTrackedAckMessageId = key => f.ack.get(key) ?? (parent(key) ? key : null);
    rs.isForumPostUnread = key => f.unread.has(key);
    rs.isNewForumThread = (key, pid) => !opened.has(key) && snapshot.has(pid) && key > snapshot.get(pid);
    const count = (gid, pid) => children(pid).filter(t => t.guild_id === gid && !opened.has(t.id) &&
        t.id > (snapshot.get(pid) ?? rs.getTrackedAckMessageId(pid))).length;
    s.ActiveJoinedThreadsStore.getNewThreadCount = count;
    const accept = ({channelId: key, messageId}) => {
        f.ack.set(key, messageId);
        if (parent(key)) return;
        opened.add(key);
        if (!f.latest.has(key) || f.latest.get(key) <= messageId) {
            f.unread.delete(key);
            f.mentions.set(key, 0);
        }
    };
    f.env.dispatch = payload => {
        f.sent.push(payload);
        if (payload.context !== "APP") return;
        if (payload.type === "BULK_ACK") {
            for (const t of payload.channels) {
                if (parent(t.channelId) || (t.messageId && rs.hasUnreadOrMentions(t.channelId))) accept(t);
            }
        } else if (payload.type === "CHANNEL_ACK" && payload.force && payload.immediate && payload.messageId) {
            accept(payload);
        }
    };
    return Object.assign(f, { post, snapshot, opened, count });
}

test("358.15 clears 333 chats and 198 NEW posts, with no repeated pending posts", async () => {
    const f = android();
    const parents = [f.forum];
    for (let i = 1; i < 8; i++) parents.push(f.add(10+i, i % 2 ? 15 : 16, f.guildA));
    for (let i = 0; i < 333; i++) f.add(1000+i, 0, f.guildA);
    const lastPost = new Map();
    for (let i = 0; i < 198; i++) {
        const parent = parents[i % parents.length];
        const post = f.post(100+i, parent);
        // Reply IDs must never become a parent forum's post creation cursor.
        f.latest.set(post.id, message(9000+i));
        lastPost.set(parent.id, post.id);
    }
    const plan = f.engine.makePlan();
    assert.equal(plan.posts, 198);
    assert.equal(plan.total, 531);
    const { confirmed, unconfirmed, sent, failed, skipped } = await f.engine.run(plan);
    assert.deepEqual({confirmed, unconfirmed}, {confirmed: 531, unconfirmed: 0});
    assert.deepEqual([sent, failed, skipped], [531, 0, 0]);
    for (const p of parents) {
        assert.equal(f.ack.get(p.id), lastPost.get(p.id));
        assert.equal(f.count(f.guildA, p.id), 0);
    }
    assert.equal(f.engine.makePlan("threads").total, 0);
    assert.ok(f.sent.length <= 22, "avoid a request per post for a full forum");
});

test("the current forum's selection snapshot needs an explicit post ack", async () => {
    const f = android();
    const post = f.post(31);
    f.snapshot.set(f.forum.id, id(21));
    f.stores.SelectedChannelStore.getChannelId = () => f.forum.id;
    const result = await f.engine.run(f.engine.makePlan("current"));
    assert.equal(result.confirmed, 1);
    assert.equal(f.ack.get(post.id), post.id);
    assert.equal(f.count(f.guildA, f.forum.id), 0);
    assert.equal(f.engine.makePlan("threads").total, 0);
});

test("selecting one post leaves its older sibling NEW and preserves later replies", async () => {
    const f = android();
    const other = f.post(40), chosen = f.post(41);
    f.latest.set(chosen.id, message(42));
    const plan = f.engine.makePlan("selected", [chosen.id]);
    f.latest.set(chosen.id, message(43));
    f.unread.add(chosen.id);
    const result = await f.engine.run(plan);
    assert.equal(result.confirmed, 1);
    assert.equal(f.ack.get(chosen.id), message(42));
    assert.ok(!f.ack.has(f.forum.id) && !f.ack.has(other.id));
    assert.equal(f.count(f.guildA, f.forum.id), 1);
    assert.ok(f.unread.has(chosen.id));
});

test("mixed NEW and replies clear both markers without reading posts after preview", async () => {
    const f = android();
    const first = f.post(40), second = f.post(41);
    f.latest.set(first.id, message(44));
    f.unread.add(first.id);
    const plan = f.engine.makePlan("threads");
    const later = f.post(42);
    const result = await f.engine.run(plan);
    assert.equal(result.confirmed, 2);
    assert.equal(f.ack.get(first.id), message(44));
    assert.ok(!f.ack.has(f.forum.id) || f.ack.get(f.forum.id) <= second.id);
    assert.deepEqual(f.engine.makePlan("threads").targets.map(t => t.id), [later.id]);
});

for (const restriction of ["excluded", "muted", "mention", "hidden", "archived", "removed"]) {
    test("a " + restriction + " sibling at dispatch prevents a broader forum update", async () => {
        const f = android(), keep = f.post(31), read = f.post(32);
        f.settings.includeMuted = false;
        f.settings.protectMentions = true;
        const plan = f.engine.makePlan("threads");
        switch (restriction) {
            case "excluded": f.settings.accounts[f.env.getAccountId()] = { channels: [keep.id] }; break;
            case "muted": f.muted.add(keep.id); break;
            case "mention": f.mentions.set(keep.id, 1); break;
            case "hidden": f.denied.add(keep.id); break;
            case "archived": keep.threadMetadata = { archived: true }; break;
            case "removed": f.channels.delete(keep.id); break;
        }
        const result = await f.engine.run(plan);
        assert.deepEqual([result.confirmed, result.skipped], [1, 1]);
        assert.deepEqual([...f.ack.keys()], [read.id]);
    });
}

test("a muted or excluded older post outside the plan stays NEW", async () => {
    const f = android(), keep = f.post(31), read = f.post(32);
    f.settings.accounts[f.env.getAccountId()] = { channels: [keep.id] };
    const result = await f.engine.run(f.engine.makePlan("servers"));
    assert.equal(result.confirmed, 1);
    assert.deepEqual([...f.ack.keys()], [read.id]);
    assert.equal(f.count(f.guildA, f.forum.id), 1);
});

test("without a tracked cursor the server join time limits NEW posts", async () => {
    const f = android(), fresh = f.post(31);
    f.stores.ReadStateStore.getTrackedAckMessageId = () => null;
    const guild = { id: f.guildA, joinedAt: new Date(0) };
    f.stores.GuildStore.getGuild = () => guild;
    assert.deepEqual(f.engine.makePlan("threads").targets.map(t => t.id), [fresh.id]);
    guild.joinedAt = new Date("2030-01-01");
    assert.equal(f.engine.makePlan("threads").total, 0);
    guild.joinedAt = undefined;
    assert.equal(f.engine.makePlan("threads").total, 0);
});

test("an incomplete parent inventory cannot advance the forum cursor", async () => {
    const f = android(), post = f.post(31);
    f.stores.ChannelStore.getAllThreadsForParent = () => [];
    const result = await f.engine.run(f.engine.makePlan("guild"));
    assert.equal(result.confirmed, 1);
    assert.deepEqual([...f.ack.keys()], [post.id]);
});

test("a dropped batch retries only pending threads and never double-counts", async () => {
    const f = android(), send = f.env.dispatch;
    f.unread.add(f.thread.id);
    f.unread.add(f.text.id);
    f.ack.set(f.thread.id, f.latest.get(f.thread.id)); // synthetic cursor, actual unread flag
    f.env.dispatch = payload => {
        if (payload.type === "BULK_ACK") f.sent.push(payload);
        else send(payload);
    };
    const result = await f.engine.run(f.engine.makePlan());
    assert.deepEqual([result.sent, result.confirmed, result.unconfirmed], [2, 1, 1]);
    assert.equal(f.unread.has(f.thread.id), false);
    assert.equal(f.unread.has(f.text.id), true);
    assert.equal(f.sent.filter(p => p.type === "CHANNEL_ACK").length, 1);
});

test("a stale parent read result falls back to the post, with a bounded retry", async () => {
    const f = android(), post = f.post(31);
    f.env.dispatch = action => f.sent.push(action);
    const result = await f.engine.run(f.engine.makePlan());
    assert.deepEqual(f.sent.map(p => p.channelId), [f.forum.id, post.id]);
    assert.deepEqual([result.sent, result.confirmed, result.unconfirmed], [1, 0, 1]);
    assert.equal(f.engine.makePlan("threads").total, 1);
});

test("a rejected forum action can still be completed precisely", async () => {
    const f = android(), post = f.post(31), send = f.env.dispatch;
    f.env.dispatch = action => {
        if (action.channelId === f.forum.id) throw new Error("Parent not supported");
        send(action);
    };
    const result = await f.engine.run(f.engine.makePlan("threads"));
    assert.deepEqual([result.sent, result.confirmed, result.failed], [1, 1, 0]);
    assert.deepEqual([...f.ack.keys()], [post.id]);
});

test("a failed exact action is reported without inventing an acknowledgement", async () => {
    const f = android(), post = f.post(33);
    f.env.dispatch = () => { throw new Error("offline"); };
    const result = await f.engine.run(f.engine.makePlan("selected", [post.id]));
    assert.deepEqual([result.sent, result.failed, result.confirmed], [0, 1, 0]);
    assert.deepEqual(result.failedIds, [post.id]);
});

for (const stop of ["cancel", "account", "disable", "exclude", "turn off threads"]) {
    test("recheck " + stop + " between individual read actions", async () => {
        const f = android(fixture({ sleep: () => betweenActions() })), first = f.post(31), second = f.post(32);
        const plan = f.engine.makePlan("selected", [first.id, second.id]);
        async function betweenActions() {
            if (stop === "cancel") f.engine.cancel();
            if (stop === "account") f.setAccount(id(901));
            if (stop === "disable") f.engine.dispose();
            if (stop === "exclude") f.settings.accounts[f.env.getAccountId()] = { channels: [second.id] };
            if (stop === "turn off threads") f.settings.includeThreads = false;
        }
        const result = await f.engine.run(plan);
        assert.deepEqual([...f.ack.keys()], [first.id]);
        assert.deepEqual([result.sent, result.skipped], [1, 1]);
        if (stop === "account" || stop === "disable") assert.equal(f.history.length, 0);
    });
}

test("a post acknowledged elsewhere during preview is never rolled backwards", async () => {
    const f = android(), post = f.post(34);
    const plan = f.engine.makePlan("threads");
    f.ack.set(f.forum.id, message(78));
    const result = await f.engine.run(plan);
    assert.equal(result.skipped, 1);
    assert.equal(f.sent.length, 0);
    assert.equal(f.ack.get(f.forum.id), message(78));
});

test("a selected post still clears with no parent ack API, and leaves newer posts alone", async () => {
    const f = android(), post = f.post(30);
    f.stores.SelectedChannelStore.getChannelId = () => post.id;
    delete f.stores.ActiveJoinedThreadsStore;
    const plan = f.engine.makePlan("current");
    f.post(31);
    const result = await f.engine.run(plan);
    assert.equal(result.confirmed, 1);
    assert.deepEqual([...f.ack.keys()], [post.id]);
    assert.equal(f.count(f.guildA, f.forum.id), 1);
});

test("a sticky sidebar recount refreshes the selected forum without sending extra IDs", async () => {
    const f = android(), read = f.post(31), keep = f.post(32);
    f.snapshot.set(f.forum.id, id(8));
    let cached = 2;
    const send = f.env.dispatch;
    f.stores.ActiveJoinedThreadsStore.getNewThreadCount = () => cached;
    f.env.dispatch = action => {
        send(action);
        if (action.type === "BULK_ACK") cached = f.count(f.guildA, f.forum.id);
    };
    const result = await f.engine.run(f.engine.makePlan("selected", [read.id]));
    assert.equal(result.confirmed, 1);
    assert.equal(cached, 1);
    assert.equal(f.sent.length, 2);
    assert.deepEqual(f.sent[1], { type: "BULK_ACK", channels: [] });
    assert.equal(f.ack.has(keep.id), false);
});

test("packaged Threads & posts only clears a 358.15 NEW badge and ignores chat", async () => {
    const p = pluginFixture(), f = android(p.f);
    f.post(111);
    f.unread.add(f.text.id);
    await p.init();
    const press = () => p.findButton(p.render(), "Threads & posts only").props.onPress();
    press();
    press();
    assert.equal(p.alerts.length, 1);
    p.alerts[0][3].onDismiss();
    press();
    assert.equal(p.alerts.length, 2);
    p.alerts[1][2][0].onPress();
    press();
    p.alerts[2][2][1].onPress();
    await new Promise(setImmediate);
    assert.equal(f.count(f.guildA, f.forum.id), 0);
    assert.ok(f.unread.has(f.text.id));
    assert.equal(p.findButton(p.render(), "Threads & posts only").props.disabled, true);
    assert.equal(p.saved.at(-1).history[0].confirmed, 1);
    assert.equal(p.saved.at(-1).history[0].unconfirmed, 0);
});

test("a reply-only media thread bypasses the bulk filter without clearing its parent", async () => {
    const f = android(), media = f.add(9, 16, f.guildA), post = f.post(30, media);
    f.opened.add(post.id);
    f.latest.set(post.id, message(91));
    f.stores.ReadStateStore.isForumPostUnread = key => key === post.id && !f.ack.has(key);
    const result = await f.engine.run(f.engine.makePlan("threads"));
    assert.equal(result.confirmed, 1);
    assert.deepEqual([...f.ack.entries()], [[post.id, message(91)]]);
});

test("the latest known reply in a private thread wins over a stale store value", async () => {
    const f = android(), thread = f.add(40, 12, f.guildA, { parent_id: f.text.id, last_message_id: message(42) });
    const plan = f.engine.makePlan("threads");
    thread.last_message_id = message(43);
    f.latest.set(thread.id, message(43));
    const result = await f.engine.run(plan);
    assert.equal(result.confirmed, 1);
    assert.equal(f.ack.get(thread.id), message(42));
    assert.ok(f.unread.has(thread.id));
});

test("a partially loaded guild uses only the known posts", async () => {
    const f = android(), post = f.post(31);
    f.stores.ActiveThreadsStore.hasLoaded = () => false;
    const result = await f.engine.run(f.engine.makePlan("threads"));
    assert.equal(result.confirmed, 1);
    assert.deepEqual([...f.ack.keys()], [post.id]);
});
