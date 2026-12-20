'use strict';
process.env.PLUGIN_TEST_TARGET = 'valenced';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const semver = require('semver');
const path = require('node:path');
const { stripTypeScriptTypes } = require('node:module');
const { execFileSync } = require('node:child_process');
const { transformSync } = require('@babel/core');
const { createWorld, Renderer } = require('../../revenge-next/tests/next-harness.cjs');
const { installChatButtonsHost } = require('./chat-buttons-fixture.cjs');
const root = path.resolve(__dirname, '..');

// Model Hermes's function-scoped bindings, without fixing captured loop variables.
// This deliberately differs from transform-block-scoping, which creates closures
// to preserve the original JavaScript semantics before the code reaches Hermes.
function hermesScopes(script) {
    return transformSync(script, { babelrc: false, configFile: false, sourceType: 'script',
        plugins: [() => ({ visitor: { VariableDeclaration(p) { p.node.kind = 'var'; } } })],
    }).code;
}
function realLoader(api) {
    const source = stripTypeScriptTypes(fs.readFileSync(path.join(__dirname, 'vendor/valenced-plugin-loader/script.ts'), 'utf8'))
        .replace(/import\s*\{\s*pUnscopedApi\s*\}\s*from\s*['"]\.\.\/apis['"];?/, '')
        .replace(/export\s+(?=function)/g, '');
    return new Function('pUnscopedApi', source + '\nreturn createOptionsFactory;')(api);
}

function api() { const world = createWorld(); installChatButtonsHost(world); return world.U; }

function archiveScript(filename) {
    return execFileSync('python3', ['-c',
        'import sys,zipfile; print(zipfile.ZipFile(sys.argv[1]).read("index.js").decode())',
        path.join(root, 'pool', filename)], { encoding: 'utf8' });
}

test('regression fixture reproduces the 1.0.7 options error with Hermes loop bindings', () => {
    const legacyScript = archiveScript('mlemception.chatbuttons@1.0.7.zip');
    assert.equal(typeof realLoader(api())('regression-node', legacyScript)(), 'object');
    assert.throws(() => realLoader(api())('regression', hermesScopes(legacyScript))(), /Plugin options must be an object/);
});

test('Message Logger beta3 reproduces the Android lifecycle error with Hermes bindings', async () => {
    const world = createWorld();
    const script = hermesScopes(archiveScript('dev.fluttershy2008.message-logger@1.0.0-beta3.zip'));
    const options = realLoader(world.U)('message-logger-beta3', script)();
    const api = { unscoped: world.U, cleanup() {}, plugin: {}, jsonStorage: { loaded: true, cache: {} } };
    await assert.rejects(options.start(api), error => error.name === 'TypeError' && /settings/.test(error.stack));
    assert.equal(world.commands.getBuiltInCommands(1).some(command => command.name === 'messagelogger'), false);
});

test('Message Logger starts, opens settings, and reloads under Hermes bindings', async () => {
    const world = createWorld();
    const directory = path.join(root, '.build/plugins/message-logger');
    const { version } = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
    const script = hermesScopes(fs.readFileSync(path.join(directory, 'index.js'), 'utf8'));
    const options = realLoader(world.U)('message-logger', script)();
    const cleanups = [];
    const store = { loaded: true, cache: { ignoreBots: false }, async set(value) { this.cache = value; } };
    const api = { unscoped: world.U, cleanup: fn => cleanups.push(fn), plugin: {}, jsonStorage: store };
    const commandCount = () => world.commands.getBuiltInCommands(1).filter(command => command.name === 'messagelogger').length;
    for (let run = 0; run < 5; run++) {
        await options.start(api);
        let settings;
        try {
            assert.equal(commandCount(), 1);
            settings = await world.render({ options, api });
            const heading = settings.root.findAllByType('Text').find(row =>
                Array.isArray(row.props.children) && row.props.children.join('') === 'Message Logger ' + version);
            assert.ok(heading);
            const ignoreBots = settings.root.findAllByType('Switch').find(row => row.props.accessibilityLabel === 'Ignore bots');
            assert.equal(ignoreBots?.props.value, Boolean(run % 2));
            await Renderer.act(async () => ignoreBots.props.onValueChange(!Boolean(run % 2)));
        } finally {
            if (settings) await Renderer.act(async () => settings.unmount());
            await options.stop();
            for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
        }
        assert.equal(commandCount(), 0);
        await options.stop();
        assert.equal(commandCount(), 0);
        assert.equal(store.cache.ignoreBots, !Boolean(run % 2));
    }
});

test('Message Logger removes retained rows after stopping during Flux dispatch', async () => {
    const world = createWorld();
    const script = hermesScopes(fs.readFileSync(path.join(root, '.build/plugins/message-logger/index.js'), 'utf8'));
    const options = realLoader(world.U)('message-logger-cleanup', script)();
    const cleanups = [];
    const api = { unscoped: world.U, cleanup: fn => cleanups.push(fn), plugin: {},
        jsonStorage: { loaded: true, cache: { ignoreBots: false, ignoreSelf: false, keepDeletedInChat: true }, async set() {} } };
    const message = world.messages[0];
    const count = () => world.calls.filter(([kind, event]) => kind === 'dispatch' &&
        event?.type === 'MESSAGE_DELETE_BULK' && event.__vml_cleanup && event.ids.includes(message.id)).length;
    await options.start(api);
    try {
        await world.dispatcher.dispatch({ type: 'MESSAGE_DELETE', channelId: message.channel_id, id: message.id });
        assert.equal(world.calls.some(([kind, event]) => kind === 'dispatch' && event?.type === 'MESSAGE_DELETE' && event.id === message.id), false);
        world.dispatcher.isDispatching = () => true;
        await options.stop();
        for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
        assert.equal(count(), 0);
        world.dispatcher.isDispatching = () => false;
        // The Valenced adapter has already cancelled its scoped timers.
        for (let attempt = 0; attempt < 20 && !count(); attempt++) await new Promise(resolve => setTimeout(resolve, 16));
        assert.equal(count(), 1);
        assert.equal(world.commands.getBuiltInCommands(1).filter(command => command.name === 'messagelogger').length, 0);
    } finally {
        world.dispatcher.isDispatching = () => false;
        await options.stop();
        for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
    }
});

test('Hide Blocked keeps late inbox imports and the two notification counters distinct under Hermes', async () => {
    const { BLOCKED, CHANNEL, GUILD } = require('../../revenge-next/tests/next-harness.cjs');
    const w = createWorld(), cleanup = [];
    installChatButtonsHost(w);
    const file = path.join(root, '.build/plugins/hide-blocked-and-ignored-messages/index.js');
    const options = realLoader(w.U)('hide-blocked-and-ignored-messages', hermesScopes(fs.readFileSync(file, 'utf8')))();
    const api = { unscoped: w.U, cleanup: fn => cleanup.push(fn), plugin: {}, logger: { error: assert.fail, warn() {} },
        jsonStorage: { loaded: true, cache: { hiddenServerIds: [GUILD] }, async set(value) { this.cache = value; } } };
    const other = '300000000000000022';
    const raw = [{ id: 'm1', channel_id: CHANNEL }, { id: 'm2', channel_id: other, author: w.users[BLOCKED] }];
    const recent = { getMentions: () => raw };
    const center = { get items() { return raw; } };
    const counts = { getMutableGuildStates: () => ({ [GUILD]: { highImportanceMentionCount: 2, ncMentionCount: 9 } }),
        getTotalMentionCount: () => 6, getTotalNotificationsMentionCount: () => 10 };
    await options.start(api);
    try {
        w.addModule({ default: recent }, 'modules/inbox/RecentMentionsStore.tsx');
        w.addModule(center, 'modules/notification_center/NotificationCenterItemsStore.tsx');
        w.addModule(counts, 'stores/GuildReadStateStore.tsx');
        for (const rows of [recent.getMentions(), center.items]) {
            assert.equal(rows.length, 1);
            assert.equal(rows[0].author.username, 'Hidden user');
        }
        assert.equal(counts.getTotalMentionCount(), 4);
        assert.equal(counts.getTotalNotificationsMentionCount(), 1);
    } finally {
        await options.stop();
        for (const remove of cleanup.reverse()) await remove();
    }
    assert.equal(center.items, raw);
    assert.equal(recent.getMentions(), raw);
    assert.equal(w.pathWaiters.size, 0);
});

test('every current catalogue package passes the actual options resolver with Hermes bindings', () => {
    const factory = realLoader(api());
    for (const slug of fs.readdirSync(path.join(root, '.build/plugins'))) {
        const directory = path.join(root, '.build/plugins', slug);
        const script = fs.readFileSync(path.join(directory, 'index.js'), 'utf8');
        const { dist } = JSON.parse(fs.readFileSync(path.join(directory, 'manifest.json'), 'utf8'));
        const options = factory(slug, hermesScopes(script))();
        assert.equal(typeof options, 'object', slug);
        assert.ok(options.start || options.init || options.preInit || dist.android?.class, slug + ' has a lifecycle');
    }
});

test('all active channels support Discord 358.15 and resolve before Valenced 1.4.0 starts React', () => {
    const coldApi = new Proxy({}, { get(_target, key) { throw Error('API is not initialized: ' + String(key)); } });
    const factory = realLoader(coldApi);
    // Valenced tracks its plugin API separately from the app's release number.
    const host = { discord: '358.15.0', 'valenced.api': '1.1.0', 'valenced.api.themes': '1.0.0' };
    const { plugins } = JSON.parse(fs.readFileSync(path.join(root, 'index.json'), 'utf8'));
    for (const [id, entry] of Object.entries(plugins)) {
        for (const version of new Set(Object.values(entry.channels))) {
            const name = id + '@' + version;
            const { dependencies } = entry.versions[version];
            for (const [key, installed] of Object.entries(host)) {
                if (key === 'valenced.api.themes' && !dependencies[key]) continue;
                assert.ok(semver.satisfies(installed, dependencies[key].version), name + ' requires incompatible ' + key);
            }
            const script = archiveScript(name + '.zip');
            assert.doesNotMatch(script, /\btext-(xs|sm|md|lg)\/(normal|medium|semibold)\b/, name);
            assert.equal(typeof factory(id, hermesScopes(script))(), 'object', name);
        }
    }
});

test('Chat Buttons bundle contains no unlowered block bindings or aliased default export', () => {
    const script = fs.readFileSync(path.join(root, 'plugins/chat-buttons/index.js'), 'utf8');
    let blockBindings = 0;
    transformSync(script, { babelrc: false, configFile: false, sourceType: 'script',
        plugins: [() => ({ visitor: { VariableDeclaration(p) { if (p.node.kind !== 'var') blockBindings++; } } })],
    });
    assert.equal(blockBindings, 0);
    const resolve = new Function('valenced', 'plugin', 'return ' + hermesScopes(script));
    const exports = resolve(api(), options => options);
    assert.equal(Object.getOwnPropertyDescriptor(exports, 'default').get, undefined);
    assert.equal(typeof exports.default.start, 'function');
});

test('Bulk Attachments keeps separate Hermes imports and splits 23 files into 10, 10 and 3', async () => {
    const dir = path.join(root, 'plugins/bulk-attachments');
    execFileSync(process.execPath, [path.join(dir, 'source/build.mjs'), '--check']);
    const { id, version } = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
    const w = createWorld(), sent = [], errors = [];
    installChatButtonsHost(w);
    const finders = w.U.modules.finders;
    finders.getModules = finders.getModules.bind(finders);
    const channel = { id: '123', type: 1 };
    w.channels[channel.id] = channel;
    w.U.discord.actions.ToastActionCreators = { open: (_, info) => w.toasts.push(info.text) };
    const actions = {
        async _sendMessage(channelId, message, options) {
            sent.push({ channelId, message, options });
            return { ok: true, status: 200 };
        },
        sendMessage() {}, getSendMessageOptionsForReply() {},
    };
    const send = actions._sendMessage, dispatch = w.dispatcher.dispatch;
    w.addModule({ default: actions }, 'actions/MessageActionCreators.tsx');
    const picker = { default: function useMediaKeyboardConfig() {
        return { draftType: 0, uploadLimit: 10, disableWhenReachedLimit: true };
    } };
    w.addModule(picker, 'modules/media_keyboard/native/components/useMediaKeyboardConfig.tsx');
    const script = hermesScopes(archiveScript(id + '@' + version + '.zip'));
    const plugin = realLoader(w.U)(id, script)();
    try {
        await plugin.start({ unscoped: w.U, plugin: { reportError: error => errors.push(error) } });
        assert.equal(picker.default({ channel }).uploadLimit, 100);
        const files = Array.from({ length: 23 }, (_, id) => ({ id, reactNativeFileIndex: id }));
        await actions._sendMessage(channel.id, { content: 'caption' }, {
            attachmentsToUpload: files, messageReference: { message_id: '42' },
        });
        assert.deepEqual(sent.map(call => call.options.attachmentsToUpload.length), [10, 10, 3]);
        assert.deepEqual(sent.flatMap(call => call.options.attachmentsToUpload), files);
        assert.deepEqual(sent.map(call => call.message.content), ['caption', '', '']);
        assert.deepEqual(sent.map(call => call.options.messageReference?.message_id), ['42', undefined, undefined]);
        assert.deepEqual(errors, []);
    } finally {
        await plugin.stop();
    }
    assert.equal(picker.default({ channel }).uploadLimit, 10);
    assert.equal(actions._sendMessage, send);
    assert.equal(w.dispatcher.dispatch, dispatch);
    assert.equal(w.moduleWaiters.size + w.pathWaiters.size, 0);
});
