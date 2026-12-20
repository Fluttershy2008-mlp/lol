'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, CHANNEL, FRIEND, BLOCKED } = require('../../revenge-next/tests/next-harness.cjs');

function historyWorld() {
  const w = createWorld();
  const row = (id, user = BLOCKED) => Object.freeze({ id, channel_id: CHANNEL,
    content: 'original', author: w.users[user] });
  w.messages.splice(0, w.messages.length, row('300'));
  class Collection {
    constructor() { this._array = w.messages; this.hasMoreBefore = true; this.hasMoreAfter = false; this.ready = true; }
    toArray() { return this._array; }
  }
  const collection = new Collection();
  w.stores.MessageStore.getMessages = () => collection;
  return { w, collection, row };
}

test('Valenced package gets past a hidden cached page and another hidden history batch using native actions', async t => {
  const { w, collection, row } = historyWorld();
  const requests = [], displayed = [];
  const actions = { fetchMessages(options) {
    assert.equal(this, actions);
    assert.equal(w.stores.MessageStore.getMessages(CHANNEL), collection);
    requests.push(options);
    const messages = Object.freeze([options.before === '300' ? row('200') : row('100', FRIEND)]);
    return w.dispatcher.dispatch(Object.freeze({ type: 'LOAD_MESSAGES_SUCCESS', channelId: CHANNEL, messages }));
  } };
  w.addModule(actions);
  w.dispatcher.subscribe('LOAD_MESSAGES_SUCCESS', event => {
    w.messages.unshift(...event.messages);
    // Simulate a synchronous subscription during the native loading dispatch.
    displayed.push(w.stores.MessageStore.getMessages(CHANNEL).toArray().map(m => m.id));
  });
  const item = await w.start('hide-blocked-and-ignored-messages');
  t.after(async () => {
    if (w.loaded.has(item.slug)) await w.stop(item);
    assert.deepEqual(w.errors, []); assert.equal(w.timers.size, 0);
  });
  await w.advance(0);
  assert.equal(w.stores.MessageStore.getMessages(CHANNEL).toArray().length, 0);
  await w.advance(1000);
  assert.deepEqual(requests.map(options => options.before), ['300', '200']);
  assert.deepEqual(displayed, [[], ['100']]);
  assert.deepEqual(w.stores.MessageStore.getMessages(CHANNEL).toArray().map(m => m.id), ['100']);
  assert.deepEqual(w.messages.map(m => m.id), ['100', '200', '300']);
  await w.stop(item);
  assert.equal(w.stores.MessageStore.getMessages(CHANNEL), collection);
});

test('Valenced Load more cursor repair preserves native arguments, return values, jumps and stop cleanup', async t => {
  const { w, collection, row } = historyWorld();
  w.messages.unshift(row('200', FRIEND), row('100'));
  const requests = [];
  const actions = { fetchMessages(options, extra) {
    assert.equal(this, actions);
    assert.equal(w.stores.MessageStore.getMessages(CHANNEL), collection);
    requests.push([options, extra]);
    return 'loaded';
  } };
  const original = actions.fetchMessages;
  w.addModule(actions);
  const item = await w.start('hide-blocked-and-ignored-messages');
  t.after(async () => {
    if (w.loaded.has(item.slug)) await w.stop(item);
    assert.deepEqual(w.errors, []); assert.equal(w.timers.size, 0);
  });
  await w.advance(0);
  const options = Object.freeze({ channelId: CHANNEL, before: '200', limit: 25 });
  assert.equal(actions.fetchMessages(options, 'extra'), 'loaded');
  assert.equal(options.before, '200'); assert.equal(requests[0][0].before, '100');
  assert.equal(requests[0][1], 'extra');
  const jump = Object.freeze({ ...options, jump: { messageId: '200' } });
  actions.fetchMessages(jump);
  assert.equal(requests[1][0], jump);
  assert.deepEqual(w.stores.MessageStore.getMessages(CHANNEL).toArray().map(m => m.id), ['200']);
  await w.stop(item);
  assert.equal(actions.fetchMessages, original);
});

