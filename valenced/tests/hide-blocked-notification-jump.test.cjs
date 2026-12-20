'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, ACCOUNT, CHANNEL, GUILD, BLOCKED, IGNORED, FRIEND } = require('../../revenge-next/tests/next-harness.cjs');
const { installChatButtonsHost } = require('./chat-buttons-fixture.cjs');
const slug = 'hide-blocked-and-ignored-messages';
const first = '900000000000000011', second = '900000000000000012', third = '900000000000000013';
const other = '300000000000000002';

async function fixture(t, options = {}) {
  const w = createWorld();
  const { patches } = installChatButtonsHost(w);
  const row = (id, author, changes = {}) => Object.freeze({
    id, channel_id: CHANNEL, guild_id: GUILD, author: w.users[author], type: 0,
    blocked: author === BLOCKED, ignored: author === IGNORED,
    mentions: [w.users[ACCOUNT], w.users[IGNORED]], content: '<@' + ACCOUNT + '> <@' + IGNORED + '> group ping',
    ...changes,
  });
  const one = row(first, BLOCKED), two = row(second, BLOCKED), three = row(third, IGNORED);
  w.messages.splice(0, w.messages.length, one, two, three);
  const list = { _array: w.messages, _map: new Map(w.messages.map(m => [m.id, m])), ready: true,
    hasMoreBefore: true, hasMoreAfter: false };
  const store = w.stores.MessageStore;
  store.getMessages = () => list;
  const notice = message => Object.freeze({ id: 'inbox-' + message.id, type: 'mention',
    message_channel_id: message.channel_id, guild_id: GUILD, message });
  const items = Object.freeze([notice(one), notice(two), notice(three)]);
  w.stores.NotificationCenterItemsStore = { get items() { return items; }, emitChange() {} };
  let route = 'notifications';
  w.navigation.getCurrentRoute = () => ({ name: route });
  const router = { transitionToGuild(guild, channel, id, extra) {
    assert.equal(this, router);
    list.jumpTargetId = id;
    route = 'channel';
    return extra;
  } };
  const transition = router.transitionToGuild;
  class ChatManager {
    rows = [];
    createRow(value) { this.rows.push(value); return value; }
  }
  const createRow = ChatManager.prototype.createRow;
  const jsx = w.U.react.ReactJSXRuntime.jsx;
  const imports = new Set(), initialized = new Map();
  w.U.discord.utils.modules.metro = { subscriptions: { onModuleFinishedImporting(fn) {
    imports.add(fn); return () => imports.delete(fn);
  } } };
  w.U.modules.metro.onModuleInitialized = (id, fn) => {
    initialized.set(id, fn); return () => initialized.delete(id);
  };
  function importRow(module, path) {
    const id = w.modules.length;
    for (const cb of imports) cb(id, path);
    w.addModule(module, path);
    initialized.get(id)?.(id, module);
  }
  const item = await w.start(slug, options);
  w.addModule(router, 'modules/routing/router_utils.tsx');
  w.addModule({ default: ChatManager }, 'modules/messages/native/renderer/ChatManager.tsx');
  function press(n, handler = () => router.transitionToGuild(GUILD, CHANNEL, n.message.id, 'opened')) {
    return w.U.react.ReactJSXRuntime.jsx(w.RN.Pressable, { notification: n, onPress: handler }).props.onPress();
  }
  const read = () => store.getMessages(CHANNEL);
  const shown = () => read()._array.map(m => m.id);
  t.after(async () => {
    if (w.loaded.has(slug)) await w.stop(w.loaded.get(slug));
    assert.equal(router.transitionToGuild, transition);
    assert.equal(ChatManager.prototype.createRow, createRow);
    assert.equal(w.U.react.ReactJSXRuntime.jsx, jsx);
    assert.equal(w.timers.size, 0);
    assert.equal(w.pathWaiters.size, 0);
    assert.equal(imports.size + initialized.size, 0);
    assert.equal(patches.size, 0);
    assert.deepEqual(w.errors, []);
  });
  return { w, row, notice, store, list, one, two, three, items, press, read, shown, item, router, importRow,
    manager: new ChatManager(), route: value => { route = value; } };
}

