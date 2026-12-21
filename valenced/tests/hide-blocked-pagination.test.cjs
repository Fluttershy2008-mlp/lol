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
  assert.deepEqual(requests.map(r => [r.before, r.after]), [['100', undefined]],
    'a short live chat can load older messages, never a fictitious newer page');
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

const retry = 'message-load-retry';
const ownerKey = Symbol.for('dev.fluttershy2008.history.v1');

for (const order of [[slug], [slug, retry], [retry, slug]]) {
  test('four visible messages above the composer load older history with ' + order.join(' then '), async t => {
    const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
    const hidden = '1459000000000000050', next = '1459000000000000040';
    const visible = ['1459000000000000051', '1459000000000000052', '1459000000000000053', '1459000000000000054'];
    w.messages.splice(0, w.messages.length, row(hidden), ...visible.map(id => row(id, FRIEND)));
    collection.hasMoreAfter = false;
    attach();
    actions.load = ({ before }) => {
      // The first page is entirely hidden and the visible boundary does not move.
      if (before === hidden) w.messages.unshift(row(next));
      else {
        w.messages.unshift(row('1459000000000000030', FRIEND));
        collection.hasMoreBefore = false;
      }
      w.stores.MessageStore.emitChange();
      return Promise.resolve(true);
    };
    for (const plugin of order) await w.start(plugin);
    assert.deepEqual(read()._array.map(x => x.id), visible);
    assert.equal(requests.length, 0);
    await w.advance(30000);
    assert.deepEqual(requests.map(o => o.before), [hidden, next]);
    assert.equal(read().first().id, '1459000000000000030');
    assert.equal(read().length, 5);
    assert.equal(w.messages.length, 7);
    assert.equal(read().hasMoreBefore, false);
    assert.equal(w.calls.some(([kind]) => kind === 'http' || kind === 'fetch'), false);
    await w.stop(w.loaded.get(slug));
    assert.equal(w.stores.MessageStore[ownerKey], undefined);
    assert.equal(read(), collection);
  });
}

test('a partially hidden page can start from the first visible ID and recover a non-advancing cache hit', async t => {
  const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
  collection.hasMoreAfter = false;
  w.messages.push(row('400', FRIEND), row('500', FRIEND), row('600', FRIEND));
  let checks = 0;
  actions._tryFetchMessagesCached = () => { checks++; return true; };
  actions.load = options => {
    if (actions._tryFetchMessagesCached(options)) return;
    w.messages.unshift(...Array.from({ length: 10 }, (_, i) => row(String(20 + i), FRIEND)));
    return true;
  };
  attach();
  await w.start(slug);
  assert.equal(read().first().id, '100');
  await w.advance(20000);
  assert.deepEqual(requests.map(o => o.before), ['100', '100']);
  assert.equal(checks, 1);
  assert.equal(read().first().id, '20');
  assert.equal(read().hasMoreBefore, true, 'the real control remains usable');
});

test('a short cached page responds to visibility and store changes without another render', async t => {
  const { w, row, requests, actions, attach, collection } = mobilePage(t);
  const listeners = new Set();
  let channelId = 'other';
  w.addModule({ default: {
    getState: () => ({ channelId }),
    subscribe(callback) { listeners.add(callback); return () => listeners.delete(callback); },
  } }, 'modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx');
  collection.hasMoreAfter = false;
  collection.loadingMoreBefore = true;
  collection.isLoading = () => false;
  actions.load = () => { w.messages.unshift(row('50', FRIEND)); collection.hasMoreBefore = false; };
  attach();
  const plugin = await w.start(slug);
  channelId = CHANNEL;
  for (const notify of listeners) notify();
  await w.advance(3000);
  assert.equal(requests.length, 0);
  collection.loadingMoreBefore = false;
  w.stores.MessageStore.emitChange();
  await w.advance(3000);
  assert.deepEqual(requests.map(o => o.before), ['100']);
  await w.stop(plugin);
  assert.equal(listeners.size, 0);
});

