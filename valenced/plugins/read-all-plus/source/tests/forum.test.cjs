"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, id, message } = require("./fixtures.cjs");
const { pluginFixture } = require("./plugin-fixture.cjs");

const ids = plan => plan.targets.map(target => target.id).sort();
function withPosts(f = fixture()) {
    const { stores: s, guildA, forum } = f;
    forum.name = "general-art";
    const media = f.add(9, 16, guildA, { name: "gallery" });
    const post = f.add(10, 11, guildA, { name: "Sketch", parent_id: forum.id });
    const reply = f.add(11, 11, guildA, { name: "Photos", parent_id: media.id });
    // A NEW starter without replies and a media post with unread replies.
    // Neither is joined or returned by the normal unread check.
    f.unread.delete(post.id);
    f.unread.delete(reply.id);
    f.latest.delete(post.id);
    s.ReadStateStore.isNewForumThread = (key, parent, guild) =>
        key === post.id && parent === forum.id && guild?.id === guildA && !f.ack.has(key);
    s.ReadStateStore.isForumPostUnread = key => key === reply.id && f.ack.get(key) !== f.latest.get(key);
    s.ActiveJoinedThreadsStore.getActiveUnjoinedThreadsForGuild = gid => gid === guildA ?
        { [forum.id]: { [post.id]: { channel: post } } } : {};
    s.ActiveThreadsStore = { getThreadsForGuild: gid => gid === guildA ? new Map([[media.id, new Set([reply.id])]]) : null };
    return Object.assign(f, { post, reply, media });
}

test("NEW starters and unread media replies each get one exact channel acknowledgement", async () => {
    const f = withPosts();
    f.stores.ChannelStore.getAllThreadsForGuild = gid => gid === f.guildA ? [f.thread, f.post, f.reply] : [];
    f.stores.ForumActivePostStore = { getCurrentThreadIds: () => [f.post.id, f.reply.id] };
    const plan = f.engine.makePlan("threads");
    assert.equal(plan.posts, 2);
    assert.equal(plan.threads, 3);
    assert.equal(plan.total, 3);
    assert.deepEqual(ids(plan), [f.thread.id, f.post.id, f.reply.id].sort());
    const result = await f.engine.run(plan);
    assert.equal(result.confirmed, 3);
    assert.equal(f.sent.length, 1);
    assert.deepEqual(f.sent[0].channels.find(c => c.channelId === f.post.id),
        { channelId: f.post.id, messageId: f.post.id, readStateType: 0 });
    assert.equal(f.ack.get(f.reply.id), message(11));
    assert.equal(f.ack.has(f.forum.id), false);
    assert.equal(f.ack.has(f.media.id), false);
    assert.equal(f.engine.makePlan("threads").total, 0);
});

test("all, server, DM, individual, current forum/media and open thread scopes stay distinct", () => {
    const f = withPosts(), e = f.engine;
    for (const scope of ["all", "servers", "guild"]) assert.equal(e.makePlan(scope).posts, 2);
    assert.equal(e.makePlan("guild", [], f.guildB).posts, 0);
    assert.equal(e.makePlan("dms").threads, 0);
    assert.deepEqual(ids(e.makePlan("selected", [f.post.id])), [f.post.id]);
    const sibling = f.add(12, 11, f.guildA, { parent_id: f.forum.id });
    f.stores.ChannelStore.getAllThreadsForParent = pid => pid === f.forum.id ? [sibling] : [];
    const current = channel => {
        f.stores.SelectedChannelStore.getChannelId = () => channel.id;
        return ids(e.makePlan("current"));
    };
    assert.deepEqual(current(f.forum), [f.post.id, sibling.id].sort());
    assert.deepEqual(current(f.media), [f.reply.id]);
    assert.deepEqual(current(f.post), [f.post.id]);
    assert.deepEqual(current(f.text), [f.text.id]);
});

test("parent, feed and channel stores each supply unjoined posts without the joined store", () => {
    const f = withPosts(), s = f.stores;
    delete s.ActiveJoinedThreadsStore;
    delete s.ActiveThreadsStore;
    const check = () => assert.deepEqual(ids(f.engine.makePlan("threads")), [f.post.id]);
    s.ForumActivePostStore = { getCurrentThreadIds: () => [f.post.id, id(990)] };
    check();
    delete s.ForumActivePostStore;
    s.ActiveThreadsStore = { getThreadsForParent: (gid, pid) =>
        gid === f.guildA && pid === f.forum.id ? { [f.post.id]: true } : {} };
    check();
    delete s.ActiveThreadsStore;
    s.ChannelStore.getAllThreadsForGuild = gid => gid === f.guildA ? [f.post] : null;
    check();
    s.ChannelStore.getAllThreadsForGuild = () => { throw new Error("loading"); };
    s.ChannelStore.getAllThreadsForParent = pid => pid === f.forum.id ? [{ thread: f.post }] : null;
    check();
});

test("unopened posts respect the tracked parent cursor and guild join date", () => {
    const f = withPosts(), rs = f.stores.ReadStateStore;
    const guild = { id: f.guildA, joinedAt: new Date(0) };
    f.stores.GuildStore.getGuild = () => guild;
    rs.isNewForumThread = () => false;
    rs.hasOpenedThread = key => key !== f.post.id;
    rs.getTrackedAckMessageId = pid => pid === f.forum.id ? id(9) : null;
    const count = () => f.engine.makePlan("selected", [f.post.id]).total;
    assert.equal(count(), 1);
    guild.joinedAt = new Date("2030-01-01");
    assert.equal(count(), 0);
    guild.joinedAt = new Date(0);
    rs.getTrackedAckMessageId = () => f.post.id;
    assert.equal(count(), 0);
    rs.getTrackedAckMessageId = () => id(9);
    rs.hasOpenedThread = () => true;
    assert.equal(count(), 0);
});

