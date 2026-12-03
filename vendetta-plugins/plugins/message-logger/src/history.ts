/* MessageLogger mobile adaptation. SPDX-License-Identifier: GPL-3.0-or-later */
export const defaults = {
  logDeletes: true, logEdits: true, logDeletedAttachments: true,
  keepDeletedInChat: true, ignoreBots: true, ignoreSelf: false,
  ignoreUsers: "", ignoreChannels: "", ignoreGuilds: "", nopk: false,
};
export const limits = { messages: 200, perChannel: 50, edits: 10, content: 4000, attachments: 10, characters: 2_000_000 };
export type Attachment = { id: string; filename: string; url: string };
export type Version = { content: string; attachments: Attachment[]; time: string | null };
export type Log = {
  id: string; channelId: string; guildId: string; channelName: string;
  authorId: string; authorName: string; bot: boolean; parentId: string;
  current: Version; edits: Version[]; deletedAt: string | null; changedAt: number;
  earlierEditsMissing: boolean; droppedEdits: number;
  fromNotification?: true;
};
const text = (v: unknown, max = 200) => typeof v === "string" ? v.slice(0, max) : "";
const date = (v: any): string | null => {
  try { const d = new Date(v?.toDate?.() ?? v); return v != null && Number.isFinite(d.getTime()) ? d.toISOString() : null; }
  catch { return null; }
};
const ids = (v: unknown) => new Set(text(v, 10000).split(/[\s,;]+/).filter(Boolean));
const key = (channelId: string, id: string) => channelId + ":" + id;
function attachments(value: any): Attachment[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limits.attachments).filter(a => a && typeof a === "object").map(a => ({
    id: text(a.id), filename: text(a.filename ?? a.name, 512) || "Attachment",
    url: text(a.url ?? a.proxy_url ?? a.proxyURL, 2048),
  }));
}
const attachmentKey = (items: Attachment[]) => JSON.stringify(items.map(a => [a.id, a.filename]));

function savedVersion(value: any): Version | undefined {
  if (typeof value?.content !== "string") return;
  return { content: text(value.content, limits.content), attachments: attachments(value.attachments), time: date(value.time) };
}

function savedLog(value: any): Log | undefined {
  if (typeof value?.id !== "string" || typeof value.channelId !== "string"
    || !value.id || !value.channelId || value.id.length > 32 || value.channelId.length > 32
    || typeof value.changedAt !== "number" || !date(value.changedAt)) return;
  const current = savedVersion(value.current);
  if (!current) return;
  const edits = Array.isArray(value.edits) ? value.edits.slice(-limits.edits).map(savedVersion).filter(Boolean) as Version[] : [];
  const deletedAt = date(value.deletedAt);
  if (!deletedAt && !edits.length) return;
  return {
    id: value.id, channelId: value.channelId, guildId: text(value.guildId), channelName: text(value.channelName),
    authorId: text(value.authorId), authorName: text(value.authorName) || "Unknown user",
    bot: value.bot === true, parentId: text(value.parentId), current, edits, deletedAt, changedAt: value.changedAt,
    earlierEditsMissing: value.earlierEditsMissing === true,
    droppedEdits: Number.isSafeInteger(value.droppedEdits) && value.droppedEdits > 0 ? value.droppedEdits : 0,
    ...(value.fromNotification === true ? { fromNotification: true } : {}),
  };
}