const slug = 'hide-blocked-and-ignored-messages';
const actionPath = 'actions/MessageActionCreators.tsx';
const scrollPath = 'modules/messages/native/hooks/useScrollHandlers.tsx';

function mobilePage(t) {
  const { w, collection, row } = historyWorld();
  const proto = Object.getPrototypeOf(collection);
  proto.first = function () { return this._array[0]; };
  proto.last = function () { return this._array.at(-1); };
  Object.defineProperty(proto, 'length', { get() { return this._array.length; } });
  w.messages.unshift(row('100', FRIEND));
  collection.hasMoreAfter = true;
  const read = () => w.stores.MessageStore.getMessages(CHANNEL);
  const requests = [];
  const actions = { fetchMessages(options) {
    assert.equal(this, actions);
    requests.push(options);
    return actions.load?.(options);
  } };
  const scroll = { default: params => params };
  const original = actions.fetchMessages, originalScroll = scroll.default;
  function attach() {
    w.addModule({ default: actions }, actionPath);
    w.addModule(scroll, scrollPath);
  }
  t.after(async () => {
    for (const item of [...w.loaded.values()].reverse()) await w.stop(item);
    assert.equal(actions.fetchMessages, original);
    assert.equal(scroll.default, originalScroll);
    assert.equal(w.pathWaiters.size, 0);
    assert.equal(w.timers.size, 0);
    assert.deepEqual(w.errors, []);
  });
  return { w, collection, row, read, requests, actions, scroll, attach };
}

test('visible older messages and a hidden tail advance through hidden newer pages, then stop at visible chat', async t => {
  const { w, row, read, requests, actions, attach } = mobilePage(t);
  attach();
  const displayed = [];
  w.dispatcher.subscribe('LOAD_MESSAGES_SUCCESS', event => {
    w.messages.push(...event.messages);
    displayed.push(read().toArray().map(m => m.id));
  });
  actions.load = ({ after }) => w.dispatcher.dispatch({ type: 'LOAD_MESSAGES_SUCCESS', channelId: CHANNEL,
    messages: [after === '300' ? row('400') : row('500', FRIEND)] });
  await w.start(slug);
  assert.deepEqual(read().toArray().map(m => m.id), ['100']);
  assert.equal(requests.length, 0, 'no request during render');
  await w.advance(3000);
  assert.deepEqual(requests.map(r => r.after), ['300', '400']);
  assert.deepEqual(displayed, [['100'], ['100', '500']]);
  assert.deepEqual(w.messages.map(m => m.id), ['100', '300', '400', '500']);
  assert.equal(read().hasMoreAfter, true, 'do not hide legitimate history controls');
});

test('a derived hasMoreAfter flag reflects the native tip even when the latest message is hidden', async t => {
  const { w, collection, read, attach, requests } = mobilePage(t);
  Object.defineProperty(collection, 'hasMoreBefore', { get() { return this.first()?.id === '100'; } });
  Object.defineProperty(collection, 'hasMoreAfter', { get() { return this.last()?.id !== '300'; } });
  attach();
  await w.start(slug);
  assert.equal(collection.hasMoreAfter, false);
  assert.equal(read().hasMoreBefore, true);
  assert.equal(read().last().id, '100');
  assert.equal(read().hasMoreAfter, false);
  await w.advance(2000);
  assert.equal(requests.length, 0);
});

