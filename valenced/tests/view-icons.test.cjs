'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, React, Renderer, FRIEND, ACCOUNT, GUILD } = require('../../revenge-next/tests/next-harness.cjs');

const h = React.createElement;
const profilePath = name => `modules/user_profile/native/${name}.tsx`;
const PROFILE = profilePath('UserProfileOverflowMenu');
const BOT = profilePath('BotUserProfileOverflowMenu');

function scenario(t) {
    const w = createWorld(), renders = [];
    t.after(async () => {
        for (const ui of renders.reverse()) await Renderer.act(async () => ui.unmount());
        for (const item of [...w.loaded.values()].reverse()) await w.stop(item);
        assert.equal(w.timers.size, 0);
        assert.equal(w.pathWaiters.size, 0);
        assert.deepEqual(w.errors, []);
    });
    w.openProfile = async (module, props) => {
        let ui;
        await Renderer.act(async () => { ui = Renderer.create(h(module.default, props)); });
        renders.push(ui);
        return ui.root.findByType('ContextMenu').props.items;
    };
    w.imagePaths = () => w.calls.filter(call => call[0] === 'openMedia')
        .map(call => new URL(call[1].initialSources[0].uri).pathname);
    return w;
}

function profileModule(w, shape, items) {
    const render = () => h(React.Fragment, null, h(w.RN.View, null,
        h('ContextMenu', { items }, h(w.RN.View))));
    if (shape === 'memo') return { default: React.memo(React.forwardRef(render)) };
    if (shape === 'class') return { default: class extends React.Component { render() { return render(); } } };
    return { default: render };
}

const main = Object.freeze([Object.freeze({ label: 'Copy Username' }), Object.freeze({ label: 'Apps' })]);
const danger = Object.freeze([Object.freeze({ label: 'Block' })]);
const groups = Object.freeze([main, danger]);
const action = (items, label) => items.flat().find(item => item.label === label);

test('ViewIcons attaches to the late-loaded, minified profile menu and opens each image', async t => {
    const w = scenario(t);
    const profile = profileModule(w, 'memo', groups);
    const unpatched = profile.default.type.render;
    w.users[FRIEND].avatar = 'a_user';
    w.users[FRIEND].avatarDecorationData = { asset: 'main_decoration' };
    w.stores.GuildMemberStore.getMember = () => ({ avatar: 'member' });
    const plugin = await w.start('view-icons');
    await w.advance(120000);
    w.addModule(profile, PROFILE);
    const displayProfile = {
        userId: FRIEND,
        guildId: GUILD,
        bannerUrl: `https://cdn.discordapp.com/guilds/${GUILD}/users/${FRIEND}/banners/a_member.png`,
        getBannerURL() { return this.bannerUrl; },
        _userProfile: { banner: 'main_banner' },
        _guildMemberProfile: { avatarDecorationData: { asset: 'server_decoration' } },
    };
    const items = await w.openProfile(profile, { displayProfile });
    assert.deepEqual(Array.from(items[0], item => item.label), [
        'Copy Username', 'Apps', 'View Main Avatar', 'View Main Banner', 'View Main Avatar Decoration',
        'View Server Profile Avatar', 'View Server Profile Banner', 'View Server Profile Avatar Decoration',
    ]);
    assert.equal(items[1], danger);
    assert.equal(main.length, 2);
    for (const item of items[0].slice(2)) item.action();
    assert.deepEqual(w.imagePaths(), [
        `/avatars/${FRIEND}/a_user.gif`,
        `/banners/${FRIEND}/main_banner.webp`,
        '/avatar-decoration-presets/main_decoration.png',
        `/guilds/${GUILD}/users/${FRIEND}/avatars/member.webp`,
        `/guilds/${GUILD}/users/${FRIEND}/banners/a_member.gif`,
        '/avatar-decoration-presets/server_decoration.png',
    ]);
    assert.equal(w.calls.some(call => call[0] === 'hideSheet'), false);
    await w.stop(plugin);
    assert.equal(profile.default.type.render, unpatched);
    action(items, 'View Main Avatar').action();
    assert.equal(w.imagePaths().length, 6);
});

test('ViewIcons handles a bot, default avatars, and native profile store objects', async t => {
    const w = scenario(t);
    const bot = profileModule(w, 'class', main);
    const profile = profileModule(w, 'function', groups);
    w.addModule(bot, BOT);
    w.addModule(profile, PROFILE);
    w.users[ACCOUNT].discriminator = '0003';
    w.stores.UserProfileStore = {
        getGuildMemberProfile: () => ({ banner: 'a_guild' }),
        getUserProfile: () => ({ banner: 'global' }),
    };
    await w.start('view-icons');
    const botItems = await w.openProfile(bot, { userId: ACCOUNT });
    action(botItems, 'View Avatar').action();
    action(botItems, 'View Banner').action();
    const userItems = await w.openProfile(profile, { userId: FRIEND, guildId: GUILD });
    action(userItems, 'View Main Avatar').action();
    action(userItems, 'View Main Banner').action();
    action(userItems, 'View Server Profile Banner').action();
    const defaultIndex = (BigInt(FRIEND) >> 22n) % 6n;
    assert.deepEqual(w.imagePaths(), [
        '/embed/avatars/3.png', `/banners/${ACCOUNT}/global.webp`,
        `/embed/avatars/${defaultIndex}.png`, `/banners/${FRIEND}/global.webp`,
        `/guilds/${GUILD}/users/${FRIEND}/banners/a_guild.gif`,
    ]);
});

