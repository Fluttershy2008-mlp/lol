// SPDX-License-Identifier: GPL-3.0-or-later

import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { Stores } from '@valenced/discord/flux'

export const MAX_FILES = 10

export interface Channel {
    id: string
    type: number
    name?: string
    guild_id?: string
    isPrivate?(): boolean
    isThread?(): boolean
}

export interface ExistingAttachment {
    id: string
    filename?: string
    description?: string | null
}

export interface Message {
    id: string
    author?: { id: string }
    type: number
    flags?: number
    attachments: ExistingAttachment[]
}

export interface PickedFile {
    uri: string
    name: string | null
    type: string | null
    size: number | null
}

export interface Attachment {
    id: string
    filename: string
    uploaded_filename: string
}

export interface NativeUpload {
    filename?: string
    uploadedFilename?: string
    spoiler?: boolean
    upload(): Promise<unknown>
    cancel?(): void
    on(event: string, listener: () => void): void
    removeListener(event: string, listener: () => void): void
}

interface UploadItem {
    id: string
    uri: string
    originalUri: string
    filename: string
    mimeType?: string
    channelId: string
    platform: number
    origin: number
    target?: number
    file?: { size: number }
}

type Response = {
    ok?: boolean
    status: number
    body?: unknown
}
type Request = { url: string; body?: unknown; failImmediatelyWhenRateLimited?: boolean }
type Http = Record<'get' | 'post' | 'patch', (request: Request) => Promise<Response>>

/** Discord can reject a request before returning an HTTP response. */
export class RequestError extends Error {
    constructor(public readonly status?: number, public readonly code?: number) {
        super(
            status === 429 ? 'Discord is rate limiting this chat. Wait a moment before retrying.'
            : status === 403 ? 'Discord denied permission for this upload.'
            : status === 404 ? 'This message or channel is no longer available.'
            : status === 413 ? 'These files are too large for this chat.'
            : status ? `Discord rejected the request (HTTP ${status}).`
            : 'Discord did not confirm the request. Check your connection.',
        )
        if (code === 20016) this.message = 'Slowmode is active. Wait for the chat cooldown before retrying.'
    }
}

export function accountId(): string | undefined {
    const auth = Stores.AuthenticationStore as { getId?(): string } | undefined
    const id = auth?.getId?.()
    if (id) return id
    const users = Stores.UserStore as { getCurrentUser?(): { id: string } | undefined } | undefined
    return users?.getCurrentUser?.()?.id
}

export function mayAttach(channel: Channel): boolean {
    if (channel.isPrivate?.() || channel.type === 1 || channel.type === 3) return true
    const permissions = Stores.PermissionStore as { can?(bit: bigint, channel: Channel): boolean } | undefined
    const inThread = channel.isThread?.() ?? [10, 11, 12].includes(channel.type)
    const canSend = BigInt(inThread ? '274877906944' : '2048')
    return permissions?.can?.(BigInt('32768'), channel) === true
        && permissions.can(canSend, channel)
}

export function canEdit(message: Message | undefined, user: string): message is Message {
    return !!message && message.author?.id === user
        && (message.type === 0 || message.type === 19)
        && (Number(message.flags ?? 0) & (1 << 13)) === 0
        && Array.isArray(message.attachments)
}

export async function pickFiles(): Promise<PickedFile[]> {
    const [picker] = lookupModule(withProps<{
        handleDocumentSelection(options: { pickMultiple: boolean }): Promise<PickedFile[] | undefined>
    }>('handleDocumentSelection'))
    if (!picker) throw new Error('The Android file picker is unavailable in this Discord build.')
    const selection = await picker.handleDocumentSelection({ pickMultiple: true })
    if (!selection?.length) return []
    if (selection.some(file => !file?.uri)) throw new Error('Android could not open one of the selected files.')
    return selection
}

export function fileName(file: PickedFile): string {
    return file.name || file.uri.split('/').pop() || 'attachment'
}