for (const order of [[slug, retry], [retry, slug]]) {
  test('the pair never auto-loads a hidden server and cancels previously queued recovery with ' + order.join(' then '), async t => {
    const { w, read, requests, attach, collection } = mobilePage(t);
    collection.hasMoreAfter = false;
    attach();
    for (const plugin of order) await w.start(plugin, plugin === slug ?
      { hiddenServerIds: [w.channels[CHANNEL].guild_id] } : {});
    assert.equal(read().length, 0);
    w.stores.MessageStore.emitChange();
    await w.advance(30000);
    assert.equal(requests.length, 0);
  });

  test('a failed hidden-edge fetch retries once at the real cursor with ' + order.join(' then '), async t => {
    const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
    w.messages.unshift(row('50'));
    collection.hasMoreAfter = false;
    attach();
    actions.load = () => {
      collection.error = requests.length === 1;
      if (!collection.error) { w.messages.unshift(row('40', FRIEND)); collection.hasMoreBefore = false; }
      return Promise.resolve(!collection.error);
    };
    for (const plugin of order) await w.start(plugin);
    read();
    await w.advance(30000);
    assert.deepEqual(requests.map(o => o.before), ['50', '50']);
    assert.equal(read().first().id, '40');
  });
}

test('one-sided scroll callback can load after a silent native no-op, without fetching a full chat on open', async t => {
  const { w, row, read, requests, actions, scroll, attach, collection } = mobilePage(t);
  collection.hasMoreAfter = false;
  w.messages.push(...Array.from({ length: 20 }, (_, i) => row(String(400 + i), FRIEND)));
  attach();
  await w.start(slug);
  const controls = scroll.default({ channel: w.channels[CHANNEL], messages: read(), fetchMoreBefore() {} });
  await w.advance(10000);
  assert.equal(requests.length, 0);
  actions.load = () => { collection.hasMoreBefore = false; };
  controls.fetchMoreBefore();
  controls.fetchMoreBefore();
  await w.advance(10000);
  assert.deepEqual(requests.map(o => o.before), ['100']);
});

test('older page limits survive unrelated channel updates and still allow a manual tap', async t => {
  const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
  w.messages.unshift(row('90'));
  collection.hasMoreAfter = false;
  attach();
  actions.load = ({ before }) => { w.messages.unshift(row(String(Number(before) - 1))); return true; };
  await w.start(slug);
  for (let n = 0; n < 10; n++) {
    read();
    w.stores.ChannelStore.emitChange();
    await w.advance(1000);
  }
  assert.deepEqual(requests.map(o => o.before), ['90','89','88','87','86']);
  actions.load = () => { collection.hasMoreBefore = false; };
  actions.fetchMessages({ channelId: CHANNEL, before: '100' });
  assert.equal(requests.at(-1).before, '85');
});

for (const order of [[slug, retry], [retry, slug]]) {
  test('the pair stops on repeated network failures and repeated taps still work with ' + order.join(' then '), async t => {
    const { w, row, read, requests, actions, attach, collection, scroll } = mobilePage(t);
    collection.hasMoreAfter = false;
    w.messages.unshift(row('50'));
    attach();
    actions.load = () => { collection.error = true; return Promise.resolve(false); };
    for (const plugin of order) await w.start(plugin);
    const controls = scroll.default({ channelId: CHANNEL, messages: read(), fetchMoreBefore() {} });
    await w.advance(60000);
    assert.deepEqual(requests.map(o => o.before), ['50','50','50']);
    actions.load = () => {
      collection.error = false;
      collection.hasMoreBefore = false;
      w.messages.unshift(row('40', FRIEND));
      return Promise.resolve(true);
    };
    controls.fetchMoreBefore();
    controls.fetchMoreBefore();
    await w.advance(60000);
    assert.equal(requests.length, 4);
    assert.equal(read().first().id, '40');
  });

  test('a stale cache, then a network response, advances once with ' + order.join(' then '), async t => {
    const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
    collection.hasMoreAfter = false;
    w.messages.unshift(row('50'));
    let checks = 0;
    actions._tryFetchMessagesCached = () => { checks++; return true; };
    actions.load = options => {
      if (actions._tryFetchMessagesCached(options)) return;
      collection.hasMoreBefore = false;
      w.messages.unshift(row('40', FRIEND));
      return Promise.resolve(true);
    };
    attach();
    for (const plugin of order) await w.start(plugin);
    read();
    await w.advance(60000);
    assert.equal(checks, 1);
    assert.deepEqual(requests.map(o => o.before), ['50','50']);
    assert.equal(read().first().id, '40');
  });
}