test('with name filters off a tapped ping keeps the original group mentions', async t => {
  const f = await fixture(t, { hidePingNames: false, removeMentions: false });
  const { w, store, items, list } = f;
  assert.deepEqual(f.shown(), []);
  assert.equal(w.stores.NotificationCenterItemsStore.items, items);
  assert.deepEqual(f.shown(), []);
  assert.equal(f.press(items[0]), 'opened');
  assert.deepEqual(f.shown(), [first]);
  const message = f.read()._array[0];
  assert.equal(message.blocked, false);
  assert.equal(message.content, f.one.content);
  assert.equal(store.getMessage(CHANNEL, first).content, f.one.content);
  assert.equal(store.getMessage(CHANNEL, second), f.two);
  assert.equal(f.read()._map.get(first), message);
  assert.equal(f.read()._map.has(second), false);
  assert.equal(list._map.get(first).blocked, true);
  assert.equal(w.stores.RelationshipStore.isBlocked(BLOCKED), true);
  assert.equal(w.stores.RelationshipStore.isIgnored(IGNORED), true);
  assert.equal(w.calls.some(([op]) => ['unblock','http','ack','markRead'].includes(op)), false);
  assert.deepEqual(Array.from(f.item.api.jsonStorage.cache.whitelistedIds), []);
  f.press(items[2]);
  assert.deepEqual(f.shown(), [third]);
  assert.equal(f.read()._array[0].ignored, false);
  assert.equal(f.three.ignored, true);
});

test('a masked inbox ping still opens only its message and honours mention filtering in both chat paths', async t => {
  const f = await fixture(t);
  const inbox = f.w.stores.NotificationCenterItemsStore.items;
  assert.equal(inbox[0].message.author.globalName, 'Hidden user');
  assert.equal(inbox[0].message.author.id, BLOCKED);
  assert.equal(inbox[0].message.content, '<@' + ACCOUNT + '> group ping');
  assert.equal(inbox[2].message.author.username, 'Hidden user');
  assert.equal(f.items[0].message.author.username, 'blocked');
  assert.deepEqual(f.shown(), []);
  assert.equal(f.press(inbox[0]), 'opened');
  assert.deepEqual(f.shown(), [first]);
  const row = f.read()._array[0];
  assert.equal(row.content, '<@' + ACCOUNT + '>  group ping');
  assert.equal(f.store.getMessage(CHANNEL, first), row);
  assert.equal(f.store.getMessage(CHANNEL, second).content.includes(IGNORED), false);
  assert.equal(row.blocked, false);
  assert.equal(f.read()._map.get(first), row);
  assert.ok(f.one.content.includes(IGNORED));
  assert.deepEqual(Array.from(row.mentions, user => user.id), [ACCOUNT]);
  assert.equal(f.w.stores.RelationshipStore.isBlocked(BLOCKED), true);
  await f.w.dispatcher.dispatch({ type: 'CHANNEL_SELECT', channelId: other });
  assert.deepEqual(f.shown(), []);
});

test('a lazy Android notification row can create its own tap handler without exposing its siblings', async t => {
  const f = await fixture(t);
  f.route('MainTabs');
  const { React, RN } = f.w;
  const h = React.createElement;
  const row = { default: React.memo(function NotificationCenterMentionRow({ item }) {
    return h(RN.View, null, h(RN.Pressable, {
      onPress() { return f.shown(); },
      onLongPress() { return item.message.id; },
    }));
  }) };
  const original = row.default.type;
  f.importRow(row, 'modules/notification_center/native/rows/NotificationCenterMentionRow.tsx');
  const button = row.default.type({ item: f.items[1] }).props.children;
  assert.equal(button.props.onLongPress(), second);
  assert.deepEqual(f.shown(), []);
  assert.deepEqual(button.props.onPress(), [second]);
  await f.w.stop(f.item);
  assert.equal(row.default.type, original);
  assert.deepEqual(button.props.onPress(), [first, second, third]);
});

