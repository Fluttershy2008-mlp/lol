'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, React, Renderer, BLOCKED, IGNORED, FRIEND, CHANNEL, GUILD } = require('../../revenge-next/tests/next-harness.cjs');
const { installChatButtonsHost } = require('./chat-buttons-fixture.cjs');

const slug = 'hide-blocked-and-ignored-messages';
const mixed = '300000000000000002', partial = '300000000000000003', dm = '300000000000000004';
const id = n => `900000000000000${String(n).padStart(3, '0')}`;
const textRowPath = 'modules/channel_list_v2/native/items/TextChannel.tsx';
const dotPath = 'modules/channel_list_v2/native/components/StaticChannelIndicator.tsx';
const legacyPath = 'modules/guild_sidebar/native/';
const act = Renderer.act;

function fixture(w) {
  const { patches } = installChatButtonsHost(w);
  const states = new Map(), history = new Map();
  const { ReadStateStore: read, MessageStore: messages } = w.stores;
  read.ackMessageId = channel => states.get(channel)?.ack;
  read.lastMessageId = channel => states.get(channel)?.latest;
  read.hasUnread = channel => Boolean(states.get(channel)?.unread);
  messages.getMessages = channel => history.get(channel);
  messages.hasPresent = channel => history.has(channel);
  const jsx = w.U.react.ReactJSXRuntime.jsx;
  const subscribe = fn => { read.addChangeListener(fn); return () => read.removeChangeListener(fn); };
  const Dot = ({ unread, channelId }) => unread ? jsx(w.RN.View, { testID: `dot-${channelId}` }) : null;
  const Base = React.memo(({ unread, channelId }) => jsx(Dot, { unread, channelId }));
  function useChannelRow(channel, Indicator) {
    const unread = React.useSyncExternalStore(subscribe, () => read.hasUnread(channel.id));
    return jsx(w.RN.View, { children: [jsx(w.RN.Text, { children: `row-${channel.id}` }, 'name'),
      jsx(Indicator, { unread, channelId: channel.id }, 'indicator')] });
  }
  const TextChannel = React.memo(({ channel }) => useChannelRow(channel, Dot));
  const Legacy = React.memo(({ channel }) => useChannelRow(channel.channel, Base));
  const modules = () => {
    w.addModule({ default: TextChannel }, textRowPath);
    w.addModule({ default: Dot }, dotPath);
    w.addModule({ default: Legacy }, legacyPath + 'ChannelItem.tsx');
    w.addModule({ default: Base }, legacyPath + 'BaseChannelItem.tsx');
  };
  return {
    read, states, history, modules, patches,
    element(channelId, legacy = false) {
      const channel = w.channels[channelId];
      return legacy ? jsx(Legacy, { channel: { channel } }, channelId) : jsx(TextChannel, { channel }, channelId);
    },
    message: (channel_id, n, author) => Object.freeze({ id: id(n), channel_id, author: w.users[author] }),
  };
}

function vis(ui, channelId) {
  return ui.root.findAll(node => node.type === 'View' && node.props.testID === `dot-${channelId}`).length > 0;
}

