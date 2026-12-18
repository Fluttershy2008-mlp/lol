// SPDX-License-Identifier: GPL-3.0-or-later

import { ActionSheetActionCreators, AlertActionCreators, ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { getModules } from '@valenced/modules/finders'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { enableNativeGrid } from './native-grid'
import { createFilterGenerator, withName } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { cloneElement, isValidElement, useRef, useState } from 'react'
import { View } from 'react-native'
import type { FC, ReactElement, ReactNode } from 'react'
import {
    MAX_FILES, RequestError, accountId, canEdit, createUploader, fileName, mayAttach, pickFiles, request,
} from './uploads'
import type { Attachment, Channel, Message, PickedFile } from './uploads'

const ALERT_KEY = 'bulk-attachments-dialog'

type Target = { channel: Channel; message?: Message; userId: string }
type Job = Target & { controller: AbortController }
type ChatActions = (props: { channel?: Channel; canUpload?: boolean }) => ReactNode
type MessageActions = (props: { channel?: Channel; message?: Message; onClose?: () => void }) => ReactNode
type NodeProps = { children?: ReactNode }
type MenuProps = NodeProps & {
    triggerOnLongPress?: boolean
    items?: Array<MenuItem | MenuItem[]>
}
type MenuItem = { label: string; IconComponent?: unknown; action(): void }
type Progress = { batch: number; nonce: string; attemptedAt?: number; caption?: string }

function rewriteFirst(
    tree: ReactNode,
    match: (node: ReactElement<NodeProps>) => boolean,
    rewrite: (node: ReactElement<NodeProps>) => ReactElement<NodeProps>,
): ReactNode {
    let changed = false
    const walk = (value: ReactNode): ReactNode => {
        if (changed) return value
        if (Array.isArray(value)) {
            const updated = value.map(walk)
            return changed ? updated : value
        }
        if (!isValidElement<NodeProps>(value)) return value
        if (match(value)) {
            changed = true
            return rewrite(value)
        }
        const next = walk(value.props.children)
        return next === value.props.children ? value : cloneElement(value, { children: next })
    }
    return walk(tree)
}

function pluralize(count: number, word: string) {
    return `${count} ${word}${count === 1 ? '' : 's'}`
}

function checkJob(job: Job) {
    if (job.controller.signal.aborted) throw new Error('Upload cancelled.')
    if (accountId() !== job.userId) throw new Error('Your Discord account changed. Start a new upload.')
    if (!mayAttach(job.channel)) throw new Error('You need permission to send messages and attach files in this chat.')
}

function toast(text: string, variant: 'success' | 'critical') {
    ToastActionCreators.open('bulk-attachments-status', { text, variant })
}

function targetPath(target: Target) {
    const path = `/channels/${target.channel.id}/messages`
    return target.message ? `${path}/${target.message.id}` : path
}

function checkEdit(message: Message, target: Target, count: number) {
    if (!canEdit(message, target.userId)) throw new Error('This message can no longer accept attachments.')
    const free = MAX_FILES - message.attachments.length
    if (free <= 0) throw new Error('This message already has 10 attachments.')
    if (count > free) {
        throw new Error(`This message has room for only ${pluralize(free, 'more attachment')}. Choose fewer files.`)
    }
    return message.attachments.map(({ id, filename, description }) => ({ id, filename, description }))
}

function nonce() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 14)
}

function messageFor(error: unknown) {
    return error instanceof Error ? error.message : 'Could not finish the upload.'
}