test('cancelled, failed and expired taps leave no exception for a later visit', async t => {
  const f = await fixture(t);
  f.route('MainTabs');
  assert.equal(f.press(f.items[0], () => false), false);
  assert.deepEqual(f.shown(), []);
  assert.throws(() => f.press(f.items[0], () => { throw Error('failed'); }), /failed/);
  assert.deepEqual(f.shown(), []);
  await assert.rejects(f.press(f.items[1], async () => { throw Error('cancelled'); }), /cancelled/);
  assert.deepEqual(f.shown(), []);
  f.press(f.items[0], () => undefined);
  await f.w.advance(16000);
  assert.deepEqual(f.shown(), []);
});

test('a notification carrying only IDs must match a real direct mention, even for native-only rows', async t => {
  const f = await fixture(t);
  const click = () => f.w.dispatcher.dispatch({ type: 'NOTIFICATION_CENTER_ITEM_CLICKED',
    item: { message_id: first, message_channel_id: CHANNEL } });
  const row = { type: 1, message: { id: first, channelId: CHANNEL, authorId: BLOCKED } };
  f.w.messages[0] = f.row(first, BLOCKED, { mentions: [], content: '@everyone' });
  await click();
  f.manager.createRow(row);
  assert.deepEqual(f.manager.rows, []);
  f.w.messages[0] = f.one;
  await click();
  f.manager.createRow(row);
  assert.deepEqual(f.manager.rows.map(r => r.message.id), [first]);
});

test('native blocked and ignored groups unwrap only the ping, including a one-message group', async t => {
  const f = await fixture(t);
  const child = m => Object.freeze({ type: 1, changeType: 0, message: Object.freeze({
    id: m.id, channelId: CHANNEL, authorId: m.author.id, isFirst: false,
  }) });
  const a = child(f.one), b = child(f.two), c = child(f.three);
  const group = (type, ...children) => Object.freeze({ type, content: Object.freeze(children) });
  f.press(f.items[1]);
  f.manager.createRow(group(2, a, b, group(6, c)));
  assert.deepEqual(f.manager.rows.map(r => [r.message.id, r.message.isFirst, r.changeType]), [[second, true, 2]]);
  f.press(f.items[2]);
  f.manager.createRow(group(6, c));
  f.manager.createRow(b);
  f.manager.createRow(c);
  assert.deepEqual(f.manager.rows.map(r => r.message.id), [second, third, third]);
  assert.equal(b.message.isFirst, false);
});

test('an inbox transition with no row callback can match a stored ping, ordinary jumps cannot', async t => {
  const f = await fixture(t);
  f.route('search');
  f.router.transitionToGuild(GUILD, CHANNEL, first);
  assert.deepEqual(f.shown(), []);
  f.route('notifications');
  f.router.transitionToGuild(GUILD, CHANNEL, second);
  assert.deepEqual(f.shown(), [second]);
  f.router.transitionToGuild(GUILD, CHANNEL, third);
  assert.deepEqual(f.shown(), []);
  f.router.transitionToGuild(GUILD, CHANNEL, second);
  assert.deepEqual(f.shown(), []);
});

test('the message action requires both Notifications and the exact inbox entry', async t => {
  const f = await fixture(t);
  const actions = { jumpToMessage({ messageId }) {
    assert.equal(this, actions);
    f.list.jumpTargetId = messageId;
    return f.shown();
  } };
  const original = actions.jumpToMessage;
  f.w.addModule({ default: actions }, 'actions/MessageActionCreators.tsx');
  delete f.w.stores.NotificationCenterItemsStore;
  f.w.addModule({ default: { getMentions: () => new Map([[first, f.one]]) } }, 'modules/inbox/RecentMentionsStore.tsx');
  const jump = (messageId, channelId = CHANNEL) => actions.jumpToMessage({ messageId, channelId });
  f.route('chat');
  assert.deepEqual(jump(first), []);
  f.route('notifications');
  assert.deepEqual(jump(second), []);
  assert.deepEqual(jump(first, other), []);
  assert.deepEqual(jump(first), [first]);
  f.route('chat');
  assert.deepEqual(jump(first), [first]);
  await f.w.stop(f.item);
  assert.equal(actions.jumpToMessage, original);
});