test('ViewIcons skips server actions when the display profile inherits main images', async t => {
    const w = scenario(t);
    const profile = profileModule(w, 'function', groups);
    w.addModule(profile, PROFILE);
    const decoration = { asset: 'inherited' };
    w.users[FRIEND].avatarDecorationData = decoration;
    await w.start('view-icons');
    const displayProfile = {
        userId: FRIEND,
        guildId: GUILD,
        avatarURL: `https://cdn.discordapp.com/avatars/${FRIEND}/main_avatar.png`,
        getBannerURL: () => `https://cdn.discordapp.com/banners/${FRIEND}/main_banner.png`,
        avatarDecorationData: { ...decoration },
    };
    const items = await w.openProfile(profile, { displayProfile });
    assert.deepEqual(Array.from(items[0].slice(2), item => item.label), [
        'View Main Avatar', 'View Main Banner', 'View Main Avatar Decoration',
    ]);
    action(items, 'View Main Avatar').action();
    action(items, 'View Main Banner').action();
    assert.deepEqual(w.imagePaths(), [
        `/avatars/${FRIEND}/main_avatar.webp`, `/banners/${FRIEND}/main_banner.webp`,
    ]);
});

test('ViewIcons uses only the current server for server profile images', async t => {
    const w = scenario(t);
    const profile = profileModule(w, 'function', groups);
    w.addModule(profile, PROFILE);
    const otherGuild = '123456789000000000';
    w.stores.GuildMemberStore.getMember = guildId => {
        assert.equal(guildId, GUILD);
        return { avatar: 'current_avatar' };
    };
    w.stores.UserProfileStore = {
        getGuildMemberProfile: (userId, guildId) => {
            assert.equal(userId, FRIEND);
            assert.equal(guildId, GUILD);
            return { banner: 'current_banner' };
        },
    };
    await w.start('view-icons');
    const items = await w.openProfile(profile, {
        guildId: GUILD,
        displayProfile: {
            userId: FRIEND,
            guildId: otherGuild,
            banner: 'other_banner',
            _guildMemberProfile: { banner: 'other_banner', avatarDecorationData: { asset: 'other_decoration' } },
        },
    });
    assert.equal(action(items, 'View Main Banner'), undefined);
    assert.equal(action(items, 'View Server Profile Avatar Decoration'), undefined);
    action(items, 'View Server Profile Avatar').action();
    action(items, 'View Server Profile Banner').action();
    assert.deepEqual(w.imagePaths(), [
        `/guilds/${GUILD}/users/${FRIEND}/avatars/current_avatar.webp`,
        `/guilds/${GUILD}/users/${FRIEND}/banners/current_banner.webp`,
    ]);
});

test('ViewIcons and Copy User ID compose in either load order', async t => {
    for (const order of [['view-icons', 'copy-user-id'], ['copy-user-id', 'view-icons']]) {
        const w = scenario(t);
        const profile = profileModule(w, 'function', groups);
        for (const slug of order) await w.start(slug);
        w.addModule(profile, PROFILE);
        const items = await w.openProfile(profile, { userId: FRIEND });
        assert.ok(action(items, 'View Avatar'));
        assert.ok(action(items, 'Copy User ID\n' + FRIEND));
        assert.equal(items[1], danger);
        await w.stop(w.loaded.get('view-icons'));
        const updated = await w.openProfile(profile, { userId: FRIEND });
        assert.ok(action(updated, 'Copy User ID\n' + FRIEND));
        assert.equal(action(updated, 'View Avatar'), undefined);
    }
});

test('ViewIcons adds user actions to grouped context menus', async t => {
    const w = scenario(t);
    const menus = { showContextMenu: menu => menu, hideContextMenu: () => w.calls.push(['hideContext']) };
    w.addModule(menus);
    w.guilds[GUILD].icon = 'server';
    w.guilds[GUILD].banner = 'banner';
    w.users[FRIEND].avatar = 'user';
    await w.start('view-icons');

    const user = menus.showContextMenu(Object.freeze({ userId: FRIEND, guildId: GUILD, items: groups }));
    assert.equal(user.items[1], danger);
    assert.equal(action(user.items, 'View Server Icon'), undefined);
    action(user.items, 'View Main Avatar').action();
    assert.ok(w.calls.some(call => call[0] === 'hideContext'));
    assert.deepEqual(w.imagePaths(), [`/avatars/${FRIEND}/user.webp`]);
});

