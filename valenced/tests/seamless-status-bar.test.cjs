'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, Renderer } = require('../../revenge-next/tests/next-harness.cjs');
const slug = 'seamless-status-bar', method = 'dev.fluttershy2008.seamless-status-bar.configure';

function setup(t, version = 37, native = true) {
    const w = createWorld(), bar = [], calls = [], views = [];
    w.RN.Platform.Version = version;
    w.RN.StatusBar = {
        pushStackEntry(value) { bar.push(value); return value; },
        replaceStackEntry(entry, next) { assert.equal(bar.pop(), entry); bar.push(next); return next; },
        popStackEntry(entry) { assert.equal(bar.pop(), entry); },
    };
    w.U.modules.native.callNativeMethod = async (name, args) => {
        assert.equal(name, method);
        calls.push(args);
        if (!native) throw Error('Android component not loaded');
        return true;
    };
    async function mount(item) {
        const ui = await w.render(item);
        views.push(ui);
        const get = label => ui.root.findAll(n => typeof n.type === 'string' && n.props.accessibilityLabel === label)[0];
        const tap = label => Renderer.act(async () => get(label).props.onPress());
        return { get, tap, ui };
    }
    const latest = () => Array.from(calls.at(-1));
    t.after(async () => {
        for (const view of views) await Renderer.act(async () => view.unmount());
        for (const item of w.loaded.values()) await w.stop(item);
        assert.equal(w.appListeners.size + w.timers.size + bar.length, 0);
        assert.deepEqual(w.errors, []);
        assert.equal(w.calls.length, 0);
    });
    return { w, bar, calls, mount, latest };
}

test('Android 17 starts in automatic mode, reapplies on resume and cleans up', async t => {
    const { w, calls, latest, bar } = setup(t);
    const item = await w.start(slug);
    assert.deepEqual(latest(), ['auto', '#101F34', true]);
    assert.equal(bar.length, 0);
    for (const handler of w.appListeners) handler('background');
    assert.equal(calls.length, 1);
    for (const handler of w.appListeners) handler('active');
    assert.equal(calls.length, 2);
    await w.stop(item);
    await item.api.jsonStorage.set({ mode: 'clear' }, true);
    assert.equal(calls.length, 2);
});

test('mode, gap and validated colour controls apply live and persist across restarts', async t => {
    const { w, latest, mount } = setup(t);
    const item = await w.start(slug, { colour: 'invalid', mode: 'old', extra: 'kept' });
    const { get, tap, ui } = await mount(item);
    assert.ok(get('Automatic').props.accessibilityState.checked);
    await tap('Transparent');
    assert.equal(get('Hex colour'), undefined);
    assert.deepEqual(latest(), ['clear', '#101F34', true]);
    await tap('Solid colour');
    await Renderer.act(async () => get('Hex colour').props.onChangeText('broken'));
    assert.equal(get('Apply colour').props.disabled, true);
    await Renderer.act(async () => get('Hex colour').props.onChangeText(' 12abef '));
    await tap('Apply colour');
    await Renderer.act(async () => get('Fix extra top spacing').props.onValueChange(false));
    assert.deepEqual(latest(), ['colour', '#12ABEF', false]);
    const saved = structuredClone(item.api.jsonStorage.cache);
    assert.equal(saved.extra, 'kept');
    await Renderer.act(async () => ui.unmount());
    await w.stop(item);
    await w.start(slug, saved);
    assert.deepEqual(latest(), ['colour', '#12ABEF', false]);
});

test('legacy React Native stack is reversible and never sets hidden or navigation properties', async t => {
    const { w, bar } = setup(t, 33);
    const item = await w.start(slug);
    assert.deepEqual({ ...bar[0] }, { animated: false, backgroundColor: 'transparent', translucent: true });
    await item.api.jsonStorage.set({ extend: false }, true);
    // The storage listener dispatches a cross-realm bridge promise.
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual({ ...bar[0] }, { animated: false, backgroundColor: 'transparent' });
    await w.stop(item);
    assert.equal(bar.length, 0);
});

test('missing bridge shows a restart notice and a late bridge reply cannot revive a stopped plugin', async t => {
    const { w, bar, mount } = setup(t, 36, false);
    const item = await w.start(slug, { mode: 'colour', colour: '#6933ff' });
    const { ui } = await mount(item);
    assert.equal(bar[0].backgroundColor, '#6933FF');
    assert.ok(ui.root.findAllByType('Text').some(n => /Fully close/.test(n.props.children)));
    let finish;
    w.U.modules.native.callNativeMethod = () => new Promise(resolve => { finish = resolve; });
    for (const handler of w.appListeners) handler('active');
    await Renderer.act(async () => w.stop(item));
    finish(true);
    await Promise.resolve();
    assert.deepEqual(bar, []);
});

test('non-Android hosts make no window changes', async t => {
    const { w, calls } = setup(t);
    w.RN.Platform.OS = 'ios';
    await w.start(slug);
    assert.equal(calls.length, 0);
});
