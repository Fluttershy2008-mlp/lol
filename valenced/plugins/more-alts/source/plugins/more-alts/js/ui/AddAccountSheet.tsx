import {
	addCurrentAccount,
	addAccountWithToken,
	addAccountWithCredentials,
} from '../lib/accountActions'
import { useBottomPadding } from '../../../../shared/ui/safeArea'
import { Avatar, getValenced, Glyph, useCurrentAccount, usePalette } from './AccountUi'

const sheetKey = 'more-alts-add-account'

const tokenFormKey = "more-alts-add-account-token";

async function readTokenFormClipboard(rev: any): Promise<string> {
    const sources = [
        () => rev.externals?.ReactNativeClipboard?.Clipboard,
        () => rev.discord?.common?.Clipboard,
        () => rev.react.ReactNative.Clipboard,
    ];
    for (const getClipboard of sources) {
        try {
            const clipboard = getClipboard();
            if (typeof clipboard?.getString !== "function") continue;
            const value = await clipboard.getString();
            if (typeof value === "string") return value.trim();
        } catch {
            // A clipboard module can be present before its native implementation is available.
        }
    }
    throw new Error("Clipboard unavailable");
}

function openTokenForm(rev: any, storage: any, onBack: () => void, onDone?: () => void) {
    const alerts = rev.discord?.actions?.AlertActionCreators;
    const design = rev.discord?.design?.Design;
    const { React, ReactNative: native } = rev.react;
    const { TextInput, ScrollView, Text, View, Keyboard } = native;
    if (typeof alerts?.openAlert !== "function" || typeof alerts.dismissAlert !== "function" ||
        !design?.AlertModal || !design.Button || !TextInput) return false;

    const h = React.createElement;
    function TokenForm() {
        const [token, setToken] = React.useState("");
        const [status, setStatus] = React.useState("");
        const [saved, setSaved] = React.useState(false);
        const [operation, setOperation] = React.useState("");
        const inFlight = React.useRef(false);
        const mounted = React.useRef(true);
        const colors = usePalette();

        React.useEffect(() => {
            mounted.current = true;
            return () => { mounted.current = false; };
        }, []);

        function updateToken(text: string) {
            setToken(text);
            setStatus("");
        }

        async function run(operationName: string, action: () => Promise<void>, fallback: string) {
            if (inFlight.current || saved) return;
            inFlight.current = true;
            setOperation(operationName);
            setStatus("");
            try {
                await action();
            } catch {
                if (mounted.current) setStatus(fallback);
            } finally {
                inFlight.current = false;
                if (mounted.current) setOperation("");
            }
        }

        function paste() {
            return run("paste", async () => {
                const contents = await readTokenFormClipboard(rev);
                if (!mounted.current) return;
                if (contents) updateToken(contents);
                else setStatus("Your clipboard is empty.");
            }, "Couldn’t read the clipboard. Press and hold the token field to paste.");
        }

        function submit() {
            const value = token.trim();
            if (!value) return;
            return run("save", async () => {
                const result = await addAccountWithToken(storage, value);
                if (!mounted.current) return;
                if (!result?.success) {
                    setStatus(result?.message || "Couldn’t add this account.");
                    return;
                }
                setToken("");
                setSaved(true);
                setStatus(result.message || "Account saved.");
                Keyboard?.dismiss?.();
            }, "Couldn’t add this account. Try again.");
        }

        function close() {
            if (inFlight.current) return;
            Keyboard?.dismiss?.();
            alerts.dismissAlert(tokenFormKey);
            if (saved) onDone?.();
            else onBack();
        }

        return h(design.AlertModal, {
            title: "Add with Token",
            extraContent: h(ScrollView, {
                keyboardShouldPersistTaps: "always",
                keyboardDismissMode: "none",
                style: { maxHeight: 220 },
                contentContainerStyle: { gap: 10, paddingVertical: 4 },
            },
                !saved && h(TextInput, {
                    accessibilityLabel: "Discord token",
                    placeholder: "Paste token",
                    placeholderTextColor: colors.muted,
                    value: token,
                    onChangeText: updateToken,
                    editable: operation !== "save",
                    secureTextEntry: true,
                    autoCapitalize: "none",
                    autoCorrect: false,
                    autoComplete: "off",
                    importantForAutofill: "no",
                    style: {
                        color: colors.text, backgroundColor: colors.mutedPanel,
                        paddingHorizontal: 12, minHeight: 48, borderRadius: 8,
                        borderColor: colors.line, borderWidth: 1,
                    },
                }),
                !saved && h(design.Button, {
                    text: operation === "paste" ? "Pasting…" : "Paste from Clipboard",
                    variant: "secondary", disabled: Boolean(operation), onPress: paste,
                }),
                status && h(Text, {
                    accessibilityLiveRegion: "polite",
                    style: { fontSize: 14, color: saved ? colors.text : colors.danger },
                }, status),
            ),
            actions: h(View, { style: { gap: 8 } },
                !saved && h(design.Button, {
                    text: operation === "save" ? "Adding…" : "Add Account",
                    variant: "primary", disabled: Boolean(operation) || !token.trim(), onPress: submit,
                }),
                h(design.Button, {
                    text: saved ? "Done" : "Back",
                    variant: saved ? "primary" : "secondary",
                    disabled: Boolean(operation), onPress: close,
                }),
            ),
        });
    }

    alerts.openAlert(tokenFormKey, h(TokenForm), undefined, { dismissable: false });
    return true;
}

