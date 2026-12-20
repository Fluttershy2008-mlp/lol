'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, React, Renderer, ACCOUNT, FRIEND, BLOCKED, IGNORED, GUILD, CHANNEL } =
  require('../../revenge-next/tests/next-harness.cjs');
const { installChatButtonsHost } = require('./chat-buttons-fixture.cjs');
const slug = 'hide-blocked-and-ignored-messages', h = React.createElement;
const id = '900000000000000099', role = '700000000000000099';

async function scene(t, options = {}, setup = () => {}) {
  const w = createWorld(), host = installChatButtonsHost(w), views = [];
  setup(w);
  class Message { getChannelId() { return this.channel_id; } }
  const author = Object.freeze({ ...w.users[BLOCKED], global_name: 'Blocked User', displayName: 'B. User' });
  const member = Object.freeze({ user: author, nick: 'Test Nick' });
  w.stores.GuildMemberStore.getMember = (_, who) => who === BLOCKED ? member : undefined;
  const message = Object.freeze(Object.assign(new Message(), {
    id, channel_id: CHANNEL, guild_id: GUILD, author, member,
    mentions: Object.freeze([w.users[ACCOUNT], BLOCKED, w.users[IGNORED], w.users[FRIEND]]),
    content: '<@' + ACCOUNT + '> <@!' + BLOCKED + '> <@' + IGNORED + '> <@' + FRIEND + '> <@&' + role + '> hello',
    attachments: Object.freeze([{ id: 'image' }]),
  }));
  const notice = Object.freeze({ id: 'inbox-1', message_channel_id: CHANNEL, type: 'mention',
    title: 'Test Nick mentioned you in #chat', body: '@Test Owner @Blocked User @ignored @Test Friend hello',
    author, message, senderName: author.username });
  const other = Object.freeze({ id: 'other', type: 'friend_request', user: author });
  const rows = Object.freeze([notice, other]);
  const state = Object.freeze({ notifCenterItems: rows, cursor: 'next' });
  const inbox = { get items() { return rows; }, getItems: () => rows, getState: () => state, emitChange() {} };
  w.stores.NotificationCenterItemsStore = inbox;
  const item = await w.start(slug, options);
  const loader = { useNotificationCenterItemsLoader: () => ({ items: rows, cursor: 'next' }) };
  w.addModule(loader, 'modules/notification_center/useNotificationCenterItemsLoader.tsx');
  const recent = { getMentions: () => [message], hasMention: () => true };
  w.addModule({ default: recent }, 'modules/inbox/RecentMentionsStore.tsx');
  const banner = { getCurrentNotification: () => notice };
  w.addModule(banner, 'stores/native/InAppNotificationStore.tsx');
  async function mount(element = h(item.options.SettingsComponent, { api: item.api })) {
    let ui;
    await Renderer.act(async () => { ui = Renderer.create(element); });
    views.push(ui);
    const get = (type, label) => ui.root.findAll(n => n.type === type && n.props.accessibilityLabel === label)[0];
    const press = label => Renderer.act(async () => get('Pressable', label).props.onPress());
    const toggle = (label, value) => Renderer.act(async () => get('Switch', label).props.onValueChange(value));
    const words = () => ui.root.findAllByType('Text').map(n => n.props.children).filter(v => typeof v === 'string');
    return { ui, get, press, toggle, words };
  }
  t.after(async () => {
    for (const ui of views.reverse()) await Renderer.act(async () => ui.unmount());
    for (const plugin of [...w.loaded.values()]) await w.stop(plugin);
    assert.deepEqual(w.errors, []);
    assert.equal(w.timers.size + w.pathWaiters.size + host.patches.size, 0);
  });
  return { w, host, item, message, notice, rows, state, inbox, loader, recent, banner, mount };
}