test('a run of mostly hidden older batches fills the short chat without exposing hidden users', async t => {
  const { w, row, read, requests, actions, attach, collection } = mobilePage(t);
  collection.hasMoreAfter = false;
  w.messages.push(row('400', FRIEND), row('500', FRIEND), row('600', FRIEND));
  attach();
  actions.load = ({ before }) => {
    const edge = Number(before) - 10;
    w.messages.unshift(row(String(edge)), row(String(edge + 1), FRIEND), row(String(edge + 2), FRIEND));
    return Promise.resolve(true);
  };
  await w.start(slug);
  await w.start(retry);
  read();
  await w.advance(30000);
  assert.deepEqual(requests.map(o => o.before), ['100','90','80']);
  assert.equal(read().length, 10);
  assert.ok(read()._array.every(r => r.author.id === FRIEND));
  assert.equal(read().hasMoreBefore, true);
});

test('a tap that returns a fulfilled promise without dispatching a request can still load', async t => {
  const { w, row, read, requests, actions, scroll, attach, collection } = mobilePage(t);
  collection.hasMoreAfter = false;
  w.messages.push(...Array.from({ length: 10 }, (_, i) => row(String(400 + i), FRIEND)));
  attach();
  await w.start(slug);
  const controls = scroll.default({ channelId: CHANNEL, messages: read(), async fetchMoreBefore() {} });
  actions.load = () => { collection.hasMoreBefore = false; };
  await controls.fetchMoreBefore();
  await w.advance(1000);
  assert.deepEqual(requests.map(o => o.before), ['100']);
});

test('fresh native taps that start their own delayed load cancel the fallback', async t => {
  const { w, row, read, requests, actions, scroll, attach, collection } = mobilePage(t);
  collection.hasMoreAfter = false;
  w.messages.push(...Array.from({ length: 10 }, (_, i) => row(String(400 + i), FRIEND)));
  attach();
  await w.start(slug);
  await w.start(retry);
  const controls = scroll.default({ channelId: CHANNEL, messages: read(), fetchMoreBefore() {
    w.host.setTimeout(() => actions.fetchMessages({ channelId: CHANNEL, before: '100', limit: 30 }), 100);
  } });
  actions.load = () => { collection.hasMoreBefore = false; };
  controls.fetchMoreBefore();
  await w.advance(2000);
  assert.deepEqual(requests.map(o => [o.before, o.limit]), [['100',30]]);
});

test('a large native cache can contain only four visible messages even if Android only supplies authorId', async t => {
  const { w, collection, row, read, requests, actions, attach } = mobilePage(t);
  collection.hasMoreAfter = false;
  const hidden = Array.from({ length: 46 }, (_, n) => Object.freeze({
    id: String(n + 10), authorId: BLOCKED, channelId: CHANNEL, type: 0,
  }));
  w.messages.splice(0, w.messages.length, ...hidden, ...[100,200,300,400].map(n => row(String(n), FRIEND)));
  attach();
  actions.load = () => { collection.hasMoreBefore = false; w.messages.unshift(row('9', FRIEND)); };
  await w.start(slug);
  await w.start(retry);
  assert.equal(read().length, 4);
  await w.advance(10000);
  assert.deepEqual(requests.map(o => o.before), ['10']);
  assert.equal(read().length, 5);
  assert.equal(w.messages.length, 51);
});

test('short cache with no newer flag needs independent confirmation that it is at the live edge', async t => {
  const { w, collection, read, requests, actions, attach } = mobilePage(t);
  delete collection.hasMoreAfter;
  attach();
  await w.start(slug);
  await w.start(retry);
  read();
  await w.advance(3000);
  assert.equal(requests.length, 0);
  w.stores.MessageStore.hasPresent = id => id === CHANNEL;
  actions.load = () => { collection.hasMoreBefore = false; };
  w.stores.MessageStore.emitChange();
  await w.advance(3000);
  assert.deepEqual(requests.map(o => o.before), ['100']);
});

test('an already failed short chat opens at the unfiltered cursor with both plugins', async t => {
  const { w, collection, row, read, requests, actions, attach } = mobilePage(t);
  collection.hasMoreAfter = false;
  collection.error = true;
  w.messages.unshift(row('50'));
  attach();
  actions.load = () => { collection.hasMoreBefore = false; collection.error = false; w.messages.unshift(row('40', FRIEND)); };
  await w.start(slug);
  await w.start(retry);
  read();
  await w.advance(10000);
  assert.deepEqual(requests.map(o => o.before), ['50']);
  assert.equal(read().first().id, '40');
});