test('ViewIcons lazy profiles render wrapped icon exports and fall back when an export is unusable', async t => {
    for (const wrapped of [true, false]) {
        const w = scenario(t);
        function ActionSheetRow({ label, icon, iconSource }) {
            return h(w.RN.View, { iconSource }, h(w.RN.Text, null, label), icon);
        }
        const Icon = ({ source }) => h(w.RN.Image, { source });
        ActionSheetRow.Icon = wrapped ? { default: Icon } : { unresolved: true };
        w.U.discord.design.Design.ActionSheetRow = { default: ActionSheetRow };
        const sheet = { default: () => h(w.RN.View, null,
            [h(ActionSheetRow, { key: 'native', label: 'Native profile action' })]) };
        await w.start('view-icons');
        await w.sheets.openLazy(Promise.resolve(sheet), 'UserProfile', { userId: FRIEND });

        let ui;
        await Renderer.act(async () => { ui = Renderer.create(h(sheet.default)); });
        await Renderer.act(async () => {
            const rows = ui.root.findAllByType(ActionSheetRow);
            assert.deepEqual(rows.map(row => row.props.label), ['Native profile action', 'View Avatar']);
            assert.equal(rows[1].props.icon?.type, wrapped ? Icon : undefined);
            assert.equal(rows[1].props.iconSource, wrapped ? undefined : 1);
            rows[1].props.onPress();
        });
        await Renderer.act(async () => ui.unmount());
        assert.equal(w.imagePaths().length, 1);
    }
});

test('ViewIcons opens server images after the guild popout dismisses', async t => {
    const w = scenario(t);
    let visible;
    const menus = {
        showContextMenu(menu) {
            visible = menu;
            return menu;
        },
        hideContextMenu() { w.calls.push(['hideContext']); },
        press(label) {
            action(visible.items, label).action();
            // The native popout dismisses its surface after invoking the item.
            w.host.setTimeout(() => { visible = undefined; }, 150);
        },
    };
    w.addModule(menus);
    const media = w.modules.find(module => module.openMediaModal);
    const open = media.openMediaModal;
    media.openMediaModal = input => { if (!visible) open(input); };
    w.guilds[GUILD].icon = 'a_server';
    w.guilds[GUILD].banner = 'banner';
    const plugin = await w.start('view-icons');

    const menu = Object.freeze({ key: GUILD, items: groups });
    for (const label of ['View Server Icon', 'View Server Banner']) {
        menus.showContextMenu(menu);
        menus.press(label);
        await w.advance(500);
    }
    assert.deepEqual(w.imagePaths(), [
        `/icons/${GUILD}/a_server.gif`, `/banners/${GUILD}/banner.webp`,
    ]);
    menus.showContextMenu(menu);
    menus.press('View Server Icon');
    await w.stop(plugin);
    await w.advance(500);
    assert.equal(w.imagePaths().length, 2);
});

test('ViewIcons uses the server hashes and opens even when Android image sizing stalls', async t => {
    const w = scenario(t);
    w.addModule({
        getGuildIconURL: () => 'https://cdn.discordapp.com/icons/undefined/undefined.png',
        getGuildBannerURL: () => 'https://cdn.discordapp.com/banners/undefined/undefined.png',
    });
    const menus = { showContextMenu: menu => menu };
    w.addModule(menus);
    w.guilds[GUILD].icon = 'server';
    w.guilds[GUILD].banner = 'a_banner';
    const sizeCallbacks = [];
    w.RN.Image.getSize = (_url, success) => sizeCallbacks.push(success);
    await w.start('view-icons');

    const menu = menus.showContextMenu({ guildId: GUILD, items: [] });
    action(menu.items, 'View Server Icon').action();
    await w.advance(200);
    action(menu.items, 'View Server Banner').action();
    for (const success of sizeCallbacks) success(320, 320);
    await w.advance(3000);
    assert.deepEqual(w.imagePaths(), [`/banners/${GUILD}/a_banner.gif`]);
    for (const success of sizeCallbacks) success(800, 320);
    assert.equal(w.imagePaths().length, 1);
});

test('ViewIcons and Server Info share the late-loaded guild bar menu without duplicate rows', async t => {
    const w = scenario(t);
    const original = Object.freeze([{ label: 'Mark As Read', action() {} }]);
    const builder = { default: () => original };
    const menus = { showContextMenu: menu => menu };
    w.addModule(menus);
    w.guilds[GUILD].icon = 'server';
    w.guilds[GUILD].banner = 'banner';
    await w.start('view-icons');
    await w.start('info-commands');
    w.addModule(builder, 'modules/guilds_bar/native/utils/getGuildsBarGuildMenuItems.tsx');
    const built = builder.default(GUILD);
    const shown = menus.showContextMenu({ key: GUILD, items: built });
    assert.deepEqual(Array.from(shown.items, item => item.label).sort(),
        ['Mark As Read', 'Server Info', 'View Server Banner', 'View Server Icon']);
    assert.equal(original.length, 1);
    action(shown.items, 'View Server Icon').action();
    await w.advance(180);
    assert.deepEqual(w.imagePaths(), [`/icons/${GUILD}/server.webp`]);
});