function UploadDialog({ job, selection, onClose }: { job: Job; selection: PickedFile[]; onClose(): void }) {
    const [caption, setCaption] = useState('')
    const [status, setStatus] = useState('')
    const [error, setError] = useState('')
    const [busy, setBusy] = useState(false)
    const [editUnconfirmed, setEditUnconfirmed] = useState(false)
    const lock = useRef(false)
    const batches = useRef<Progress>({ batch: 0, nonce: '' })
    const uploaded = useRef<Attachment[]>([])
    const { channel, message, controller } = job
    const totalBatches = message ? 1 : Math.ceil(selection.length / MAX_FILES)
    const path = targetPath(job)
    const { AlertModal, AlertActionButton, Text, TextInput } = Design

    async function send() {
        if (lock.current) return
        lock.current = true
        setBusy(true)
        setError('')
        setStatus('Preparing upload…')

        const progress = batches.current
        try {
            checkJob(job)
            const upload = createUploader(channel.id)
            if (message) {
                const before = await request<Message>('get', path)
                checkEdit(before, job, selection.length)
            }

            while (progress.batch < totalBatches) {
                checkJob(job)
                if (progress.attemptedAt && Date.now() - progress.attemptedAt >= 90_000) {
                    throw new Error('A previous send was unconfirmed. Check the chat before sending those files again.')
                }
                const offset = progress.batch * MAX_FILES
                const files = selection.slice(offset, offset + MAX_FILES)
                for (let i = uploaded.current.length; i < files.length; i++) {
                    setStatus(`Uploading ${offset + i + 1} of ${selection.length}…`)
                    uploaded.current.push(await upload(files[i]!, i, controller.signal))
                }

                checkJob(job)
                if (message) {
                    // Refresh after the uploads so we preserve attachments changed while the picker was open.
                    const latest = await request<Message>('get', path)
                    const existing = checkEdit(latest, job, files.length)
                    checkJob(job)
                    setStatus('Adding attachments…')
                    try {
                        await request<Message>('patch', path, { attachments: [...existing, ...uploaded.current] })
                    } catch (failure) {
                        if (failure instanceof RequestError && (!failure.status || failure.status === 408 || failure.status >= 500)) {
                            setEditUnconfirmed(true)
                            throw new Error('Discord did not confirm the edit. Check the message before adding these files again.')
                        }
                        throw failure
                    }
                } else {
                    if (!progress.nonce) progress.nonce = nonce()
                    if (progress.caption === undefined) progress.caption = caption
                    setStatus(`Sending message ${progress.batch + 1} of ${totalBatches}…`)
                    progress.attemptedAt ??= Date.now()
                    try {
                        const result = await request<{ id: string }>('post', path, {
                            content: progress.batch === 0 ? progress.caption : '',
                            allowed_mentions: { parse: [] },
                            attachments: uploaded.current,
                            nonce: progress.nonce,
                            enforce_nonce: true,
                        })
                        if (!result?.id) throw new RequestError()
                    } catch (failure) {
                        if (failure instanceof RequestError && failure.status && failure.status >= 400
                            && failure.status < 500 && failure.status !== 408) {
                            progress.attemptedAt = undefined
                        }
                        throw failure
                    }
                }

                progress.batch++
                progress.nonce = ''
                progress.attemptedAt = undefined
                uploaded.current = []
            }

            if (!controller.signal.aborted) {
                onClose()
                toast(message ? 'Attachments added.' : `Sent ${pluralize(selection.length, 'file')} in ${pluralize(totalBatches, 'message')}.`, 'success')
            }
        } catch (failure) {
            if (!controller.signal.aborted) {
                setStatus('')
                const completed = progress.batch
                setError(completed ? `Sent ${completed} of ${totalBatches} messages. ${messageFor(failure)}` : messageFor(failure))
            }
        } finally {
            lock.current = false
            if (!controller.signal.aborted) setBusy(false)
        }
    }

    const summary = message
        ? `Add ${pluralize(selection.length, 'file')} to this message?`
        : `Send ${pluralize(selection.length, 'file')} in ${pluralize(totalBatches, 'message')}${channel.name ? ` to #${channel.name}` : ''}?`
    const button = error && !message ? 'Retry remaining' : message ? 'Add Attachments' : 'Send'
    return (
        <AlertModal
            title={message ? 'Add Attachments' : 'Bulk Attachments'}
            content={(
                <View style={{ gap: 12 }}>
                    <Text variant="body-md/normal">{summary}</Text>
                    <Text variant="body-sm/normal" numberOfLines={3}>
                        {selection.slice(0, 4).map(fileName).join(', ')}
                        {selection.length > 4 ? ` and ${selection.length - 4} more` : ''}
                    </Text>
                    {!message && batches.current.caption === undefined && (
                        <TextInput
                            label="Caption (optional)"
                            placeholder="Shown on the first message"
                            value={caption}
                            onChangeText={setCaption}
                            maxLength={2000}
                            multiline
                        />
                    )}
                    {!!(status || error) && <Text variant="body-sm/normal" accessibilityLiveRegion="polite">{status || error}</Text>}
                </View>
            )}
            actions={(
                <>
                    {!editUnconfirmed && <AlertActionButton text={button} loading={busy} disabled={busy} onPress={() => void send()} />}
                    <AlertActionButton text={busy ? 'Stop sending' : error ? 'Close' : 'Cancel'} variant="secondary" onPress={onClose} />
                </>
            )}
        />
    )
}

let cleanSession: (() => void) | undefined

function stop() {
    const clean = cleanSession
    cleanSession = undefined
    clean?.()
}