test('channel dots follow complete filtered history, including whitelist changes, without changing native unread state', async t => {
  const w = createWorld(), f = fixture(w);
  for (const [channelId, type] of [[mixed, 0], [partial, 5], [dm, 1]]) w.channels[channelId] = { id: channelId, guild_id: GUILD, type };
  const records = {
    [CHANNEL]: [f.message(CHANNEL, 1, FRIEND), f.message(CHANNEL, 2, BLOCKED), f.message(CHANNEL, 3, IGNORED)],
    [mixed]: [f.message(mixed, 1, BLOCKED), f.message(mixed, 2, FRIEND), f.message(mixed, 3, BLOCKED)],
    [partial]: [f.message(partial, 3, BLOCKED)],
    [dm]: [f.message(dm, 1, FRIEND), f.message(dm, 3, BLOCKED)],
  };
  for (const [channel, rows] of Object.entries(records)) {
    f.states.set(channel, Object.freeze({ ack: id(1), latest: id(3), unread: true }));
    f.history.set(channel, Object.freeze({ ready: true, hasMoreBefore: true, hasMoreAfter: false, _array: Object.freeze(rows) }));
  }
  const item = await w.start(slug, { whitelistedIds: [IGNORED] });
  // The channel-list modules load lazily on mobile.
  f.modules();
  let ui, settings;
  t.after(async () => {
    await act(async () => { ui?.unmount(); settings?.unmount(); });
    if (w.loaded.has(slug)) await act(async () => w.stop(item));
    assert.equal(f.patches.size, 0);
    assert.equal(w.pathWaiters.size, 0);
    assert.equal(w.timers.size, 0);
    assert.deepEqual(w.errors, []);
  });
  await act(async () => {
    ui = Renderer.create(React.createElement(React.Fragment, null,
      f.element(CHANNEL), f.element(mixed, true), f.element(partial), f.element(dm)));
  });
  assert.deepEqual([CHANNEL, mixed, partial, dm].map(channel => vis(ui, channel)), [false, true, true, true]);
  assert.equal(ui.root.findAllByType('Text').length, 4);
  assert.equal(f.read.hasUnread(CHANNEL), true);
  assert.equal(f.read.ackMessageId(CHANNEL), id(1));
  settings = await w.render(item);
  const whitelist = settings.root.findAllByType('Switch').find(node => node.props.accessibilityLabel === 'Show whitelisted users');
  assert.ok(whitelist);
  await act(async () => whitelist.props.onValueChange(true));
  assert.equal(vis(ui, CHANNEL), true);
  await act(async () => {
    f.states.set(mixed, { ack: id(2), latest: id(3), unread: true });
    f.read.emitChange();
    await w.advance(0);
  });
  assert.equal(vis(ui, mixed), false, 'the legacy row also hides its dot after the visible message is acknowledged');
  await act(async () => w.stop(item));
  assert.equal(vis(ui, mixed), true);
  assert.equal(w.calls.some(([op]) => ['ack', 'markRead', 'fetch', 'http'].includes(op)), false);
});

test('live messages suppress dots in unopened channels only when the unread range is known', async t => {
  const w = createWorld(), f = fixture(w);
  f.modules();
  f.states.set(CHANNEL, { ack: id(1), latest: id(1), unread: false });
  const apply = ({ message }) => {
    f.states.set(CHANNEL, { ...f.states.get(CHANNEL), latest: message.id, unread: true });
    f.read.emitChange();
  };
  let pending;
  w.dispatcher.subscribe('MESSAGE_CREATE', event => { if (pending) pending.push(event); else apply(event); });
  const item = await w.start(slug);
  let ui;
  t.after(async () => {
    await act(async () => { ui?.unmount(); await w.stop(item); });
    assert.deepEqual(w.errors, []);
  });
  await act(async () => { ui = Renderer.create(f.element(CHANNEL)); });
  const send = (n, author) => w.dispatcher.dispatch({ type: 'MESSAGE_CREATE', channelId: CHANNEL, message: f.message(CHANNEL, n, author) });
  await act(async () => { await send(2, BLOCKED); await w.advance(0); });
  assert.equal(vis(ui, CHANNEL), false);
  assert.equal(f.read.hasUnread(CHANNEL), true);

  await act(async () => {
    pending = [];
    await send(3, FRIEND); await send(4, IGNORED);
    pending.forEach(apply); pending = undefined;
    await w.advance(0);
  });
  assert.equal(vis(ui, CHANNEL), true, 'a visible message can precede a filtered message in the same batch');

  await act(async () => {
    f.states.set(CHANNEL, { ack: id(3), latest: id(4), unread: true });
    f.read.emitChange();
    await w.advance(0);
  });
  assert.equal(vis(ui, CHANNEL), false);

  await act(async () => { await w.dispatcher.dispatch({ type: 'CONNECTION_OPEN' }); await send(5, BLOCKED); await w.advance(0); });
  assert.equal(vis(ui, CHANNEL), true, 'a connection reset leaves earlier uncached unread messages unknown');
  assert.equal(w.calls.some(([op]) => ['ack', 'markRead', 'fetch', 'http'].includes(op)), false);
});
