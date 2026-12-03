/* MessageLogger mobile adaptation. SPDX-License-Identifier: GPL-3.0-or-later */
import { storage } from "@vendetta/plugin";
import { createHistory, defaults } from "./history";
import type { Log } from "./history";

const listeners = new Set<() => void>();
const SAVED_ACCOUNTS = 5;
type SavedAccount = { id: string; records: Log[] };
let timer: ReturnType<typeof setTimeout> | undefined;
let channelStore: any, userStore: any;
let clearRetained: ((channelId?: string, id?: string) => void) | undefined;
let savedAccounts: SavedAccount[] = [];
let archiveOwner: string | undefined;
type PreviewBridge = (method: "notificationPreviews" | "clearNotificationPreviews", args: string[]) => Promise<unknown>;
let previewBridge: PreviewBridge | undefined;
let previewRevision = 0;
let previewTasks = Promise.resolve();
export const retentionStatus = { seen: 0, kept: 0, labelFailures: 0, last: "Waiting for a deletion", hooks: "" };
export function reportRetention(update: Partial<typeof retentionStatus>) {
  Object.assign(retentionStatus, update);
  notify();
}
export function resetRetentionStatus() {
  reportRetention({ seen: 0, kept: 0, labelFailures: 0, last: "Waiting for a deletion", hooks: "" });
}
function notify() {
  if (!listeners.size || timer !== undefined) return;
  timer = setTimeout(() => {
    timer = undefined;
    for (const listener of listeners) try { listener(); } catch { /* A closed view cannot break Flux. */ }
  }, 32);
}
export const history = createHistory({
  options: () => storage,
  channel: id => channelStore?.getChannel?.(id),
  selfId: () => userStore?.getCurrentUser?.()?.id,
  changed: () => {
    if (archiveOwner && storage.keepHistoryAfterRestart) saveAccount(archiveOwner, history.savedList());
    notify();
  },
});
export function setNotificationPreviewBridge(bridge?: PreviewBridge) {
  previewRevision++;
  previewBridge = bridge;
}
export function hasNotificationPreviewBridge() { return Boolean(previewBridge); }
function queuePreviewTask(task: () => Promise<void>) {
  previewTasks = previewTasks.then(task).catch(() => { /* The Android bridge is optional for live history. */ });
}
export function refreshNotificationPreviews() {
  const bridge = previewBridge;
  const account = archiveOwner;
  if (!bridge || !account) return;
  const revision = ++previewRevision;
  const ids = (value: unknown) => String(value ?? "").slice(0, 10_000).split(/[\s,;]+/).filter(id => /^\d{1,20}$/.test(id));
  const rules = JSON.stringify({
    account, enabled: Boolean(storage.keepHistoryAfterRestart && storage.logDeletes),
    ignoreBots: Boolean(storage.ignoreBots), ignoreSelf: Boolean(storage.ignoreSelf),
    users: ids(storage.ignoreUsers), channels: ids(storage.ignoreChannels), guilds: ids(storage.ignoreGuilds),
  });
  queuePreviewTask(async () => {
    if (previewRevision !== revision) return;
    const raw = await bridge("notificationPreviews", [rules]);
    if (previewRevision !== revision || archiveOwner !== account || typeof raw !== "string") return;
    history.setNotificationPreviews(account, JSON.parse(raw));
    notify();
  });
}
function saveAccount(id: string, records: Log[]) {
  const next = savedAccounts.filter(account => account.id !== id);
  if (records.length) next.unshift({ id, records });
  savedAccounts = next.slice(0, SAVED_ACCOUNTS);
  if (savedAccounts.length) storage.messageLoggerHistory = { version: 1, accounts: savedAccounts };
  else delete storage.messageLoggerHistory;
}
export function initSavedHistory() {
  if (storage.keepHistoryAfterRestart == null) storage.keepHistoryAfterRestart = true;
  savedAccounts = [];
  const archive = storage.messageLoggerHistory;
  if (storage.keepHistoryAfterRestart && archive?.version === 1 && Array.isArray(archive.accounts)) {
    // Own the snapshot independently of the settings proxy and the live log.
    const accounts: SavedAccount[] = JSON.parse(JSON.stringify(archive.accounts.slice(0, SAVED_ACCOUNTS)));
    savedAccounts = accounts.filter(account => typeof account?.id === "string" && Array.isArray(account.records));
  }
}
export function restoreAccountHistory(id?: string) {
  archiveOwner = undefined;
  const saved = id && storage.keepHistoryAfterRestart ? savedAccounts.find(account => account.id === id)?.records : undefined;
  history.restore(saved);
  archiveOwner = id;
  refreshNotificationPreviews();
}
export function forgetAccountHistory(id?: string) {
  if (id && savedAccounts.some(account => account.id === id)) saveAccount(id, []);
  const bridge = previewBridge;
  if (id && bridge) {
    previewRevision++;
    queuePreviewTask(async () => { await bridge("notificationPreviews", [JSON.stringify({ account: id, enabled: false })]); });
  }
}
export function setHistoryPersistence(enabled: boolean) {
  storage.keepHistoryAfterRestart = enabled;
  if (enabled && archiveOwner) saveAccount(archiveOwner, history.savedList());
  if (!enabled) {
    savedAccounts = [];
    delete storage.messageLoggerHistory;
  }
  refreshNotificationPreviews();
}
export function configureHistory(channels: any, users: any, clear?: typeof clearRetained) {
  channelStore = channels; userStore = users; clearRetained = clear;
}
export function initOptions() {
  for (const [k, v] of Object.entries(defaults)) if (storage[k] == null) storage[k] = v;
}
export function subscribeLogs(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); if (!listeners.size && timer !== undefined) { clearTimeout(timer); timer = undefined; } };
}
export function clearHistory(channelId?: string, id?: string) {
  clearRetained?.(channelId, id);
  history.clear(channelId, id);
  const bridge = previewBridge;
  const account = archiveOwner;
  if (bridge && account) {
    previewRevision++;
    queuePreviewTask(async () => { await bridge("clearNotificationPreviews", [account, channelId ?? "", id ?? ""]); });
  }
}
export function resetHistory() {
  archiveOwner = undefined;
  previewRevision++;
  history.restore();
  if (timer !== undefined) clearTimeout(timer);
  timer = undefined;
  // State is cleared immediately; mounted screens refresh outside dispatch.
  notify();
}
