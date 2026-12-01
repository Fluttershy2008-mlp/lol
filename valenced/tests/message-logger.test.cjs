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
