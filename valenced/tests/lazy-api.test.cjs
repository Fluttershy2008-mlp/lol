'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createWorld, ACCOUNT, FRIEND } = require('../../revenge-next/tests/next-harness.cjs');
const { installChatButtonsHost } = require('./chat-buttons-fixture.cjs');
const { installSettingsSection } = require('./settings-fixture.cjs');

// Valenced 1.4.0 lazyPropDesc deletes the getter and caches its value on
// the receiver. An inherited getter cannot do this in strict mode.
function lazy(api, key, reads) {
    const value = api[key];
    Object.defineProperty(api, key, {
        configurable: true, enumerable: false,
        get() {
            reads.push({ key, owner: this === api });
            delete this[key];
            return this[key] = value;
        },
    });
}

test('scoped API keeps late decorators lazy and caches them on the real API', () => {
    const template = fs.readFileSync(path.resolve(__dirname, '../patcher-compat.cjs'), 'utf8');
    const script = template.replace('/* VALENCED_SCRIPT */',
        '{ default: { preInit(api) { return api; }, init(api) { return api; }, start(api) { return api; } } };');
    const host = createWorld().U;
    const options = new Function('valenced', 'return ' + script)(host).default;
    const api = { unscoped: host }, reads = [];
    const early = options.preInit(api);
    api.logger = {};
    api.jsonStorage = {};
    lazy(api, 'logger', reads);
    lazy(api, 'jsonStorage', reads);
    const init = options.init(api), start = options.start(api);
    assert.deepEqual(reads, []);
    assert.equal(early.logger, start.logger);
    assert.equal(init.jsonStorage, start.jsonStorage);
    assert.equal(api.logger, start.logger);
    assert.equal(api.jsonStorage, start.jsonStorage);
    assert.deepEqual(reads, [{ key: 'logger', owner: true }, { key: 'jsonStorage', owner: true }]);
    assert.equal(api.unscoped, host);
    assert.notEqual(start.unscoped.patcher, host.patcher);
    assert.equal(start.unscoped.patcher, early.unscoped.patcher);
});

const plugins = [
    'auto-text', 'birthday-badge', 'blocked-user-list', 'chat-buttons', 'copy-user-id', 'custom-rpc',
    'friends-list', 'info-commands', 'relationship-notifier', 'server-leaver', 'stealmoji', 'view-icons',
];
for (const slug of plugins) test(slug + ' starts with Valenced 1.4.0 lazy properties', async t => {
    const reads = [];
    const w = createWorld({ decorateApi(api) {
        lazy(api, 'logger', reads);
        if (slug === 'birthday-badge') lazy(api, 'jsonStorage', reads);
    } });
    installChatButtonsHost(w);
    installSettingsSection(w);
    t.after(async () => {
        for (const item of [...w.loaded.values()]) await w.stop(item);
    });
    const saved = { accounts: { [ACCOUNT]: { [FRIEND]: { month: 4, day: 23 } } } };
    const item = await w.start(slug, slug === 'birthday-badge' ? structuredClone(saved) : {});
    assert.ok(reads.some(read => read.key === (slug === 'birthday-badge' ? 'jsonStorage' : 'logger')));
    assert.ok(reads.every(read => read.owner));
    assert.equal(new Set(reads.map(read => read.key)).size, reads.length);
    if (slug === 'birthday-badge') {
        assert.deepEqual(await item.api.jsonStorage.get(), saved);
        assert.deepEqual(w.logs, []);
    }
    await w.stop(item);
    assert.deepEqual(w.errors, []);
});

test('the twelve plugins can load and reload together with lazy logging and storage', async t => {
    const w = createWorld({ decorateApi(api) {
        lazy(api, 'logger', []);
        lazy(api, 'jsonStorage', []);
    } });
    installChatButtonsHost(w);
    installSettingsSection(w);
    const stopAll = async () => {
        for (const item of [...w.loaded.values()].reverse()) await w.stop(item);
    };
    t.after(stopAll);
    for (const order of [plugins, [...plugins].reverse()]) {
        for (const slug of order) await w.start(slug);
        assert.equal(w.loaded.size, plugins.length);
        await stopAll();
        assert.deepEqual(w.errors, []);
        assert.equal(w.timers.size, 0);
    }
});
