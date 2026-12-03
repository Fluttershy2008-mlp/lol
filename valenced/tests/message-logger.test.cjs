'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
const { createWorld, React, Renderer, CHANNEL, ACCOUNT, FRIEND } = require('../../revenge-next/tests/next-harness.cjs');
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

test('Message Logger saves history before stop and restores it only for the same signed-in account', async t => {
    const original = createWorld({ curatedOnly: true });
    const item = await original.start('message-logger');
    t.after(() => original.stop(item));
    const message = original.messages[0];
    await original.dispatcher.dispatch({ type: 'MESSAGE_UPDATE', message: {
        id: message.id, channel_id: CHANNEL, content: 'Edited before closing',
    } });
    message.content = 'Edited before closing';
    await original.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: message.id });
    await original.advance(32);
    const saved = structuredClone(item.api.jsonStorage.cache);
    assert.equal(saved.keepHistoryAfterRestart, true);
    assert.equal(saved.messageLoggerHistory.accounts[0].id, ACCOUNT);
    assert.equal(saved.messageLoggerHistory.accounts[0].records[0].current.content, 'Edited before closing');
    await original.stop(item);
    assert.deepEqual(item.api.jsonStorage.cache.messageLoggerHistory, saved.messageLoggerHistory);

    const reopened = createWorld({ curatedOnly: true });
    reopened.messages.length = 0;
    const afterRestart = await reopened.start('message-logger', saved);
    const view = await reopened.render(afterRestart);
    t.after(async () => {
        await Renderer.act(async () => view.unmount());
        await reopened.stop(afterRestart);
        assert.equal(reopened.stores.UserStore.listeners.size, 0);
        assert.deepEqual(reopened.errors, []);
    });
    const press = label => view.root.findAllByType('Pressable').find(button => button.props.accessibilityLabel === label).props.onPress();
    const records = () => view.root.findByType(reopened.RN.FlatList).props.data;
    await Renderer.act(async () => press('Open message history'));
    assert.equal(records().length, 1);
    assert.equal(records()[0].edits[0].content, 'A test message');
    assert.equal(records()[0].current.content, 'Edited before closing');
    assert.ok(records()[0].deletedAt);
    assert.equal(reopened.calls.some(([kind]) => ['receiveMessage', 'sendMessage', 'http'].includes(kind)), false);
    await Renderer.act(async () => { reopened.setAccount(FRIEND); await reopened.advance(32); });
    assert.equal(records().length, 0);
    await Renderer.act(async () => { reopened.setAccount(ACCOUNT); await reopened.advance(32); });
    assert.equal(records().length, 1);

    await Renderer.act(async () => {
        press('Clear all history');
        reopened.alerts.at(-1)[2].find(button => button.text === 'Clear').onPress();
        await reopened.advance(32);
    });
    assert.equal(records().length, 0);
    assert.equal(afterRestart.api.jsonStorage.cache.messageLoggerHistory, undefined);
});

test('Message Logger archives a replayed deletion when its earlier copy reached the client', async t => {
    const w = createWorld({ curatedOnly: true });
    const item = await w.start('message-logger', { logEdits: false });
    t.after(() => w.stop(item));
    const message = { id: '900000000000000105', channel_id: CHANNEL, content: 'Received in the background', author: w.users[FRIEND] };
    await w.dispatcher.dispatch({ type: 'MESSAGE_CREATE', message });
    assert.equal(w.stores.MessageStore.getMessage(CHANNEL, message.id), undefined);
    assert.equal(item.api.jsonStorage.cache.messageLoggerHistory, undefined);

    await w.dispatcher.dispatch({ type: 'CONNECTION_OPEN', user: { id: ACCOUNT } });
    await w.dispatcher.dispatch({ type: 'MESSAGE_UPDATE', message: { id: message.id, channel_id: CHANNEL, content: 'Latest received text' } });
    await w.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: message.id });
    await w.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: '900000000000000106' });
    await w.advance(32);
    const saved = item.api.jsonStorage.cache.messageLoggerHistory.accounts[0].records;
    assert.equal(saved.length, 1);
    assert.equal(saved[0].id, message.id);
    assert.equal(saved[0].current.content, 'Latest received text');
    assert.ok(saved[0].deletedAt);
    assert.equal(saved[0].edits.length, 0);
    assert.ok(w.calls.some(([kind, event]) => kind === 'dispatch' && event.type === 'MESSAGE_DELETE' && event.id === message.id));
    assert.ok(!w.calls.some(([kind, event]) => kind === 'dispatch' && event.__vml_synthetic));

    await w.dispatcher.dispatch({ type: 'LOGOUT_START' });
    await w.dispatcher.dispatch({ type: 'MESSAGE_CREATE', message });
    await w.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: message.id });
    await w.advance(32);
    assert.equal(item.api.jsonStorage.cache.messageLoggerHistory, undefined);
});

test('Message Logger reopens Android push previews for the current account before chat has a message', async t => {
    const w = createWorld({ curatedOnly: true });
    w.messages.length = 0;
    const preview = {
        account: ACCOUNT, id: '900000000000000403', channelId: CHANNEL, authorId: FRIEND,
        authorName: 'Notification sender', content: 'Hi hello', receivedAt: 1800000000000,
    };
    let notifications = [preview, { ...preview, account: FRIEND, id: '900000000000000404', content: 'Other account' }];
    let rules;
    w.U.modules.native.callNativeMethod = async (method, args) => {
        if (method.endsWith('.notificationPreviews')) {
            rules = JSON.parse(args[0]);
            return JSON.stringify(notifications);
        }
        if (method.endsWith('.clearNotificationPreviews')) {
            const [account, channel, id] = args;
            notifications = notifications.filter(row => row.account !== account || (channel && row.channelId !== channel) || (id && row.id !== id));
            return true;
        }
    };
    const item = await w.start('message-logger');
    const view = await w.render(item);
    t.after(async () => {
        await Renderer.act(async () => view.unmount());
        await w.stop(item);
        assert.equal(w.appListeners.size, 0);
        assert.deepEqual(w.errors, []);
    });
    const press = label => view.root.findAllByType('Pressable').find(button => button.props.accessibilityLabel === label).props.onPress();
    const records = () => view.root.findByType(w.RN.FlatList).props.data;
    await Renderer.act(async () => { press('Open message history'); await w.advance(64); });
    await Renderer.act(async () => { press('Notifications'); await w.advance(64); });
    assert.equal(rules.account, ACCOUNT);
    assert.equal(rules.enabled, true);
    assert.equal(records().length, 1);
    assert.equal(records()[0].current.content, 'Hi hello');
    assert.equal(records()[0].fromNotification, true);
    assert.equal(records()[0].deletedAt, null);
    assert.equal(item.api.jsonStorage.cache.messageLoggerHistory, undefined);

    await Renderer.act(async () => {
        await w.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: CHANNEL, id: preview.id });
        await w.advance(64);
    });
    assert.equal(records().length, 1);
    assert.ok(records()[0].deletedAt);
    assert.equal(item.api.jsonStorage.cache.messageLoggerHistory.accounts[0].records[0].current.content, 'Hi hello');
    assert.equal(w.calls.some(([kind]) => ['receiveMessage', 'sendMessage', 'http'].includes(kind)), false);
    await Renderer.act(async () => {
        press('Clear all history');
        w.alerts.at(-1)[2].find(button => button.text === 'Clear').onPress();
        await w.advance(64);
    });
    assert.equal(records().length, 0);
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].account, FRIEND);
});