export function createHistory(deps: {
  options: () => any; channel?: (id: string) => any; selfId?: () => string | undefined;
  changed?: () => void; now?: () => number;
}) {
  const records = new Map<string, Log>();
  const previews = new Map<string, Log>();
  const costs = new Map<string, number>();
  const received = new Map<string, { log: Log; cost: number }>();
  let characters = 0;
  let receivedCharacters = 0;
  const now = deps.now ?? Date.now;
  const options = () => ({ ...defaults, ...deps.options() });
  const changed = () => deps.changed?.();
  function metadata(message: any) {
    let channel: any;
    try { channel = deps.channel?.(message.channel_id); } catch { /* Optional store. */ }
    return {
      guildId: text(message.guild_id ?? channel?.guild_id),
      channelName: text(channel?.name ?? message.channel_name) || "DM / channel " + text(message.channel_id),
      parentId: text(channel?.parent_id),
    };
  }
  function ignoreReason(message: any, edit = false): string | null {
    const o = options();
    if (!message || typeof message.id !== "string" || typeof message.channel_id !== "string") return "Unsupported message data";
    if (message.author?.id === "1" || message.state === "SEND_FAILED" || (Number(message.flags) & 64)) return "System, failed or ephemeral message";
    if (message.content != null && typeof message.content !== "string") return "Unsupported message content";
    if (edit ? !o.logEdits : !o.logDeletes) return "Logging is disabled";
    if (o.ignoreBots && message.author?.bot) return "Bot ignored — switch off Ignore bots to include it";
    let self: string | undefined;
    try { self = deps.selfId?.(); } catch { /* Optional store. */ }
    if (o.ignoreSelf && self && message.author?.id === self) return "Your own message is ignored";
    const channel = metadata(message);
    if (ids(o.ignoreUsers).has(message.author?.id)) return "User is in the ignore list";
    if (ids(o.ignoreChannels).has(message.channel_id) || ids(o.ignoreChannels).has(channel.parentId)) return "Channel or category is in the ignore list";
    if (ids(o.ignoreGuilds).has(channel.guildId)) return "Server is in the ignore list";
    return null;
  }
  const ignore = (message: any, edit = false) => ignoreReason(message, edit) !== null;
  function snapshot(message: any): Version {
    return {
      content: text(message.content, limits.content),
      attachments: options().logDeletedAttachments ? attachments(message.attachments) : [],
      time: date(message.edited_timestamp ?? message.editedTimestamp ?? message.timestamp),
    };
  }
  function make(message: any): Log {
    return {
      id: message.id, channelId: message.channel_id, ...metadata(message),
      authorId: text(message.author?.id), authorName: text(message.author?.globalName ?? message.author?.global_name ?? message.author?.username) || "Unknown user",
      bot: Boolean(message.author?.bot), current: snapshot(message), edits: [], deletedAt: null,
      changedAt: now(), earlierEditsMissing: Boolean(message.edited_timestamp ?? message.editedTimestamp), droppedEdits: 0,
      ...(message.fromNotification === true ? { fromNotification: true } : {}),
    };
  }
  function removeKey(k: string) {
    characters -= costs.get(k) ?? 0;
    costs.delete(k); records.delete(k);
  }
  function save(log: Log, notify = true) {
    const k = key(log.channelId, log.id);
    removeKey(k);
    records.set(k, log);
    const size = JSON.stringify(log).length;
    characters += size; costs.set(k, size);
    const channel = [...records].filter(([, r]) => r.channelId === log.channelId);
    while (channel.length > limits.perChannel) removeKey(channel.shift()![0]);
    while (records.size > limits.messages || characters > limits.characters) removeKey(records.keys().next().value!);
    if (notify) changed();
    return log;
  }
  function forgetReceived(k: string) {
    receivedCharacters -= received.get(k)?.cost ?? 0;
    received.delete(k);
  }
  function saveReceived(log: Log) {
    const k = key(log.channelId, log.id);
    const cost = JSON.stringify(log).length;
    forgetReceived(k);
    received.set(k, { log, cost });
    receivedCharacters += cost;
    while (received.size > limits.messages || receivedCharacters > limits.characters) forgetReceived(received.keys().next().value!);
  }
  function rememberReceived(message: any) {
    if (typeof message?.author?.id !== "string" || (ignore(message) && ignore(message, true))) return;
    saveReceived(make(message));
  }
  function previousMessage(channelId: string, id: string) {
    const k = key(channelId, id);
    const saved = records.get(k);
    const recent = received.get(k)?.log;
    if (saved?.deletedAt) return;
    const log = recent && (!saved || recent.changedAt > saved.changedAt) ? recent : saved ?? previews.get(k);
    if (!log) return;
    return {
      id, channel_id: channelId, guild_id: log.guildId,
      author: { id: log.authorId, globalName: log.authorName, bot: log.bot },
      content: log.current.content, attachments: log.current.attachments, timestamp: log.current.time,
      channel_name: log.channelName, fromNotification: log.fromNotification,
    };
  }
  function recordEdit(old: any, patch: any) {
    if (!old || !patch || old.id !== patch.id || old.channel_id !== patch.channel_id) return;
    const k = key(old.channel_id, old.id), existing = records.get(k);
    if (Number(patch.flags) & 64) { forgetReceived(k); return; }
    const recent = received.get(k)?.log;
    const logEdit = !ignore(old, true);
    if (!recent && !logEdit) return;
    const before = snapshot(old);
    // The in-chat label is synthetic and must never enter edit history.
    if (existing?.deletedAt && before.content === "[deleted] " + existing.current.content) before.content = existing.current.content;
    const after: Version = {
      content: typeof patch.content === "string" ? text(patch.content, limits.content) : before.content,
      attachments: Array.isArray(patch.attachments) && options().logDeletedAttachments ? attachments(patch.attachments) : before.attachments,
      time: date(patch.edited_timestamp ?? patch.editedTimestamp) ?? new Date(now()).toISOString(),
    };
    if (before.content === after.content && attachmentKey(before.attachments) === attachmentKey(after.attachments)) return;
    if (recent) {
      if (!logEdit && ignore(old)) forgetReceived(k);
      else saveReceived({ ...recent, current: after, changedAt: now() });
    }
    if (!logEdit) return;
    const log = existing ?? make(old);
    const edits = [...log.edits, before];
    const droppedEdits = log.droppedEdits + Math.max(0, edits.length - limits.edits);
    return save({ ...log, edits: edits.slice(-limits.edits), droppedEdits, current: after, changedAt: now() });
  }
  function recordDelete(message: any) {
    if (ignore(message)) return;
    const k = key(message.channel_id, message.id), log = records.get(k) ?? make(message);
    if (log.deletedAt) return log;
    return save({ ...log, current: snapshot(message), deletedAt: new Date(now()).toISOString(), changedAt: now() });
  }
  function restore(saved?: unknown) {
    records.clear(); costs.clear(); received.clear(); previews.clear();
    characters = receivedCharacters = 0;
    if (Array.isArray(saved)) {
      for (const value of saved.slice(0, limits.messages).reverse()) {
        const log = savedLog(value);
        if (log) save(log, false);
      }
    }
    changed();
  }
  function setNotificationPreviews(account: string, entries: unknown) {
    previews.clear();
    if (!Array.isArray(entries)) return;
    for (const row of entries.slice(0, 80)) {
      if (row?.account !== account || typeof row.content !== "string" || !row.content
        || typeof row.receivedAt !== "number" || !date(row.receivedAt)) continue;
      const message = {
        id: row.id, channel_id: row.channelId, guild_id: row.guildId, channel_name: row.channelName,
        author: { id: row.authorId, globalName: row.authorName, bot: row.bot === true },
        content: row.content, timestamp: row.receivedAt, fromNotification: true,
      };
      if (ignore(message)) continue;
      const log = make(message);
      previews.set(key(log.channelId, log.id), { ...log, changedAt: row.receivedAt });
    }
  }
  function clear(channelId?: string, id?: string) {
    for (const [k, log] of previews) if ((!channelId || log.channelId === channelId) && (!id || log.id === id)) previews.delete(k);
    for (const [k, { log }] of received) if ((!channelId || log.channelId === channelId) && (!id || log.id === id)) forgetReceived(k);
    for (const [k, record] of records) if ((!channelId || record.channelId === channelId) && (!id || record.id === id)) removeKey(k);
    changed();
  }
  return {
    ignore, ignoreReason, recordEdit, recordDelete, clear, restore, rememberReceived, previousMessage, setNotificationPreviews,
    forgetMessage: (channelId: string, id: string) => forgetReceived(key(channelId, id)),
    get: (channelId: string, id: string) => records.get(key(channelId, id)) ?? previews.get(key(channelId, id)),
    savedList: () => [...records.values()].reverse(),
    list: () => [...[...records.values()].reverse(), ...[...previews].filter(([k]) => !records.has(k)).map(([, log]) => log)]
      .sort((left, right) => right.changedAt - left.changedAt),
    size: () => records.size,
  };
}
