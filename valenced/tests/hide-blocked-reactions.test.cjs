'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, Renderer, ACCOUNT, BLOCKED, IGNORED, FRIEND, CHANNEL } =
  require('../../revenge-next/tests/next-harness.cjs');
const slug = 'hide-blocked-and-ignored-messages';
const heart = Object.freeze({ name: '❤️', id: null });
const custom = Object.freeze({ name: 'wave', id: '800000000000000008', animated: true });
const reaction = (count, extra = {}) => Object.freeze({ emoji: heart, count, burst_count: 0, me: false, ...extra });
const freeze = Object.freeze;

async function scene(t, rows, options = {}, late = false) {
  const w = createWorld(), reads = [], listeners = new Set(), pages = new Map();
  const id = w.messages[0].id;
  class Message { getChannelId() { return this.channel_id; } }
  const original = w.messages[0] = freeze(Object.assign(new Message(), w.messages[0], { reactions: freeze(rows) }));
  class ChatManager {
    constructor() { this.rows = []; this.previous = []; }
    getPreviousRows() { return this.previous; }
    createRow(row) { this.rows.push(row); return row; }
  }
  const manager = new ChatManager();
  w.addModule({ default: ChatManager }, 'modules/messages/native/renderer/ChatManager.tsx');
  const native = (reactions = original.reactions) => {
    manager.previous = manager.rows; manager.rows = [];
    return manager.createRow(freeze({ type: 1, changeType: 0,
      message: freeze({ id, channelId: CHANNEL, authorId: FRIEND, reactions }) }));
  };
  const reactors = {
    getReactions(...args) {
      assert.equal(this, reactors);
      reads.push(args);
      const key = [args[1], args[2].id ?? args[2].name, args[4]].join('/');
      if (!pages.has(key)) pages.set(key, new Map());
      return pages.get(key);
    },
    addChangeListener(fn) { listeners.add(fn); },
    removeChangeListener(fn) { listeners.delete(fn); },
    emitChange() { for (const fn of listeners) fn(); },
  };
  const rawRead = reactors.getReactions;
  if (!late) w.stores.MessageReactionsStore = reactors;
  const item = await w.start(slug, options);
  if (late) w.addModule({ default: reactors }, 'stores/MessageReactionsStore.tsx');
  const read = (emoji = heart, type = 0, mid = id) => reactors.getReactions(CHANNEL, mid, emoji, 100, type);
  const get = () => w.stores.MessageStore.getMessage(CHANNEL, id);
  const list = () => w.stores.MessageStore.getMessages(CHANNEL)[0];
  const event = (type, extra = {}) => w.dispatcher.dispatch(freeze({
    type: 'MESSAGE_REACTION_' + type, emoji: heart, messageId: id, channelId: CHANNEL, reactionType: 0, ...extra,
  }));
  t.after(async () => {
    for (const plugin of [...w.loaded.values()]) await w.stop(plugin);
    assert.equal(reactors.getReactions, rawRead);
    assert.equal(listeners.size, 0);
    assert.equal(w.timers.size + w.pathWaiters.size, 0);
    assert.equal(get(), original);
    assert.deepEqual(w.errors, []);
  });
  return { w, item, original, id, reads, reactors, get, list, read, native, event };
}

test('single blocked heart disappears from the chat, the native row and the reactor sheet', async t => {
  const f = await scene(t, [reaction(1)]);
  assert.equal(f.get(), f.original);
  const map = f.read();
  map.set(BLOCKED, f.w.users[BLOCKED]);
  assert.equal(f.read().size, 0);
  assert.equal(map.size, 1);
  assert.equal(f.get().reactions.length, 0);
  assert.equal(f.list(), f.get());
  assert.equal(f.list().getChannelId(), CHANNEL);
  const row = f.native();
  assert.equal(row.message.reactions.length, 0);
  assert.equal(row.changeType, 2);
  assert.equal(f.original.reactions[0].count, 1);
  delete f.w.relationships[BLOCKED]; f.w.stores.RelationshipStore.emitChange();
  assert.equal(f.read(), map);
  assert.equal(f.get(), f.original);
  assert.equal(f.native().changeType, 2);
});

