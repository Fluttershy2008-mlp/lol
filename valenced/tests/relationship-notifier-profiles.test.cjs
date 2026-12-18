'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, Renderer, ACCOUNT } = require('../../revenge-next/tests/next-harness.cjs');
const { installSettingsSection } = require('./settings-fixture.cjs');
const { installColdProfileModule } = require('./profile-fixture.cjs');
const ID = '858884403258064896';
const PATH = 'modules/user_profile/native/showUserProfileActionSheet.tsx';
async function scenario(t, mode = 'cold', options = {}) {
    const w = createWorld(options);
    const cold = installColdProfileModule(w, { discord358: mode.startsWith('358'), relativeFirst: mode === 'relative-first', android35815: mode === '358.15' });
    if (mode === '358-named' || mode === 'relative-first') {
        const show = cold.namespace.default;
        cold.namespace.default = function showUserProfileActionSheet(...args) { return show(...args); };
        delete cold.namespace.USER_PROFILE_ACTION_SHEET_KEY_PREFIX;
        delete cold.namespace.getUserProfileActionSheetKey;
    }
    if (mode === 'unavailable') delete w.U.modules.finders.filters.withDependencies;
    const registry = installSettingsSection(w);
    const relationships = { ...w.relationships };
    if (mode === 'imported' || mode === 'namespace') w.addModule(cold.namespace, mode === 'imported' ? PATH : undefined);
    const initial = { accounts: { [ACCOUNT]: { snapshots: {}, manual: {}, history: [
        { id: ID, category: 'friends', name: '2livelyy', text: 'You are no longer friends with 2livelyy.', at: 1800000000000, offline: true },
    ] } } };
    const item = await w.start('relationship-notifier', initial);
    await w.advance(5000);
    const route = 'dev.fluttershy2008.relationship-notifier.valenced-settings';
    assert.ok(registry.section.settings.includes(route), 'Relationship Notifier is under Valenced settings');
    const Page = w.registeredScreens.get(route).screen.getComponent();
    let ui;
    await Renderer.act(async () => { ui = Renderer.create(w.React.createElement(Page)); });
    const callback = ui.root.findAll(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Open profile for 2livelyy')[0]?.props.onPress;
    assert.equal(typeof callback, 'function');
    t.after(async () => {
        await Renderer.act(async () => ui.unmount());
        for (const running of [...w.loaded.values()].reverse()) await w.stop(running);
        assert.deepEqual(w.relationships, relationships);
        assert.equal(w.timers.size, 0); assert.equal(w.moduleWaiters.size, 0); assert.equal(w.pathWaiters.size, 0);
        assert.deepEqual(w.errors, []);
    });
    return { w, cold, item, initial, ui, callback };
}
for (const mode of ['358.15', 'cold', '358-named', '358-anonymous', 'relative-first', 'imported', 'namespace']) test('RelationshipNotifier opens an uncached removed friend using the ' + mode + ' profile module', async t => {
    const { w, cold, item, callback } = await scenario(t, mode);
    assert.equal(w.users[ID], undefined, 'removed user is not cached');
    assert.equal(cold.initializedFactories(), 0, 'opening settings does not initialize profile factories');
    await Renderer.act(async () => { await callback(); });
    const opened = w.calls.filter(call => call[0] === 'profileOpened');
    assert.equal(opened.length, 1, JSON.stringify(w.alerts));
    assert.equal(w.calls.some(call => call[0] === 'openURL'), false);
    assert.equal(opened[0][1].userId, ID);
    assert.equal(typeof opened[0][1].userId, 'string');
    assert.equal(opened[0][2], 'stack');
    assert.equal(cold.initializedFactories(), ['imported', 'namespace'].includes(mode) ? 0 : 1);
    assert.equal(cold.unrelatedFactories(), 0);
    assert.equal(w.alerts.length, 0);
    assert.equal(item.api.jsonStorage.cache.accounts[ACCOUNT].history.length, 1);
});
for (const reason of ['stop/restart', 'account switch']) test('RelationshipNotifier ignores old profile callbacks after ' + reason, async t => {
    const { w, cold, item, initial, callback } = await scenario(t);
    if (reason === 'stop/restart') {
        await Renderer.act(async () => w.stop(item));
        await w.start('relationship-notifier', initial);
    } else await Renderer.act(async () => w.setAccount('200000000000000099'));
    await Renderer.act(async () => { await callback(); });
    assert.equal(cold.initializedFactories(), 0);
    assert.equal(w.calls.some(call => call[0] === 'profileOpened' || call[0] === 'openURL'), false);
    assert.equal(w.alerts.length, 0);
});
for (const reason of ['stop', 'account switch']) test('RelationshipNotifier suppresses a late profile error after ' + reason, async t => {
    const { w, cold, item, callback } = await scenario(t);
    let reject;
    const request = new Promise((_resolve, fail) => { reject = fail; });
    cold.namespace.default = (options, stack) => { w.calls.push(['profileOpened', options, stack]); return request; };
    let pending;
    await Renderer.act(async () => { pending = callback(); });
    assert.equal(w.calls.filter(call => call[0] === 'profileOpened').length, 1);
    if (reason === 'stop') await Renderer.act(async () => w.stop(item));
    else await Renderer.act(async () => w.setAccount('200000000000000099'));
    await Renderer.act(async () => { reject(new Error('Late profile request failure')); await pending; });
    assert.equal(w.alerts.length, 0);
    assert.equal(cold.unrelatedFactories(), 0);
});

test('RelationshipNotifier routes a saved user through Discord without an app link', async t => {
    const { w, callback } = await scenario(t, 'unavailable');
    const opened = [];
    w.addModule({ default: props => opened.push(props) }, 'modules/links/native/handleSupportedURL.tsx');
    await Renderer.act(async () => { await callback(); });
    assert.equal(opened.length, 1);
    assert.equal(opened[0].payload.userId, ID);
    assert.equal(opened[0].payload.type, 'user-profile');
    assert.equal(w.calls.some(call => call[0] === 'openURL'), false);
    assert.equal(w.alerts.length, 0);
});

test('RelationshipNotifier asks the in-app URL handler to keep the profile inside Discord', async t => {
    const { w, callback } = await scenario(t, 'unavailable');
    const links = [];
    w.addModule({ handleURL(url, options) { links.push([url, options.allowExternal]); } },
        'modules/links/native/handleURL.tsx');
    await Renderer.act(async () => { await callback(); });
    assert.deepEqual(links, [['https://discord.com/users/' + ID, false]]);
    assert.equal(w.calls.some(call => call[0] === 'openURL'), false);
    assert.equal(w.alerts.length, 0);
});

test('RelationshipNotifier abandons the link fallback if the active account changes', async t => {
    const { w, callback } = await scenario(t, 'unavailable');
    let finish;
    w.addModule({ default: () => new Promise(resolve => { finish = resolve; }) },
        'modules/links/native/handleSupportedURL.tsx');
    let pending;
    await Renderer.act(async () => { pending = callback(); });
    await Renderer.act(async () => { w.setAccount('200000000000000099'); finish(false); await pending; });
    assert.equal(w.calls.some(call => call[0] === 'openURL'), false);
    assert.equal(w.alerts.length, 0);
});

test('View profile always asks Discord to present the full profile without a preview or a separate fetch', async t => {
    const requests = [];
    const { w, ui, callback } = await scenario(t, '358.15', { http: (...args) => { requests.push(args); } });
    delete w.U.discord.common.logger;
    delete w.RN.Linking;
    await Renderer.act(async () => { await callback(); });
    assert.deepEqual(requests, []);
    assert.deepEqual(w.calls.filter(call => call[0] === 'openLazy').map(call => call[1]), ['UserProfile' + ID]);
    assert.equal(ui.root.findAllByType('Modal').length, 0);
    assert.doesNotMatch(JSON.stringify(ui.toJSON()), /View here|Saved notification details/);
    assert.equal(w.alerts.length, 0);
    await Renderer.act(async () => {
        await ui.root.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === 'Copy <@' + ID + '>').props.onPress();
    });
    assert.equal(w.clipboard.at(-1), '<@' + ID + '>');
});

