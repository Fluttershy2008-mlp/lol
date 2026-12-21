'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, CHANNEL, FRIEND } = require('../../revenge-next/tests/next-harness.cjs');

const slug = 'message-load-retry';
const actionPath = 'actions/MessageActionCreators.tsx';
const visiblePath = 'modules/main_tabs_v2/native/panels/VisibleChannelScreenStore.tsx';
const scrollPath = 'modules/messages/native/hooks/useScrollHandlers.tsx';
const dm = '300000000000000019';
const thread = '300000000000000020';
const firstDelay = 1500;
const secondDelay = 4500;
const oldest = '900000000000000001';
const newest = '900000000000000010';

function page(ids, changes = {}) {
    return {
        ready: true, loadingMore: false, error: false, length: ids.length,
        hasMoreBefore: true, hasMoreAfter: true,
        first: () => ids.length ? { id: ids[0] } : undefined,
        last: () => ids.length ? { id: ids.at(-1) } : undefined,
        ...changes,
    };
}

async function fixture(t, { late = false, noPath = false } = {}) {
    const w = createWorld();
    const requests = [];
    const collections = new Map();
    const selected = w.stores.SelectedChannelStore;
    const visibleListeners = new Set();
    let selectedId = CHANNEL;
    let visibleId = null;
    let networkType = 'wifi';
    let cacheHit = () => false;
    w.channels[dm] = { id: dm, type: 1 };
    w.channels[thread] = { id: thread, type: 11, guild_id: w.channels[CHANNEL].guild_id };
    selected.getCurrentlySelectedChannelId = () => selectedId;
    w.stores.MessageStore.getMessages = id => collections.get(id);
    const setMessages = (id, messages) => {
        collections.set(id, messages);
        w.stores.MessageStore.emitChange();
    };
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
        _tryFetchMessagesCached: options => cacheHit(options),
        fetchMessages(options) {
            assert.equal(this, actions);
            const { channelId } = options;
            if (this._tryFetchMessagesCached(options)) return;
            setMessages(channelId, { ...collections.get(channelId), loadingMore: true });
            let complete;
            const promise = new Promise(resolve => { complete = resolve; });
            requests.push({
                options,
                promise,
                finish(success, changes) {
                    setMessages(channelId, { ...collections.get(channelId), error: !success, loadingMore: false, ...changes });
                    complete(success);
                },
            });
            return promise;
        },
    };
    const original = actions.fetchMessages;
    const originalCache = actions._tryFetchMessagesCached;
    const nativeScrollHandlers = ({ fetchMoreBefore, fetchMoreAfter }) => ({
        loadMoreBefore() { fetchMoreBefore(); },
        loadMoreAfter() { fetchMoreAfter(); },
    });
    const scroll = { default: nativeScrollHandlers };
    w.addModule(scroll, scrollPath);
    const loadActions = () => w.addModule({ default: actions }, noPath ? undefined : actionPath);
    if (!late) loadActions();
    const item = await w.start(slug);
    if (late) loadActions();
    t.after(async () => {
        if (w.loaded.has(slug)) await w.stop(item);
        assert.equal(actions.fetchMessages, original);
        assert.equal(actions._tryFetchMessagesCached, originalCache);
        assert.equal(scroll.default, nativeScrollHandlers);
        assert.equal(w.timers.size, 0);
        assert.equal(w.appListeners.size, 0);
        assert.equal(w.pathWaiters.size, 0);
        assert.equal(w.moduleWaiters.size, 0);
        assert.equal(visibleListeners.size, 0);
        assert.equal(w.stores.NetworkStore.listeners.size, 0);
        assert.equal(w.stores.MessageStore.listeners.size, 0);
        assert.deepEqual(w.errors, []);
    });
    return {
        w, actions, requests, item, collections, setMessages,
        interceptCache(fn) { cacheHit = fn; },
        renderPagination(channelId, snapshot) {
            return scroll.default({
                channelId, messages: snapshot,
                fetchMoreBefore() {
                    if (snapshot.hasMoreBefore && !snapshot.loadingMore) {
                        actions.fetchMessages({ channelId, before: snapshot.first()?.id, limit: 25 });
                    }
                },
                fetchMoreAfter() {
                    if (snapshot.hasMoreAfter && !snapshot.loadingMore) {
                        actions.fetchMessages({ channelId, after: snapshot.last()?.id, limit: 25 });
                    }
                },
            });
        },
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
        async finish(success, changes) {
            const request = requests.at(-1);
            request.finish(success, changes);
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

test('uses the live older and newer cursors when the native history row holds a stale collection', async t => {
    const { w, requests, item, setMessages, renderPagination, finish } = await fixture(t);
    const stale = renderPagination(CHANNEL, page(['900000000000000003'], { loadingMore: true }));
    setMessages(CHANNEL, page([oldest, newest]));
    stale.loadMoreBefore();
    stale.loadMoreBefore();
    assert.equal(requests.length, 1);
    assert.equal(requests[0].options.before, oldest);
    await finish(true, { hasMoreBefore: false });

    stale.loadMoreBefore();
    assert.equal(requests.length, 1);
    stale.loadMoreAfter();
    assert.equal(requests.length, 2);
    assert.equal(requests[1].options.after, newest);
    await finish(true, page([oldest, '900000000000000011']));
    await w.advance(30000);
    assert.equal(requests.length, 2);

    await w.stop(item);
    stale.loadMoreAfter();
    assert.equal(requests.length, 2);
});

test('retries through the normal network path when a cached page leaves the boundary unchanged', async t => {
    const { w, actions, requests, setMessages, interceptCache, finish } = await fixture(t);
    let cacheChecks = 0;
    setMessages(CHANNEL, page([oldest, newest]));
    interceptCache(() => { cacheChecks++; return true; });
    assert.equal(actions.fetchMessages({ channelId: CHANNEL, before: oldest, limit: 40 }), undefined);
    await w.advance(0);
    await w.advance(firstDelay);
    assert.equal(cacheChecks, 1);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].options.before, oldest);
    assert.equal(requests[0].options.limit, 40);
    await finish(true, page(['900000000000000000', oldest, newest]));
    await w.advance(30000);
    assert.equal(requests.length, 1);
});