test('a late scroll hook can page past stale loading callbacks in either direction', async t => {
  const { w, row, read, requests, actions, scroll, attach, collection } = mobilePage(t);
  w.messages.unshift(row('50'));
  await w.start(slug);
  attach();
  const stale = Object.freeze({ loadingMore: true });
  const controls = scroll.default(Object.freeze({ channelId: CHANNEL, messages: stale,
    fetchMoreBefore() { if (!stale.loadingMore) actions.fetchMessages({ channelId: CHANNEL, before: '100' }); },
    fetchMoreAfter() { if (!stale.loadingMore) actions.fetchMessages({ channelId: CHANNEL, after: '100' }); },
  }));
  assert.equal(read().last().id, '100');
  actions.load = () => { collection.loadingMore = true; };
  controls.fetchMoreAfter();
  controls.fetchMoreAfter();
  assert.deepEqual(requests.map(r => r.after), ['300']);
  collection.loadingMore = false;
  collection.hasMoreAfter = false;
  controls.fetchMoreAfter();
  controls.fetchMoreBefore();
  assert.equal(requests.length, 2);
  assert.equal(requests[1].before, '50');
});

test('a fully filtered page with only newer history uses its actual last ID, including a missing display cursor', async t => {
  const { w, row, requests, read, attach, collection, actions } = mobilePage(t);
  w.messages.shift();
  collection.hasMoreBefore = false;
  attach();
  await w.start(slug);
  assert.equal(read().length, 0);
  const empty = Object.freeze({ channelId: CHANNEL, after: undefined, limit: 25 });
  actions.load = () => { w.messages.push(row('400', FRIEND)); };
  actions.fetchMessages(empty);
  assert.equal(empty.after, undefined);
  assert.deepEqual({ ...requests[0] }, { ...empty, after: '300' });
  await w.advance(1000);
  assert.equal(read().last().id, '400');
  assert.equal(requests.length, 1);
});

test('a hidden tail already confirmed as the latest message does not invent a newer page', async t => {
  const { w, row, read, attach, requests, collection } = mobilePage(t);
  w.channels[CHANNEL].lastMessageId = '300';
  attach();
  await w.start(slug);
  assert.equal(read().hasMoreAfter, false);
  assert.equal(read().last().id, '100');
  assert.equal(collection.hasMoreAfter, true, 'do not edit the native history');
  await w.advance(2000);
  assert.equal(requests.length, 0);
  w.channels[CHANNEL].lastMessageId = '500';
  w.stores.ReadStateStore.lastMessageId = () => '500';
  assert.equal(read().hasMoreAfter, true, 'a real newer page becomes available again');
  w.messages.push(row('500', FRIEND));
  collection.hasMoreAfter = false;
  await w.advance(2000);
  assert.equal(requests.length, 0);
});

test('late message actions resume an already filtered chat with no additional render', async t => {
  const { w, row, read, requests, actions, attach } = mobilePage(t);
  await w.start(slug);
  assert.equal(read().last().id, '100');
  actions.load = () => w.messages.push(row('400', FRIEND));
  attach();
  await w.advance(2000);
  assert.deepEqual(requests.map(r => r.after), ['300']);
});

test('a cached hit with no progress gets only one attempt past that cache entry', async t => {
  const { w, read, requests, actions, attach } = mobilePage(t);
  let checks = 0, network = 0;
  const cache = actions._tryFetchMessagesCached = () => { checks++; return true; };
  actions.load = options => { if (!actions._tryFetchMessagesCached(options)) network++; };
  attach();
  const item = await w.start(slug);
  read();
  await w.advance(10000);
  read();
  await w.advance(10000);
  assert.deepEqual(requests.map(r => r.after), ['300', '300']);
  assert.equal(checks, 1);
  assert.equal(network, 1);
  await w.stop(item);
  assert.equal(actions._tryFetchMessagesCached, cache);
});

test('newer history never loops on the same cursor and bounds consecutive invisible batches', async t => {
  const { w, row, read, requests, actions, attach } = mobilePage(t);
  attach();
  await w.start(slug);
  read();
  await w.advance(10000);
  read();
  await w.advance(10000);
  assert.equal(requests.length, 1);
  actions.load = ({ after }) => w.messages.push(row(String(Number(after) + 1)));
  actions.fetchMessages({ channelId: CHANNEL, after: '100' });
  await w.advance(0);
  await w.advance(10000);
  assert.deepEqual(requests.map(r => r.after), ['300', '300', '301', '302', '303', '304', '305']);
});

