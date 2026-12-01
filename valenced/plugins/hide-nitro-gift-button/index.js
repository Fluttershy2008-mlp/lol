(() => {
    const actionPath = 'modules/chat_input/native/action_buttons/';
    const giftLabels = /^(?:send (?:a )?(?:nitro )?gift|send nitro|gift nitro|nitro gift)$/i;
    const giftNames = /^(?:(?:ChatInput)?(?:Nitro)?GiftButton|(?:Nitro)?GiftIcon)$/i;
    const giftIds = /^(?:(?:chatinput)?(?:nitro)?giftbutton|nitrogift|sendgift|giftnitro)$/i;

    function start(api) {
        const { discord, patcher, react } = api.unscoped;
        const finders = discord.utils.modules.finders;
        const { cloneElement, Fragment, isValidElement } = react.React;
        let active = true;
        api.cleanup(() => { active = false; });

        function hasGiftName(type) {
            return giftNames.test(type?.displayName ?? type?.name ?? '')
                || giftNames.test(type?.type?.displayName ?? type?.type?.name ?? '')
                || giftNames.test(type?.render?.displayName ?? type?.render?.name ?? '');
        }

        function isOtherControl(props) {
            return 'onSendMessage' in props || 'showKeyboardIcon' in props || 'onPressExpression' in props;
        }

        function isGift(type, props) {
            if (isOtherControl(props)) return false;
            const testId = typeof props.testID === 'string' ? props.testID.replace(/[-_ .]/g, '') : '';
            return hasGiftName(type) || hasGiftName(props.IconComponent) || giftIds.test(testId)
                || (typeof props.accessibilityLabel === 'string' && giftLabels.test(props.accessibilityLabel.trim()));
        }

        function stripGift(node, slotLevel) {
            if (Array.isArray(node)) {
                let children = node;
                for (let i = 0; i < node.length; i++) {
                    const child = stripGift(node[i], slotLevel);
                    if (child === node[i]) continue;
                    if (children === node) children = node.slice();
                    children[i] = child;
                }
                return children;
            }
            if (!isValidElement(node)) return node;

            const { type, props } = node;
            // The stock right-actions row passes renderItem to the gift slot, including in other locales.
            const giftSlot = slotLevel && typeof props.renderItem === 'function' && !isOtherControl(props);
            if (isGift(type, props) || giftSlot) return null;

            const children = stripGift(props.children, slotLevel && type === Fragment);
            return children === props.children ? node : cloneElement(node, { children });
        }

        function stripActionRow(row) {
            if (!isValidElement(row)) return stripGift(row, true);
            if (isGift(row.type, row.props)) return null;
            const children = stripGift(row.props.children, true);
            return children === row.props.children ? row : cloneElement(row, { children });
        }

        const patched = new WeakSet();

        function patchActionRow(module) {
            let holder = module;
            let key = typeof module.default === 'undefined' ? 'ChatInputRightActions' : 'default';
            for (let depth = 0; depth < 5; depth++) {
                const component = holder[key];
                if (typeof component === 'function') {
                    if (patched.has(holder)) return;
                    const unpatch = patcher.instead(holder, key, function (args, original) {
                        const row = Reflect.apply(original, this, args);
                        return active ? stripActionRow(row) : row;
                    });
                    patched.add(holder);
                    api.cleanup(unpatch);
                    return;
                }
                if (component?.type) {
                    holder = component;
                    key = 'type';
                } else if (typeof component?.render === 'function') {
                    holder = component;
                    key = 'render';
                } else {
                    return;
                }
            }
        }

        function watch(file, install) {
            const unsubscribe = finders.getModuleWithImportedPath(actionPath + file + '.tsx', module => {
                if (!active || !module) return;
                try {
                    install(module);
                } catch (error) {
                    api.logger?.warn?.('Could not hook ' + file, error);
                }
            });
            if (typeof unsubscribe === 'function') api.cleanup(unsubscribe);
        }

        watch('ChatInputRightActions', patchActionRow);
        watch('ChatInputActionButton', module => {
            const button = module.default ?? module.ChatInputActionButton;
            if (!button) return;
            api.cleanup(react.jsxRuntime.afterJSX(button, element => {
                if (active && isValidElement(element) && isGift(element.type, element.props)) return null;
                return element;
            }));
        });
    }

    return { default: { start } };
})()