test('older count-only messages resolve asynchronously in the selected chat with a late store', async t => {
  const f = await scene(t, [reaction(1)], {}, true);
  f.get(); f.list(); await f.w.advance(2000);
  assert.equal(f.reads.length, 0, 'background reads of history must not request users');
  f.native(); f.native(); await f.w.advance(200);
  assert.deepEqual(f.reads, [[CHANNEL, f.id, heart, 100, 0]]);
  const map = f.read();
  map.set(BLOCKED, f.w.users[BLOCKED]);
  f.reactors.emitChange();
  await f.w.advance(5);
  assert.equal(f.native().message.reactions.length, 0);
  assert.equal(f.list().reactions.length, 0);
  await f.w.advance(5000);
  assert.equal(f.reads.length, 2);
  assert.equal(map.get(BLOCKED).id, BLOCKED);
});

test('mixed users, duplicated pages and transformed emoji keep the visible total and native metadata', async t => {
  const f = await scene(t, [reaction(3, { me: true, count_details: freeze({ normal: 3, burst: 0 }) })]);
  const users = freeze([f.w.users[BLOCKED], f.w.users[FRIEND], f.w.users[ACCOUNT]]);
  await f.event('ADD_USERS', { users });
  await f.event('ADD_USERS', { users: [f.w.users[BLOCKED]] });
  await f.event('ADD', { userId: BLOCKED, emoji: { name: '❤' } });
  const visible = f.get().reactions[0];
  assert.equal(visible.count, 2);
  assert.equal(visible.count_details.normal, 2);
  assert.equal(visible.me, true);
  const transformed = freeze({ ...visible, emoji: freeze({ ...heart, src: 'local image' }) });
  const row = f.native(freeze([transformed]));
  assert.equal(row.message.reactions[0].count, 2);
  assert.equal(row.message.reactions[0].emoji.src, 'local image');
  assert.equal(f.original.reactions[0].count_details.normal, 3);
  assert.equal(users.length, 3);
  await f.event('REMOVE', { userId: BLOCKED });
  assert.equal(f.get(), f.original);
});

test('normal and burst counts stay independent, custom emojis match by ID, votes are unchanged', async t => {
  const vote = reaction(0, { count_details: { vote: 3 }, me_vote: true });
  const f = await scene(t, [reaction(2, { burst_count: 1, me: true }), reaction(1, { emoji: custom }), vote]);
  await f.event('ADD', { userId: BLOCKED, reactionType: 1 });
  await f.event('ADD', { userId: IGNORED, emoji: { id: custom.id, name: 'old-name' } });
  await f.event('ADD', { userId: BLOCKED, reactionType: 2 });
  assert.equal(f.get().reactions[0].count, 2);
  assert.equal(f.get().reactions[0].burst_count, 0);
  assert.equal(f.get().reactions[1], vote);
  assert.equal(f.get().reactions.length, 2);
  await f.event('ADD_MANY', { reactions: [{ userId: BLOCKED, emoji: heart }, { userId: FRIEND, emoji: heart }] });
  assert.equal(f.get().reactions[0].count, 1);
  const poll = f.read(heart, 2);
  poll.set(BLOCKED, f.w.users[BLOCKED]);
  assert.equal(f.read(heart, 2), poll);
  await f.event('REMOVE_EMOJI');
  assert.equal(f.get().reactions[0], f.original.reactions[0]);
  await f.event('REMOVE_ALL');
  assert.equal(f.get(), f.original);
});

test('account, message and emoji boundaries prevent stale hidden counts', async t => {
  const f = await scene(t, [reaction(1), reaction(1, { emoji: custom })]);
  await f.event('ADD', { userId: BLOCKED, messageId: '900000000000000500' });
  assert.equal(f.get(), f.original);
  await f.event('ADD', { userId: BLOCKED });
  assert.equal(f.list().reactions[0].emoji, custom);
  await f.w.dispatcher.dispatch({ type: 'CONNECTION_OPEN' });
  assert.equal(f.get(), f.original);
  await f.event('ADD', { userId: IGNORED });
  await f.w.dispatcher.dispatch({ type: 'LOGOUT' });
  assert.equal(f.get(), f.original);
});