test('a hidden older batch follows the real before cursor while newer messages are also available', async t => {
  const { w, row, requests, actions, attach } = mobilePage(t);
  w.messages.pop();
  actions.load = ({ before }) => w.messages.unshift(before === '100' ? row('90') : row('80', FRIEND));
  attach();
  await w.start(slug);
  actions.fetchMessages({ channelId: CHANNEL, before: '100' });
  await w.advance(0);
  await w.advance(2000);
  assert.deepEqual(requests.map(r => r.before), ['100', '90']);
});

for (const change of ['account', 'channel', 'disable', 'jump', 'permissions', 'background', 'loading', 'offline']) {
  test('queued hidden history stops on ' + change, async t => {
    const { w, read, requests, attach, collection } = mobilePage(t);
    attach();
    const item = await w.start(slug);
    read();
    if (change === 'account') w.setAccount(FRIEND);
    if (change === 'channel') w.stores.SelectedChannelStore.getChannelId = () => 'other';
    if (change === 'disable') await w.stop(item);
    if (change === 'jump') collection.jumpTargetId = '100';
    if (change === 'permissions') w.stores.PermissionStore.can = () => false;
    if (change === 'background') w.RN.AppState.currentState = 'background';
    if (change === 'loading') collection.loadingMore = true;
    if (change === 'offline') w.stores.NetworkStore = { getType: () => 'none' };
    await w.advance(2000);
    assert.equal(requests.length, 0);
  });
}

test('does not rewrite searches, preloads, focus requests or unrelated anchors', async t => {
  const { w, actions, requests, attach } = mobilePage(t);
  attach();
  await w.start(slug);
  for (const flags of [{ jump: { messageId: '100' } }, { isPreload: true }, { focus: true }, { forICYMI: true },
    { around: '100' }, { isSearch: true }, { after: '99' }, { before: '200' }]) {
    const original = Object.freeze({ channelId: CHANNEL, after: '100', ...flags });
    actions.fetchMessages(original);
    assert.equal(requests.at(-1), original);
  }
  await w.advance(2000);
  assert.equal(requests.length, 8);
});

for (const order of [[slug, 'message-load-retry'], ['message-load-retry', slug]]) {
  test('loads the hidden edge once with ' + order.join(' then '), async t => {
    const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
    attach();
    actions.load = () => {
      w.messages.push(row('400', FRIEND));
      collection.hasMoreAfter = false;
      return Promise.resolve(true);
    };
    for (const plugin of order) await w.start(plugin);
    read();
    await w.advance(10000);
    assert.deepEqual(requests.map(r => r.after), ['300']);
    assert.equal(read().last().id, '400');
  });
}

test('a failed request stops automatically and a manual tap can start a fresh page', async t => {
  const { w, row, read, requests, actions, attach } = mobilePage(t);
  attach();
  await w.start(slug);
  actions.load = () => Promise.reject(Error('offline'));
  read();
  await w.advance(1500);
  w.messages.push(row('400'));
  read();
  await w.advance(10000);
  assert.equal(requests.length, 1);
  actions.load = () => { w.messages.push(row('500', FRIEND)); };
  actions.fetchMessages({ channelId: CHANNEL, after: '100' });
  assert.deepEqual(requests.map(r => r.after), ['300', '400']);
  assert.equal(read().last().id, '500');
});

test('reads raw history safely when another Valenced hook already owns getMessages', async t => {
  const { w, row, read, requests, actions, attach } = mobilePage(t);
  const remove = w.U.patcher.instead(w.stores.MessageStore, 'getMessages', function (args, original) {
    return original.apply(this, args);
  });
  t.after(remove);
  attach();
  await w.start(slug);
  actions.load = () => { w.messages.push(row('400', FRIEND)); };
  assert.equal(read().last().id, '100');
  await w.advance(2000);
  assert.deepEqual(requests.map(r => r.after), ['300']);
  assert.deepEqual(read().toArray().map(m => m.id), ['100', '400']);
});