export function openAddAccountSheet(
	storage: any,
	onDone?: () => void,
) {
	const rev = getValenced()
	const actions = rev?.discord?.actions?.ActionSheetActionCreators
	if (!actions?.openLazy) return

	actions.openLazy(
		Promise.resolve({
			default: () => {
				const React = rev.react.React
				const { View, ScrollView, Text } = rev.react.ReactNative
				const {
					ActionSheet,
					BottomSheetTitleHeader,
					ActionSheetCloseButton,
					TableRowGroup,
					TableRow,
					Stack,
					Button,
					TextInput,
				} = rev.discord.design.Design as any

				const [mode, setMode] = React.useState<'choose' | 'credentials'>('choose')
				const [email, setEmail] = React.useState('')
				const [password, setPassword] = React.useState('')
				const [statusMsg, setStatusMsg] = React.useState<string | null>(null)
				const [loading, setLoading] = React.useState(false)
				const colors = usePalette()
				const currentUser = useCurrentAccount()
				const bottomPadding = useBottomPadding(16)
				const close = () => actions.hideActionSheet(sheetKey)

				const handleAddCurrent = async () => {
					setLoading(true)
					setStatusMsg(null)
					const res = await addCurrentAccount(storage)
					setLoading(false)
					if (res.success) {
						onDone?.()
						close()
					} else {
						setStatusMsg(res.message)
					}
				}

				const handleAddCredentials = async () => {
					setLoading(true)
					setStatusMsg(null)
					const res = await addAccountWithCredentials(storage, email, password)
					setLoading(false)
					if (res.success) {
						onDone?.()
						close()
					} else {
						setStatusMsg(res.message)
					}
				}

				return (
					<ActionSheet>
						<BottomSheetTitleHeader
							title="Add Account"
							trailing={
								<ActionSheetCloseButton
									onPress={close}
								/>
							}
						/>
						<ScrollView style={{ maxHeight: 520 }} keyboardShouldPersistTaps="handled"
							contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: bottomPadding }}>
							<Stack spacing={16}>
								{statusMsg && (
									<View
										style={{
											backgroundColor: colors.mutedPanel,
											borderRadius: 12,
											padding: 12,
											borderWidth: 1,
											borderColor: colors.line,
										}}
									>
										<Text accessibilityLiveRegion="polite" style={{ color: colors.danger, fontSize: 14, fontWeight: '600' }}>
											{statusMsg}
										</Text>
									</View>
								)}

								{mode === 'choose' && (
									<>
										<TableRowGroup title="Current Discord session">
											<TableRow
												label="Save Currently Logged-in Account"
												subLabel={currentUser?.username ? `@${currentUser.username}` : 'Save the account active in Discord.'}
												icon={<Avatar user={currentUser} size={34} border={colors.line} />}
												onPress={handleAddCurrent}
												disabled={loading}
												arrow
											/>
										</TableRowGroup>

										<TableRowGroup title="Other sign-in options">
											<TableRow
												label="Sign in with Email & Password"
												subLabel="Use an email address or phone number."
												icon={<Glyph names={['EnvelopeIcon', 'MailIcon']} color={colors.muted} />}
												disabled={loading}
												onPress={() => {
													setStatusMsg(null)
													setMode('credentials')
												}}
												arrow
											/>
											<TableRow
												label="Add with Token"
												subLabel="Use a Discord user or bot token."
												icon={<Glyph names={['KeyIcon', 'LockIcon']} color={colors.muted} />}
												disabled={loading}
												onPress={() => {
													try {
														if (openTokenForm(rev, storage, () => openAddAccountSheet(storage, onDone), onDone)) {
															close()
															return
														}
													} catch {}
													setStatusMsg('Token entry is unavailable on this Discord build.')
												}}
												arrow
											/>
										</TableRowGroup>
									</>
								)}

								{mode === 'credentials' && (
									<>
										<TableRowGroup title="Discord credentials">
											<View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 12 }}>
												<TextInput
													label="Email or Phone"
													value={email}
													onChange={(t: string) => setEmail(t)}
													placeholder="user@example.com"
													keyboardType="email-address"
													editable={!loading}
												/>
												<TextInput
													label="Password"
													value={password}
													onChange={(t: string) => setPassword(t)}
													placeholder="••••••••••••"
													secureTextEntry
													editable={!loading}
												/>
											</View>
										</TableRowGroup>

										<View style={{ flexDirection: 'row', gap: 10 }}>
											<Button
												variant="secondary"
												text="Back"
												onPress={() => setMode('choose')}
												style={{ flex: 1 }}
											/>
											<Button
												variant="primary"
												text={loading ? 'Logging in...' : 'Sign In'}
												onPress={handleAddCredentials}
												disabled={loading || !email.trim() || !password.trim()}
												style={{ flex: 2 }}
											/>
										</View>
									</>
								)}

							</Stack>
						</ScrollView>
					</ActionSheet>
				)
			},
		}),
		sheetKey,
		{},
		'replaceTopSheet',
	)
}