test('sender names and hidden tags are removed from inbox, loader, recent mentions and foreground banner copies', async t => {
  const f = await scene(t);
  const shown = f.inbox.items;
  assert.equal(shown, f.inbox.items);
  assert.equal(shown[1], f.rows[1]);
  assert.equal(shown[0].title, 'Hidden user mentioned you in #chat');
  assert.equal(shown[0].senderName, 'Hidden user');
  assert.equal(shown[0].author.username, 'Hidden user');
  assert.equal(shown[0].body, '@Test Owner @Test Friend hello');
  assert.equal(f.inbox.getItems(), shown);
  const page = f.loader.useNotificationCenterItemsLoader();
  assert.equal(page.cursor, 'next');
  assert.equal(page.items[0], shown[0]);
  assert.equal(f.banner.getCurrentNotification(), shown[0]);
  for (const view of [shown[0].message, f.recent.getMentions()[0]]) {
    assert.equal(view.getChannelId(), CHANNEL);
    assert.equal(view.author.id, BLOCKED);
    assert.equal(view.author.global_name, 'Hidden user');
    assert.equal(view.author.displayName, 'Hidden user');
    assert.equal(view.member.nick, 'Hidden user');
    assert.equal(view.member.user.username, 'Hidden user');
    assert.equal(view.content, '<@' + ACCOUNT + '> <@' + FRIEND + '> <@&' + role + '> hello');
    assert.deepEqual(Array.from(view.mentions, u => u.id), [ACCOUNT, FRIEND]);
    assert.equal(view.attachments, f.message.attachments);
  }
  assert.equal(f.inbox.getState(), f.state);
  assert.equal(f.state.notifCenterItems, f.rows);
  assert.equal(f.message.author.username, 'blocked');
  assert.equal(f.w.stores.UserStore.getUser(BLOCKED).username, 'blocked');
  assert.equal(f.message.member.nick, 'Test Nick');
  assert.equal(f.message.mentions.length, 4);
  assert.equal(f.recent.hasMention(id), true);
  await f.w.stop(f.item);
  assert.equal(f.inbox.items, f.rows);
  assert.equal(f.loader.useNotificationCenterItemsLoader().items, f.rows);
  assert.equal(f.banner.getCurrentNotification(), f.notice);
  assert.equal(f.recent.getMentions()[0], f.message);
});

test('whitelisting and changes to block or ignore state update just the relevant names', async t => {
  const f = await scene(t, { whitelistEnabled: true, whitelistedIds: [BLOCKED] });
  const { w, inbox } = f;
  assert.equal(inbox.items[0].author.username, 'blocked');
  assert.ok(inbox.items[0].message.content.includes(BLOCKED));
  assert.ok(!inbox.items[0].message.content.includes(IGNORED));
  delete w.relationships[IGNORED]; w.stores.RelationshipStore.emitChange();
  assert.equal(inbox.items, f.rows);
  w.relationships[FRIEND] = 2; w.stores.RelationshipStore.emitChange();
  assert.ok(!inbox.items[0].message.content.includes(FRIEND));
  assert.equal(inbox.items[0].author.username, 'blocked');
  assert.equal(w.calls.some(c => ['unblock','block','ack','http','markRead'].includes(c[0])), false);
});

test('the server filter still suppresses a full row first, turning it off restores a masked, tappable ping', async t => {
  const f = await scene(t, { hiddenServerIds: [GUILD] });
  const screen = await f.mount();
  assert.deepEqual(Array.from(f.inbox.items), [f.rows[1]]);
  assert.equal(f.banner.getCurrentNotification(), null);
  await screen.toggle('Hide pings from selected servers', false);
  assert.equal(f.inbox.items[0].message.author.username, 'Hidden user');
  assert.equal(f.inbox.items[0].message.id, id);
  assert.equal(f.banner.getCurrentNotification().message.id, id);
});

