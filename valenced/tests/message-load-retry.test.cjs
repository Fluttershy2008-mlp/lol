'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, CHANNEL, FRIEND } = require('../../revenge-next/tests/next-harness.cjs');

const slug = 'message-load-retry';
const actionPath = 'actions/MessageActionCreators.tsx';
const visiblePath = 'modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx';
const dm = '300000000000000019';
const thread = '300000000000000020';
const firstDelay = 1500;
const secondDelay = 4500;

async function fixture(t, { late = false, noPath = false } = {}) {
    const w = createWorld();
    const requests = [];
    const collections = new Map();
    const selected = w.stores.SelectedChannelStore;
    const visibleListeners = new Set();
    let selectedId = CHANNEL;
    let visibleId = null;
    let networkType = 'wifi';
    w.channels[dm] = { id: dm, type: 1 };
    w.channels[thread] = { id: thread, type: 11, guild_id: w.channels[CHANNEL].guild_id };
    selected.getCurrentlySelectedChannelId = () => selectedId;
    w.stores.MessageStore.getMessages = id => collections.get(id);
    w.stores.NetworkStore = {
        listeners: new Set(),
        getType: () => networkType,
        addChangeListener(fn) { this.listeners.add(fn); },
        removeChangeListener(fn) { this.listeners.delete(fn); },
    };
    w.addModule({ default: {
        getState: () => ({ channelId: visibleId }),
        subscribe(listener) {
            visibleListeners.add(listener);
            return () => visibleListeners.delete(listener);
        },
    } }, visiblePath);
    const actions = {
        fetchMessage() {},
        jumpToMessage() {},
        fetchMessages(options) {
            assert.equal(this, actions);
            const { channelId } = options;
            collections.set(channelId, { error: false, loadingMore: true });
            let complete;
            const promise = new Promise(resolve => { complete = resolve; });
            requests.push({
                options,
                promise,
                finish(success) {
                    collections.set(channelId, { error: !success, loadingMore: false });
                    complete(success);
                },
            });
            return promise;
        },
    };
    const original = actions.fetchMessages;
    const loadActions = () => w.addModule({ default: actions }, noPath ? undefined : actionPath);
    if (!late) loadActions();
    const item = await w.start(slug);
    if (late) loadActions();
    t.after(async () => {
        if (w.loaded.has(slug)) await w.stop(item);
        assert.equal(actions.fetchMessages, original);
        assert.equal(w.timers.size, 0);
        assert.equal(w.appListeners.size, 0);
        assert.equal(w.pathWaiters.size, 0);
        assert.equal(w.moduleWaiters.size, 0);
        assert.equal(visibleListeners.size, 0);
        assert.equal(w.stores.NetworkStore.listeners.size, 0);
        assert.deepEqual(w.errors, []);
    });
    return {
        w, actions, requests, item, collections,
        select(id) { selectedId = id; selected.emitChange(); },
        show(id) {
            visibleId = id;
            for (const listener of visibleListeners) listener();
        },
        network(type) {
            networkType = type;
            for (const listener of w.stores.NetworkStore.listeners) listener();
        },
        foreground(state) {
            for (const listener of w.appListeners) listener(state);
        },
        async finish(success) {
            const request = requests.at(-1);
            request.finish(success);
            assert.equal(await request.promise, success);
        },
    };
}

test('retries the original DM history request once, preserving its cursor and native promise', async t => {
    const { w, actions, requests, select, finish } = await fixture(t);
    select(dm);
    const options = Object.freeze({ channelId: dm, limit: 30, before: '900000000000000001',
        fetchKey: 123, nitroPrefetchKey: 'first-request-only' });
    assert.equal(actions.fetchMessages(options), requests[0].promise);
    await finish(false);
    await w.advance(firstDelay - 1);
    assert.equal(requests.length, 1);
    await w.advance(1);
    assert.deepEqual({ ...requests[1].options }, { ...options, fetchKey: undefined, nitroPrefetchKey: undefined });
    await finish(true);
    await w.advance(30000);
    assert.equal(requests.length, 2);
});

test('backs off and stops after two retries with Discord’s error still visible', async t => {
    const { w, actions, requests, collections, finish } = await fixture(t);
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    await finish(false);
    await w.advance(firstDelay);
    await finish(false);
    await w.advance(secondDelay - 1);
    assert.equal(requests.length, 2);
    await w.advance(1);
    await finish(false);
    await w.advance(30000);
    assert.equal(requests.length, 3);
    assert.equal(collections.get(CHANNEL).error, true);
});

test('waits for foreground and connectivity before retrying a visible thread jump', async t => {
    const { w, actions, requests, show, network, foreground, finish } = await fixture(t, { late: true, noPath: true });
    show(thread);
    const jump = { messageId: '900000000000000001', flash: true };
    actions.fetchMessages({ channelId: thread, limit: 50, jump });
    network('none');
    await finish(false);
    await w.advance(30000);
    assert.equal(requests.length, 1);
    foreground('background');
    network('cellular');
    await w.advance(30000);
    assert.equal(requests.length, 1);
    foreground('active');
    await w.advance(firstDelay);
    assert.equal(requests.length, 2);
    assert.equal(requests[1].options.channelId, thread);
    assert.equal(requests[1].options.jump, jump);
    await finish(true);
});

test('cancels queued and late retries on channel changes, account switches and disable', async t => {
    const { w, actions, requests, item, select, finish } = await fixture(t);
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    await finish(false);
    select(dm);
    select(CHANNEL);
    await w.advance(30000);
    assert.equal(requests.length, 1);
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    w.setAccount(FRIEND);
    await finish(false);
    await w.advance(30000);
    assert.equal(requests.length, 2);
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    await finish(false);
    await w.stop(item);
    await w.advance(30000);
    assert.equal(requests.length, 3);
});

test('ignores preloads, permission failures and failures superseded by a successful load', async t => {
    const { w, actions, requests, finish } = await fixture(t);
    actions.fetchMessages({ channelId: CHANNEL, limit: 50, isPreload: true });
    await finish(false);
    actions.fetchMessages({ channelId: dm, limit: 50 });
    await finish(false);
    await w.advance(30000);
    assert.equal(requests.length, 2);
    w.stores.PermissionStore.can = flag => flag !== 65536n;
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    await finish(false);
    await w.advance(firstDelay);
    assert.equal(requests.length, 3);
    w.stores.PermissionStore.can = () => true;
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    await finish(false);
    actions.fetchMessages({ channelId: CHANNEL, limit: 50 });
    await finish(true);
    await w.advance(30000);
    assert.equal(requests.length, 5);
});
