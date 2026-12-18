'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createWorld, GUILD } = require('../../revenge-next/tests/next-harness.cjs');
const template = fs.readFileSync(path.resolve(__dirname, '../patcher-compat.cjs'), 'utf8');

function conflictingProxy(fn) {
    // A descriptor on the real method cannot be reported on a bound proxy
    // target that has no prototype. Calls themselves still work.
    return new Proxy((function () {}).bind(null), {
        apply: (_, self, args) => Reflect.apply(fn, self, args),
        construct: (_, args, ctor) => Reflect.construct(fn, args, ctor),
        getOwnPropertyDescriptor: (_, key) => Reflect.getOwnPropertyDescriptor(fn, key),
    });
}

function patcherFor(host) {
    const script = template.replace('/* VALENCED_SCRIPT */', '{ default: { start(api) { return api.unscoped.patcher; } } };');
    return new Function('valenced', 'return ' + script)(host).default.start({ unscoped: host });
}

test('1.4.0 reproduces the prototype error and the local fallback preserves priority, receiver and cleanup', () => {
    const w = createWorld(), patcher = w.U.patcher;
    const original = conflictingProxy(function sum(x) { return this.base + x; });
    const target = { base: 2, method: original };
    assert.throws(() => patcher.instead(target, 'method', () => 0), /getOwnPropertyDescriptor/);
    const first = patcherFor(w.U), second = patcherFor(w.U);
    const a = first.instead(target, 'method', function (args, next) { return next.apply(this, args) * 3; }, { priority: 10 });
    const b = second.instead(target, 'method', function (args, next) { return next.apply(this, args) + 5; });
    const c = first.after(target, 'method', value => value - 1);
    assert.equal(target.method(1), 23);
    b(); b();
    assert.equal(target.method(1), 8);
    a();
    assert.equal(target.method(1), 2);
    c();
    assert.equal(target.method, original);
    assert.equal(w.U.patcher, patcher);
    const unrelated = new TypeError('invalid patch');
    const rejecting = patcherFor({ patcher: { instead() { throw unrelated; } } });
    assert.throws(() => rejecting.instead(target, 'method', () => {}), error => error === unrelated);
    assert.equal(target.method, original);
});

const failed = ['expression-cloner', 'hide-blocked-and-ignored-messages', 'save-as-sticker', 'valid-user', 'translate-message'];
for (const order of [failed, [...failed].reverse()]) test('Discord 358.15 starts the five plugins together, starting with ' + order[0], async t => {
    const w = createWorld({ splitHTTP: true });
    const events = new Set();
    w.U.discord.flux.onAnyFluxEventDispatched = fn => { events.add(fn); return () => events.delete(fn); };
    const open = w.sheets.openLazy;
    const sheet = w.sheets.openLazy = conflictingProxy(function openLazy(...args) { return open.apply(this, args); });
    const sender = w.modules.find(mod => mod?.sendMessage);
    sender.deleteMessage = () => {};
    const sent = [];
    const send = sender.sendMessage = conflictingProxy(function sendMessage(...args) { sent.push([this, args]); return 42; });
    const channelList = { getGuild: conflictingProxy(function getGuild(id) { return { id }; }) };
    const getGuild = channelList.getGuild;
    w.addModule(channelList, 'modules/guild_sidebar/ChannelListStore.tsx');
    t.after(async () => {
        for (const item of [...w.loaded.values()]) await w.stop(item);
    });
    for (const slug of order) await w.start(slug);
    assert.notEqual(channelList.getGuild, getGuild);
    assert.equal(channelList.getGuild(GUILD).id, GUILD);
    assert.notEqual(sender.sendMessage, send);
    assert.equal(await sender.sendMessage('channel', { content: 'hello' }), 42);
    assert.equal(sent.length, 1);
    assert.equal(sent[0][0], sender);
    const lazy = Promise.resolve({ default: () => null });
    w.sheets.openLazy(lazy, 'OtherMenu');
    assert.equal(w.openedSheets.length, 1);
    assert.equal(w.openedSheets[0].promise, lazy);
    assert.equal(events.size, 1);
    for (const slug of order) {
        await w.stop(w.loaded.get(slug));
        if (slug !== order.at(-1)) w.sheets.openLazy(lazy, 'OtherMenu');
    }
    assert.equal(w.openedSheets.length, order.length);
    assert.equal(w.sheets.openLazy, sheet);
    assert.equal(sender.sendMessage, send);
    assert.equal(channelList.getGuild, getGuild);
    assert.equal(events.size, 0);
    assert.equal(w.timers.size, 0);
    assert.equal(w.pathWaiters.size, 0);
    assert.equal(w.moduleWaiters.size, 0);
    assert.deepEqual(w.errors, []);
});
