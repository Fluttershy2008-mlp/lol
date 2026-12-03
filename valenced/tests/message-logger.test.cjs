'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
const { createWorld, React, Renderer, CHANNEL } = require('../../revenge-next/tests/next-harness.cjs');
const h = React.createElement;

test('Message Logger bundle matches its source', () => {
    execFileSync(process.execPath, [path.join(__dirname, '../plugins/message-logger/build.mjs'), '--check']);
});

test('Message Logger colours only retained deletions on native chat rows', async t => {
    const w = createWorld({ curatedOnly: true });
    w.RN.processColor = hex => {
        if (typeof hex !== 'string') return undefined;
        const rgba = Number.parseInt(hex.slice(1).padEnd(8, 'f'), 16);
        return (rgba >>> 8) | (rgba << 24);
    };
    const source = w.messages[0];
    const row = Object.freeze({ type: 1, message: Object.freeze({
        id: source.id, textColor: -1, content: Object.freeze([{ type: 'text', content: '[deleted] A test message' }]),
    }) });
    class RowManager {
        base = row;
        generate({ nativeRow = this.base }) { return nativeRow; }
    }
    const originalGenerate = RowManager.prototype.generate;
    const renderer = new RowManager();
    const args = { rowType: 1, message: source };
    const item = await w.start('message-logger', { keepDeletedInChat: true });
    t.after(async () => {
        await w.stop(item);
        assert.equal(RowManager.prototype.generate, originalGenerate);
        assert.equal(renderer.generate(args), row);
        assert.equal(w.timers.size, 0);
        assert.deepEqual(w.errors, []);
    });

    w.addModule({ default: RowManager });
    assert.notEqual(RowManager.prototype.generate, originalGenerate);
    assert.equal(renderer.generate({ ...args, message: { ...source, content: '[deleted] A test message' } }), row);
    await w.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: source.id });
    await w.advance(16);
    const update = w.calls.find(([kind, event]) => kind === 'dispatch' && event.__vml_synthetic)?.[1];
    assert.equal(update?.message.content, '[deleted] A test message');

    const retained = renderer.generate(args);
    assert.equal(retained.message.textColor, w.RN.processColor('#ff8589'));
    assert.equal(retained.backgroundHighlight.backgroundColor, w.RN.processColor('#ed424526'));
    assert.equal(retained.backgroundHighlight.gutterColor, w.RN.processColor('#ed4245'));
    assert.equal(retained.message.content, row.message.content);
    assert.equal(row.message.textColor, -1);
    assert.equal(row.backgroundHighlight, undefined);
    assert.equal(renderer.generate({ ...args, message: { ...source, channel_id: 'different-channel' } }), row);
    const separator = { ...row, type: 2 };
    assert.equal(renderer.generate({ ...args, nativeRow: separator }), separator);
    const untypedRow = { message: row.message };
    assert.equal(renderer.generate({ ...args, nativeRow: untypedRow }).message.textColor, retained.message.textColor);
    assert.equal(renderer.generate({ ...args, rowType: 2, nativeRow: untypedRow }), untypedRow);
    assert.equal(renderer.generate({ ...args, nativeRow: null }), null);

    w.stores.ThemeStore.theme = 'light';
    const nativeHighlight = { ...row, backgroundHighlight: { backgroundColor: 2, gutterColor: 3 } };
    const light = renderer.generate({ ...args, nativeRow: nativeHighlight });
    assert.equal(light.message.textColor, w.RN.processColor('#b42331'));
    assert.equal(light.backgroundHighlight, nativeHighlight.backgroundHighlight);
});

test('Message Logger opens the selected edit and clears only its local history', async t => {
    const w = createWorld({ curatedOnly: true });
    const views = [];
    const item = await w.start('message-logger');
    async function mount(element) {
        let view;
        await Renderer.act(async () => { view = Renderer.create(element); });
        views.push(view);
        return view;
    }
    t.after(async () => {
        await Renderer.act(async () => { for (const view of views.reverse()) view.unmount(); });
        await w.stop(item);
        assert.equal(w.timers.size, 0);
        assert.deepEqual(w.errors, []);
    });
    const message = w.messages[0];
    message.attachments = [{ id: '123', filename: 'before.png', url: 'https://cdn.discord.test/before.png' }];
    const Row = w.U.discord.design.Design.ActionSheetRow;
    const MessageRows = React.memo(() => h(w.RN.View, null, h(Row, { label: 'Reply' })));
    const sheet = { default: props => h(MessageRows, props) };
    const openMenu = async (props = { message }) => {
        const resolved = await w.sheets.openLazy(Promise.resolve(sheet), 'MessageLongPressActionSheet', props);
        return mount(h(resolved.default, props));
    };
    const rows = (view, label) => view.root.findAll(node => node.type === 'ActionSheetRow' && node.props.label === label);
    assert.equal(rows(await openMenu(), 'View Message History').length, 0);

    await w.dispatcher.dispatch({ type: 'MESSAGE_UPDATE', message: { id: message.id, channel_id: CHANNEL,
        content: 'Edited text', attachments: [], edited_timestamp: '2026-12-01T19:00:00Z' } });
    const menu = await openMenu({ channelId: CHANNEL, messageId: message.id });
    assert.equal(rows(menu, 'Reply').length, 1);
    assert.equal(rows(menu, 'View Message History').length, 1);
    assert.equal(rows(menu, 'Clear Message History').length, 1);
    await Renderer.act(async () => {
        rows(menu, 'View Message History')[0].props.onPress();
        await w.advance(150);
    });
    const route = w.calls.find(call => call[0] === 'navigate');
    assert.ok(route);
    assert.ok(w.calls.findIndex(call => call[0] === 'hideSheet') < w.calls.indexOf(route));
    const Page = w.registeredScreens.get(route[1]).screen.getComponent();
    const detail = JSON.stringify((await mount(h(Page, { route: { params: route[2] } }))).toJSON());
    for (const value of ['A test message', 'Edited text', 'Removed attachment: ', 'before.png']) assert.ok(detail.includes(value));

    await Renderer.act(async () => {
        rows(menu, 'Clear Message History')[0].props.onPress();
        await w.advance(150);
        w.alerts.at(-1)[2].find(button => button.text === 'Clear').onPress();
        await w.advance(40);
    });
    assert.equal(rows(await openMenu(), 'View Message History').length, 0);
    assert.equal(w.calls.some(call => call[0] === 'http' || call[0] === 'sendMessage'), false);
});