test('the last route uses a Discord URI with the full uncached user ID', async t => {
    const { w, ui, callback } = await scenario(t, 'unavailable');
    await Renderer.act(async () => { await callback(); });
    assert.deepEqual(w.calls.filter(c => c[0] === 'openURL'), [['openURL', 'discord://-/users/' + ID]]);
    assert.equal(ui.root.findAllByType('Modal').length, 0);
    assert.equal(w.alerts.length, 0);
});

test('failure of all native routes never presents saved details as a profile', async t => {
    const { w, ui, callback } = await scenario(t, 'unavailable');
    w.RN.Linking.openURL = async () => { throw Error('no link handler'); };
    await Renderer.act(async () => { await callback(); });
    assert.equal(ui.root.findAllByType('Modal').length, 0);
    assert.equal(w.alerts.length, 1);
    assert.equal(w.alerts[0][0], 'Discord profile unavailable');
    assert.doesNotMatch(w.alerts[0][1], /2livelyy|Saved notification/);
});

test('prefixed Discord app import opens the requested profile without an external link', async t => {
    const { w, callback } = await scenario(t, 'unavailable');
    const opened = [];
    w.addModule({ default: opts => opened.push(opts.userId) }, '../discord_app/' + PATH);
    await Renderer.act(async () => { await callback(); });
    assert.deepEqual(opened, [ID]);
    assert.equal(w.calls.some(call => call[0] === 'openURL'), false);
    assert.equal(w.alerts.length, 0);
});