test("a stale cursor and false hasUnread cannot confirm a persistent NEW or reply marker", async () => {
    const f = withPosts();
    f.stores.ReadStateStore.isNewForumThread = key => key === f.post.id;
    f.stores.ReadStateStore.isForumPostUnread = key => key === f.reply.id;
    f.ack.set(f.post.id, f.post.id);
    const result = await f.engine.run(f.engine.makePlan("selected", [f.post.id, f.reply.id]));
    assert.equal(result.sent, 2);
    assert.equal(result.confirmed, 0);
    assert.equal(result.unconfirmed, 2);
});

test("a later reply stays unread and the queue never advances past the preview", async () => {
    const f = withPosts();
    f.reply.lastMessageId = message(20);
    const plan = f.engine.makePlan("selected", [f.reply.id]);
    f.latest.set(f.reply.id, message(21));
    const result = await f.engine.run(plan);
    assert.equal(f.ack.get(f.reply.id), message(20));
    assert.equal(result.confirmed, 1);
    assert.equal(f.engine.makePlan("selected", [f.reply.id]).total, 1);
});

test("exclusions, muted parents and mention protection cover posts individually", async () => {
    const f = withPosts();
    const account = f.settings.accounts[f.env.getAccountId()] = { channels: [f.forum.id], guilds: [] };
    f.stores.UserGuildSettingsStore.isGuildOrCategoryOrChannelMuted = () => false;
    f.settings.includeMuted = false;
    f.muted.add(f.media.id);
    const plan = () => f.engine.makePlan("selected", [f.post.id, f.reply.id]);
    assert.deepEqual(plan().skipped, { Excluded: 1, Muted: 1 });
    account.channels = [f.post.id];
    f.muted.clear();
    f.settings.protectMentions = true;
    f.mentions.set(f.reply.id, 1);
    assert.deepEqual(plan().skipped, { Excluded: 1, "Mentions protected": 1 });
    account.channels = [];
    account.guilds = [f.guildA];
    assert.deepEqual(plan().skipped, { Excluded: 2 });
    account.guilds = [];
    f.settings.includeThreads = false;
    assert.deepEqual(plan().skipped, { "Threads disabled": 2 });
    f.settings.includeThreads = true;
    const result = await f.engine.run(plan());
    assert.equal(result.confirmed, 1);
    assert.deepEqual([...f.ack.keys()], [f.post.id]);
});

test("skips archived and hidden posts and rechecks before dispatch", async () => {
    const f = withPosts();
    f.post.thread_metadata = { archived: true };
    f.denied.add(f.media.id);
    assert.equal(f.engine.makePlan("all").posts, 0);
    f.post.thread_metadata.archived = false;
    f.denied.clear();
    const plan = f.engine.makePlan("selected", [f.post.id, f.reply.id]);
    assert.equal(plan.total, 2);
    f.denied.add(f.forum.id);
    f.reply.isArchivedThread = () => true;
    const result = await f.engine.run(plan);
    assert.equal(result.skipped, 2);
    assert.equal(f.sent.length, 0);
});

test("active announcement, public and private text threads appear without a forum badge", () => {
    const f = fixture();
    const threads = [10, 11, 12].map(type => f.add(type, type, f.guildA, { parent_id: f.text.id }));
    f.stores.ChannelStore.getAllThreadsForGuild = gid => gid === f.guildA ? threads : [];
    assert.equal(f.engine.makePlan("threads").total, 4);
    f.denied.add(threads[2].id);
    const plan = f.engine.makePlan("threads");
    assert.equal(plan.posts, 0);
    assert.deepEqual(ids(plan), [f.thread.id, threads[0].id, threads[1].id].sort());
});

test("packaged quick action previews posts separately and only clears threads and posts", async () => {
    const p = pluginFixture(), f = withPosts(p.f);
    await p.init();
    p.findButton(p.render(), "Threads & posts only").props.onPress();
    assert.match(p.alerts[0][0], /3 conversations/);
    assert.match(p.alerts[0][1], /2 forum\/media posts · 1 thread/);
    assert.equal(f.sent.length, 0);
    p.alerts[0][2][1].onPress();
    await new Promise(setImmediate);
    assert.deepEqual([...f.ack.keys()].sort(), [f.post.id, f.reply.id, f.thread.id].sort());
    assert.equal(p.findButton(p.render(), "Threads & posts only").props.disabled, true);
});

test("channel picker labels NEW posts, searches by parent and saves a forum exclusion", async () => {
    const p = pluginFixture(), f = withPosts(p.f);
    await p.init();
    const tap = name => p.findButton(p.render(), name).props.onPress();
    tap("Channels");
    tap("Threads");
    assert.match(p.textContent(p.render()), /Media post · #gallery/);
    p.allNodes(p.render()).find(n => n.type === "TextInput").props.onChangeText("general-art");
    assert.match(p.textContent(p.render()), /Forum post · #general-art · NEW/);
    assert.doesNotMatch(p.textContent(p.render()), /Photos/);
    tap("Exclusions");
    tap("Conversations");
    const toggle = p.allNodes(p.render()).find(n => n.type === "Switch" && n.props.accessibilityLabel === "#general-art");
    toggle.props.onValueChange(true);
    await new Promise(setImmediate);
    assert.deepEqual(p.saved.at(-1).accounts[f.env.getAccountId()].channels, [f.forum.id]);
});
