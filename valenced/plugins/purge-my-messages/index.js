(() => {
  "use strict";

  const COMMAND_NAME = "purge-mine";
  const COMMAND_ID = "-1874338542";
  const DIALOG_KEY = "dev.fluttershy2008.purge-my-messages";
  const CHAT_TYPES = new Set([0, 1, 2, 3, 5, 10, 11, 12, 13]);
  const BOT_REPLY_TYPES = new Set([0, 19, 20, 23]);
  const FLAG_EPHEMERAL = 1 << 6;
  const FLAG_LOADING = 1 << 7;
  const STOPPED = Symbol("purge stopped");

  let enabled = false;
  let activeTask = null;
  let closeCommandDialog = null;
  let retryAfter = 0;

  class PurgeError extends Error {
    constructor(message, status, code) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  function isId(value) {
    return typeof value === "string" && /^[1-9]\d{0,19}$/.test(value);
  }

  function newestFirst(a, b) {
    if (a.id.length !== b.id.length) return b.id.length - a.id.length;
    if (a.id === b.id) return 0;
    return a.id < b.id ? 1 : -1;
  }

  function accountId() {
    const stores = valenced.discord.flux.Stores;
    const user = stores.UserStore?.getCurrentUser?.()?.id;
    const authentication = stores.AuthenticationStore;
    if (typeof authentication?.getId !== "function") return isId(user) ? user : null;

    const auth = authentication.getId();
    return isId(auth) && (!isId(user) || auth === user) ? auth : null;
  }

  function channelLabel(channel, stores) {
    if (channel.type === 1) {
      const recipient = channel.getRecipientId?.() ?? channel.recipients?.[0];
      const user = typeof recipient === "string"
        ? stores.UserStore?.getUser?.(recipient)
        : recipient;
      return user?.username ? "DM with @" + user.username : "DM (" + channel.id + ")";
    }
    if (channel.type === 3) {
      return channel.name || "Group DM (" + channel.id + ")";
    }
    return channel.name ? "#" + channel.name : "Chat (" + channel.id + ")";
  }

  function getTargets(context) {
    const stores = valenced.discord.flux.Stores;
    const selected = stores.SelectedChannelStore;
    const channelId = context?.channel?.id ?? context?.channelId ?? (
      selected?.getChannelId?.() ??
      selected?.getChannelId?.(stores.SelectedGuildStore?.getGuildId?.())
    );
    if (!isId(channelId)) return null;

    const channel = stores.ChannelStore?.getChannel?.(channelId) ?? context?.channel;
    if (channel?.id !== channelId) return null;

    const guildId = channel.guild_id ?? channel.getGuildId?.();
    const hasGuild = isId(guildId);
    const guildName = hasGuild
      ? stores.GuildStore?.getGuild?.(guildId)?.name ?? "Server (" + guildId + ")"
      : null;

    const chat = CHAT_TYPES.has(channel.type)
      ? {
          kind: "chat",
          id: channelId,
          label: channelLabel(channel, stores) + (guildName ? " in " + guildName : ""),
        }
      : null;
    const server = hasGuild ? { kind: "server", id: guildId, label: guildName } : null;
    return chat || server ? { chat, server } : null;
  }

  function getHttp() {
    const { lookupModule, filters } = valenced.modules.finders;
    const [module] = lookupModule(filters.withProps("HTTP"));
    const http = module?.HTTP;
    const remove = http?.del ?? http?.delete;
    if (typeof http?.get !== "function" || typeof remove !== "function") {
      throw new PurgeError("The Discord request module is unavailable on this build.");
    }
    return { get: http.get.bind(http), del: remove.bind(http) };
  }

  function makeTask(owner, dialogClose, showStatus) {
    let stopped = false;
    let endDelay = null;

    function check() {
      if (stopped || !enabled) throw STOPPED;
      if (accountId() !== owner) throw new PurgeError("The signed-in account changed.");
    }

    return {
      owner,
      dialogClose,
      check,
      stop() {
        stopped = true;
        endDelay?.();
      },
      status(text) {
        if (!stopped && enabled) showStatus(text);
      },
      async wait(ms) {
        check();
        await new Promise(resolve => {
          const timer = setTimeout(finish, ms);
          function finish() {
            clearTimeout(timer);
            endDelay = null;
            resolve();
          }
          endDelay = finish;
        });
        check();
      },
    };
  }

  function statusOf(response) {
    return Number(response?.status ?? response?.statusCode ?? 0);
  }

  function apiError(status, code) {
    let message = status ? "Discord returned HTTP " + status + "." : "The request could not be confirmed.";
    if (status === 401) message = "Discord no longer recognizes this sign-in.";
    if (status === 403) message = "Discord denied access to the requested messages.";
    if (status === 429) message = "Discord rate limited this request.";
    return new PurgeError(message, status, code);
  }

  async function request(task, send, searching = false) {
    // The native HTTP client handles Discord authentication and route rate limits.
    // A rate-limit response that reaches the plugin is still honored.
    for (let attempt = 0; ; attempt += 1) {
      while (retryAfter > Date.now()) {
        task.status("Waiting for Discord’s rate limit…");
        await task.wait(Math.min(retryAfter - Date.now(), 2147483647));
      }
      task.check();

      let response;
      let rejected = false;
      try {
        response = await send();
      } catch (error) {
        response = error?.response ?? error;
        rejected = true;
      }

      const status = statusOf(response);
      const body = response?.body;
      const code = Number(body?.code);

      if (searching && (status === 202 || code === 110000)) {
        if (attempt >= 2) throw new PurgeError("Discord is still indexing this server. Try again later.");
        const seconds = Number(body?.retry_after);
        task.status("Waiting for Discord to index the server…");
        await task.wait(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 2000);
        continue;
      }

      if (status === 429) {
        const headers = response?.headers;
        const seconds = Number(
          body?.retry_after ?? headers?.get?.("Retry-After") ??
          headers?.["retry-after"] ?? headers?.["Retry-After"]
        );
        if (Number.isFinite(seconds) && seconds > 0) {
          retryAfter = Math.max(retryAfter, Date.now() + seconds * 1000);
          if (attempt < 2) continue;
        }
        throw apiError(status, code);
      }

      if (rejected || response?.ok === false || status >= 400) throw apiError(status, code);
      return response;
    }
  }

  function hitsFromSearch(body) {
    if (!Array.isArray(body?.messages)) {
      throw new PurgeError("Discord returned an unreadable search result.");
    }
    return body.messages.map(group => {
      if (!Array.isArray(group)) return group;
      if (group.length === 1) return group[0];
      return group.find(message => message?.hit === true);
    });
  }

  function isInTarget(message, target, channels) {
    if (!isId(message.channel_id)) return false;
    if (target.kind === "chat") return message.channel_id === target.id;
    if (message.guild_id != null && message.guild_id !== target.id) return false;

    // Search is scoped by Discord. Also reject conflicts with a loaded channel.
    const channel = channels?.getChannel?.(message.channel_id);
    return !channel || (channel.guild_id ?? channel.getGuildId?.()) === target.id;
  }

  function matchMessage(message, owner, kind) {
    const item = { id: message.id, channelId: message.channel_id };
    const isOwn = message.author?.id === owner && !message.author.bot && !message.webhook_id;
    if (kind !== "bot" && isOwn && (message.type === 0 || message.type === 19)) {
      return { ...item, kind: "mine", permissionGroup: "mine" };
    }
    if (kind === "mine" || !BOT_REPLY_TYPES.has(message.type)) return null;
    if (!message.author?.bot && !isId(message.application_id)) return null;
    if (message.flags & (FLAG_EPHEMERAL | FLAG_LOADING)) return null;

    // Discord records the person who initiated an interaction separately from the bot author.
    const interaction = message.interaction_metadata;
    const modernUser = interaction?.user?.id;
    const legacyUser = message.interaction?.user?.id;
    if ((modernUser ?? legacyUser) !== owner || (legacyUser != null && legacyUser !== owner)) return null;

    // A bot can have both server and personal installations with different permissions.
    const integrations = interaction?.authorizing_integration_owners;
    const appId = message.application_id ?? message.author?.id ?? message.webhook_id ?? "unknown";
    let installation = "unknown";
    if (integrations?.["1"] === owner) installation = "personal";
    else if (integrations?.["0"] != null) installation = "server";
    return { ...item, kind: "bot", permissionGroup: "bot/" + appId + "/" + installation };
  }

  async function scanPages(task, { http, target, limit, kind, oldest }) {
    const channels = valenced.discord.flux.Stores.ChannelStore;
    const searching = target.kind === "server";
    const url = searching
      ? "/guilds/" + target.id + "/messages/search"
      : "/channels/" + target.id + "/messages";

    const messages = new Map();
    let cursor;
    let indexing = false;
    while (messages.size < limit) {
      const query = searching
        ? { limit: 25, sort_by: "timestamp", sort_order: "desc", include_nsfw: true }
        : { limit: 100 };
      if (searching && kind === "mine") query.author_id = task.owner;
      if (searching && kind === "bot") query.author_type = "-user";
      if (oldest) query.min_id = oldest.id;
      if (cursor) query[searching ? "max_id" : "before"] = cursor.id;

      const response = await request(task, () => http.get({ url, query, oldFormErrors: true }), searching);
      task.check();
      const body = response?.body;
      const page = searching ? hitsFromSearch(body) : body;
      if (!Array.isArray(page) || page.some(message => !isId(message?.id))) {
        throw new PurgeError("Discord returned an unreadable page of messages.");
      }
      indexing ||= Boolean(body?.doing_deep_historical_index);
      if (page.length === 0) break;

      const older = cursor ? page.filter(message => newestFirst(message, cursor) > 0) : page.slice();
      if (older.length === 0) {
        throw new PurgeError("Discord returned the same page twice. Preview again to retry.");
      }
      older.sort(newestFirst);

      for (const message of older) {
        if (oldest && newestFirst(message, oldest) >= 0) break;
        if (messages.has(message.id) || !isInTarget(message, target, channels)) continue;
        const item = matchMessage(message, task.owner, kind);
        if (!item) continue;
        messages.set(message.id, item);
        if (messages.size === limit) break;
      }

      cursor = { id: older[older.length - 1].id };
      task.status(kind === "bot"
        ? "Found " + messages.size + " bot replies so far."
        : "Found " + messages.size + " matching messages so far.");
      if (oldest && newestFirst(cursor, oldest) >= 0) break;
      if (messages.size < limit) await task.wait(200);
    }

    return { items: Array.from(messages.values()), target, indexing };
  }

  async function scan(task, target, limit, kind) {
    const http = getHttp();
    const args = { http, target, limit, kind };
    if (target.kind !== "server" || kind !== "both") return scanPages(task, args);

    // Use the author filter for personal messages and search app authors separately.
    // A bot reply older than the last matching personal message cannot make the top N.
    const mine = await scanPages(task, { ...args, kind: "mine" });
    const oldest = mine.items.length === limit ? mine.items[mine.items.length - 1] : undefined;
    const bot = await scanPages(task, { ...args, kind: "bot", oldest });
    return {
      target,
      items: mine.items.concat(bot.items).sort(newestFirst).slice(0, limit),
      indexing: mine.indexing || bot.indexing,
    };
  }

  async function removeMessages(task, plan) {
    const http = getHttp();
    const total = plan.items.length;
    const blocked = new Set();
    const result = { deleted: 0, gone: 0, skipped: 0, botSkipped: 0, remaining: total, issue: "" };
    function skip(kind) {
      result.skipped += 1;
      if (kind === "bot") result.botSkipped += 1;
    }

    try {
      for (const { id, channelId, kind, permissionGroup } of plan.items) {
        task.check();
        const group = channelId + "/" + permissionGroup;
        if (blocked.has(channelId) || blocked.has(group)) {
          skip(kind);
          result.remaining -= 1;
          continue;
        }

        const reviewed = total - result.remaining;
        task.status("Processing " + (reviewed + 1) + " of " + total + "…");
        const url = "/channels/" + channelId + "/messages/" + id;
        try {
          const response = await request(task, () => http.del({ url, oldFormErrors: true }));
          if (statusOf(response) !== 204 && response?.ok !== true) {
            throw new PurgeError("Discord didn’t confirm the last deletion.");
          }
          result.deleted += 1;
        } catch (error) {
          if (error.status === 404 && error.code === 10008) {
            result.gone += 1;
          } else if ([10003, 50001, 50013, 50021, 50083].includes(error.code) ||
                     (error.status === 403 && Number.isNaN(error.code))) {
            if (error.code === 10003 || error.code === 50083) blocked.add(channelId);
            else if (error.code !== 50021) blocked.add(group);
            skip(kind);
          } else {
            throw error;
          }
        }
        result.remaining -= 1;
        if (result.remaining > 0) await task.wait(500);
      }
    } catch (error) {
      result.issue = error === STOPPED ? "Purge stopped." : errorMessage(error);
    }
    return result;
  }

  function errorMessage(error) {
    return error instanceof PurgeError ? error.message : "Something went wrong while contacting Discord.";
  }

  function summary(result) {
    const lines = ["Deleted " + result.deleted + "."];
    if (result.gone) lines.push("Already gone " + result.gone + ".");
    const otherSkipped = result.skipped - result.botSkipped;
    if (otherSkipped) lines.push("Discord blocked " + otherSkipped + ".");
    if (result.botSkipped) {
      lines.push("Discord blocked " + result.botSkipped + (result.botSkipped === 1 ? " bot reply." : " bot replies."));
    }
    if (result.remaining) lines.push("Unfinished " + result.remaining + ".");
    if (result.issue) lines.push(result.issue);
    return lines.join(" ");
  }

  function PurgePanel({ targets, owner, onClose }) {
    const { createElement: h, useEffect, useRef, useState } = valenced.react.React;
    const { View } = valenced.react.ReactNative;
    const { Button, Text, TextInput } = valenced.discord.design.Design;

    const [scope, setScope] = useState(targets.chat ? "chat" : "server");
    const [kind, setKind] = useState("mine");
    const [amount, setAmount] = useState("10");
    const [custom, setCustom] = useState("");
    const [screen, setScreen] = useState({ name: "setup" });
    const [notice, setNotice] = useState("");
    const mounted = useRef(true);
    const currentTask = useRef(null);

    useEffect(() => {
      mounted.current = true;
      return () => {
        mounted.current = false;
        currentTask.current?.stop();
      };
    }, []);

    function show(next) {
      if (mounted.current && enabled) setScreen(next);
    }

    async function run(phase, action) {
      if (currentTask.current || !enabled) return;
      if (activeTask) {
        setNotice("Wait for the current purge to finish.");
        return;
      }

      const task = makeTask(owner, onClose, detail => show({ name: phase, detail }));
      activeTask = task;
      currentTask.current = task;
      setNotice("");
      show({ name: phase, detail: phase === "scan" ? "Reading messages…" : "Deleting messages…" });
      try {
        task.check();
        await action(task);
      } catch (error) {
        show({
          name: "result",
          detail: error === STOPPED ? "Preview stopped." : errorMessage(error),
        });
      } finally {
        currentTask.current = null;
        if (activeTask === task) activeTask = null;
      }
    }

    function preview() {
      const input = amount === "custom" ? custom.trim() : amount;
      const limit = input === "all" ? Infinity : Number(input);
      if (input !== "all" && (!/^\d+$/.test(input) || !Number.isSafeInteger(limit) || limit < 1)) {
        setNotice("Enter a whole number greater than zero.");
        return;
      }
      void run("scan", async task => {
        const plan = await scan(task, targets[scope], limit, kind);
        if (plan.items.length) {
          show({ name: "review", plan });
        } else {
          let detail = "No deletable messages from your account were found.";
          if (plan.indexing) detail = "Discord is still indexing this server. No matches are available yet.";
          else if (kind === "bot") detail = "No bot replies linked to your interactions were found.";
          else if (kind === "both") detail = "No messages or bot replies linked to your account were found.";
          show({ name: "result", detail });
        }
      });
    }

    function confirm(plan) {
      void run("delete", async task => {
        const result = await removeMessages(task, plan);
        show({ name: "result", detail: summary(result) });
      });
    }

    function stop() {
      currentTask.current?.stop();
      show({ ...screen, detail: "Stopping after the current request…", stopping: true });
    }

    function reset() {
      setNotice("");
      show({ name: "setup" });
    }

    function option(text, selected, onPress) {
      return h(Button, {
        key: text, text, onPress, size: "sm",
        variant: selected ? "primary" : "secondary",
        accessibilityState: { selected },
      });
    }

    function row(...children) {
      return h(View, { style: { flexDirection: "row", flexWrap: "wrap", gap: 8 } }, ...children);
    }

    function label(text, bold = false) {
      return h(Text, { color: "text-default", variant: bold ? "text-md/semibold" : "text-md/normal" }, text);
    }

    const children = [];
    if (screen.name === "setup") {
      if (targets.chat && targets.server) {
        children.push(
          label("Where", true),
          row(
            option("This chat", scope === "chat", () => setScope("chat")),
            option("Entire server", scope === "server", () => setScope("server")),
          ),
        );
      }
      children.push(
        label(targets[scope].label),
        label("What to delete", true),
        row(
          option("My messages", kind === "mine", () => setKind("mine")),
          option("Bot replies", kind === "bot", () => setKind("bot")),
          option("Both", kind === "both", () => setKind("both")),
        ),
      );
      if (kind !== "mine") children.push(label("Bot replies from commands and app interactions you used."));
      children.push(
        label("How many", true),
        row(
          option("Last 10", amount === "10", () => setAmount("10")),
          option("Last 50", amount === "50", () => setAmount("50")),
          option("All", amount === "all", () => setAmount("all")),
          option("Custom", amount === "custom", () => setAmount("custom")),
        ),
      );
      if (amount === "custom") {
        children.push(h(TextInput, {
          label: "Number of messages",
          value: custom,
          onChange: setCustom,
          keyboardType: "number-pad",
          maxLength: 16,
        }));
      }
      children.push(h(Button, { text: "Preview", variant: "primary", onPress: preview }));
    } else if (screen.name === "review") {
      const { plan } = screen;
      const count = plan.items.length;
      const description = count === 1 ? "1 message" : count + " messages";
      const botCount = plan.items.filter(item => item.kind === "bot").length;
      children.push(
        label(botCount ? description + " selected" : description + " from your account", true),
        label(plan.target.label),
      );
      if (botCount) {
        const botLabel = botCount === 1 ? "1 bot reply" : botCount + " bot replies";
        children.push(label(botLabel + " linked to your interactions."));
      }
      if (plan.indexing) children.push(label("Discord is still indexing. This preview covers the matches available so far."));
      children.push(
        label("Deletion is permanent."),
        h(Button, { text: "Delete " + description, variant: "destructive", onPress: () => confirm(plan) }),
        h(Button, { text: "Back", variant: "secondary", onPress: reset }),
      );
    } else if (screen.name === "scan" || screen.name === "delete") {
      children.push(
        h(Text, { color: "text-default", accessibilityLiveRegion: "polite" }, screen.detail),
        h(Button, { text: "Stop", variant: "secondary", onPress: stop, disabled: Boolean(screen.stopping) }),
      );
    } else {
      children.push(label(screen.detail));
      children.push(h(Button, { text: "Done", variant: "secondary", onPress: onClose ?? reset }));
    }
    if (notice) children.push(label(notice));
    if (screen.name === "setup" && onClose) {
      children.push(h(Button, { text: "Cancel", variant: "secondary", onPress: onClose }));
    }

    return h(View, { style: { gap: 12, paddingVertical: 4 } }, ...children);
  }

  function CommandDialog({ targets, owner, onClose }) {
    const { createElement: h } = valenced.react.React;
    const { ScrollView, useWindowDimensions } = valenced.react.ReactNative;
    const { AlertModal } = valenced.discord.design.Design;
    const height = useWindowDimensions().height;
    return h(AlertModal, {
      title: "Purge My Messages",
      extraContent: h(ScrollView, {
        style: { maxHeight: Math.round(height * 0.62) },
        keyboardShouldPersistTaps: "handled",
      }, h(PurgePanel, { targets, owner, onClose })),
    });
  }

  function openCommand(context) {
    if (!enabled || closeCommandDialog) return;
    const { Alert } = valenced.react.ReactNative;
    const owner = accountId();
    const targets = getTargets(context);
    if (!targets || !owner) {
      Alert.alert("Purge My Messages", "Open a chat while signed in, then try again.");
      return;
    }

    const { createElement: h } = valenced.react.React;
    const alerts = valenced.discord.actions.AlertActionCreators;
    const onDismiss = () => {
      if (activeTask?.dialogClose === close) activeTask.stop();
      if (closeCommandDialog === close) closeCommandDialog = null;
    };
    function close() {
      onDismiss();
      alerts.dismissAlert?.(DIALOG_KEY);
    }

    try {
      closeCommandDialog = close;
      alerts.openAlert(DIALOG_KEY, h(CommandDialog, { targets, owner, onClose: close }), onDismiss);
    } catch {
      onDismiss();
      Alert.alert("Purge My Messages", "Open this plugin’s settings to preview a purge.");
    }
  }

  function SettingsComponent() {
    const { createElement: h, useState } = valenced.react.React;
    const { ScrollView } = valenced.react.ReactNative;
    const { Text } = valenced.discord.design.Design;
    const [selection] = useState(() => ({ targets: getTargets(), owner: accountId() }));

    return h(ScrollView, {
      style: { flex: 1 },
      contentContainerStyle: { padding: 16, gap: 12 },
      keyboardShouldPersistTaps: "handled",
    },
    h(Text, { color: "text-default" }, "Run /purge-mine in a chat to choose where to purge. You can also use your last opened chat below."),
    enabled && selection.targets && selection.owner
      ? h(PurgePanel, selection)
      : h(Text, { color: "text-default" }, "Open a chat first, then return to these settings."));
  }

  const description = "Preview and delete your messages or bot replies you triggered.";
  const command = {
    id: COMMAND_ID,
    applicationId: "-1",
    type: 1,
    inputType: 0,
    name: COMMAND_NAME,
    displayName: COMMAND_NAME,
    untranslatedName: COMMAND_NAME,
    description,
    displayDescription: description,
    untranslatedDescription: description,
    options: [],
    shouldHide: () => !enabled,
    execute(_options, context) {
      try {
        openCommand(context);
      } catch {
        valenced.react.ReactNative?.Alert?.alert("Purge My Messages", "Open the plugin’s settings to preview a purge.");
      }
    },
  };

  return {
    default: plugin({
      start({ cleanup }) {
        enabled = true;
        const { getModules, filters } = valenced.modules.finders;
        const { instead } = valenced.patcher;

        cleanup(getModules(filters.withProps("getBuiltInCommands"), builtIns => {
          if (!enabled) return;
          try {
            const unpatch = instead(builtIns, "getBuiltInCommands", function (args, original) {
              const commands = Reflect.apply(original, this, args);
              const types = Array.isArray(args[0]) ? args[0] : [args[0]];
              if (!enabled || !types.includes(1) || !Array.isArray(commands)) return commands;
              if (commands.some(item => item?.id === COMMAND_ID || item?.name === COMMAND_NAME)) return commands;
              return commands.concat(command);
            });
            cleanup(unpatch);
          } catch (error) {
            console.warn("[Purge My Messages] Chat command unavailable", error);
          }
        }, { max: 1 }));
      },
      stop() {
        enabled = false;
        activeTask?.stop();
        closeCommandDialog?.();
      },
      SettingsComponent,
    }),
  };
})()