test('allows normal cache hits that advance the page', async t => {
    const { w, actions, requests, setMessages, interceptCache } = await fixture(t);
    let cacheChecks = 0;
    setMessages(CHANNEL, page([oldest, newest]));
    interceptCache(() => {
        cacheChecks++;
        setMessages(CHANNEL, page([oldest, '900000000000000011']));
        return true;
    });
    actions.fetchMessages({ channelId: CHANNEL, after: newest, limit: 25 });
    await w.advance(0);
    await w.advance(30000);
    assert.equal(cacheChecks, 1);
    assert.equal(requests.length, 0);
});

test('waits for a blank chat to be ready, then loads history only while the chat is visible', async t => {
    const { w, requests, show, setMessages, finish } = await fixture(t);
    show(CHANNEL);
    setMessages(CHANNEL, page([], { ready: false }));
    await w.advance(30000);
    assert.equal(requests.length, 0);
    setMessages(CHANNEL, page([]));
    show(null);
    await w.advance(30000);
    assert.equal(requests.length, 0);

    show(CHANNEL);
    await w.advance(firstDelay);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].options.channelId, CHANNEL);
    assert.ok(Object.hasOwn(requests[0].options, 'before'));
    assert.equal(requests[0].options.before, undefined);
    await finish(true, page([], { hasMoreBefore: false, hasMoreAfter: false }));
    await w.advance(30000);
    assert.equal(requests.length, 1);
});

test('resumes a stalled page retry once Discord finishes a concurrent load', async t => {
    const { w, actions, requests, setMessages, finish } = await fixture(t);
    setMessages(CHANNEL, page([oldest, newest]));
    actions.fetchMessages({ channelId: CHANNEL, before: oldest, limit: 25 });
    await finish(false, { loadingMore: true });
    await w.advance(30000);
    assert.equal(requests.length, 1);
    setMessages(CHANNEL, page([oldest, newest]));
    await w.advance(firstDelay);
    assert.equal(requests.length, 2);
    assert.equal(requests[1].options.before, oldest);
    await finish(true, { hasMoreBefore: false });
});

test('a ready four-message live chat fetches one older page even without a failed request or scroll', async t => {
    const { w, requests, setMessages, finish } = await fixture(t);
    const ids = [oldest, '900000000000000002', '900000000000000003', newest];
    const short = page(ids, { hasMoreAfter: false });
    setMessages(CHANNEL, short);
    await w.advance(firstDelay - 1);
    assert.equal(requests.length, 0);
    await w.advance(1);
    assert.deepEqual(requests.map(r => r.options.before), [oldest]);
    await finish(true, page(['900000000000000000', ...ids], { hasMoreAfter: false }));
    await w.advance(30000);
    assert.equal(requests.length, 1);
});

