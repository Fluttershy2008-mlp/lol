// SPDX-License-Identifier: GPL-3.0-or-later

import { ToastActionCreators } from '@valenced/discord/actions'
import { Dispatcher } from '@valenced/discord/common/flux'
import { Stores } from '@valenced/discord/flux'
import type { DiscordModules } from '@valenced/discord/types'
import { getModuleWithImportedPath } from '@valenced/discord/utils/modules/finders'
import { getModules, lookupModule } from '@valenced/modules/finders'
import { withName, withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { accountId, MAX_FILES, mayAttach, RequestError } from './uploads'
import type { Channel, NativeUpload } from './uploads'

const DRAFT_LIMIT = 100
const CHANNEL_DRAFT = 0
const CHAT_DRAFT_PATH = 'modules/media_keyboard/native/components/useMediaKeyboardConfig.tsx'
const UPLOAD_DISABLED_PATH = 'modules/media_keyboard/native/useUploadDisabled.tsx'
const MESSAGE_ACTIONS_PATH = 'actions/MessageActionCreators.tsx'

type DraftUpload = NativeUpload & {
    id?: string
    reactNativeFileIndex?: number
}
type PickerConfig = {
    uploadLimit: number
    uploadDisabled: boolean
    disableWhenReachedLimit: boolean
    draftType: number
}
type SendOptions = {
    attachments?: unknown[]
    attachmentsToUpload?: DraftUpload[]
    location?: string
    scheduledTimestamp?: string | number
    doNotNotifyOnError?: boolean
    onAttachmentUploadError?: (...args: unknown[]) => void
}
type SendResponse = { ok?: boolean; status?: number; body?: { id?: string; code?: number } }
type Send = (channelId: string, message: Record<string, unknown>, options: SendOptions) => Promise<SendResponse | undefined>
type MessageActions = { _sendMessage: Send; sendMessage: unknown; getSendMessageOptionsForReply: unknown }
type Cleanup = (...fns: Array<() => unknown>) => void

function draftUploads(channelId: string): DraftUpload[] {
    const store = Stores.UploadAttachmentStore as DiscordModules.Flux.Store<{ getUploads(channelId: string, draftType: number): DraftUpload[] }> | undefined
    return store?.getUploads(channelId, CHANNEL_DRAFT) ?? []
}

function findChannel(id: string): Channel | undefined {
    const store = Stores.ChannelStore as DiscordModules.Flux.Store<{ getChannel(id: string): Channel | undefined }> | undefined
    return store?.getChannel(id)
}

function setDraft(channelId: string, uploads: DraftUpload[]) {
    return { type: 'UPLOAD_ATTACHMENT_SET_UPLOADS', channelId, draftType: CHANNEL_DRAFT, uploads }
}

function statusToast(text: string, variant: 'default' | 'critical' = 'default') {
    ToastActionCreators.open('bulk-attachments-photo-grid', { text, variant })
}

function restoreDraft(channelId: string, remaining: DraftUpload[]) {
    if (!remaining.length) return
    const current = draftUploads(channelId)
    const seen = new Set(current.map(upload => upload.id ?? upload))
    const missing = remaining.filter(upload => !seen.has(upload.id ?? upload))
    if (missing.length) void Dispatcher.dispatch(setDraft(channelId, [...missing, ...current]))
}

function serverError(response?: SendResponse): RequestError {
    return new RequestError(response?.status, response?.body?.code)
}

export function enableNativeGrid(cleanup: Cleanup, reportError: (error: unknown) => void) {
    let running = true
    let sendReady = false
    let draftReady = false
    const sending = new Set<string>()
    cleanup(() => { running = false })

    const canUseBulkDraft = (channel: Channel) => (
        running && sendReady && draftReady && mayAttach(channel)
    )

    function patchSend(actions: MessageActions) {
        if (sendReady || typeof actions?._sendMessage !== 'function') return
        cleanup(instead(actions, '_sendMessage', function (args, original) {
            const [channelId, message, options] = args
            const uploads = options?.attachmentsToUpload
            const existingCount = Array.isArray(options?.attachments) ? options.attachments.length : 0
            if (!uploads || uploads.length + existingCount <= MAX_FILES || existingCount > MAX_FILES) {
                return Reflect.apply(original, this, args)
            }

            const identity = accountId()
            const firstCount = MAX_FILES - existingCount
            const totalBatches = 1 + Math.ceil((uploads.length - firstCount) / MAX_FILES)
            const send = original.bind(this)
            return (async () => {
                if (sending.has(channelId)) {
                    restoreDraft(channelId, uploads)
                    statusToast('Finish sending the current photo selection first.', 'critical')
                    return
                }

                sending.add(channelId)
                let offset = 0
                let sent = 0
                let first: SendResponse | undefined
                let inFlight = 0
                let uploadFailed = false
                try {
                    while (offset < uploads.length) {
                        if (!running || !identity || accountId() !== identity) {
                            throw new Error('Bulk sending stopped.')
                        }
                        const batch = uploads.slice(offset, offset + (sent === 0 ? firstCount : MAX_FILES))
                        for (const [index, upload] of batch.entries()) {
                            if ('reactNativeFileIndex' in upload) upload.reactNativeFileIndex = index
                        }
                        inFlight = batch.length
                        uploadFailed = false
                        const markUploadFailure = (...failure: unknown[]) => {
                            uploadFailed = true
                            if (sent === 0) options.onAttachmentUploadError?.(...failure)
                        }
                        const result = sent === 0
                            ? await send(channelId, message, {
                                ...options,
                                attachmentsToUpload: batch,
                                onAttachmentUploadError: markUploadFailure,
                            })
                            : await send(channelId, {
                                content: '', tts: false, invalidEmojis: [], validNonShortcutEmojis: [],
                            }, {
                                location: options.location,
                                scheduledTimestamp: options.scheduledTimestamp,
                                doNotNotifyOnError: true,
                                attachmentsToUpload: batch,
                                onAttachmentUploadError: markUploadFailure,
                            })
                        if (!result || result.ok === false
                            || (result.ok !== true && !(result.status && result.status >= 200 && result.status < 300))) {
                            throw serverError(result)
                        }
                        if (sent === 0) first = result
                        offset += batch.length
                        inFlight = 0
                        sent++
                    }
                } catch (error) {
                    const response = error as SendResponse | undefined
                    const confirmedRejection = response?.status && response.status >= 400
                        && response.status < 500 && response.status !== 408
                    const uncertain = inFlight > 0 && !confirmedRejection && !uploadFailed
                    const unsent = uploads.slice(offset + (uncertain ? inFlight : 0))
                    if (accountId() === identity) restoreDraft(channelId, unsent)
                    const detail = error instanceof Error ? error.message : serverError(response).message
                    statusToast(
                        `Sent ${sent} of ${totalBatches} messages. ${detail}`
                        + (uncertain ? ' Check the chat for the last batch.' : '')
                        + (unsent.length ? ` ${unsent.length} unsent files are back in the draft.` : ''),
                        'critical',
                    )
                } finally {
                    sending.delete(channelId)
                }
                return first
            })()
        }))
        sendReady = true
    }
    cleanup(
        getModuleWithImportedPath<{ default: MessageActions }>(MESSAGE_ACTIONS_PATH, module => patchSend(module.default)),
        getModules(withProps<MessageActions>('_sendMessage', 'sendMessage', 'getSendMessageOptionsForReply'), patchSend, { max: 1 }),
    )

    if (typeof Dispatcher?.dispatch === 'function') {
        cleanup(instead(Dispatcher, 'dispatch', function (args, original) {
            const [event] = args
            if (
                event.type !== 'UPLOAD_ATTACHMENT_ADD_FILES'
                || event.draftType !== CHANNEL_DRAFT
                || !sendReady
                || typeof event.channelId !== 'string'
                || !Array.isArray(event.files)
            ) {
                return Reflect.apply(original, this, args)
            }
            const channelId = event.channelId
            const current = draftUploads(channelId)
            if (current.length + event.files.length <= MAX_FILES) return Reflect.apply(original, this, args)
            const channel = findChannel(channelId)
            if (!channel || !canUseBulkDraft(channel)) return Reflect.apply(original, this, args)

            try {
                const [module] = lookupModule(withProps<{
                    CloudUpload: new (item: unknown, id: string, index: number, optimize?: boolean) => DraftUpload
                }>('CloudUpload'))
                const CloudUpload = module?.CloudUpload
                if (typeof CloudUpload !== 'function') return Reflect.apply(original, this, args)

                const count = Math.max(0, DRAFT_LIMIT - current.length)
                if (event.files.length > count) statusToast(`This draft can hold ${DRAFT_LIMIT} files.`, 'critical')
                if (count === 0) return Promise.resolve()

                const additional = event.files.slice(0, count).map((item, index) =>
                    new CloudUpload(item, channelId, current.length + index, event.allowOptimization === true ? true : undefined),
                )
                return Reflect.apply(original, this, [setDraft(channelId, [...current, ...additional])])
            } catch (error) {
                reportError(error)
                statusToast('Could not add more photos to the draft.', 'critical')
                return Promise.resolve()
            }
        }))
        draftReady = true
    }

    const pickerModules = new WeakSet<object>()
    function watchPicker<T extends (...args: any[]) => unknown>(
        path: string,
        name: string,
        patch: (module: { default: T }) => () => unknown,
    ) {
        function attach(module: { default: T }) {
            if (typeof module.default !== 'function' || pickerModules.has(module)) return
            pickerModules.add(module)
            cleanup(patch(module))
        }
        cleanup(
            getModuleWithImportedPath(path, attach),
            getModules(withName<T>(name), module => attach(module as { default: T }), { returnNamespace: true, max: 1 }),
        )
    }

    watchPicker<(params: { channel: Channel }) => PickerConfig>(
        CHAT_DRAFT_PATH,
        'useMediaKeyboardConfig',
        module => instead(module, 'default', function (args, original) {
            const config = Reflect.apply(original, this, args)
            const channel = args[0]?.channel
            if (config?.draftType !== CHANNEL_DRAFT || !config.disableWhenReachedLimit || !channel || !canUseBulkDraft(channel)) {
                return config
            }
            const count = draftUploads(channel.id).length
            return {
                ...config,
                uploadLimit: DRAFT_LIMIT,
                uploadDisabled: count >= MAX_FILES ? count >= DRAFT_LIMIT : config.uploadDisabled,
            }
        }),
    )

    watchPicker<(channel: Channel) => boolean>(
        UPLOAD_DISABLED_PATH,
        'useUploadDisabled',
        module => instead(module, 'default', function (args, original) {
            const disabled = Reflect.apply(original, this, args)
            const channel = args[0]
            if (!channel || !canUseBulkDraft(channel)) return disabled
            const count = draftUploads(channel.id).length
            return count >= MAX_FILES ? count >= DRAFT_LIMIT : disabled
        }),
    )
}
