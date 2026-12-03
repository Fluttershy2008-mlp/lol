// SPDX-License-Identifier: GPL-3.0-or-later
import { findByProps } from '@vendetta/metro';
import { React, ReactNative as RN } from '@vendetta/metro/common';
import { version } from '@vendetta/plugin';
import { before } from '@vendetta/patcher';
import { getAssetIDByName } from '@vendetta/ui/assets';
import { onLoad as startLogger, onUnload as stopLogger } from '../../../vendetta-plugins/plugins/message-logger/src/index';
import Settings, { confirmClear, openHistory } from '../../../vendetta-plugins/plugins/message-logger/src/settings';
import { clearHistory, history } from '../../../vendetta-plugins/plugins/message-logger/src/state';

const h = React.createElement;
const sheetNames = new Set(['MessageLongPressActionSheet', 'MessageActionSheet', 'MessageActionsSheet']);
const rowKey = 'message-logger-history';
let disposeMenu: (() => void) | undefined;

function messageRef(props: any) {
    const message = props?.message ?? props?.messageRecord ?? props?.targetMessage;
    const channelId = message?.channel_id ?? message?.channelId ?? props?.channelId ?? props?.channel_id;
    const id = message?.id ?? props?.messageId ?? props?.message_id;
    if (typeof channelId === 'string' && typeof id === 'string') return { channelId, id };
}

function insertRows(tree: any, Row: any, rows: any[], depth = 0): any {
    if (depth > 20) return tree;
    if (Array.isArray(tree)) {
        if (tree.some(child => child?.key === rowKey)) return tree;
        if (tree.some(child => child?.type === Row)) return [...tree, ...rows];
        for (let i = 0; i < tree.length; i++) {
            const child = insertRows(tree[i], Row, rows, depth + 1);
            if (child !== tree[i]) return [...tree.slice(0, i), child, ...tree.slice(i + 1)];
        }
        return tree;
    }
    if (tree?.type === Row) return [React.cloneElement(tree, { key: tree.key ?? 'message-logger-original-row' }), ...rows];
    if (!React.isValidElement(tree) || tree.props.children == null) return tree;
    const children = insertRows(tree.props.children, Row, rows, depth + 1);
    return children === tree.props.children ? tree : React.cloneElement(tree, { children });
}

function attachMenu() {
    let active = true;
    let remove: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    function connect() {
        if (!active || remove) return;
        try {
            const sheets = findByProps('openLazy', 'hideActionSheet');
            if (sheets?.openLazy) remove = before('openLazy', sheets, (args: any[]) => {
                const [lazy, key, context] = args;
                if (!sheetNames.has(key) || typeof lazy?.then !== 'function') return;
                args[0] = Promise.resolve(lazy).then(module => {
                    if (!active || !module?.default) return module;
                    let Row;
                    try { Row = findByProps('ActionSheetRow')?.ActionSheetRow; }
                    catch { return module; }
                    if (!Row) return module;
                    const target = messageRef(context);
                    const wrappers = Array.from({ length: 4 }, () => new WeakMap());
                    const nativeTypes = new Set([Row, RN.View, RN.Text, RN.Image, RN.ScrollView, RN.Pressable]);
                    const liveLog = (props: any) => {
                        const ref = target ?? messageRef(props);
                        return ref && history.get(ref.channelId, ref.id);
                    };
                    function transform(tree: any, props: any, level: number) {
                        if (!active) return tree;
                        const log = liveLog(props);
                        if (target && !log) return tree;
                        if (log) {
                            const stillCurrent = () => active && history.get(log.channelId, log.id) === log;
                            const afterClose = (action: () => void) => {
                                if (!stillCurrent()) return;
                                try { sheets.hideActionSheet(key); } catch { /* Continue to the requested action. */ }
                                setTimeout(() => { if (stillCurrent()) action(); }, 150);
                            };
                            const icon = getAssetIDByName('HistoryIcon') ?? getAssetIDByName('ic_audit_log_24px');
                            const withRows = insertRows(tree, Row, [
                                h(Row, { key: rowKey, label: 'View Message History',
                                    onPress: () => afterClose(() => openHistory(log.channelId, log.id)),
                                    icon: Row.Icon && icon != null ? h(Row.Icon, { source: icon }) : undefined }),
                                h(Row, { key: 'message-logger-clear', label: 'Clear Message History',
                                    onPress: () => afterClose(() => confirmClear("Remove this message's saved history from this device.", () => {
                                        if (stillCurrent()) clearHistory(log.channelId, log.id);
                                    })) }),
                            ]);
                            if (withRows !== tree) return withRows;
                        }
                        if (level >= wrappers.length - 1) return tree;
                        function walk(node: any, depth = 0): any {
                            if (depth > 20) return node;
                            if (Array.isArray(node)) return node.map(child => walk(child, depth + 1));
                            if (!React.isValidElement(node) || node.key === rowKey) return node;
                            const children = walk(node.props.children, depth + 1);
                            const type = nativeTypes.has(node.type) ? node.type : wrap(node.type, level + 1);
                            if (type !== node.type) return h(type, { ...node.props, key: node.key, children });
                            return children === node.props.children ? node : React.cloneElement(node, { children });
                        }
                        return walk(tree);
                    }
                    function render(tree: any, props: any, level: number) {
                        try { return transform(tree, props, level); } catch { return tree; }
                    }
                    function wrap(component: any, level = 0): any {
                        if (!component || !['object', 'function'].includes(typeof component)) return component;
                        const cache = wrappers[level];
                        if (cache.has(component)) return cache.get(component);
                        let wrapped = component;
                        if (component.$$typeof === Symbol.for('react.memo')) {
                            wrapped = React.memo(wrap(component.type, level), component.compare);
                        } else if (component.$$typeof === Symbol.for('react.forward_ref')) {
                            wrapped = React.forwardRef((props: any, ref: any) => render(component.render(props, ref), props, level));
                        } else if (component.prototype?.isReactComponent) {
                            wrapped = class MessageLoggerSheet extends component {
                                render() { return render(super.render(), this.props, level); }
                            };
                        } else if (typeof component === 'function') {
                            wrapped = function MessageLoggerSheet(this: any, ...params: any[]) {
                                return render(component.apply(this, params), params[0], level);
                            };
                        }
                        cache.set(component, wrapped);
                        return wrapped;
                    }
                    try { return { ...module, default: wrap(module.default) }; }
                    catch { return module; }
                });
            });
        } catch { /* The command and settings remain usable if menus change. */ }
        if (!remove && ++attempts < 20) retry = setTimeout(connect, 1500);
    }

    connect();
    return () => {
        active = false;
        if (retry !== undefined) clearTimeout(retry);
        remove?.();
    };
}

export function onLoad() {
    startLogger();
    disposeMenu ??= attachMenu();
}

export function onUnload() {
    try { disposeMenu?.(); }
    finally {
        disposeMenu = undefined;
        // Only retained-row cleanup may outlive the adapter's scoped timers.
        // The shared logger bounds retries and rejects stale generations.
        stopLogger(cleanup => { globalThis.setTimeout(cleanup, 16); });
    }
}

export function settings() {
    return h(Settings, { host: 'Valenced', version });
}