export default plugin({
    start({ plugin }) {
        stop()
        let active: Job | undefined
        let stopped = false
        const cleanups: Array<() => unknown> = []
        const dispose = (callback: () => unknown) => {
            try {
                callback()
            } catch (error) {
                plugin.reportError(error)
            }
        }
        const cleanup = (...callbacks: Array<() => unknown>) => {
            for (const callback of callbacks) {
                if (typeof callback !== 'function') continue
                if (stopped) dispose(callback)
                else cleanups.push(callback)
            }
        }

        const close = (job: Job, dismiss: boolean) => {
            if (active !== job) return
            active = undefined
            job.controller.abort()
            if (dismiss) AlertActionCreators.dismissAlert(ALERT_KEY)
        }
        const open = async (channel: Channel, message?: Message) => {
            if (stopped || active) return
            const userId = accountId()
            if (!userId) return
            const job = { channel, message, userId, controller: new AbortController() }
            active = job
            let dialogOpened = false
            try {
                checkJob(job)
                if (message && message.attachments.length >= MAX_FILES) {
                    throw new Error('This message already has 10 attachments.')
                }
                const selection = await pickFiles()
                if (!selection.length || active !== job) return
                checkJob(job)
                if (message) {
                    const latest = await request<Message>('get', targetPath(job))
                    checkEdit(latest, job, selection.length)
                }
                if (active !== job) return
                AlertActionCreators.openAlert(
                    ALERT_KEY,
                    <UploadDialog job={job} selection={selection} onClose={() => close(job, true)} />,
                    () => close(job, false),
                    { dismissable: false },
                )
                dialogOpened = true
            } catch (error) {
                if (active === job) toast(messageFor(error), 'critical')
            } finally {
                if (!dialogOpened) close(job, false)
            }
        }

        cleanSession = () => {
            stopped = true
            const job = active
            if (job) dispose(() => close(job, true))
            for (const callback of cleanups.splice(0).reverse()) dispose(callback)
        }

        enableNativeGrid(cleanup, error => plugin.reportError(error))

        // Discord exports the composer actions as React.memo(ChatInputActions).
        const withChatActions = createFilterGenerator(
            (_args, _id, value) => value?.type?.displayName === 'ChatInputActions',
            () => 'bulkAttachments.ChatInputActions',
        )

        cleanup(getModules(
            withChatActions(),
            component => {
                const chat = component as { type: ChatActions }
                cleanup(instead(chat, 'type', function (args, original) {
                    const tree = Reflect.apply(original, this, args)
                    const [{ channel, canUpload }] = args
                    if (!channel || !canUpload) return tree
                    try {
                        return rewriteFirst(tree,
                            node => {
                                const props = node.props as MenuProps
                                return props.triggerOnLongPress === true && Array.isArray(props.items)
                            },
                            node => cloneElement(node as ReactElement<MenuProps>, {
                                items: [
                                    ...((node.props as MenuProps).items ?? []),
                                    {
                                        label: 'Bulk Attachments',
                                        IconComponent: lookupGeneratedIconComponent('FileIcon'),
                                        action: () => { void open(channel) },
                                    },
                                ],
                            }),
                        )
                    } catch (error) {
                        plugin.reportError(error)
                        return tree
                    }
                }))
            },
            { max: 1 },
        ))

        const patchedSheets = new WeakSet<object>()
        const patchMessageSheet = (module: { default: MessageActions }) => {
            if (typeof module.default !== 'function' || patchedSheets.has(module)) return
            patchedSheets.add(module)
            cleanup(instead(module, 'default', function (args, original) {
                const tree = Reflect.apply(original, this, args)
                const [{ channel, message, onClose }] = args
                try {
                    const userId = accountId()
                    if (!channel || !userId || !canEdit(message, userId)) return tree
                    const { ActionSheet, ActionSheetRow } = Design
                    const Row = ActionSheetRow as typeof ActionSheetRow & FC<{
                        label: string; icon?: ReactNode; onPress(): void
                    }>
                    const row = (
                        <ActionSheetRow.Group key="add-attachments" hasIcons>
                            <Row
                                label="Add Attachments"
                                icon={<ActionSheetRow.Icon IconComponent={lookupGeneratedIconComponent('FileIcon')} />}
                                onPress={() => {
                                    if (onClose) onClose()
                                    else ActionSheetActionCreators.hideActionSheet()
                                    void open(channel, message)
                                }}
                            />
                        </ActionSheetRow.Group>
                    )
                    return rewriteFirst(tree,
                        node => node.type === ActionSheet || ('showGradient' in node.props && 'header' in node.props),
                        node => cloneElement(node, { children: [row, ...[node.props.children].flat()] }),
                    )
                } catch (error) {
                    plugin.reportError(error)
                    return tree
                }
            }))
        }
        cleanup(
            getModuleWithImportedPath(
                'modules/messages/native/long_press/LongPressMessageActionSheet.tsx',
                patchMessageSheet,
            ),
            getModules(
                withName<MessageActions>('LongPressMessageActionSheet'),
                module => patchMessageSheet(module as { default: MessageActions }),
                { returnNamespace: true, max: 1 },
            ),
        )
    },
    stop,
})