test('row fallback masks resolved nicknames and exact tag spans without editing the message or a longer name', async t => {
  const f = await scene(t);
  const { w } = f;
  let calls = 0;
  const render = () => h(w.RN.Pressable, { onPress: () => ++calls, accessibilityLabel: 'Test Nick mentioned you' },
    h(w.RN.Text, null, 'Test Nick'),
    h(w.RN.Text, null, '@Test Owner @blocked @blocked123 @ignored! @Test Friend @everyone'),
    h(w.RN.Text, null, 'Keep plain Blocked User and name@blocked.example'));
  const mod = { default: render };
  w.addModule(mod, 'modules/notification_center/native/NotificationCenterItem.tsx');
  const row = mod.default({ item: f.inbox.items[0] });
  assert.equal(row.props.accessibilityLabel, 'Hidden user mentioned you');
  assert.deepEqual(Array.from(row.props.children, n => n.props.children),
    ['Hidden user', '@Test Owner @blocked123 ! @Test Friend @everyone', 'Keep plain Blocked User and name@blocked.example']);
  assert.equal(calls, 0);
  assert.equal(row.props.onPress(), 1);
  assert.equal(calls, 1);
  const jsx = w.U.react.ReactJSXRuntime.jsx(w.RN.Pressable, { notification: f.notice, onPress: () => ++calls });
  assert.equal(jsx.props.notification.message.author.username, 'Hidden user');
  assert.equal(jsx.props.onPress(), 2);
  assert.equal(f.notice.title, 'Test Nick mentioned you in #chat');
});

test('the Pings tab has two independent live controls, a local preview and persisted choices', async t => {
  const f = await scene(t);
  const { ui, get, press, toggle, words } = await f.mount();
  const count = () => ui.root.findAllByType('Switch').length;
  assert.equal(count(), 12);
  await press('Pings');
  assert.equal(get('Pressable', 'Pings').props.accessibilityState.selected, true);
  assert.equal(count(), 2);
  assert.ok(words().includes('Hidden user mentioned you'));
  assert.ok(words().includes('@You'));
  assert.ok(words().includes('2 of 2 on'));
  await toggle('Hide sender names', false);
  assert.ok(words().includes('Alex mentioned you'));
  assert.ok(words().includes('1 of 2 on'));
  assert.equal(f.inbox.items[0].author, f.notice.author);
  assert.ok(!f.inbox.items[0].message.content.includes(BLOCKED));
  await toggle('Hide mentions of them', false);
  assert.ok(words().includes('@You @Sam'));
  assert.equal(f.inbox.items, f.rows);
  await toggle('Hide sender names', true);
  assert.equal(f.inbox.items[0].message.content, f.message.content);
  assert.equal(f.inbox.items[0].message.author.username, 'Hidden user');
  await press('People');
  assert.equal(count(), 5);
  await press('Servers');
  assert.equal(count(), 5);
  await press('All');
  assert.equal(count(), 12);
  const saved = structuredClone(f.item.api.jsonStorage.cache);
  await f.w.stop(f.item);
  await f.w.start(slug, saved);
  assert.equal(f.inbox.items[0].message.content, f.message.content);
  assert.equal(f.inbox.items[0].message.author.username, 'Hidden user');
});

test('the Android panel uses system insets and wraps tabs at large text sizes', async t => {
  const f = await scene(t, {}, w => {
    w.RN.useWindowDimensions = () => ({ width: 350, height: 830, fontScale: 1.4 });
    w.U.externals.ReactNativeSafeAreaContext = { ReactNativeSafeAreaContext: {
      SafeAreaInsetsContext: React.createContext({ top: 36, bottom: 54, left: 0, right: 0 }),
    } };
  });
  const { ui, get, press } = await f.mount(h(f.host.chatModule.default));
  await press('Hidden users & servers');
  const modal = ui.root.findByType('Modal');
  assert.equal(modal.props.navigationBarTranslucent, true);
  assert.ok(modal.findAll(n => n.type === 'View' && n.props.style?.paddingBottom === 54).length);
  assert.ok(modal.findAll(n => n.type === 'View' && n.props.style?.paddingTop === 36).length);
  assert.equal(get('Pressable', 'Servers').props.style({ pressed: false }).width, '50%');
  await press('People');
  await press('Manage whitelisted IDs (0)');
  await Renderer.act(async () => get('TextInput', 'User IDs to whitelist').props.onChangeText(FRIEND));
  await press('Pings'); await press('People'); await press('Manage whitelisted IDs (0)');
  assert.equal(get('TextInput', 'User IDs to whitelist').props.value, FRIEND);
  await press('Close Hidden users & servers');
  assert.equal(ui.root.findAllByType('Modal').length, 0);
});
