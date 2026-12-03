(() => {
  var MessageLoggerPort = (() => {
    var __create = Object.create;
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames = Object.getOwnPropertyNames;
    var __getProtoOf = Object.getPrototypeOf,
      __hasOwnProp = Object.prototype.hasOwnProperty;
    var __commonJS = (cb, mod) => function () {
      try {
        return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = {
          exports: {}
        }).exports, mod), mod.exports;
      } catch (e) {
        throw mod = 0, e;
      }
    };
    var __export = (target, all) => {
        for (var name in all) __defProp(target, name, {
          get: all[name],
          enumerable: !0
        });
      },
      __copyProps = (to, from, except, desc) => {
        if (from && typeof from == "object" || typeof from == "function") {
          var _loop = function (key3) {
            !__hasOwnProp.call(to, key3) && key3 !== except && __defProp(to, key3, {
              get: () => from[key3],
              enumerable: !(desc = __getOwnPropDesc(from, key3)) || desc.enumerable
            });
          };
          for (var key3 of __getOwnPropNames(from)) {
            _loop(key3);
          }
        }
        return to;
      };
    var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
      // If the importer is in node compatibility mode or this is not an ESM
      // file that has been converted to a CommonJS file using a Babel-
      // compatible transform (i.e. "__esModule" has not been set), then set
      // "default" to the CommonJS "module.exports" for node compatibility.
      isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
        value: mod,
        enumerable: !0
      }) : target, mod)),
      __toCommonJS = mod => __copyProps(__defProp({}, "__esModule", {
        value: !0
      }), mod);

    // adapter:@vendetta/metro
    var require_metro = __commonJS({
      "adapter:@vendetta/metro"(exports, module) {
        module.exports = vendetta.metro;
      }
    });

    // adapter:@vendetta/metro/common
    var require_common = __commonJS({
      "adapter:@vendetta/metro/common"(exports, module) {
        module.exports = vendetta.metro.common;
      }
    });

    // adapter:@vendetta/plugin
    var require_plugin = __commonJS({
      "adapter:@vendetta/plugin"(exports, module) {
        module.exports = vendetta.plugin;
      }
    });

    // adapter:@vendetta/patcher
    var require_patcher = __commonJS({
      "adapter:@vendetta/patcher"(exports, module) {
        module.exports = vendetta.patcher;
      }
    });

    // adapter:@vendetta/ui/assets
    var require_assets = __commonJS({
      "adapter:@vendetta/ui/assets"(exports, module) {
        module.exports = vendetta.ui.assets;
      }
    });

    // adapter:@vendetta/commands
    var require_commands = __commonJS({
      "adapter:@vendetta/commands"(exports, module) {
        module.exports = vendetta.commands;
      }
    });

    // adapter:@vendetta/storage
    var require_storage = __commonJS({
      "adapter:@vendetta/storage"(exports, module) {
        module.exports = vendetta.storage;
      }
    });

    // valenced/plugins/message-logger/mobile.ts
    var mobile_exports = {};
    __export(mobile_exports, {
      onLoad: () => onLoad2,
      onUnload: () => onUnload2,
      settings: () => settings
    });
    var import_metro3 = __toESM(require_metro()),
      import_common3 = __toESM(require_common()),
      import_plugin4 = __toESM(require_plugin()),
      import_patcher2 = __toESM(require_patcher()),
      import_assets2 = __toESM(require_assets());

    // vendetta-plugins/plugins/message-logger/src/index.ts
    var import_metro2 = __toESM(require_metro()),
      import_common2 = __toESM(require_common()),
      import_patcher = __toESM(require_patcher()),
      import_assets = __toESM(require_assets()),
      import_plugin3 = __toESM(require_plugin()),
      commands = __toESM(require_commands());

    // vendetta-plugins/plugins/message-logger/src/state.ts
    var import_plugin = __toESM(require_plugin());

    // vendetta-plugins/plugins/message-logger/src/history.ts
    var defaults = {
        logDeletes: !0,
        logEdits: !0,
        logDeletedAttachments: !0,
        keepDeletedInChat: !0,
        ignoreBots: !0,
        ignoreSelf: !1,
        ignoreUsers: "",
        ignoreChannels: "",
        ignoreGuilds: "",
        nopk: !1
      },
      limits = {
        messages: 200,
        perChannel: 50,
        edits: 10,
        content: 4e3,
        attachments: 10,
        characters: 2e6
      },
      text = (v, max = 200) => typeof v == "string" ? v.slice(0, max) : "",
      date = v => {
        var _a, _b;
        try {
          var d = new Date((_b = (_a = v == null ? void 0 : v.toDate) == null ? void 0 : _a.call(v)) != null ? _b : v);
          return v != null && Number.isFinite(d.getTime()) ? d.toISOString() : null;
        } catch (e) {
          return null;
        }
      },
      ids = v => new Set(text(v, 1e4).split(/[\s,;]+/).filter(Boolean)),
      key = (channelId, id) => channelId + ":" + id;
    function attachments(value) {
      return Array.isArray(value) ? value.slice(0, limits.attachments).filter(a => a && typeof a == "object").map(a => {
        var _a, _b, _c;
        return {
          id: text(a.id),
          filename: text((_a = a.filename) != null ? _a : a.name, 512) || "Attachment",
          url: text((_c = (_b = a.url) != null ? _b : a.proxy_url) != null ? _c : a.proxyURL, 2048)
        };
      }) : [];
    }
    var attachmentKey = items => JSON.stringify(items.map(a => [a.id, a.filename]));
    function savedVersion(value) {
      if (typeof (value == null ? void 0 : value.content) == "string") return {
        content: text(value.content, limits.content),
        attachments: attachments(value.attachments),
        time: date(value.time)
      };
    }
    function savedLog(value) {
      if (typeof (value == null ? void 0 : value.id) != "string" || typeof value.channelId != "string" || !value.id || !value.channelId || value.id.length > 32 || value.channelId.length > 32 || typeof value.changedAt != "number" || !date(value.changedAt)) return;
      var current2 = savedVersion(value.current);
      if (!current2) return;
      var edits = Array.isArray(value.edits) ? value.edits.slice(-limits.edits).map(savedVersion).filter(Boolean) : [],
        deletedAt = date(value.deletedAt);
      if (!(!deletedAt && !edits.length)) return {
        id: value.id,
        channelId: value.channelId,
        guildId: text(value.guildId),
        channelName: text(value.channelName),
        authorId: text(value.authorId),
        authorName: text(value.authorName) || "Unknown user",
        bot: value.bot === !0,
        parentId: text(value.parentId),
        current: current2,
        edits,
        deletedAt,
        changedAt: value.changedAt,
        earlierEditsMissing: value.earlierEditsMissing === !0,
        droppedEdits: Number.isSafeInteger(value.droppedEdits) && value.droppedEdits > 0 ? value.droppedEdits : 0,
        ...(value.fromNotification === !0 ? {
          fromNotification: !0
        } : {})
      };
    }
    function createHistory(deps) {
      var _a;
      var records = /* @__PURE__ */new Map(),
        previews = /* @__PURE__ */new Map(),
        costs = /* @__PURE__ */new Map(),
        received = /* @__PURE__ */new Map(),
        characters = 0,
        receivedCharacters = 0,
        now = (_a = deps.now) != null ? _a : Date.now,
        options = () => ({
          ...defaults,
          ...deps.options()
        }),
        changed = () => {
          var _a2;
          return (_a2 = deps.changed) == null ? void 0 : _a2.call(deps);
        };
      function metadata(message) {
        var _a2, _b, _c;
        var channel;
        try {
          channel = (_a2 = deps.channel) == null ? void 0 : _a2.call(deps, message.channel_id);
        } catch (e) {}
        return {
          guildId: text((_b = message.guild_id) != null ? _b : channel == null ? void 0 : channel.guild_id),
          channelName: text((_c = channel == null ? void 0 : channel.name) != null ? _c : message.channel_name) || "DM / channel " + text(message.channel_id),
          parentId: text(channel == null ? void 0 : channel.parent_id)
        };
      }
      function ignoreReason(message, edit = !1) {
        var _a2, _b, _c, _d, _e;
        var o = options();
        if (!message || typeof message.id != "string" || typeof message.channel_id != "string") return "Unsupported message data";
        if (((_a2 = message.author) == null ? void 0 : _a2.id) === "1" || message.state === "SEND_FAILED" || Number(message.flags) & 64) return "System, failed or ephemeral message";
        if (message.content != null && typeof message.content != "string") return "Unsupported message content";
        if (edit ? !o.logEdits : !o.logDeletes) return "Logging is disabled";
        if (o.ignoreBots && (_b = message.author) != null && _b.bot) return "Bot ignored \u2014 switch off Ignore bots to include it";
        var self;
        try {
          self = (_c = deps.selfId) == null ? void 0 : _c.call(deps);
        } catch (e) {}
        if (o.ignoreSelf && self && ((_d = message.author) == null ? void 0 : _d.id) === self) return "Your own message is ignored";
        var channel = metadata(message);
        return ids(o.ignoreUsers).has((_e = message.author) == null ? void 0 : _e.id) ? "User is in the ignore list" : ids(o.ignoreChannels).has(message.channel_id) || ids(o.ignoreChannels).has(channel.parentId) ? "Channel or category is in the ignore list" : ids(o.ignoreGuilds).has(channel.guildId) ? "Server is in the ignore list" : null;
      }
      var ignore = (message, edit = !1) => ignoreReason(message, edit) !== null;
      function snapshot(message) {
        var _a2, _b;
        return {
          content: text(message.content, limits.content),
          attachments: options().logDeletedAttachments ? attachments(message.attachments) : [],
          time: date((_b = (_a2 = message.edited_timestamp) != null ? _a2 : message.editedTimestamp) != null ? _b : message.timestamp)
        };
      }
      function make(message) {
        var _a2, _b, _c, _d, _e, _f, _g, _h;
        return {
          id: message.id,
          channelId: message.channel_id,
          ...metadata(message),
          authorId: text((_a2 = message.author) == null ? void 0 : _a2.id),
          authorName: text((_f = (_d = (_b = message.author) == null ? void 0 : _b.globalName) != null ? _d : (_c = message.author) == null ? void 0 : _c.global_name) != null ? _f : (_e = message.author) == null ? void 0 : _e.username) || "Unknown user",
          bot: !!((_g = message.author) != null && _g.bot),
          current: snapshot(message),
          edits: [],
          deletedAt: null,
          changedAt: now(),
          earlierEditsMissing: !!((_h = message.edited_timestamp) != null ? _h : message.editedTimestamp),
          droppedEdits: 0,
          ...(message.fromNotification === !0 ? {
            fromNotification: !0
          } : {})
        };
      }
      function removeKey(k) {
        var _a2;
        characters -= (_a2 = costs.get(k)) != null ? _a2 : 0, costs.delete(k), records.delete(k);
      }
      function save(log, notify2 = !0) {
        var k = key(log.channelId, log.id);
        removeKey(k), records.set(k, log);
        var size = JSON.stringify(log).length;
        characters += size, costs.set(k, size);
        var channel = [...records].filter(([, r]) => r.channelId === log.channelId);
        for (; channel.length > limits.perChannel;) removeKey(channel.shift()[0]);
        for (; records.size > limits.messages || characters > limits.characters;) removeKey(records.keys().next().value);
        return notify2 && changed(), log;
      }
      function forgetReceived(k) {
        var _a2, _b;
        receivedCharacters -= (_b = (_a2 = received.get(k)) == null ? void 0 : _a2.cost) != null ? _b : 0, received.delete(k);
      }
      function saveReceived(log) {
        var k = key(log.channelId, log.id),
          cost = JSON.stringify(log).length;
        for (forgetReceived(k), received.set(k, {
          log,
          cost
        }), receivedCharacters += cost; received.size > limits.messages || receivedCharacters > limits.characters;) forgetReceived(received.keys().next().value);
      }
      function rememberReceived(message) {
        var _a2;
        typeof ((_a2 = message == null ? void 0 : message.author) == null ? void 0 : _a2.id) != "string" || ignore(message) && ignore(message, !0) || saveReceived(make(message));
      }
      function previousMessage(channelId, id) {
        var _a2;
        var k = key(channelId, id),
          saved = records.get(k),
          recent = (_a2 = received.get(k)) == null ? void 0 : _a2.log;
        if (saved != null && saved.deletedAt) return;
        var log = recent && (!saved || recent.changedAt > saved.changedAt) ? recent : saved != null ? saved : previews.get(k);
        if (log) return {
          id,
          channel_id: channelId,
          guild_id: log.guildId,
          author: {
            id: log.authorId,
            globalName: log.authorName,
            bot: log.bot
          },
          content: log.current.content,
          attachments: log.current.attachments,
          timestamp: log.current.time,
          channel_name: log.channelName,
          fromNotification: log.fromNotification
        };
      }
      function recordEdit(old, patch) {
        var _a2, _b, _c;
        if (!old || !patch || old.id !== patch.id || old.channel_id !== patch.channel_id) return;
        var k = key(old.channel_id, old.id),
          existing = records.get(k);
        if (Number(patch.flags) & 64) {
          forgetReceived(k);
          return;
        }
        var recent = (_a2 = received.get(k)) == null ? void 0 : _a2.log,
          logEdit = !ignore(old, !0);
        if (!recent && !logEdit) return;
        var before3 = snapshot(old);
        existing != null && existing.deletedAt && before3.content === "[deleted] " + existing.current.content && (before3.content = existing.current.content);
        var after2 = {
          content: typeof patch.content == "string" ? text(patch.content, limits.content) : before3.content,
          attachments: Array.isArray(patch.attachments) && options().logDeletedAttachments ? attachments(patch.attachments) : before3.attachments,
          time: (_c = date((_b = patch.edited_timestamp) != null ? _b : patch.editedTimestamp)) != null ? _c : new Date(now()).toISOString()
        };
        if (before3.content === after2.content && attachmentKey(before3.attachments) === attachmentKey(after2.attachments) || (recent && (!logEdit && ignore(old) ? forgetReceived(k) : saveReceived({
          ...recent,
          current: after2,
          changedAt: now()
        })), !logEdit)) return;
        var log = existing != null ? existing : make(old),
          edits = [...log.edits, before3],
          droppedEdits = log.droppedEdits + Math.max(0, edits.length - limits.edits);
        return save({
          ...log,
          edits: edits.slice(-limits.edits),
          droppedEdits,
          current: after2,
          changedAt: now()
        });
      }
      function recordDelete(message) {
        var _a2;
        if (ignore(message)) return;
        var k = key(message.channel_id, message.id),
          log = (_a2 = records.get(k)) != null ? _a2 : make(message);
        return log.deletedAt ? log : save({
          ...log,
          current: snapshot(message),
          deletedAt: new Date(now()).toISOString(),
          changedAt: now()
        });
      }
      function restore(saved) {
        if (records.clear(), costs.clear(), received.clear(), previews.clear(), characters = receivedCharacters = 0, Array.isArray(saved)) for (var value of saved.slice(0, limits.messages).reverse()) {
          var log = savedLog(value);
          log && save(log, !1);
        }
        changed();
      }
      function setNotificationPreviews(account, entries) {
        if (previews.clear(), !!Array.isArray(entries)) for (var row of entries.slice(0, 80)) {
          if ((row == null ? void 0 : row.account) !== account || typeof row.content != "string" || !row.content || typeof row.receivedAt != "number" || !date(row.receivedAt)) continue;
          var message = {
            id: row.id,
            channel_id: row.channelId,
            guild_id: row.guildId,
            channel_name: row.channelName,
            author: {
              id: row.authorId,
              globalName: row.authorName,
              bot: row.bot === !0
            },
            content: row.content,
            timestamp: row.receivedAt,
            fromNotification: !0
          };
          if (ignore(message)) continue;
          var log = make(message);
          previews.set(key(log.channelId, log.id), {
            ...log,
            changedAt: row.receivedAt
          });
        }
      }
      function clear(channelId, id) {
        for (var [k, log] of previews) (!channelId || log.channelId === channelId) && (!id || log.id === id) && previews.delete(k);
        for (var [_k2, {
          log: _log
        }] of received) (!channelId || _log.channelId === channelId) && (!id || _log.id === id) && forgetReceived(_k2);
        for (var [_k3, record] of records) (!channelId || record.channelId === channelId) && (!id || record.id === id) && removeKey(_k3);
        changed();
      }
      return {
        ignore,
        ignoreReason,
        recordEdit,
        recordDelete,
        clear,
        restore,
        rememberReceived,
        previousMessage,
        setNotificationPreviews,
        forgetMessage: (channelId, id) => forgetReceived(key(channelId, id)),
        get: (channelId, id) => {
          var _a2;
          return (_a2 = records.get(key(channelId, id))) != null ? _a2 : previews.get(key(channelId, id));
        },
        savedList: () => [...records.values()].reverse(),
        list: () => [...[...records.values()].reverse(), ...[...previews].filter(([k]) => !records.has(k)).map(([, log]) => log)].sort((left, right) => right.changedAt - left.changedAt),
        size: () => records.size
      };
    }

    // vendetta-plugins/plugins/message-logger/src/state.ts
    var listeners = /* @__PURE__ */new Set(),
      SAVED_ACCOUNTS = 5,
      timer,
      channelStore,
      userStore,
      clearRetained,
      savedAccounts = [],
      archiveOwner,
      previewBridge,
      previewRevision = 0,
      previewTasks = Promise.resolve(),
      retentionStatus = {
        seen: 0,
        kept: 0,
        labelFailures: 0,
        last: "Waiting for a deletion",
        hooks: ""
      };
    function reportRetention(update) {
      Object.assign(retentionStatus, update), notify();
    }
    function resetRetentionStatus() {
      reportRetention({
        seen: 0,
        kept: 0,
        labelFailures: 0,
        last: "Waiting for a deletion",
        hooks: ""
      });
    }
    function notify() {
      !listeners.size || timer !== void 0 || (timer = setTimeout(() => {
        timer = void 0;
        for (var listener of listeners) try {
          listener();
        } catch (e) {}
      }, 32));
    }
    var history = createHistory({
      options: () => import_plugin.storage,
      channel: id => {
        var _a;
        return (_a = channelStore == null ? void 0 : channelStore.getChannel) == null ? void 0 : _a.call(channelStore, id);
      },
      selfId: () => {
        var _a, _b;
        return (_b = (_a = userStore == null ? void 0 : userStore.getCurrentUser) == null ? void 0 : _a.call(userStore)) == null ? void 0 : _b.id;
      },
      changed: () => {
        archiveOwner && import_plugin.storage.keepHistoryAfterRestart && saveAccount(archiveOwner, history.savedList()), notify();
      }
    });
    function setNotificationPreviewBridge(bridge) {
      previewRevision++, previewBridge = bridge;
    }
    function hasNotificationPreviewBridge() {
      return !!previewBridge;
    }
    function queuePreviewTask(task) {
      previewTasks = previewTasks.then(task).catch(() => {});
    }
    function refreshNotificationPreviews() {
      var bridge = previewBridge,
        account = archiveOwner;
      if (!bridge || !account) return;
      var revision = ++previewRevision,
        ids2 = value => String(value != null ? value : "").slice(0, 1e4).split(/[\s,;]+/).filter(id => /^\d{1,20}$/.test(id)),
        rules = JSON.stringify({
          account,
          enabled: !!(import_plugin.storage.keepHistoryAfterRestart && import_plugin.storage.logDeletes),
          ignoreBots: !!import_plugin.storage.ignoreBots,
          ignoreSelf: !!import_plugin.storage.ignoreSelf,
          users: ids2(import_plugin.storage.ignoreUsers),
          channels: ids2(import_plugin.storage.ignoreChannels),
          guilds: ids2(import_plugin.storage.ignoreGuilds)
        });
      queuePreviewTask(async () => {
        if (previewRevision !== revision) return;
        var raw = await bridge("notificationPreviews", [rules]);
        previewRevision !== revision || archiveOwner !== account || typeof raw != "string" || (history.setNotificationPreviews(account, JSON.parse(raw)), notify());
      });
    }
    function saveAccount(id, records) {
      var next = savedAccounts.filter(account => account.id !== id);
      records.length && next.unshift({
        id,
        records
      }), savedAccounts = next.slice(0, SAVED_ACCOUNTS), savedAccounts.length ? import_plugin.storage.messageLoggerHistory = {
        version: 1,
        accounts: savedAccounts
      } : delete import_plugin.storage.messageLoggerHistory;
    }
    function initSavedHistory() {
      import_plugin.storage.keepHistoryAfterRestart == null && (import_plugin.storage.keepHistoryAfterRestart = !0), savedAccounts = [];
      var archive = import_plugin.storage.messageLoggerHistory;
      import_plugin.storage.keepHistoryAfterRestart && (archive == null ? void 0 : archive.version) === 1 && Array.isArray(archive.accounts) && (savedAccounts = JSON.parse(JSON.stringify(archive.accounts.slice(0, SAVED_ACCOUNTS))).filter(account => typeof (account == null ? void 0 : account.id) == "string" && Array.isArray(account.records)));
    }
    function restoreAccountHistory(id) {
      var _a;
      archiveOwner = void 0;
      var saved = id && import_plugin.storage.keepHistoryAfterRestart ? (_a = savedAccounts.find(account => account.id === id)) == null ? void 0 : _a.records : void 0;
      history.restore(saved), archiveOwner = id, refreshNotificationPreviews();
    }
    function forgetAccountHistory(id) {
      id && savedAccounts.some(account => account.id === id) && saveAccount(id, []);
      var bridge = previewBridge;
      id && bridge && (previewRevision++, queuePreviewTask(async () => {
        await bridge("notificationPreviews", [JSON.stringify({
          account: id,
          enabled: !1
        })]);
      }));
    }
    function setHistoryPersistence(enabled) {
      import_plugin.storage.keepHistoryAfterRestart = enabled, enabled && archiveOwner && saveAccount(archiveOwner, history.savedList()), enabled || (savedAccounts = [], delete import_plugin.storage.messageLoggerHistory), refreshNotificationPreviews();
    }
    function configureHistory(channels, users, clear) {
      channelStore = channels, userStore = users, clearRetained = clear;
    }
    function initOptions() {
      for (var [k, v] of Object.entries(defaults)) import_plugin.storage[k] == null && (import_plugin.storage[k] = v);
    }
    function subscribeLogs(listener) {
      return listeners.add(listener), () => {
        listeners.delete(listener), !listeners.size && timer !== void 0 && (clearTimeout(timer), timer = void 0);
      };
    }
    function clearHistory(channelId, id) {
      clearRetained == null || clearRetained(channelId, id), history.clear(channelId, id);
      var bridge = previewBridge,
        account = archiveOwner;
      bridge && account && (previewRevision++, queuePreviewTask(async () => {
        await bridge("clearNotificationPreviews", [account, channelId != null ? channelId : "", id != null ? id : ""]);
      }));
    }
    function resetHistory() {
      archiveOwner = void 0, previewRevision++, history.restore(), timer !== void 0 && clearTimeout(timer), timer = void 0, notify();
    }

    // vendetta-plugins/plugins/message-logger/src/settings.tsx
    var import_common = __toESM(require_common()),
      import_metro = __toESM(require_metro()),
      import_plugin2 = __toESM(require_plugin()),
      import_storage = __toESM(require_storage());
    function usePalette() {
      var _a, _b;
      var dark = ((_b = (_a = import_common.ReactNative).useColorScheme) == null ? void 0 : _b.call(_a)) !== "light";
      return {
        bg: dark ? "#17191c" : "#ffffff",
        card: dark ? "#272a30" : "#f0f1f5",
        fg: dark ? "#f2f3f5" : "#202225",
        muted: dark ? "#b5bac1" : "#535865",
        red: dark ? "#ffa0a0" : "#a3162c",
        accent: dark ? "#c5c9ff" : "#343cab"
      };
    }
    var time = value => value ? new Date(value).toLocaleString() : "Time unavailable";
    function Button({
      label: label2,
      onPress,
      color,
      background
    }) {
      return /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Pressable, {
        accessibilityRole: "button",
        accessibilityLabel: label2,
        onPress,
        style: {
          padding: 12,
          borderRadius: 8,
          marginVertical: 4,
          backgroundColor: background
        }
      }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color,
          fontSize: 15,
          fontWeight: "600"
        }
      }, label2));
    }
    function confirmClear(label2, action) {
      import_common.ReactNative.Alert.alert("Clear message history?", label2, [{
        text: "Cancel",
        style: "cancel"
      }, {
        text: "Clear",
        style: "destructive",
        onPress: action
      }]);
    }
    function openAttachment(url) {
      if (/^https?:\/\//i.test(url)) try {
        Promise.resolve(import_common.ReactNative.Linking.openURL(url)).catch(() => import_common.ReactNative.Alert.alert("Message Logger", "This attachment link could not be opened. It may have expired."));
      } catch (e) {
        import_common.ReactNative.Alert.alert("Message Logger", "This attachment link could not be opened.");
      }
    }
    function VersionCard({
      version: version2,
      next,
      title,
      palette
    }) {
      return /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.View, {
        style: {
          padding: 14,
          marginBottom: 12,
          borderRadius: 10,
          backgroundColor: palette.card
        }
      }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.accent,
          fontWeight: "700",
          marginBottom: 5
        }
      }, title), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          fontSize: 12,
          marginBottom: 10
        }
      }, time(version2.time)), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        selectable: !0,
        style: {
          color: palette.fg,
          fontSize: 16
        }
      }, version2.content || "[No text]"), version2.attachments.map((attachment, index) => {
        var removed = next && !next.attachments.some(candidate => attachment.id ? candidate.id === attachment.id : candidate.filename === attachment.filename && candidate.url === attachment.url);
        return /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.View, {
          key: attachment.id + ":" + index,
          style: {
            marginTop: 8
          }
        }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          selectable: !0,
          style: {
            color: removed ? palette.red : palette.muted
          }
        }, removed ? "Removed attachment: " : "Attachment: ", attachment.filename), /^https?:\/\//i.test(attachment.url) && /* @__PURE__ */import_common.React.createElement(Button, {
          label: "Open " + attachment.filename,
          color: palette.accent,
          onPress: () => openAttachment(attachment.url)
        }));
      }));
    }
    function HistoryView({
      initialChannel,
      initialMessage,
      onBack
    }) {
      var palette = usePalette(),
        [query, setQuery] = import_common.React.useState(""),
        [channelOnly, setChannelOnly] = import_common.React.useState(!!initialChannel),
        [filter, setFilter] = import_common.React.useState("all"),
        [selected, setSelected] = import_common.React.useState(initialChannel && initialMessage ? {
          id: initialMessage,
          channelId: initialChannel
        } : null),
        [, refresh] = import_common.React.useState(0);
      import_common.React.useEffect(() => {
        var unsubscribe = subscribeLogs(() => refresh(n => n + 1));
        return refreshNotificationPreviews(), unsubscribe;
      }, []);
      var detail = selected && history.get(selected.channelId, selected.id),
        needle = query.trim().toLowerCase(),
        logs = history.list().filter(log => channelOnly && initialChannel && log.channelId !== initialChannel || filter === "deleted" && !log.deletedAt || filter === "edited" && !log.edits.length || filter === "notifications" && !log.fromNotification ? !1 : needle ? [log.authorName, log.authorId, log.channelName, log.channelId, log.id, ...[...log.edits, log.current].map(v => v.content + " " + v.attachments.map(a => a.filename).join(" "))].join(" ").toLowerCase().includes(needle) : !0),
        label2 = log => (log.deletedAt ? "DELETED" : log.edits.length ? "EDITED" : "NOTIFICATION") + (log.edits.length ? " \xB7 " + log.edits.length + " saved edits" : ""),
        filters = [["all", "All"], ["deleted", "Deleted"], ["edited", "Edited"]];
      hasNotificationPreviewBridge() && filters.push(["notifications", "Notifications"]);
      var heading = value => /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.fg,
          fontSize: 21,
          fontWeight: "700",
          marginVertical: 12
        }
      }, value);
      return detail ? /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.ScrollView, {
        style: {
          flex: 1,
          backgroundColor: palette.bg
        },
        contentContainerStyle: {
          padding: 18
        }
      }, /* @__PURE__ */import_common.React.createElement(Button, {
        label: "Back to history",
        color: palette.accent,
        onPress: () => setSelected(null)
      }), heading(detail.authorName), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        selectable: !0,
        style: {
          color: palette.muted,
          marginBottom: 8
        }
      }, detail.channelName + `
User: ` + detail.authorId + `
Message: ` + detail.id), detail.deletedAt && /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.red,
          marginBottom: 12
        }
      }, "Deleted ", time(detail.deletedAt)), detail.fromNotification && /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginBottom: 12
        }
      }, "Saved from a Discord notification preview."), (detail.earlierEditsMissing || detail.droppedEdits > 0) && /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginBottom: 12
        }
      }, "Earlier versions are unavailable or exceeded the history limit."), detail.edits.map((version2, i) => {
        var _a;
        return /* @__PURE__ */import_common.React.createElement(VersionCard, {
          key: i,
          version: version2,
          next: (_a = detail.edits[i + 1]) != null ? _a : detail.current,
          title: i === 0 ? "Earlier version" : "Edit " + i,
          palette
        });
      }), /* @__PURE__ */import_common.React.createElement(VersionCard, {
        version: detail.current,
        title: detail.deletedAt ? "Last recorded version before deletion" : detail.edits.length ? "Latest recorded version" : "Notification preview",
        palette
      }), /* @__PURE__ */import_common.React.createElement(Button, {
        label: "Clear this message",
        color: palette.red,
        background: palette.card,
        onPress: () => confirmClear("Remove this message's saved history from this device.", () => {
          clearHistory(detail.channelId, detail.id), setSelected(null);
        })
      }), /* @__PURE__ */import_common.React.createElement(Button, {
        label: "Clear this channel",
        color: palette.red,
        onPress: () => confirmClear("Remove all saved history for this channel.", () => {
          clearHistory(detail.channelId), setSelected(null);
        })
      })) : /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.View, {
        style: {
          flex: 1,
          backgroundColor: palette.bg,
          padding: 16
        }
      }, onBack && /* @__PURE__ */import_common.React.createElement(Button, {
        label: "Back to settings",
        color: palette.accent,
        onPress: onBack
      }), heading("Message history \xB7 " + logs.length), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginBottom: 12
        }
      }, "Tap a message to see its saved versions. Attachment links may expire."), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.TextInput, {
        accessibilityLabel: "Search message history",
        value: query,
        onChangeText: setQuery,
        placeholder: "Search text, author, channel or ID",
        placeholderTextColor: palette.muted,
        style: {
          color: palette.fg,
          backgroundColor: palette.card,
          borderRadius: 8,
          padding: 12,
          marginBottom: 8
        }
      }), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.View, {
        style: {
          flexDirection: "row",
          flexWrap: "wrap"
        }
      }, filters.map(([id, name]) => /* @__PURE__ */import_common.React.createElement(Button, {
        key: id,
        label: (filter === id ? "\u2713 " : "") + name,
        color: palette.accent,
        background: palette.card,
        onPress: () => setFilter(id)
      }))), initialChannel && /* @__PURE__ */import_common.React.createElement(Button, {
        label: channelOnly ? "This channel \xB7 Show all channels" : "All channels \xB7 Show this channel",
        color: palette.accent,
        onPress: () => setChannelOnly(!channelOnly)
      }), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.FlatList, {
        data: logs,
        keyExtractor: log => log.channelId + ":" + log.id,
        initialNumToRender: 10,
        maxToRenderPerBatch: 10,
        windowSize: 5,
        keyboardShouldPersistTaps: "handled",
        ListEmptyComponent: /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          style: {
            color: palette.muted,
            paddingVertical: 24
          }
        }, "No matching history yet. A message can be logged when Discord delivers its edit or deletion and an earlier copy is available."),
        renderItem: ({
          item
        }) => /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Pressable, {
          accessibilityRole: "button",
          accessibilityLabel: item.authorName + ", " + label2(item),
          onPress: () => setSelected({
            id: item.id,
            channelId: item.channelId
          }),
          style: {
            backgroundColor: palette.card,
            borderRadius: 10,
            padding: 14,
            marginVertical: 5
          }
        }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          style: {
            color: item.deletedAt ? palette.red : palette.accent,
            fontSize: 12,
            fontWeight: "700"
          }
        }, label2(item)), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          numberOfLines: 1,
          style: {
            color: palette.fg,
            fontWeight: "600",
            marginTop: 6
          }
        }, item.authorName + " \xB7 " + item.channelName), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          numberOfLines: 3,
          style: {
            color: palette.fg,
            marginTop: 6
          }
        }, item.current.content || "[Attachment / no text]"), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          style: {
            color: palette.muted,
            fontSize: 11,
            marginTop: 6
          }
        }, time(new Date(item.changedAt).toISOString())))
      }), /* @__PURE__ */import_common.React.createElement(Button, {
        label: channelOnly && initialChannel ? "Clear this channel's history" : "Clear all history",
        color: palette.red,
        onPress: () => confirmClear("This also removes retained deleted messages from your chat view. It does not delete any messages on Discord.", () => clearHistory(channelOnly ? initialChannel : void 0))
      }));
    }
    function openHistory(channelId, messageId) {
      var _a, _b;
      try {
        var navigation = (_b = (_a = (0, import_metro.findByProps)("getRootNavigationRef")) == null ? void 0 : _a.getRootNavigationRef) == null ? void 0 : _b.call(_a);
        if (typeof (navigation == null ? void 0 : navigation.navigate) != "function") throw new Error("Navigation unavailable");
        navigation.navigate("BUNNY_CUSTOM_PAGE", {
          title: "Message Logger",
          render: () => /* @__PURE__ */import_common.React.createElement(HistoryView, {
            initialChannel: channelId,
            initialMessage: messageId
          })
        });
      } catch (e) {
        import_common.ReactNative.Alert.alert("Message Logger", "Open Message Logger\u2019s plugin settings and tap Open message history.");
      }
    }
    function openSettings() {
      var _a, _b;
      try {
        var navigation = (_b = (_a = (0, import_metro.findByProps)("getRootNavigationRef")) == null ? void 0 : _a.getRootNavigationRef) == null ? void 0 : _b.call(_a);
        if (typeof (navigation == null ? void 0 : navigation.navigate) != "function") throw new Error("Navigation unavailable");
        navigation.navigate("BUNNY_CUSTOM_PAGE", {
          title: "Message Logger",
          render: () => /* @__PURE__ */import_common.React.createElement(Settings, null)
        });
      } catch (e) {
        import_common.ReactNative.Alert.alert("Message Logger", "Open Revenge Settings \u2192 Plugins \u2192 Message Logger \u2192 settings.");
      }
    }
    function Settings({
      host = "Revenge",
      version: version2 = "2.0.3"
    } = {}) {
      (0, import_storage.useProxy)(import_plugin2.storage);
      var palette = usePalette(),
        [showHistory, setShowHistory] = import_common.React.useState(!1),
        [, refresh] = import_common.React.useState(0);
      if (import_common.React.useEffect(() => subscribeLogs(() => refresh(n => n + 1)), []), showHistory) return /* @__PURE__ */import_common.React.createElement(HistoryView, {
        onBack: () => setShowHistory(!1)
      });
      var valenced2 = host === "Valenced",
        switches = [["logDeletes", "Log deleted messages"], ["logEdits", "Log edits"], ["logDeletedAttachments", "Save attachment details"], ["keepDeletedInChat", "Keep deleted messages in chat"], ...(valenced2 ? [["keepHistoryAfterRestart", "Keep history after restart"]] : []), ["ignoreBots", "Ignore bots"], ["ignoreSelf", "Ignore my messages"], ["nopk", "Ignore PluralKit originals"]];
      return /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.ScrollView, {
        style: {
          flex: 1,
          backgroundColor: palette.bg
        },
        contentContainerStyle: {
          padding: 20
        },
        keyboardShouldPersistTaps: "handled"
      }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.fg,
          fontSize: 23,
          fontWeight: "700",
          marginBottom: 12
        }
      }, "Message Logger ", version2), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginBottom: 12
        }
      }, "Deleted messages and edit history for ", host, ", adapted from Vencord. Use /messagelogger in any chat to open its history privately."), /* @__PURE__ */import_common.React.createElement(Button, {
        label: "Open message history",
        color: palette.accent,
        background: palette.card,
        onPress: () => setShowHistory(!0)
      }), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        selectable: !0,
        style: {
          color: palette.muted,
          marginVertical: 10
        }
      }, "Deletions seen: " + retentionStatus.seen + " \xB7 Kept in chat: " + retentionStatus.kept + `
Last deletion: ` + retentionStatus.last), retentionStatus.labelFailures > 0 && /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginBottom: 10
        }
      }, "Your Discord build rejected the deleted label. Messages are kept with their original text for this session."), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginVertical: 14
        }
      }, valenced2 ? "Open message history shows saved deletions and edits after a restart. On Android, Notifications shows text saved from Discord pushes. Signing out clears this account\u2019s saved history." : "History clears when you restart, disable the plugin or log out.", " Up to 200 messages, 50 per channel and 10 older versions per message. Text is limited to 4,000 characters per version."), switches.map(([key3, label2]) => /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.View, {
        key: key3,
        style: {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingVertical: 10
        }
      }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.fg,
          fontSize: 16,
          flex: 1,
          paddingRight: 12
        }
      }, label2), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Switch, {
        accessibilityLabel: label2,
        value: !!import_plugin2.storage[key3],
        onValueChange: value => {
          key3 === "keepHistoryAfterRestart" ? setHistoryPersistence(value) : (import_plugin2.storage[key3] = value, refreshNotificationPreviews());
        }
      }))), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginVertical: 10
        }
      }, "PluralKit is optional and only checks IDs for messages retained in chat. It sends no message text or Discord credentials. Attachment records store names and links, not media files."), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.fg,
          fontSize: 18,
          fontWeight: "600",
          marginTop: 16
        }
      }, "Ignore lists"), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
        style: {
          color: palette.muted,
          marginVertical: 10
        }
      }, "Separate IDs with commas or spaces. Channel IDs also support categories. Settings apply to future events; clear history to remove existing records."), [["ignoreUsers", "User IDs"], ["ignoreChannels", "Channel / category IDs"], ["ignoreGuilds", "Server IDs"]].map(([key3, label2]) => {
        var _a;
        return /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.View, {
          key: key3,
          style: {
            marginVertical: 8
          }
        }, /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.Text, {
          style: {
            color: palette.fg,
            marginBottom: 5
          }
        }, label2), /* @__PURE__ */import_common.React.createElement(import_common.ReactNative.TextInput, {
          accessibilityLabel: label2,
          multiline: !0,
          autoCorrect: !1,
          autoCapitalize: "none",
          maxLength: 1e4,
          onEndEditing: refreshNotificationPreviews,
          value: String((_a = import_plugin2.storage[key3]) != null ? _a : ""),
          onChangeText: value => {
            import_plugin2.storage[key3] = value;
          },
          placeholder: label2,
          placeholderTextColor: palette.muted,
          style: {
            color: palette.fg,
            backgroundColor: palette.card,
            padding: 12,
            borderRadius: 8,
            minHeight: 48
          }
        }));
      }), /* @__PURE__ */import_common.React.createElement(Button, {
        label: "Clear all history",
        color: palette.red,
        onPress: () => confirmClear("Remove all locally saved history and retained deleted chat messages.", () => clearHistory())
      }));
    }

    // vendetta-plugins/plugins/message-logger/src/shortcut.js
    var SHORTCUT_KEY = "MESSAGE_LOGGER_FLUTTERSHY_SETTINGS",
      CONFIG = "SETTING_RENDERER_CONFIG",
      BRIDGE = /* @__PURE__ */Symbol.for("message-logger.settings.renderer.v1"),
      HIDDEN_ROW = Object.freeze({
        type: "pressable",
        parent: null,
        title: () => "Message Logger",
        useTitle: () => "Message Logger",
        usePredicate: () => !1,
        onPress: () => {},
        withArrow: !0
      });
    function connectSettingsRenderer(constants, renderer) {
      if (!constants) return;
      var state;
      try {
        state = constants[BRIDGE], state || (state = {
          row: HIDDEN_ROW,
          getter: void 0
        }, Object.defineProperty(constants, BRIDGE, {
          value: state,
          configurable: !0
        }));
      } catch (e) {
        return;
      }
      function ensure() {
        var _a, _b, _c;
        try {
          var previous = Object.getOwnPropertyDescriptor(constants, CONFIG);
          if (((_a = constants[CONFIG]) == null ? void 0 : _a[SHORTCUT_KEY]) === state.row) return !0;
          if ((previous == null ? void 0 : previous.configurable) === !1) return !1;
          var assigned = !1,
            value = (_b = previous == null ? void 0 : previous.value) != null ? _b : constants[CONFIG],
            getter = () => ({
              ...(previous != null && previous.get && !assigned ? previous.get.call(constants) : value),
              [SHORTCUT_KEY]: state.row
            });
          return Object.defineProperty(constants, CONFIG, {
            configurable: !0,
            enumerable: (_c = previous == null ? void 0 : previous.enumerable) != null ? _c : !0,
            get: getter,
            set(next) {
              previous != null && previous.set ? previous.set.call(constants, next) : (assigned = !0, value = next);
            }
          }), state.getter = getter, constants[CONFIG][SHORTCUT_KEY] === state.row;
        } catch (e) {
          return !1;
        }
      }
      if (state.row = renderer, !ensure()) {
        state.row = HIDDEN_ROW;
        return;
      }
      return {
        ensure,
        release() {
          state.row === renderer && (state.row = HIDDEN_ROW);
        }
      };
    }
    function registerSettingsShortcut({
      settingsAPI,
      Settings: Settings2,
      constants,
      treeManager,
      patcher,
      openSettings: openSettings2,
      renderIcon,
      getAssetID,
      log = () => {}
    }) {
      var sections = settingsAPI == null ? void 0 : settingsAPI.registeredSections;
      if (!sections || typeof sections != "object") return log("Settings shortcut is unavailable on this Revenge version. Use the plugin settings button."), () => {};
      var rows = Object.values(sections).find(items => Array.isArray(items) && items.some(item => (item == null ? void 0 : item.key) === "BUNNY_PLUGINS"));
      if (!rows || rows.some(item => (item == null ? void 0 : item.key) === SHORTCUT_KEY)) return () => {};
      var icon;
      for (var name of ["HistoryIcon", "ChatIcon", "WrenchIcon", "ic_audit_log_24px"]) try {
        var id = getAssetID == null ? void 0 : getAssetID(name);
        if (id != null) {
          icon = id;
          break;
        }
      } catch (e) {}
      var active2 = !0,
        renderer = {
          type: "pressable",
          parent: null,
          title: () => "Message Logger",
          useTitle: () => "Message Logger",
          icon,
          IconComponent: icon != null && renderIcon ? () => renderIcon(icon) : void 0,
          usePredicate: () => active2,
          onPress: () => {
            active2 && (openSettings2 == null || openSettings2());
          },
          withArrow: !0
        },
        bridge = connectSettingsRenderer(constants, renderer);
      if (!bridge) return active2 = !1, log("Could not register a native settings row safely. Use the plugin settings button."), () => {};
      var unpatch;
      try {
        typeof (treeManager == null ? void 0 : treeManager.getAncestors) == "function" && typeof (patcher == null ? void 0 : patcher.before) == "function" && (unpatch = patcher.before("getAncestors", treeManager, args => {
          args[0] === SHORTCUT_KEY && bridge.ensure();
        }));
      } catch (e) {}
      var row = {
        key: SHORTCUT_KEY,
        title: () => "Message Logger",
        icon,
        usePredicate: renderer.usePredicate,
        rawTabsConfig: renderer,
        // Revenge supplies the native screen header, navigation and back button.
        render: async () => ({
          default: Settings2
        })
      };
      try {
        var relationship = rows.findIndex(item => (item == null ? void 0 : item.key) === "RELATIONSHIP_NOTIFIER_FLUTTERSHY_SETTINGS"),
          customRPC = rows.findIndex(item => (item == null ? void 0 : item.key) === "CUSTOMRPC_FLUTTERSHY_SETTINGS"),
          anchor = relationship >= 0 ? relationship : customRPC >= 0 ? customRPC : rows.findIndex(item => (item == null ? void 0 : item.key) === "BUNNY_PLUGINS");
        rows.splice(anchor + 1, 0, row);
      } catch (e) {
        return active2 = !1, unpatch == null || unpatch(), bridge.release(), log("Could not add the settings shortcut. Use the plugin settings button."), () => {};
      }
      return () => {
        active2 = !1;
        for (var items of /* @__PURE__ */new Set([rows, ...Object.values(sections)])) {
          if (!Array.isArray(items)) continue;
          var index = items.indexOf(row);
          if (index !== -1) try {
            items.splice(index, 1);
          } catch (e) {}
        }
        unpatch == null || unpatch(), unpatch = void 0, bridge.release();
      };
    }

    // vendetta-plugins/plugins/message-logger/src/index.ts
    var PREFIX = "[deleted] ",
      MAX_RETAINED = 200,
      MAX_PER_CHANNEL = 50,
      MAX_PENDING = 400,
      WORK_PER_TICK = 10,
      MAX_IN_FLIGHT = 10,
      inFlight = /* @__PURE__ */new Set(),
      deleted = /* @__PURE__ */new Map(),
      pending = /* @__PURE__ */new Map(),
      pkQueue = /* @__PURE__ */new Map(),
      unloadEntries = /* @__PURE__ */new Map(),
      requests = /* @__PURE__ */new Set(),
      patches = [],
      MessageStore,
      ChannelMessages,
      active = !1,
      labelSupported = !0,
      transformedEvents = /* @__PURE__ */new WeakMap(),
      generation = 0,
      workTimer,
      cleanupTimer,
      key2 = ({
        channelId,
        id
      }) => channelId + ":" + id,
      current = entry => deleted.get(key2(entry)) === entry,
      label = content => content.startsWith(PREFIX) ? content : PREFIX + content;
    function isRetainedDeletion(channelId, id) {
      return active && deleted.has(key2({
        channelId,
        id
      }));
    }
    function getMessage({
      channelId,
      id
    }) {
      for (var read of [() => {
        var _a;
        return (_a = MessageStore == null ? void 0 : MessageStore.getMessage) == null ? void 0 : _a.call(MessageStore, channelId, id);
      }, () => {
        var _a, _b, _c;
        return (_c = (_b = (_a = MessageStore == null ? void 0 : MessageStore.getMessages) == null ? void 0 : _a.call(MessageStore, channelId)) == null ? void 0 : _b.get) == null ? void 0 : _c.call(_b, id);
      }, () => {
        var _a, _b, _c;
        return (_c = (_b = (_a = ChannelMessages == null ? void 0 : ChannelMessages.get) == null ? void 0 : _a.call(ChannelMessages, channelId)) == null ? void 0 : _b.get) == null ? void 0 : _c.call(_b, id);
      }]) try {
        var message = read();
        if (message) return message;
      } catch (e) {}
    }
    function forHistory(message, entry) {
      var _a, _b, _c, _d, _e;
      if (message) return {
        id: (_a = message.id) != null ? _a : entry.id,
        channel_id: (_c = (_b = message.channel_id) != null ? _b : message.channelId) != null ? _c : entry.channelId,
        guild_id: (_d = message.guild_id) != null ? _d : message.guildId,
        author: message.author,
        state: message.state,
        flags: message.flags,
        content: message.content,
        attachments: message.attachments,
        timestamp: message.timestamp,
        edited_timestamp: (_e = message.edited_timestamp) != null ? _e : message.editedTimestamp
      };
    }
    function dispatchSafely(event, onError = () => {}, onSettled = () => {}) {
      var failed = () => {
          try {
            onError();
          } catch (e) {}
        },
        settled = () => {
          try {
            onSettled();
          } catch (e) {}
        };
      try {
        var result = import_common2.FluxDispatcher.dispatch(event);
        result && typeof result.then == "function" ? Promise.resolve(result).then(settled, () => {
          failed(), settled();
        }) : settled();
      } catch (e) {
        failed(), settled();
      }
    }
    function dispatchQueued(event, onError = () => {}) {
      var token = {},
        epoch = generation;
      inFlight.add(token), dispatchSafely(event, onError, () => {
        inFlight.delete(token), active && epoch === generation && scheduleWork();
      });
    }
    function forget(entry) {
      var id = key2(entry);
      deleted.delete(id), pending.delete(id), pkQueue.delete(id);
    }
    function release(entry) {
      forget(entry), pending.set(key2(entry), {
        entry,
        remove: !0
      }), scheduleWork();
    }
    function pumpPluralKit() {
      if (!active || !import_plugin3.storage.nopk) {
        pkQueue.clear();
        return;
      }
      if (typeof AbortController != "function") {
        pkQueue.clear();
        return;
      }
      var _loop2 = function () {
        var entry = pkQueue.values().next().value;
        if (pkQueue.delete(key2(entry)), !current(entry)) return 1; // continue
        var epoch = generation,
          controller = new AbortController(),
          request = {
            controller,
            timer: setTimeout(() => {
              try {
                controller.abort();
              } catch (e) {}
            }, 1e4)
          };
        requests.add(request), Promise.resolve().then(() => {
          if (!(!active || epoch !== generation || !import_plugin3.storage.nopk || !current(entry))) return fetch("https://api.pluralkit.me/v2/messages/" + encodeURIComponent(entry.id), {
            signal: controller.signal
          });
        }).then(res => res != null && res.ok ? res.json() : void 0).then(data => {
          var _a;
          !active || epoch !== generation || !import_plugin3.storage.nopk || !current(entry) || (data == null ? void 0 : data.original) === entry.id && !((_a = data.member) != null && _a.keep_proxy) && (history.clear(entry.channelId, entry.id), release(entry));
        }).catch(() => {}).finally(() => {
          clearTimeout(request.timer), requests.delete(request), epoch === generation && pumpPluralKit();
        }).catch(() => {});
      };
      for (; requests.size < 2 && pkQueue.size;) {
        if (_loop2()) continue;
      }
    }
    function deleteEvent(entry) {
      return {
        type: "MESSAGE_DELETE",
        id: entry.id,
        channelId: entry.channelId,
        __vml_cleanup: !0
      };
    }
    function scheduleWork() {
      if (!active || workTimer !== void 0 || !pending.size || inFlight.size >= MAX_IN_FLIGHT) return;
      var epoch = generation;
      workTimer = setTimeout(() => {
        var _a, _b, _c;
        if (workTimer = void 0, !(!active || epoch !== generation)) {
          try {
            if ((_b = (_a = import_common2.FluxDispatcher).isDispatching) != null && _b.call(_a)) {
              scheduleWork();
              return;
            }
            var _loop3 = function () {
                var [id, job] = pending.entries().next().value;
                if (pending.delete(id), job.remove) {
                  dispatchQueued(deleteEvent(job.entry));
                  return 0; // continue
                }
                if (current(job.entry)) try {
                  var message = getMessage(job.entry);
                  if (!message) {
                    forget(job.entry);
                    return 0; // continue
                  }
                  var content = (_c = message.content) != null ? _c : "";
                  if (typeof content != "string") throw new Error("Unsupported message content");
                  labelSupported && dispatchQueued({
                    type: "MESSAGE_UPDATE",
                    __vml_synthetic: !0,
                    message: {
                      id: job.entry.id,
                      channel_id: job.entry.channelId,
                      content: label(content)
                    }
                  }, () => {
                    !active || epoch !== generation || !current(job.entry) || (labelSupported = !1, reportRetention({
                      labelFailures: retentionStatus.labelFailures + 1,
                      last: "Message kept in chat; deleted label is unavailable on this Discord build"
                    }));
                  }), import_plugin3.storage.nopk && current(job.entry) && pkQueue.set(id, job.entry);
                } catch (e) {
                  reportRetention({
                    last: "Message kept in chat without a deleted label"
                  });
                }
              },
              _ret;
            for (var i = 0; i < WORK_PER_TICK && pending.size && inFlight.size < MAX_IN_FLIGHT; i++) {
              _ret = _loop3();
              if (_ret === 0) continue;
            }
            pumpPluralKit();
          } catch (e) {}
          scheduleWork();
        }
      }, 16);
    }
    function retain(entry, useHistory) {
      reportRetention({
        seen: retentionStatus.seen + 1
      });
      var cached = forHistory(getMessage(entry), entry),
        message = cached != null ? cached : useHistory ? history.previousMessage(entry.channelId, entry.id) : void 0;
      if (history.forgetMessage(entry.channelId, entry.id), !message) return reportRetention({
        last: "No copy of this message was available"
      }), !1;
      if (message.channel_id !== entry.channelId || message.id !== entry.id) return !1;
      var reason = history.ignoreReason(message);
      if (reason) return reportRetention({
        last: reason
      }), !1;
      if (deleted.has(key2(entry))) return !0;
      if (history.recordDelete(message), !cached) return reportRetention({
        last: "Saved to history from an earlier copy"
      }), !1;
      if (!import_plugin3.storage.keepDeletedInChat) return reportRetention({
        last: "Saved to history only \u2014 Keep deleted messages in chat is off"
      }), !1;
      if (pending.size >= MAX_PENDING - 1 || pending.has(key2(entry))) return reportRetention({
        last: "Saved to history only \u2014 chat retention queue is full"
      }), !1;
      deleted.set(key2(entry), entry), reportRetention({
        kept: retentionStatus.kept + 1,
        last: "Deleted message kept in chat"
      }), pending.set(key2(entry), {
        entry,
        remove: !1
      });
      var inChannel = 0,
        oldestInChannel;
      for (var candidate of deleted.values()) candidate.channelId === entry.channelId && (oldestInChannel != null || (oldestInChannel = candidate), inChannel++);
      return inChannel > MAX_PER_CHANNEL && oldestInChannel && release(oldestInChannel), deleted.size > MAX_RETAINED && release(deleted.values().next().value), scheduleWork(), !0;
    }
    function resetWork() {
      generation++, transformedEvents = /* @__PURE__ */new WeakMap(), inFlight.clear(), workTimer !== void 0 && clearTimeout(workTimer), cleanupTimer !== void 0 && clearTimeout(cleanupTimer), workTimer = cleanupTimer = void 0, deleted.clear(), pending.clear(), pkQueue.clear(), unloadEntries.clear();
      for (var request of requests) {
        clearTimeout(request.timer);
        try {
          request.controller.abort();
        } catch (e) {}
      }
      requests.clear();
    }
    function onLoad(enableSavedHistory = !1) {
      var _a, _b, _c, _d, _e, _f, _g;
      if (active) return;
      var persistOnDevice = enableSavedHistory === !0;
      if (initOptions(), resetRetentionStatus(), labelSupported = !0, MessageStore = (0, import_metro2.findByProps)("getMessage", "getMessages"), ChannelMessages = (0, import_metro2.findByProps)("_channelMessages"), typeof ((_a = import_common2.FluxDispatcher) == null ? void 0 : _a.dispatch) != "function" || typeof (MessageStore == null ? void 0 : MessageStore.getMessage) != "function" && typeof (MessageStore == null ? void 0 : MessageStore.getMessages) != "function" && typeof (ChannelMessages == null ? void 0 : ChannelMessages.get) != "function") throw new Error("Message Logger: unsupported message store. Include your Discord and Revenge versions when reporting this error.");
      active = !0;
      var optionalModule = (...props) => {
          try {
            return (0, import_metro2.findByProps)(...props);
          } catch (e) {
            return;
          }
        },
        users;
      function currentUser() {
        var _a2, _b2, _c2;
        if (!users && persistOnDevice) try {
          users = (_a2 = import_metro2.findByStoreName) == null ? void 0 : _a2("UserStore");
        } catch (e) {}
        return users != null || (users = (_b2 = optionalModule("getCurrentUser", "getUser")) != null ? _b2 : optionalModule("getCurrentUser")), (_c2 = users == null ? void 0 : users.getCurrentUser) == null ? void 0 : _c2.call(users);
      }
      function currentAccount() {
        var _a2;
        try {
          var id = (_a2 = currentUser()) == null ? void 0 : _a2.id;
          if (typeof id == "string" && /^\d{1,20}$/.test(id)) return id;
        } catch (e) {}
      }
      var account = persistOnDevice ? currentAccount() : void 0,
        departingAccount;
      function syncAccount(connectedUser) {
        var next = currentAccount();
        next && next === departingAccount && next !== connectedUser || (departingAccount = void 0, next !== account && (account = next, resetWork(), restoreAccountHistory(account)));
      }
      configureHistory(optionalModule("getChannel", "getDMFromUserId"), {
        getCurrentUser: currentUser
      }, (channelId, id) => {
        for (var entry of [...deleted.values()]) (!channelId || entry.channelId === channelId) && (!id || entry.id === id) && release(entry);
      }), generation++, cleanupTimer !== void 0 && clearTimeout(cleanupTimer), cleanupTimer = void 0;
      for (var [id, entry] of unloadEntries) pending.set(id, {
        entry,
        remove: !0
      });
      unloadEntries.clear();
      try {
        if (persistOnDevice && (initSavedHistory(), restoreAccountHistory(account), typeof (users == null ? void 0 : users.addChangeListener) == "function" && typeof (users == null ? void 0 : users.removeChangeListener) == "function")) {
          var onUserChange = () => {
            active && syncAccount();
          };
          users.addChangeListener(onUserChange), patches.push(() => users.removeChangeListener(onUserChange));
        }
        var transformEvent = event => {
            var _a2, _b2, _c2, _d2, _e2, _f2, _g2, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _A;
            if (!active || !event) return event;
            if (event.type === "LOGOUT" || event.type === "LOGOUT_START" || event.type === "LOGIN_SUCCESS") return persistOnDevice && (event.type !== "LOGIN_SUCCESS" && forgetAccountHistory(account != null ? account : departingAccount), departingAccount = account != null ? account : departingAccount, account = void 0), resetHistory(), resetWork(), event;
            if (persistOnDevice) {
              if (event.type === "CONNECTION_OPEN" ? syncAccount((_a2 = event.user) == null ? void 0 : _a2.id) : event.type === "POST_CONNECTION_OPEN" ? syncAccount((_c2 = (_b2 = event.user) == null ? void 0 : _b2.id) != null ? _c2 : currentAccount()) : typeof event.type == "string" && event.type.startsWith("MESSAGE_") && syncAccount(), !account) return event;
              if (event.type === "MESSAGE_CREATE" && !event.optimistic && !event.__vml_synthetic) {
                var message = event.message,
                  channelId2 = (_e2 = (_d2 = message == null ? void 0 : message.channel_id) != null ? _d2 : message == null ? void 0 : message.channelId) != null ? _e2 : event.channelId;
                return typeof (message == null ? void 0 : message.id) == "string" && typeof channelId2 == "string" && message.state !== "SENDING" && history.rememberReceived(forHistory(message, {
                  id: message.id,
                  channelId: channelId2
                })), event;
              }
            }
            if (event.type === "CHANNEL_DELETE") {
              var _channelId = (_h = (_g2 = (_f2 = event.channel) == null ? void 0 : _f2.id) != null ? _g2 : event.channelId) != null ? _h : event.channel_id;
              for (var _entry of [...deleted.values()]) _entry.channelId === _channelId && forget(_entry);
              for (var [_id, job] of pending) job.entry.channelId === _channelId && pending.delete(_id);
              return typeof _channelId == "string" && clearHistory(_channelId), event;
            }
            if (event.type === "GUILD_DELETE" && !event.unavailable && !((_i = event.guild) != null && _i.unavailable)) {
              var guildId = (_m = (_l = (_k = (_j = event.guild) == null ? void 0 : _j.id) != null ? _k : event.guildId) != null ? _l : event.guild_id) != null ? _m : event.id;
              if (typeof guildId == "string") for (var log of history.list()) log.guildId === guildId && clearHistory(log.channelId, log.id);
            }
            if (event.type === "MESSAGE_UPDATE") {
              var _message = event.message,
                _entry2 = {
                  id: (_o = (_n = _message == null ? void 0 : _message.id) != null ? _n : event.id) != null ? _o : event.messageId,
                  channelId: (_r = (_q = (_p = _message == null ? void 0 : _message.channel_id) != null ? _p : _message == null ? void 0 : _message.channelId) != null ? _q : event.channelId) != null ? _r : event.channel_id
                };
              if (!event.__vml_synthetic && _message && typeof _entry2.id == "string" && typeof _entry2.channelId == "string") try {
                var previous = (_s = forHistory(getMessage(_entry2), _entry2)) != null ? _s : persistOnDevice ? history.previousMessage(_entry2.channelId, _entry2.id) : void 0;
                history.recordEdit(previous, forHistory(_message, _entry2));
              } catch (e) {}
              return labelSupported && _message && typeof _message.content == "string" && deleted.has(key2(_entry2)) ? {
                ...event,
                message: {
                  ..._message,
                  content: label(_message.content)
                }
              } : event;
            }
            var bulk = event.type === "MESSAGE_DELETE_BULK";
            if (!bulk && event.type !== "MESSAGE_DELETE") return event;
            var channelId = (_x = (_v = (_t = event.channelId) != null ? _t : event.channel_id) != null ? _v : (_u = event.message) == null ? void 0 : _u.channel_id) != null ? _x : (_w = event.message) == null ? void 0 : _w.channelId,
              ids2 = bulk ? event.ids : [(_A = (_y = event.id) != null ? _y : event.messageId) != null ? _A : (_z = event.message) == null ? void 0 : _z.id];
            if (typeof channelId != "string" || !Array.isArray(ids2) || !ids2.length) return event;
            if (event.__vml_cleanup) {
              for (var _id2 of ids2) forget({
                id: _id2,
                channelId
              });
              return event;
            }
            var remaining = [];
            for (var _id3 of ids2) try {
              (typeof _id3 != "string" || !retain({
                channelId,
                id: _id3
              }, persistOnDevice)) && (typeof _id3 == "string" && forget({
                channelId,
                id: _id3
              }), remaining.push(_id3));
            } catch (e) {
              reportRetention({
                last: "This deletion could not be retained"
              }), remaining.push(_id3);
            }
            return remaining.length ? !bulk || remaining.length === ids2.length ? event : {
              ...event,
              ids: remaining
            } : null;
          },
          installed = [];
        var _loop4 = function (method) {
          if (typeof import_common2.FluxDispatcher[method] == "function") try {
            patches.push((0, import_patcher.instead)(method, import_common2.FluxDispatcher, function (args, original) {
              var event = args[0];
              if (!active || !event || typeof event != "object") return original.apply(this, args);
              var next;
              if (transformedEvents.has(event)) next = transformedEvents.get(event);else {
                try {
                  next = transformEvent(event);
                } catch (e) {
                  next = event;
                  try {
                    reportRetention({
                      last: "Skipped incompatible event data; Discord handled it normally"
                    });
                  } catch (e2) {}
                }
                transformedEvents.set(event, next), next && next !== event && transformedEvents.set(next, next);
              }
              return next === null ? method === "dispatch" ? Promise.resolve() : void 0 : original.apply(this, next === event ? args : [next, ...args.slice(1)]);
            })), installed.push(method);
          } catch (error) {
            if (method === "dispatch") throw error;
          }
        };
        for (var method of ["dispatch", "dirtyDispatch", "maybeDispatch"]) {
          _loop4(method);
        }
        reportRetention({
          hooks: installed.join(", ")
        });
        try {
          typeof (commands == null ? void 0 : commands.registerCommand) == "function" && patches.push(commands.registerCommand({
            name: "messagelogger",
            description: "Open your local deleted messages and edit history",
            options: [],
            execute: (_args, context) => {
              var _a2;
              openHistory((_a2 = context == null ? void 0 : context.channel) == null ? void 0 : _a2.id);
            }
          }));
        } catch (e) {}
        try {
          var host = globalThis;
          patches.push(registerSettingsShortcut({
            settingsAPI: (_g = (_c = (_b = host.bunny) == null ? void 0 : _b.ui) == null ? void 0 : _c.settings) != null ? _g : (_f = (_e = (_d = host.window) == null ? void 0 : _d.bunny) == null ? void 0 : _e.ui) == null ? void 0 : _f.settings,
            Settings,
            constants: optionalModule("SETTING_RENDERER_CONFIG"),
            treeManager: optionalModule("getAncestors", "isBlocked"),
            patcher: {
              before: import_patcher.before
            },
            openSettings,
            getAssetID: import_assets.getAssetIDByName,
            renderIcon: asset => {
              var _a2;
              var Icon = (_a2 = optionalModule("TableRowIcon")) == null ? void 0 : _a2.TableRowIcon;
              return Icon ? import_common2.React.createElement(Icon, {
                source: asset
              }) : import_common2.React.createElement(import_common2.ReactNative.Image, {
                source: asset,
                style: {
                  width: 24,
                  height: 24
                }
              });
            }
          }));
        } catch (e) {}
        scheduleWork();
      } catch (error) {
        throw onUnload(), error;
      }
    }
    function onUnload(deferCleanup) {
      if (!active && !patches.length) return;
      var entries = new Map(deleted);
      for (var [id, job] of pending) entries.set(id, job.entry);
      active = !1, configureHistory(void 0, void 0), resetHistory(), resetWork();
      for (var [_id4, entry] of entries) unloadEntries.set(_id4, entry);
      for (var unpatch of patches.splice(0).reverse()) try {
        unpatch();
      } catch (e) {}
      var epoch = generation,
        retries = 0,
        cleanup = () => {
          var _a, _b, _c;
          if (cleanupTimer = void 0, !(active || epoch !== generation || !entries.size)) try {
            if ((_b = (_a = import_common2.FluxDispatcher).isDispatching) != null && _b.call(_a)) {
              if (++retries > 60) return;
              deferCleanup ? deferCleanup(cleanup) : cleanupTimer = setTimeout(cleanup, 16);
              return;
            }
            var channels = /* @__PURE__ */new Map();
            for (var _entry3 of entries.values()) {
              var ids2 = (_c = channels.get(_entry3.channelId)) != null ? _c : [];
              ids2.push(_entry3.id), channels.set(_entry3.channelId, ids2);
            }
            for (var [channelId, _ids] of channels) dispatchSafely({
              type: "MESSAGE_DELETE_BULK",
              channelId,
              ids: _ids,
              __vml_cleanup: !0
            });
            unloadEntries.clear();
          } catch (e) {}
        };
      cleanup(), MessageStore = ChannelMessages = void 0;
    }

    // valenced/plugins/message-logger/mobile.ts
    var h = import_common3.React.createElement,
      sheetNames = /* @__PURE__ */new Set(["MessageLongPressActionSheet", "MessageActionSheet", "MessageActionsSheet"]),
      rowKey = "message-logger-history",
      disposeChat;
    function messageRef(props) {
      var _a, _b, _c, _d, _e, _f, _g;
      var message = (_b = (_a = props == null ? void 0 : props.message) != null ? _a : props == null ? void 0 : props.messageRecord) != null ? _b : props == null ? void 0 : props.targetMessage,
        channelId = (_e = (_d = (_c = message == null ? void 0 : message.channel_id) != null ? _c : message == null ? void 0 : message.channelId) != null ? _d : props == null ? void 0 : props.channelId) != null ? _e : props == null ? void 0 : props.channel_id,
        id = (_g = (_f = message == null ? void 0 : message.id) != null ? _f : props == null ? void 0 : props.messageId) != null ? _g : props == null ? void 0 : props.message_id;
      if (typeof channelId == "string" && typeof id == "string") return {
        channelId,
        id
      };
    }
    function deletedTextColor() {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
      var theme;
      try {
        theme = (_c = (_b = (_a = valenced.discord.flux) == null ? void 0 : _a.Stores) == null ? void 0 : _b.ThemeStore) == null ? void 0 : _c.theme;
        var tokens = (_e = (_d = valenced.discord.common.tokens) == null ? void 0 : _d.Tokens) == null ? void 0 : _e.default,
          critical = (_f = tokens == null ? void 0 : tokens.colors) == null ? void 0 : _f.TEXT_FEEDBACK_CRITICAL;
        if (critical != null) {
          var color = import_common3.ReactNative.processColor((_h = (_g = tokens.internal) == null ? void 0 : _g.resolveSemanticColor) == null ? void 0 : _h.call(_g, theme, critical));
          if (typeof color == "number") return color;
        }
      } catch (e) {}
      return import_common3.ReactNative.processColor((theme != null ? theme : (_j = (_i = import_common3.ReactNative.Appearance) == null ? void 0 : _i.getColorScheme) == null ? void 0 : _j.call(_i)) === "light" ? "#b42331" : "#ff8589");
    }
    function attachDeletedMessageStyle() {
      try {
        var finders = valenced.modules.finders;
        if (typeof finders.getModules != "function" || typeof import_common3.ReactNative.processColor != "function") return;
        var highlight = {
            backgroundColor: import_common3.ReactNative.processColor("#ed424526"),
            gutterColor: import_common3.ReactNative.processColor("#ed4245")
          },
          patches2 = /* @__PURE__ */new Map(),
          unsubscribe = finders.getModules(finders.filters.withName("RowManager"), ({
            prototype
          }) => {
            if (!(typeof (prototype == null ? void 0 : prototype.generate) != "function" || patches2.has(prototype))) try {
              patches2.set(prototype, (0, import_patcher2.after)("generate", prototype, ([data], row) => {
                var _a, _b, _c, _d;
                if (((_b = (_a = row == null ? void 0 : row.type) != null ? _a : row == null ? void 0 : row.rowType) != null ? _b : data == null ? void 0 : data.rowType) !== 1 || !(row != null && row.message)) return row;
                var ref = (_c = messageRef(data)) != null ? _c : messageRef(row);
                return !ref || row.message.id !== ref.id || !isRetainedDeletion(ref.channelId, ref.id) ? row : {
                  ...row,
                  message: {
                    ...row.message,
                    textColor: deletedTextColor()
                  },
                  backgroundHighlight: (_d = row.backgroundHighlight) != null ? _d : {
                    ...highlight
                  }
                };
              }));
            } catch (e) {}
          }, {
            initialize: !1
          });
        return () => {
          try {
            unsubscribe();
          } finally {
            for (var remove of patches2.values()) remove();
          }
        };
      } catch (e) {}
    }
    function insertRows(tree, Row, rows, depth = 0) {
      var _a;
      if (depth > 20) return tree;
      if (Array.isArray(tree)) {
        if (tree.some(child => (child == null ? void 0 : child.key) === rowKey)) return tree;
        if (tree.some(child => (child == null ? void 0 : child.type) === Row)) return [...tree, ...rows];
        for (var i = 0; i < tree.length; i++) {
          var child = insertRows(tree[i], Row, rows, depth + 1);
          if (child !== tree[i]) return [...tree.slice(0, i), child, ...tree.slice(i + 1)];
        }
        return tree;
      }
      if ((tree == null ? void 0 : tree.type) === Row) return [import_common3.React.cloneElement(tree, {
        key: (_a = tree.key) != null ? _a : "message-logger-original-row"
      }), ...rows];
      if (!import_common3.React.isValidElement(tree) || tree.props.children == null) return tree;
      var children = insertRows(tree.props.children, Row, rows, depth + 1);
      return children === tree.props.children ? tree : import_common3.React.cloneElement(tree, {
        children
      });
    }
    function attachMenu() {
      var active2 = !0,
        remove,
        retry,
        attempts = 0;
      function connect() {
        if (!(!active2 || remove)) {
          try {
            var sheets = (0, import_metro3.findByProps)("openLazy", "hideActionSheet");
            sheets != null && sheets.openLazy && (remove = (0, import_patcher2.before)("openLazy", sheets, args => {
              var [lazy, key3, context] = args;
              !sheetNames.has(key3) || typeof (lazy == null ? void 0 : lazy.then) != "function" || (args[0] = Promise.resolve(lazy).then(module => {
                var _a;
                if (!active2 || !(module != null && module.default)) return module;
                var Row;
                try {
                  Row = (_a = (0, import_metro3.findByProps)("ActionSheetRow")) == null ? void 0 : _a.ActionSheetRow;
                } catch (e) {
                  return module;
                }
                if (!Row) return module;
                var target = messageRef(context),
                  wrappers = Array.from({
                    length: 4
                  }, () => /* @__PURE__ */new WeakMap()),
                  nativeTypes = /* @__PURE__ */new Set([Row, import_common3.ReactNative.View, import_common3.ReactNative.Text, import_common3.ReactNative.Image, import_common3.ReactNative.ScrollView, import_common3.ReactNative.Pressable]),
                  liveLog = props => {
                    var ref = target != null ? target : messageRef(props);
                    return ref && history.get(ref.channelId, ref.id);
                  };
                function transform(tree, props, level) {
                  var _a2;
                  if (!active2) return tree;
                  var log = liveLog(props);
                  if (target && !log) return tree;
                  if (log) {
                    var stillCurrent = () => active2 && history.get(log.channelId, log.id) === log,
                      afterClose = action => {
                        if (stillCurrent()) {
                          try {
                            sheets.hideActionSheet(key3);
                          } catch (e) {}
                          setTimeout(() => {
                            stillCurrent() && action();
                          }, 150);
                        }
                      },
                      icon = (_a2 = (0, import_assets2.getAssetIDByName)("HistoryIcon")) != null ? _a2 : (0, import_assets2.getAssetIDByName)("ic_audit_log_24px"),
                      withRows = insertRows(tree, Row, [h(Row, {
                        key: rowKey,
                        label: "View Message History",
                        onPress: () => afterClose(() => openHistory(log.channelId, log.id)),
                        icon: Row.Icon && icon != null ? h(Row.Icon, {
                          source: icon
                        }) : void 0
                      }), h(Row, {
                        key: "message-logger-clear",
                        label: "Clear Message History",
                        onPress: () => afterClose(() => confirmClear("Remove this message's saved history from this device.", () => {
                          stillCurrent() && clearHistory(log.channelId, log.id);
                        }))
                      })]);
                    if (withRows !== tree) return withRows;
                  }
                  if (level >= wrappers.length - 1) return tree;
                  function walk(node, depth = 0) {
                    if (depth > 20) return node;
                    if (Array.isArray(node)) return node.map(child => walk(child, depth + 1));
                    if (!import_common3.React.isValidElement(node) || node.key === rowKey) return node;
                    var children = walk(node.props.children, depth + 1),
                      type = nativeTypes.has(node.type) ? node.type : wrap(node.type, level + 1);
                    return type !== node.type ? h(type, {
                      ...node.props,
                      key: node.key,
                      children
                    }) : children === node.props.children ? node : import_common3.React.cloneElement(node, {
                      children
                    });
                  }
                  return walk(tree);
                }
                function render(tree, props, level) {
                  try {
                    return transform(tree, props, level);
                  } catch (e) {
                    return tree;
                  }
                }
                function wrap(component, level = 0) {
                  var _a2;
                  if (!component || !["object", "function"].includes(typeof component)) return component;
                  var cache = wrappers[level];
                  if (cache.has(component)) return cache.get(component);
                  var wrapped = component;
                  return component.$$typeof === /* @__PURE__ */Symbol.for("react.memo") ? wrapped = import_common3.React.memo(wrap(component.type, level), component.compare) : component.$$typeof === /* @__PURE__ */Symbol.for("react.forward_ref") ? wrapped = import_common3.React.forwardRef((props, ref) => render(component.render(props, ref), props, level)) : (_a2 = component.prototype) != null && _a2.isReactComponent ? wrapped = class extends component {
                    render() {
                      return render(super.render(), this.props, level);
                    }
                  } : typeof component == "function" && (wrapped = function (...params) {
                    return render(component.apply(this, params), params[0], level);
                  }), cache.set(component, wrapped), wrapped;
                }
                try {
                  return {
                    ...module,
                    default: wrap(module.default)
                  };
                } catch (e) {
                  return module;
                }
              }));
            }));
          } catch (e) {}
          !remove && ++attempts < 20 && (retry = setTimeout(connect, 1500));
        }
      }
      return connect(), () => {
        active2 = !1, retry !== void 0 && clearTimeout(retry), remove == null || remove();
      };
    }
    function onLoad2() {
      var _a, _b, _c;
      if (disposeChat) return;
      var native = valenced.modules.native;
      ((_a = import_common3.ReactNative.Platform) == null ? void 0 : _a.OS) === "android" && typeof (native == null ? void 0 : native.callNativeMethod) == "function" && setNotificationPreviewBridge(async (method, args) => {
        var _a2;
        var response = await native.callNativeMethod("dev.fluttershy2008.message-logger." + method, args);
        return (_a2 = response == null ? void 0 : response.result) != null ? _a2 : response;
      }), onLoad(!0);
      var appState = (_c = (_b = import_common3.ReactNative.AppState) == null ? void 0 : _b.addEventListener) == null ? void 0 : _c.call(_b, "change", refreshNotificationPreviews),
        removeMenu = attachMenu(),
        removeStyle = attachDeletedMessageStyle();
      disposeChat = () => {
        var _a2;
        (_a2 = appState == null ? void 0 : appState.remove) == null || _a2.call(appState);
        try {
          removeStyle == null || removeStyle();
        } finally {
          removeMenu();
        }
      };
    }
    function onUnload2() {
      try {
        disposeChat == null || disposeChat();
      } finally {
        disposeChat = void 0, setNotificationPreviewBridge(void 0), onUnload(cleanup => {
          globalThis.setTimeout(cleanup, 16);
        });
      }
    }
    function settings() {
      return h(Settings, {
        host: "Valenced",
        version: import_plugin4.version
      });
    }
    return __toCommonJS(mobile_exports);
  })();
  return MessageLoggerPort;
})()