test('whitelisting, ignored preference and my own reactions override a hidden match', async t => {
  const f = await scene(t, [reaction(1), reaction(1, { emoji: custom, me: true })],
    { whitelistEnabled: true, whitelistedIds: [BLOCKED], ignored: false });
  await f.event('ADD', { userId: BLOCKED });
  await f.event('ADD', { userId: IGNORED, emoji: custom });
  const map = f.read();
  map.set(BLOCKED, f.w.users[BLOCKED]); map.set(IGNORED, f.w.users[IGNORED]);
  assert.equal(f.read(), map);
  assert.equal(f.get(), f.original);
  f.native(); await f.w.advance(8000);
  assert.ok(f.reads.every(args => args[2] !== custom));
});

test('stored off switch restores all reactions and disables lookups', async t => {
  const f = await scene(t, [reaction(1)], { hideReactions: false });
  await f.event('ADD', { userId: BLOCKED });
  assert.equal(f.list(), f.original);
  f.native(); await f.w.advance(2000);
  assert.equal(f.reads.length, 0);
  const ui = await f.w.render(f.item);
  const toggle = () => ui.root.findAll(n => n.type === 'Switch' && n.props.accessibilityLabel === 'Hide their reactions')[0];
  assert.equal(toggle().props.value, false);
  await Renderer.act(async () => toggle().props.onValueChange(true));
  assert.equal(f.list().reactions.length, 0);
  await Renderer.act(async () => toggle().props.onValueChange(false));
  assert.equal(f.get(), f.original);
  assert.equal(f.item.api.jsonStorage.cache.hideReactions, false);
  await Renderer.act(async () => ui.unmount());
});

test('lookups are spaced, skip votes and stop on channel changes or unload', async t => {
  const f = await scene(t, [reaction(1), reaction(2, { emoji: custom, burst_count: 1 }), reaction(1, { me_vote: false })]);
  f.native();
  await f.w.advance(900);
  assert.equal(f.reads.length, 1);
  await f.w.advance(600);
  assert.equal(f.reads.length, 2);
  f.w.stores.SelectedChannelStore.getChannelId = () => 'other';
  await f.w.advance(3000);
  assert.equal(f.reads.length, 2);
  f.w.stores.SelectedChannelStore.getChannelId = () => CHANNEL;
  f.native(); await f.w.stop(f.item);
  await f.w.advance(3000);
  assert.equal(f.reads.length, 2);
});

test('no background requests, cross-account counts or lookups when nobody is hidden', async t => {
  const f = await scene(t, [reaction(1)]);
  f.native();
  f.w.RN.AppState.currentState = 'background';
  await f.w.advance(3000);
  assert.equal(f.reads.length, 0);
  f.w.RN.AppState.currentState = 'active';
  await f.event('ADD', { userId: BLOCKED });
  assert.equal(f.get().reactions.length, 0);
  f.w.setAccount(FRIEND);
  assert.equal(f.get(), f.original);
  delete f.w.relationships[BLOCKED];
  delete f.w.relationships[IGNORED];
  f.w.stores.RelationshipStore.getIgnoredIDs = () => [];
  f.w.stores.RelationshipStore.emitChange();
  f.native(); await f.w.advance(3000);
  assert.equal(f.reads.length, 0);
});

test('a partial page subtracts only identified people, preserving the unknown and own reactions', async t => {
  const f = await scene(t, [reaction(145, { me: true }), reaction(1, { emoji: custom, me: true })]);
  await f.event('ADD_USERS', { users: [f.w.users[BLOCKED], f.w.users[FRIEND]] });
  await f.event('ADD', { userId: BLOCKED, emoji: custom });
  assert.equal(f.get().reactions[0].count, 144);
  assert.equal(f.get().reactions[1].count, 1);
  await f.event('ADD_USERS', { users: [f.w.users[IGNORED]] });
  assert.equal(f.get().reactions[0].count, 143);
  assert.equal(f.get().reactions[0].me, true);
});

test('combined API totals, embedded reactor IDs and missing reactor data are handled without mutation', async t => {
  const details = freeze({ normal: 2, burst: 1 });
  const original = freeze({ emoji: custom, count: 3, count_details: details,
    users: freeze([BLOCKED, FRIEND]), burst_users: freeze([IGNORED]) });
  const f = await scene(t, [original, reaction(6)]);
  const [shown, other] = f.list().reactions;
  assert.equal(shown.count, 1);
  assert.equal(shown.count_details.normal, 1);
  assert.equal(shown.count_details.burst, 0);
  assert.deepEqual([...shown.users], [FRIEND]);
  assert.equal(original.count_details.burst, 1);
  assert.equal(other.count, 6);
});
