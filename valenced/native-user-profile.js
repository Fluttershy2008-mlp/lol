// SPDX-License-Identifier: MIT
// Included in each Valenced plugin factory. Resolve the native sheet on tap,
// including the first time it is opened in a fresh Discord process.
const profileTry = read => { try { return read(); } catch { return undefined; } };

function profileImport(V, path) {
    for (const prefix of ['', '../discord_app/', 'discord_app/']) {
        const ns = profileTry(() => V.metro.findByImportedPath?.(prefix + path));
        if (ns) return ns;
    }
}

function profileFunction(ns, key) {
    if (typeof ns === 'function') return { fn: ns };
    const fn = profileTry(() => ns?.[key]) ?? profileTry(() => ns?.default);
    if (typeof fn === 'function') return { fn, owner: ns };
}

function nativeProfileSheet(V, api) {
    const name = 'showUserProfileActionSheet';
    const imported = profileImport(V, 'modules/user_profile/native/showUserProfileActionSheet.tsx');
    const direct = profileFunction(imported, name);
    if (direct) return direct;

    const F = api.modules.finders, filters = F.filters;
    const props = filters.withProps('getUserProfileActionSheetKey');
    const named = filters.withName(name);
    const identity = named.or ? named.or(props) : props;
    const lookup = (filter, initialize = false) => profileTry(() =>
        F.lookupModule(filter, { cached: false, initialize, returnNamespace: true })[0]);
    const ready = profileFunction(lookup(identity), name)
        ?? profileFunction(lookup(filters.withProps(name)), name);
    if (ready) return ready;

    const D = filters.withDependencies;
    if (!D?.relative || !identity.and) return;
    const load = pattern => profileFunction(lookup(identity.and(D(pattern)), true), name);
    const relative = D.relative;
    if (relative.withDependencies) {
        // Android 358.15 has 12 imports. The second is a post-connection
        // helper which itself imports its next two neighbours. There is no
        // direct +3 import from the sheet. Match structure before requiring
        // the module, then require its name or profile-specific export.
        const afterConnect = relative.withDependencies([relative(1), relative(2), null, null], 1);
        const exact = load([null, afterConnect, null, null, null, null, null, null, null, null, null, null]);
        if (exact) return exact;
    }

    // Support earlier builds and loaders without nested dependency matching.
    const logger = profileTry(() => api.discord.common.logger.LoggerModuleId);
    const tracker = profileTry(() => api.discord.common.importTracker.ImportTrackerModuleId);
    const user = profileTry(() => F.lookupModule(api.discord.flux.withStoreName('UserStore'))[1]);
    if (!D.ordered || ![logger, user, tracker].every(n => Number.isInteger(n) && n >= 0)) return;
    return load(D.ordered([relative(1), logger, user, tracker]))
        ?? load(D.ordered([logger, user, relative(1), relative(3), tracker]));
}

async function openUserProfile(V, { userId }, isCurrent) {
    if (typeof userId !== 'string' || !/^\d{1,20}$/.test(userId) || !isCurrent()) return false;
    const api = valencedApi.unscoped;
    const sheet = profileTry(() => nativeProfileSheet(V, api));
    // Pass only the snowflake. Discord decides whether to show its normal
    // blocked/ignored-user confirmation before displaying the profile.
    if (sheet && isCurrent()) {
        try {
            if (await Reflect.apply(sheet.fn, sheet.owner, [{ userId }, 'stack']) !== false) return true;
        } catch { /* let Discord's link router resolve the same profile */ }
    }

    // handleSupportedURL in 358.15 imports the profile module itself. Never
    // substitute a saved notification, request a profile over HTTP, or use
    // a generic showUserProfile function from an unrelated screen.
    const route = async (name, ...args) => {
        if (!isCurrent()) return false;
        const target = profileFunction(profileImport(V, 'modules/links/native/' + name + '.tsx'), name);
        if (!target) return false;
        try { return await Reflect.apply(target.fn, target.owner, args) !== false; }
        catch { return false; }
    };
    const type = profileTry(() => api.discord.common.constants.Constants.LinkingTypes.USER_PROFILE);
    if (await route('handleSupportedURL', {
        payload: { type: type ?? 'user-profile', userId }, safe: true, userProfileNavigationReplace: 'push',
    })) return true;
    if (await route('handleURL', 'https://discord.com/users/' + userId, { allowExternal: false })) return true;
    if (!isCurrent()) return false;
    const linking = V.metro.common.ReactNative?.Linking;
    if (typeof linking?.openURL !== 'function') return false;
    try { return await linking.openURL('discord://-/users/' + userId) !== false; }
    catch { return false; }
}
