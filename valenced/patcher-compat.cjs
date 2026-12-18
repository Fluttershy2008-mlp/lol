(() => {
    // SPDX-License-Identifier: MIT
    'use strict';
    // Valenced 1.4.0 inspects the prototype descriptor before registering a
    // hook. Hermes rejects that lookup on certain existing function proxies.
    // Keep the native hook list, including priorities, on a private method
    // when this happens. Never change the host patcher or Object intrinsics.
    const relayKey = Symbol.for('dev.fluttershy2008.valenced.methodRelay.v1');

    function register(patcher, kind, parent, key, hook, options) {
        const original = parent[key];
        try {
            return patcher[kind](parent, key, hook, options);
        } catch (error) {
            const message = String(error?.message ?? '');
            if (error?.name !== 'TypeError' || typeof original !== 'function' || parent[key] !== original ||
                !/getOwnPropertyDescriptor.*(?:not configurable|non-configurability)/i.test(message)) throw error;
        }

        const existing = original[relayKey];
        if (existing?.parent === parent && existing.key === key && existing.relay === original)
            return existing.add(patcher, kind, hook, options);

        // A bound callable has no prototype property. Reflect calls preserve
        // the actual receiver, constructor and the original plugin chain.
        const base = new Proxy((function () {}).bind(null), {
            apply: (_, receiver, args) => Reflect.apply(original, receiver, args),
            construct: (_, args, ctor) => Reflect.construct(original, args, ctor),
        });
        const slot = { invoke: base, parent, key, add };
        const relay = new Proxy(original, {
            get(target, name, receiver) {
                return name === relayKey ? slot : Reflect.get(target, name, receiver);
            },
            apply: (_, receiver, args) => Reflect.apply(slot.invoke, receiver, args),
            construct: (_, args, ctor) => Reflect.construct(slot.invoke, args, ctor),
        });
        slot.relay = relay;
        function add(owner, type, callback, config) {
            const remove = owner[type](slot, 'invoke', callback, config);
            let active = true;
            return () => {
                if (!active) return;
                active = false;
                remove();
                if (slot.invoke === base && parent[key] === relay) parent[key] = original;
            };
        }
        const remove = add(patcher, kind, hook, options);
        try {
            parent[key] = relay;
            if (parent[key] !== relay) throw new TypeError('Cannot install a hook on ' + String(key));
        } catch (error) { remove(); throw error; }
        return remove;
    }

    const hosts = new WeakMap();
    function localHost(host) {
        if (!host) return host;
        if (hosts.has(host)) return hosts.get(host);
        // Reading patcher before plugin startup is unsafe on a cold launch.
        let local;
        // Keep shared plugin symbols and lazy getters on the real API.
        const facade = new Proxy(host, { get(target, key) {
            if (key !== 'patcher') return Reflect.get(target, key, target);
            if (local) return local;
            const patcher = host.patcher;
            if (!patcher) return patcher;
            local = Object.create(patcher);
            function expose(kind) {
                if (typeof patcher[kind] !== 'function') return;
                Object.defineProperty(local, kind, { value: (parent, key, hook, options) =>
                    register(patcher, kind, parent, key, hook, options) });
            }
            expose('before');
            expose('after');
            expose('instead');
            return local;
        } });
        hosts.set(host, facade);
        return facade;
    }
    const pluginModule = (function (valenced) {
        return /* VALENCED_SCRIPT */
    })(localHost(typeof valenced === 'undefined' ? undefined : valenced));
    const options = pluginModule.default;
    const scopes = new WeakMap();
    function scopedApi(api) {
        if (!api || typeof api !== 'object') return api;
        if (scopes.has(api)) return scopes.get(api);
        // Valenced adds lazy properties between phases. Its logger and
        // jsonStorage getters must replace themselves on the original API.
        const context = new Proxy(api, { get(target, key) {
            const value = Reflect.get(target, key, target);
            return key === 'unscoped' ? localHost(value) : value;
        } });
        scopes.set(api, context);
        return context;
    }
    function adapt(fn) {
        return function (api, ...rest) {
            return fn.call(this, scopedApi(api), ...rest);
        };
    }
    for (const phase of ['preInit', 'init', 'start']) {
        if (typeof options[phase] === 'function') options[phase] = adapt(options[phase]);
    }
    return pluginModule;
})()
