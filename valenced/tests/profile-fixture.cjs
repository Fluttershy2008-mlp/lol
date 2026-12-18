'use strict';

// Model Valenced's dependency-prefiltered lookup for a profile module that
// has not run yet. The public contract is in bundle/lib/modules/src/finders.
function installColdProfileModule(world, { discord358 = false, relativeFirst = false, android35815 = false } = {}) {
    for (let index = world.modules.length - 1; index >= 0; index--) {
        const module = world.modules[index];
        if (module?.showUserProfile || module?.showUserProfileActionSheet) world.modules.splice(index, 1);
    }
    const { finders } = world.U.modules;
    const filters = finders.filters;
    const lookup = finders.lookupModule;
    const coldId = 90000, loggerId = 80000, trackerId = 80001;
    const userId = world.modules.indexOf(world.stores.UserStore);
    const deps = new Map([
        [coldId + 10, [loggerId, 79999, coldId + 11, coldId + 12, coldId + 13, trackerId]],
        // Earlier module layouts matched by previous releases.
        [coldId, relativeFirst ? [11, coldId + 1, loggerId, 102, userId, 103, trackerId] : discord358
            ? [101, 102, 103, loggerId, userId, 104, coldId + 1, 105, coldId + 3, 106, trackerId]
            : [loggerId, userId, coldId + 1, coldId + 2, coldId + 3, trackerId]],
    ]);
    if (android35815) {
        // Actual 358.15 topology with rebased IDs. The second dependency
        // imports its own two neighbours, not neighbours of the sheet.
        const relationships = world.modules.indexOf(world.stores.RelationshipStore);
        const sheet = world.modules.indexOf(world.sheets);
        const layout = [5, coldId + 1, relationships, loggerId, userId, 2124, 7799, 5013, 15624, sheet, 15626, trackerId];
        deps.set(coldId, layout);
        deps.set(coldId + 1, [coldId + 2, coldId + 3, 572, trackerId]);
        // Same number and order of top-level imports, unrelated nested module.
        deps.set(coldId + 10, layout.map((n, i) => i === 1 ? coldId + 11 : n));
        deps.set(coldId + 11, [coldId + 12, coldId + 14, 572, trackerId]);
    }
    const make = (predicate, key) => Object.assign(predicate, {
        key,
        or(other) { return make((id, value, initialized = true) => this(id, value, initialized) || other(id, value, initialized), key + '.or'); },
        and(other) { return make((id, value, initialized = true) => initialized
            ? this(id, value, true) && other(id, value, true) : other(id, undefined, false), key + '.and'); },
    });
    const originalName = filters.withName, originalProps = filters.withProps;
    filters.withName = (...args) => make(originalName(...args), 'name.' + args.join(','));
    filters.withProps = (...args) => make(originalProps(...args), 'props.' + args.join(','));
    const relative = offset => ({ relative: offset });
    relative.withDependencies = (children, offset) => ({ relative: offset, children });
    function matches(id, pattern) {
        const actual = deps.get(id);
        if (!actual || (!pattern.ordered && actual.length !== pattern.length)) return false;
        let index = -1;
        return pattern.every(value => {
            if (value == null) return ++index < actual.length;
            const dep = value.relative === undefined ? value : id + value.relative;
            index = pattern.ordered ? actual.indexOf(dep, index + 1) : index + 1;
            return index !== -1 && actual[index] === dep && (!value.children || matches(dep, value.children));
        });
    }
    filters.withDependencies = Object.assign(pattern => make(id => matches(id, pattern), 'profile.dependencies'),
        { ordered: values => Object.assign(values, { ordered: true }), relative });
    world.U.discord.flux.withStoreName = name => make((_, value) => value?.getName?.() === name, 'store.' + name);
    world.U.discord.common.logger = { LoggerModuleId: loggerId };
    world.U.discord.common.importTracker = { ImportTrackerModuleId: trackerId };

    const namespace = {
        USER_PROFILE_ACTION_SHEET_KEY_PREFIX: 'UserProfile',
        getUserProfileActionSheetKey: id => 'UserProfile' + id,
        default: function a(options, stack) {
            world.calls.push(['profileOpened', options, stack]);
            world.sheets.openLazy(Promise.resolve({ default: () => world.React.createElement(world.RN.Text, null, options.userId) }),
                'UserProfile' + options.userId, options, stack);
        },
    };
    let initialized = false, initializedFactories = 0, unrelatedFactories = 0;
    finders.lookupModule = (filter, opts = {}) => {
        if (opts.initialize === true) {
            for (const id of deps.keys()) {
                const present = id === coldId && initialized;
                if (!filter(id, present ? namespace : undefined, present)) continue;
                if (!present) {
                    if (id !== coldId) { unrelatedFactories++; continue; }
                    initialized = true; initializedFactories++;
                    world.addModule(namespace, 'modules/user_profile/native/showUserProfileActionSheet.tsx');
                }
                const value = filter(id, namespace, true) ? namespace : namespace.default;
                if (filter(id, value, true)) return [opts.returnNamespace ? namespace : value, id];
            }
        }
        return lookup(filter, opts);
    };
    return { namespace, initializedFactories: () => initializedFactories, unrelatedFactories: () => unrelatedFactories };
}

module.exports = { installColdProfileModule };