test('receiving, reading, searching and jumping to a ping never enable the exception on their own', async t => {
  const { w, list, items, shown } = await fixture(t);
  for (const event of [
    { type: 'MESSAGE_CREATE', message: items[0].message }, { type: 'NOTIFICATION_CREATE', item: items[0] },
    { type: 'NOTIFICATION_CENTER_ITEM_MARK_READ', item: items[0] }, { type: 'CHANNEL_SELECT', channelId: CHANNEL },
    { type: 'MESSAGE_JUMP', channelId: CHANNEL, messageId: first },
    { type: 'LOAD_MESSAGES_AROUND_SUCCESS', channelId: CHANNEL, around: first, messages: w.messages },
  ]) {
    list.jumpTargetId = first;
    await w.dispatcher.dispatch(event);
    assert.deepEqual(shown(), []);
  }
});

test('direct ping only, excluding roles, everyone, automatic reply mentions and reactions', async t => {
  const f = await fixture(t);
  f.route('channel');
  for (const changes of [
    { mentions: [], content: '@everyone' },
    { mentions: [], mention_roles: [ACCOUNT], content: '<@&' + ACCOUNT + '>' },
    { mentions: [f.w.users[FRIEND]], content: '<@' + FRIEND + '>' },
    { type: 19, mentions: [f.w.users[ACCOUNT]], content: 'plain reply' },
    { mentions: [], content: 'quoted', referenced_message: f.one },
  ]) {
    const message = f.row(first, BLOCKED, changes);
    f.w.messages[0] = message;
    f.press(f.notice(message));
    assert.deepEqual(f.shown(), []);
  }
  f.w.messages[0] = f.one;
  f.press({ ...f.items[0], type: 'reaction' });
  assert.deepEqual(f.shown(), []);
});

test('a ping waiting for an uncached message works after native loading and ignores old responses', async t => {
  const f = await fixture(t);
  f.w.messages.length = 0;
  f.route('channel');
  f.press(f.items[0]);
  f.press(f.items[1]);
  await f.w.dispatcher.dispatch({ type: 'LOAD_MESSAGES_AROUND_SUCCESS', channelId: CHANNEL, around: first, messages: [f.one] });
  f.w.messages.push(f.one);
  assert.deepEqual(f.shown(), []);
  await f.w.dispatcher.dispatch({ type: 'LOAD_MESSAGES_AROUND_SUCCESS', channelId: CHANNEL, around: second, messages: [f.two] });
  f.w.messages.push(f.two);
  assert.deepEqual(f.shown(), [second]);
});

for (const reason of ['other channel', 'normal entry', 'same link', 'search', 'present', 'delete', 'account', 'logout', 'restart']) {
  test('the one-message exception ends on ' + reason, async t => {
    const f = await fixture(t);
    f.press(f.items[0]);
    assert.deepEqual(f.shown(), [first]);
    if (reason === 'other channel') {
      await f.w.dispatcher.dispatch({ type: 'CHANNEL_SELECT', channelId: other });
      await f.w.dispatcher.dispatch({ type: 'CHANNEL_SELECT', channelId: CHANNEL });
    }
    if (reason === 'normal entry') f.router.transitionToGuild(GUILD, CHANNEL);
    if (reason === 'same link') f.router.transitionToGuild(GUILD, CHANNEL, first);
    if (reason === 'search') {
      const preview = { fetchMessages() {} };
      f.w.addModule({ default: preview }, 'actions/native/MessagePreviewActionCreators.tsx');
      preview.fetchMessages(CHANNEL, first);
    }
    if (reason === 'present') await f.w.dispatcher.dispatch({ type: 'JUMP_TO_PRESENT', channelId: CHANNEL });
    if (reason === 'delete') await f.w.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: first });
    if (reason === 'account') { f.w.setAccount(FRIEND); f.w.setAccount(ACCOUNT); }
    if (reason === 'logout') await f.w.dispatcher.dispatch({ type: 'LOGOUT' });
    if (reason === 'restart') { await f.w.stop(f.item); await f.w.start(slug, f.item.api.jsonStorage.cache); }
    assert.deepEqual(f.shown(), []);
  });
}

test('notification taps do not override the separate hidden-server setting', async t => {
  const f = await fixture(t, { hiddenServerIds: [GUILD], hideServerPings: false });
  f.press(f.items[0]);
  assert.deepEqual(f.shown(), []);
});