test('array-backed pages honour loading flags, find the real oldest ID and recheck after a manual load', async t => {
    const { w, requests, actions, setMessages, finish } = await fixture(t);
    const value = { ready: true, _array: [{ id: newest }, { id: oldest }], hasMoreBefore: true, hasMoreAfter: false };
    setMessages(CHANNEL, { ...value, loadingMoreBefore: true });
    await w.advance(10000);
    assert.equal(requests.length, 0);
    setMessages(CHANNEL, value);
    await w.advance(firstDelay);
    assert.equal(requests[0]?.options.before, oldest);
    await finish(true, { hasMoreBefore: false });
    setMessages(CHANNEL, value);
    actions.fetchMessages({ channelId: CHANNEL, before: oldest, limit: 40 });
    await finish(true, { _array: [{ id: '900000000000000000' }, ...value._array] });
    await w.advance(30000);
    assert.equal(requests.length, 2);
});

test('short chat recovery cancels on a jump, lost permissions, new history, a full screen or a real manual request', async t => {
    const { w, requests, actions, setMessages, finish, show } = await fixture(t);
    const short = page([oldest, newest], { hasMoreAfter: false });
    for (const changes of [{ jumpTargetId: oldest }, { isSearch: true }, { loadingMoreAfter: true },
        { hasMoreBefore: false }, { hasMoreAfter: true }, { length: 32 }, { ready: false }]) {
        show(CHANNEL);
        setMessages(CHANNEL, short);
        setMessages(CHANNEL, { ...short, ...changes });
        await w.advance(30000);
        assert.equal(requests.length, 0);
        show(null);
    }
    show(CHANNEL);
    setMessages(CHANNEL, short);
    w.stores.PermissionStore.can = () => false;
    await w.advance(30000);
    assert.equal(requests.length, 0);
    w.stores.PermissionStore.can = () => true;
    actions.fetchMessages({ channelId: CHANNEL, before: oldest, limit: 40 });
    await finish(true, page(['900000000000000000', oldest, newest], { hasMoreAfter: false }));
    await w.advance(30000);
    assert.equal(requests.length, 1);
});

test('an unresponsive one-sided history control gets one live request even on a full page', async t => {
    const { w, requests, setMessages, finish } = await fixture(t);
    const current = page([oldest, newest], { length: 30, hasMoreAfter: false });
    setMessages(CHANNEL, current);
    const scroll = w.importedPathFinders.lookupModuleWithImportedPath(scrollPath)[0];
    const controls = scroll.default({ messages: current, channel: w.channels[CHANNEL], fetchMoreBefore() {} });
    controls.loadMoreBefore();
    controls.loadMoreBefore();
    await w.advance(1000);
    assert.deepEqual(requests.map(r => r.options.before), [oldest]);
    await finish(true, { hasMoreBefore: false });
    await w.advance(30000);
    assert.equal(requests.length, 1);
});

test('standalone queued taps expire when leaving and returning to the same chat', async t => {
    const { w, requests, setMessages, select } = await fixture(t);
    const current = page([oldest, newest], { length: 30, hasMoreAfter: false });
    setMessages(CHANNEL, current);
    const scroll = w.importedPathFinders.lookupModuleWithImportedPath(scrollPath)[0];
    const controls = scroll.default({ messages: current, channelId: CHANNEL, fetchMoreBefore() {} });
    controls.loadMoreBefore();
    select(dm);
    select(CHANNEL);
    await w.advance(1000);
    assert.equal(requests.length, 0);
});

test('a changing short cache advances from the latest boundary without a second notification', async t => {
    const { w, requests, setMessages, finish } = await fixture(t);
    setMessages(CHANNEL, page([oldest, newest], { hasMoreAfter: false }));
    const older = '900000000000000000';
    setMessages(CHANNEL, page([older, oldest, newest], { hasMoreAfter: false }));
    await w.advance(5000);
    assert.deepEqual(requests.map(r => r.options.before), [older]);
    await finish(true, { hasMoreBefore: false });
});