export function createUploader(channelId: string) {
    const [cloud] = lookupModule(withProps<{
        CloudUpload: new (item: UploadItem, channelId: string, index: number, allowOptimization: boolean) => NativeUpload
    }>('CloudUpload'))
    const [platforms] = lookupModule(withProps<{ UploadPlatform: { REACT_NATIVE: number } }>('UploadPlatform'))
    const [origins] = lookupModule(withProps<{ UploadOrigin: { FILE_ATTACHMENT: number } }>('UploadOrigin'))
    const [targets] = lookupModule(withProps<{
        UploadTargets: { MESSAGE_ATTACHMENT: number }
        getUploadTarget(target: number): { getMaxFileSize(channelId: string): number }
    }>('UploadTargets', 'getUploadTarget'))
    const platform = platforms?.UploadPlatform?.REACT_NATIVE
    const origin = origins?.UploadOrigin?.FILE_ATTACHMENT
    const target = targets?.UploadTargets?.MESSAGE_ATTACHMENT
    if (typeof cloud?.CloudUpload !== 'function' || platform == null || origin == null) {
        throw new Error('Discord’s attachment uploader is unavailable in this build.')
    }
    const sizeLimit = target == null ? undefined : targets?.getUploadTarget(target)?.getMaxFileSize(channelId)

    return (file: PickedFile, index: number, signal: AbortSignal) => {
        const filename = fileName(file)
        if (file.size && sizeLimit && file.size > sizeLimit) {
            throw new Error(`${filename} exceeds Discord’s file-size limit for this chat.`)
        }
        const item: UploadItem = {
            id: `bulk-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 8)}`,
            uri: file.uri,
            originalUri: file.uri,
            filename,
            mimeType: file.type ?? undefined,
            channelId,
            platform,
            origin,
            target,
            file: file.size != null ? { size: file.size } : undefined,
        }
        return uploadFile(new cloud.CloudUpload(item, channelId, index, false), filename, index, signal)
    }
}

function uploadFile(upload: NativeUpload, filename: string, index: number, signal: AbortSignal) {
    return new Promise<Attachment>((resolve, reject) => {
        if (signal.aborted) {
            reject(new Error('Upload cancelled.'))
            return
        }

        let finished = false
        const finish = (error?: Error) => {
            if (finished) return
            finished = true
            clearTimeout(timer)
            signal.removeEventListener('abort', cancel)
            upload.removeListener('complete', complete)
            upload.removeListener('error', failed)
            if (error) reject(error)
            else if (!upload.uploadedFilename) reject(new Error(`Discord returned no upload for ${filename}.`))
            else {
                const name = upload.filename || filename
                resolve({
                    id: String(index),
                    filename: upload.spoiler && !name.startsWith('SPOILER_') ? `SPOILER_${name}` : name,
                    uploaded_filename: upload.uploadedFilename,
                })
            }
        }
        const abort = (message: string) => {
            try {
                upload.cancel?.()
            } catch {
                // The job still detaches its listeners if Discord already discarded the upload.
            }
            finish(new Error(message))
        }
        const cancel = () => abort('Upload cancelled.')
        const complete = () => finish()
        const failed = () => finish(new Error(`Could not upload ${filename}.`))
        const timer = setTimeout(() => abort(`Uploading ${filename} timed out.`), 15 * 60 * 1000)
        signal.addEventListener('abort', cancel)
        upload.on('complete', complete)
        upload.on('error', failed)
        try {
            void Promise.resolve(upload.upload()).then(() => {
                if (upload.uploadedFilename) complete()
            }, failed)
        } catch {
            failed()
        }
    })
}

export async function request<T>(method: keyof Http, url: string, body?: unknown): Promise<T> {
    const [module] = lookupModule(withProps<{ HTTP: Http; getAPIBaseURL: unknown }>('HTTP', 'getAPIBaseURL'))
    const http = module?.HTTP
    if (typeof http?.[method] !== 'function') throw new Error('Discord’s message client is unavailable in this build.')
    let response: Response
    try {
        response = await http[method]({ url, body, failImmediatelyWhenRateLimited: true })
    } catch (error) {
        const failure = error as { status?: number; body?: { code?: number }; response?: Response } | undefined
        throw new RequestError(
            failure?.status ?? failure?.response?.status,
            failure?.body?.code ?? (failure?.response?.body as { code?: number } | undefined)?.code,
        )
    }
    if (!response || response.ok === false || !Number.isInteger(response.status) || response.status < 200 || response.status >= 300) {
        throw new RequestError(response?.status, (response?.body as { code?: number } | undefined)?.code)
    }
    return response.body as T
}
