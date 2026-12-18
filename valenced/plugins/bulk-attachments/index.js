(function () {
  /* Bulk Attachments for Valenced | GPL-3.0-or-later */
  var module = {
    exports: {}
  };
  "use strict";
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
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
      enumerable: true
    });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      var _loop = function (key) {
        if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
          get: () => from[key],
          enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
        });
      };
      for (var key of __getOwnPropNames(from)) {
        _loop(key);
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
    enumerable: true
  }) : target, mod));
  var __toCommonJS = mod => __copyProps(__defProp({}, "__esModule", {
    value: true
  }), mod);

  // valenced:@valenced/discord/actions
  var require_actions = __commonJS({
    "valenced:@valenced/discord/actions"(exports) {
      "use strict";

      Object.defineProperty(exports, "ActionSheetActionCreators", {
        enumerable: true,
        get: () => valenced.discord.actions.ActionSheetActionCreators
      });
      Object.defineProperty(exports, "AlertActionCreators", {
        enumerable: true,
        get: () => valenced.discord.actions.AlertActionCreators
      });
      Object.defineProperty(exports, "ToastActionCreators", {
        enumerable: true,
        get: () => valenced.discord.actions.ToastActionCreators
      });
    }
  });

  // valenced:@valenced/discord/design
  var require_design = __commonJS({
    "valenced:@valenced/discord/design"(exports) {
      "use strict";

      Object.defineProperty(exports, "Design", {
        enumerable: true,
        get: () => valenced.discord.design.Design
      });
    }
  });

  // valenced:@valenced/modules/finders
  var require_finders = __commonJS({
    "valenced:@valenced/modules/finders"(exports) {
      "use strict";

      Object.defineProperty(exports, "getModules", {
        enumerable: true,
        get: () => valenced.modules.finders.getModules
      });
      Object.defineProperty(exports, "lookupModule", {
        enumerable: true,
        get: () => valenced.modules.finders.lookupModule
      });
    }
  });

  // valenced:@valenced/discord/utils/modules/finders
  var require_finders2 = __commonJS({
    "valenced:@valenced/discord/utils/modules/finders"(exports) {
      "use strict";

      Object.defineProperty(exports, "getModuleWithImportedPath", {
        enumerable: true,
        get: () => valenced.discord.utils.modules.finders.getModuleWithImportedPath
      });
    }
  });

  // valenced:@valenced/discord/common/flux
  var require_flux = __commonJS({
    "valenced:@valenced/discord/common/flux"(exports) {
      "use strict";

      Object.defineProperty(exports, "Dispatcher", {
        enumerable: true,
        get: () => valenced.discord.common.flux.Dispatcher
      });
    }
  });

  // valenced:@valenced/discord/flux
  var require_flux2 = __commonJS({
    "valenced:@valenced/discord/flux"(exports) {
      "use strict";

      Object.defineProperty(exports, "Stores", {
        enumerable: true,
        get: () => valenced.discord.flux.Stores
      });
    }
  });

  // valenced:@valenced/modules/finders/filters
  var require_filters = __commonJS({
    "valenced:@valenced/modules/finders/filters"(exports) {
      "use strict";

      Object.defineProperty(exports, "createFilterGenerator", {
        enumerable: true,
        get: () => valenced.modules.finders.filters.createFilterGenerator
      });
      Object.defineProperty(exports, "withName", {
        enumerable: true,
        get: () => valenced.modules.finders.filters.withName
      });
      Object.defineProperty(exports, "withProps", {
        enumerable: true,
        get: () => valenced.modules.finders.filters.withProps
      });
    }
  });

  // valenced:@valenced/patcher
  var require_patcher = __commonJS({
    "valenced:@valenced/patcher"(exports) {
      "use strict";

      Object.defineProperty(exports, "instead", {
        enumerable: true,
        get: () => valenced.patcher.instead
      });
    }
  });

  // valenced:@valenced/utils/discord
  var require_discord = __commonJS({
    "valenced:@valenced/utils/discord"(exports) {
      "use strict";

      Object.defineProperty(exports, "lookupGeneratedIconComponent", {
        enumerable: true,
        get: () => valenced.utils.discord.lookupGeneratedIconComponent
      });
    }
  });

  // valenced:react
  var require_react = __commonJS({
    "valenced:react"(exports) {
      "use strict";

      Object.defineProperty(exports, "cloneElement", {
        enumerable: true,
        get: () => valenced.react.React.cloneElement
      });
      Object.defineProperty(exports, "isValidElement", {
        enumerable: true,
        get: () => valenced.react.React.isValidElement
      });
      Object.defineProperty(exports, "useRef", {
        enumerable: true,
        get: () => valenced.react.React.useRef
      });
      Object.defineProperty(exports, "useState", {
        enumerable: true,
        get: () => valenced.react.React.useState
      });
    }
  });

  // valenced:react-native
  var require_react_native = __commonJS({
    "valenced:react-native"(exports) {
      "use strict";

      Object.defineProperty(exports, "View", {
        enumerable: true,
        get: () => valenced.react.ReactNative.View
      });
    }
  });

  // valenced:react/jsx-runtime
  var require_jsx_runtime = __commonJS({
    "valenced:react/jsx-runtime"(exports) {
      "use strict";

      Object.defineProperty(exports, "Fragment", {
        enumerable: true,
        get: () => valenced.react.ReactJSXRuntime.Fragment
      });
      Object.defineProperty(exports, "jsx", {
        enumerable: true,
        get: () => valenced.react.ReactJSXRuntime.jsx
      });
      Object.defineProperty(exports, "jsxs", {
        enumerable: true,
        get: () => valenced.react.ReactJSXRuntime.jsxs
      });
    }
  });

  // source/index.tsx
  var index_exports = {};
  __export(index_exports, {
    default: () => index_default
  });
  module.exports = __toCommonJS(index_exports);
  var import_actions2 = __toESM(require_actions());
  var import_design = __toESM(require_design());
  var import_finders4 = __toESM(require_finders());
  var import_finders5 = __toESM(require_finders2());

  // source/native-grid.ts
  var import_actions = __toESM(require_actions());
  var import_flux2 = __toESM(require_flux());
  var import_flux3 = __toESM(require_flux2());
  var import_finders2 = __toESM(require_finders2());
  var import_finders3 = __toESM(require_finders());
  var import_filters2 = __toESM(require_filters());
  var import_patcher = __toESM(require_patcher());

  // source/uploads.ts
  var import_finders = __toESM(require_finders());
  var import_filters = __toESM(require_filters());
  var import_flux = __toESM(require_flux2());
  var MAX_FILES = 10;
  var RequestError = class extends Error {
    constructor(status, code) {
      super(status === 429 ? "Discord is rate limiting this chat. Wait a moment before retrying." : status === 403 ? "Discord denied permission for this upload." : status === 404 ? "This message or channel is no longer available." : status === 413 ? "These files are too large for this chat." : status ? `Discord rejected the request (HTTP ${status}).` : "Discord did not confirm the request. Check your connection.");
      this.status = status;
      this.code = code;
      if (code === 20016) this.message = "Slowmode is active. Wait for the chat cooldown before retrying.";
    }
  };
  function accountId() {
    var _a, _b, _c;
    var auth = import_flux.Stores.AuthenticationStore;
    var id = (_a = auth == null ? void 0 : auth.getId) == null ? void 0 : _a.call(auth);
    if (id) return id;
    var users = import_flux.Stores.UserStore;
    return (_c = (_b = users == null ? void 0 : users.getCurrentUser) == null ? void 0 : _b.call(users)) == null ? void 0 : _c.id;
  }
  function mayAttach(channel) {
    var _a, _b, _c, _d;
    if (((_a = channel.isPrivate) == null ? void 0 : _a.call(channel)) || channel.type === 1 || channel.type === 3) return true;
    var permissions = import_flux.Stores.PermissionStore;
    var inThread = (_c = (_b = channel.isThread) == null ? void 0 : _b.call(channel)) != null ? _c : [10, 11, 12].includes(channel.type);
    var canSend = BigInt(inThread ? "274877906944" : "2048");
    return ((_d = permissions == null ? void 0 : permissions.can) == null ? void 0 : _d.call(permissions, BigInt("32768"), channel)) === true && permissions.can(canSend, channel);
  }
  function canEdit(message, user) {
    var _a, _b;
    return !!message && ((_a = message.author) == null ? void 0 : _a.id) === user && (message.type === 0 || message.type === 19) && (Number((_b = message.flags) != null ? _b : 0) & 1 << 13) === 0 && Array.isArray(message.attachments);
  }
  async function pickFiles() {
    var [picker] = (0, import_finders.lookupModule)((0, import_filters.withProps)("handleDocumentSelection"));
    if (!picker) throw new Error("The Android file picker is unavailable in this Discord build.");
    var selection = await picker.handleDocumentSelection({
      pickMultiple: true
    });
    if (!(selection == null ? void 0 : selection.length)) return [];
    if (selection.some(file => !(file == null ? void 0 : file.uri))) throw new Error("Android could not open one of the selected files.");
    return selection;
  }
  function fileName(file) {
    return file.name || file.uri.split("/").pop() || "attachment";
  }
  function createUploader(channelId) {
    var _a, _b, _c, _d;
    var [cloud] = (0, import_finders.lookupModule)((0, import_filters.withProps)("CloudUpload"));
    var [platforms] = (0, import_finders.lookupModule)((0, import_filters.withProps)("UploadPlatform"));
    var [origins] = (0, import_finders.lookupModule)((0, import_filters.withProps)("UploadOrigin"));
    var [targets] = (0, import_finders.lookupModule)((0, import_filters.withProps)("UploadTargets", "getUploadTarget"));
    var platform = (_a = platforms == null ? void 0 : platforms.UploadPlatform) == null ? void 0 : _a.REACT_NATIVE;
    var origin = (_b = origins == null ? void 0 : origins.UploadOrigin) == null ? void 0 : _b.FILE_ATTACHMENT;
    var target = (_c = targets == null ? void 0 : targets.UploadTargets) == null ? void 0 : _c.MESSAGE_ATTACHMENT;
    if (typeof (cloud == null ? void 0 : cloud.CloudUpload) !== "function" || platform == null || origin == null) {
      throw new Error("Discord\u2019s attachment uploader is unavailable in this build.");
    }
    var sizeLimit = target == null ? void 0 : (_d = targets == null ? void 0 : targets.getUploadTarget(target)) == null ? void 0 : _d.getMaxFileSize(channelId);
    return (file, index, signal) => {
      var _a2;
      var filename = fileName(file);
      if (file.size && sizeLimit && file.size > sizeLimit) {
        throw new Error(`${filename} exceeds Discord\u2019s file-size limit for this chat.`);
      }
      var item = {
        id: `bulk-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 8)}`,
        uri: file.uri,
        originalUri: file.uri,
        filename,
        mimeType: (_a2 = file.type) != null ? _a2 : void 0,
        channelId,
        platform,
        origin,
        target,
        file: file.size != null ? {
          size: file.size
        } : void 0
      };
      return uploadFile(new cloud.CloudUpload(item, channelId, index, false), filename, index, signal);
    };
  }
  function uploadFile(upload, filename, index, signal) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new Error("Upload cancelled."));
        return;
      }
      var finished = false;
      var finish = error => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
        upload.removeListener("complete", complete);
        upload.removeListener("error", failed);
        if (error) reject(error);else if (!upload.uploadedFilename) reject(new Error(`Discord returned no upload for ${filename}.`));else {
          var name = upload.filename || filename;
          resolve({
            id: String(index),
            filename: upload.spoiler && !name.startsWith("SPOILER_") ? `SPOILER_${name}` : name,
            uploaded_filename: upload.uploadedFilename
          });
        }
      };
      var abort = message => {
        var _a;
        try {
          (_a = upload.cancel) == null ? void 0 : _a.call(upload);
        } catch {}
        finish(new Error(message));
      };
      var cancel = () => abort("Upload cancelled.");
      var complete = () => finish();
      var failed = () => finish(new Error(`Could not upload ${filename}.`));
      var timer = setTimeout(() => abort(`Uploading ${filename} timed out.`), 15 * 60 * 1e3);
      signal.addEventListener("abort", cancel);
      upload.on("complete", complete);
      upload.on("error", failed);
      try {
        void Promise.resolve(upload.upload()).then(() => {
          if (upload.uploadedFilename) complete();
        }, failed);
      } catch {
        failed();
      }
    });
  }
  async function request(method, url, body) {
    var _a, _b, _c, _d, _e, _f, _g;
    var [module2] = (0, import_finders.lookupModule)((0, import_filters.withProps)("HTTP", "getAPIBaseURL"));
    var http = module2 == null ? void 0 : module2.HTTP;
    if (typeof (http == null ? void 0 : http[method]) !== "function") throw new Error("Discord\u2019s message client is unavailable in this build.");
    var response;
    try {
      response = await http[method]({
        url,
        body,
        failImmediatelyWhenRateLimited: true
      });
    } catch (error) {
      var failure = error;
      throw new RequestError((_b = failure == null ? void 0 : failure.status) != null ? _b : (_a = failure == null ? void 0 : failure.response) == null ? void 0 : _a.status, (_f = (_c = failure == null ? void 0 : failure.body) == null ? void 0 : _c.code) != null ? _f : (_e = (_d = failure == null ? void 0 : failure.response) == null ? void 0 : _d.body) == null ? void 0 : _e.code);
    }
    if (!response || response.ok === false || !Number.isInteger(response.status) || response.status < 200 || response.status >= 300) {
      throw new RequestError(response == null ? void 0 : response.status, (_g = response == null ? void 0 : response.body) == null ? void 0 : _g.code);
    }
    return response.body;
  }

  // source/native-grid.ts
  var DRAFT_LIMIT = 100;
  var CHANNEL_DRAFT = 0;
  var CHAT_DRAFT_PATH = "modules/media_keyboard/native/components/useMediaKeyboardConfig.tsx";
  var UPLOAD_DISABLED_PATH = "modules/media_keyboard/native/useUploadDisabled.tsx";
  var MESSAGE_ACTIONS_PATH = "actions/MessageActionCreators.tsx";
  function draftUploads(channelId) {
    var _a;
    var store = import_flux3.Stores.UploadAttachmentStore;
    return (_a = store == null ? void 0 : store.getUploads(channelId, CHANNEL_DRAFT)) != null ? _a : [];
  }
  function findChannel(id) {
    var store = import_flux3.Stores.ChannelStore;
    return store == null ? void 0 : store.getChannel(id);
  }
  function setDraft(channelId, uploads) {
    return {
      type: "UPLOAD_ATTACHMENT_SET_UPLOADS",
      channelId,
      draftType: CHANNEL_DRAFT,
      uploads
    };
  }
  function statusToast(text, variant = "default") {
    import_actions.ToastActionCreators.open("bulk-attachments-photo-grid", {
      text,
      variant
    });
  }
  function restoreDraft(channelId, remaining) {
    if (!remaining.length) return;
    var current = draftUploads(channelId);
    var seen = new Set(current.map(upload => {
      var _a;
      return (_a = upload.id) != null ? _a : upload;
    }));
    var missing = remaining.filter(upload => {
      var _a;
      return !seen.has((_a = upload.id) != null ? _a : upload);
    });
    if (missing.length) void import_flux2.Dispatcher.dispatch(setDraft(channelId, [...missing, ...current]));
  }
  function serverError(response) {
    var _a;
    return new RequestError(response == null ? void 0 : response.status, (_a = response == null ? void 0 : response.body) == null ? void 0 : _a.code);
  }
  function enableNativeGrid(cleanup, reportError) {
    var _a;
    var running = true;
    var sendReady = false;
    var draftReady = false;
    var sending = /* @__PURE__ */new Set();
    cleanup(() => {
      running = false;
    });
    var canUseBulkDraft = channel => running && sendReady && draftReady && mayAttach(channel);
    function patchSend(actions) {
      if (sendReady || typeof (actions == null ? void 0 : actions._sendMessage) !== "function") return;
      cleanup((0, import_patcher.instead)(actions, "_sendMessage", function (args, original) {
        var [channelId, message, options] = args;
        var uploads = options == null ? void 0 : options.attachmentsToUpload;
        var existingCount = Array.isArray(options == null ? void 0 : options.attachments) ? options.attachments.length : 0;
        if (!uploads || uploads.length + existingCount <= MAX_FILES || existingCount > MAX_FILES) {
          return Reflect.apply(original, this, args);
        }
        var identity = accountId();
        var firstCount = MAX_FILES - existingCount;
        var totalBatches = 1 + Math.ceil((uploads.length - firstCount) / MAX_FILES);
        var send = original.bind(this);
        return (async () => {
          if (sending.has(channelId)) {
            restoreDraft(channelId, uploads);
            statusToast("Finish sending the current photo selection first.", "critical");
            return;
          }
          sending.add(channelId);
          var offset = 0;
          var sent = 0;
          var first;
          var inFlight = 0;
          var uploadFailed = false;
          try {
            while (offset < uploads.length) {
              if (!running || !identity || accountId() !== identity) {
                throw new Error("Bulk sending stopped.");
              }
              var batch = uploads.slice(offset, offset + (sent === 0 ? firstCount : MAX_FILES));
              for (var [index, upload] of batch.entries()) {
                if ("reactNativeFileIndex" in upload) upload.reactNativeFileIndex = index;
              }
              inFlight = batch.length;
              uploadFailed = false;
              var markUploadFailure = (...failure) => {
                var _a2;
                uploadFailed = true;
                if (sent === 0) (_a2 = options.onAttachmentUploadError) == null ? void 0 : _a2.call(options, ...failure);
              };
              var result = sent === 0 ? await send(channelId, message, {
                ...options,
                attachmentsToUpload: batch,
                onAttachmentUploadError: markUploadFailure
              }) : await send(channelId, {
                content: "",
                tts: false,
                invalidEmojis: [],
                validNonShortcutEmojis: []
              }, {
                location: options.location,
                scheduledTimestamp: options.scheduledTimestamp,
                doNotNotifyOnError: true,
                attachmentsToUpload: batch,
                onAttachmentUploadError: markUploadFailure
              });
              if (!result || result.ok === false || result.ok !== true && !(result.status && result.status >= 200 && result.status < 300)) {
                throw serverError(result);
              }
              if (sent === 0) first = result;
              offset += batch.length;
              inFlight = 0;
              sent++;
            }
          } catch (error) {
            var response = error;
            var confirmedRejection = (response == null ? void 0 : response.status) && response.status >= 400 && response.status < 500 && response.status !== 408;
            var uncertain = inFlight > 0 && !confirmedRejection && !uploadFailed;
            var unsent = uploads.slice(offset + (uncertain ? inFlight : 0));
            if (accountId() === identity) restoreDraft(channelId, unsent);
            var detail = error instanceof Error ? error.message : serverError(response).message;
            statusToast(`Sent ${sent} of ${totalBatches} messages. ${detail}` + (uncertain ? " Check the chat for the last batch." : "") + (unsent.length ? ` ${unsent.length} unsent files are back in the draft.` : ""), "critical");
          } finally {
            sending.delete(channelId);
          }
          return first;
        })();
      }));
      sendReady = true;
    }
    cleanup((0, import_finders2.getModuleWithImportedPath)(MESSAGE_ACTIONS_PATH, module2 => patchSend(module2.default)), (0, import_finders3.getModules)((0, import_filters2.withProps)("_sendMessage", "sendMessage", "getSendMessageOptionsForReply"), patchSend, {
      max: 1
    }));
    if (typeof ((_a = import_flux2.Dispatcher) == null ? void 0 : _a.dispatch) === "function") {
      cleanup((0, import_patcher.instead)(import_flux2.Dispatcher, "dispatch", function (args, original) {
        var [event] = args;
        if (event.type !== "UPLOAD_ATTACHMENT_ADD_FILES" || event.draftType !== CHANNEL_DRAFT || !sendReady || typeof event.channelId !== "string" || !Array.isArray(event.files)) {
          return Reflect.apply(original, this, args);
        }
        var channelId = event.channelId;
        var current = draftUploads(channelId);
        if (current.length + event.files.length <= MAX_FILES) return Reflect.apply(original, this, args);
        var channel = findChannel(channelId);
        if (!channel || !canUseBulkDraft(channel)) return Reflect.apply(original, this, args);
        try {
          var [module2] = (0, import_finders3.lookupModule)((0, import_filters2.withProps)("CloudUpload"));
          var CloudUpload = module2 == null ? void 0 : module2.CloudUpload;
          if (typeof CloudUpload !== "function") return Reflect.apply(original, this, args);
          var count = Math.max(0, DRAFT_LIMIT - current.length);
          if (event.files.length > count) statusToast(`This draft can hold ${DRAFT_LIMIT} files.`, "critical");
          if (count === 0) return Promise.resolve();
          var additional = event.files.slice(0, count).map((item, index) => new CloudUpload(item, channelId, current.length + index, event.allowOptimization === true ? true : void 0));
          return Reflect.apply(original, this, [setDraft(channelId, [...current, ...additional])]);
        } catch (error) {
          reportError(error);
          statusToast("Could not add more photos to the draft.", "critical");
          return Promise.resolve();
        }
      }));
      draftReady = true;
    }
    var pickerModules = /* @__PURE__ */new WeakSet();
    function watchPicker(path, name, patch) {
      function attach(module2) {
        if (typeof module2.default !== "function" || pickerModules.has(module2)) return;
        pickerModules.add(module2);
        cleanup(patch(module2));
      }
      cleanup((0, import_finders2.getModuleWithImportedPath)(path, attach), (0, import_finders3.getModules)((0, import_filters2.withName)(name), module2 => attach(module2), {
        returnNamespace: true,
        max: 1
      }));
    }
    watchPicker(CHAT_DRAFT_PATH, "useMediaKeyboardConfig", module2 => (0, import_patcher.instead)(module2, "default", function (args, original) {
      var _a2;
      var config = Reflect.apply(original, this, args);
      var channel = (_a2 = args[0]) == null ? void 0 : _a2.channel;
      if ((config == null ? void 0 : config.draftType) !== CHANNEL_DRAFT || !config.disableWhenReachedLimit || !channel || !canUseBulkDraft(channel)) {
        return config;
      }
      var count = draftUploads(channel.id).length;
      return {
        ...config,
        uploadLimit: DRAFT_LIMIT,
        uploadDisabled: count >= MAX_FILES ? count >= DRAFT_LIMIT : config.uploadDisabled
      };
    }));
    watchPicker(UPLOAD_DISABLED_PATH, "useUploadDisabled", module2 => (0, import_patcher.instead)(module2, "default", function (args, original) {
      var disabled = Reflect.apply(original, this, args);
      var channel = args[0];
      if (!channel || !canUseBulkDraft(channel)) return disabled;
      var count = draftUploads(channel.id).length;
      return count >= MAX_FILES ? count >= DRAFT_LIMIT : disabled;
    }));
  }

  // source/index.tsx
  var import_filters3 = __toESM(require_filters());
  var import_patcher2 = __toESM(require_patcher());
  var import_discord = __toESM(require_discord());
  var import_react = __toESM(require_react());
  var import_react_native = __toESM(require_react_native());
  var import_jsx_runtime = __toESM(require_jsx_runtime());
  var ALERT_KEY = "bulk-attachments-dialog";
  function rewriteFirst(tree, match, rewrite) {
    var changed = false;
    var walk = value => {
      if (changed) return value;
      if (Array.isArray(value)) {
        var updated = value.map(walk);
        return changed ? updated : value;
      }
      if (!(0, import_react.isValidElement)(value)) return value;
      if (match(value)) {
        changed = true;
        return rewrite(value);
      }
      var next = walk(value.props.children);
      return next === value.props.children ? value : (0, import_react.cloneElement)(value, {
        children: next
      });
    };
    return walk(tree);
  }
  function pluralize(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
  }
  function checkJob(job) {
    if (job.controller.signal.aborted) throw new Error("Upload cancelled.");
    if (accountId() !== job.userId) throw new Error("Your Discord account changed. Start a new upload.");
    if (!mayAttach(job.channel)) throw new Error("You need permission to send messages and attach files in this chat.");
  }
  function toast(text, variant) {
    import_actions2.ToastActionCreators.open("bulk-attachments-status", {
      text,
      variant
    });
  }
  function targetPath(target) {
    var path = `/channels/${target.channel.id}/messages`;
    return target.message ? `${path}/${target.message.id}` : path;
  }
  function checkEdit(message, target, count) {
    if (!canEdit(message, target.userId)) throw new Error("This message can no longer accept attachments.");
    var free = MAX_FILES - message.attachments.length;
    if (free <= 0) throw new Error("This message already has 10 attachments.");
    if (count > free) {
      throw new Error(`This message has room for only ${pluralize(free, "more attachment")}. Choose fewer files.`);
    }
    return message.attachments.map(({
      id,
      filename,
      description
    }) => ({
      id,
      filename,
      description
    }));
  }
  function nonce() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
  }
  function messageFor(error) {
    return error instanceof Error ? error.message : "Could not finish the upload.";
  }
  function UploadDialog({
    job,
    selection,
    onClose
  }) {
    var [caption, setCaption] = (0, import_react.useState)("");
    var [status, setStatus] = (0, import_react.useState)("");
    var [error, setError] = (0, import_react.useState)("");
    var [busy, setBusy] = (0, import_react.useState)(false);
    var [editUnconfirmed, setEditUnconfirmed] = (0, import_react.useState)(false);
    var lock = (0, import_react.useRef)(false);
    var batches = (0, import_react.useRef)({
      batch: 0,
      nonce: ""
    });
    var uploaded = (0, import_react.useRef)([]);
    var {
      channel,
      message,
      controller
    } = job;
    var totalBatches = message ? 1 : Math.ceil(selection.length / MAX_FILES);
    var path = targetPath(job);
    var {
      AlertModal,
      AlertActionButton,
      Text,
      TextInput
    } = import_design.Design;
    async function send() {
      var _a;
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      setError("");
      setStatus("Preparing upload\u2026");
      var progress = batches.current;
      try {
        checkJob(job);
        var upload = createUploader(channel.id);
        if (message) {
          var before = await request("get", path);
          checkEdit(before, job, selection.length);
        }
        while (progress.batch < totalBatches) {
          checkJob(job);
          if (progress.attemptedAt && Date.now() - progress.attemptedAt >= 9e4) {
            throw new Error("A previous send was unconfirmed. Check the chat before sending those files again.");
          }
          var offset = progress.batch * MAX_FILES;
          var files = selection.slice(offset, offset + MAX_FILES);
          for (var i = uploaded.current.length; i < files.length; i++) {
            setStatus(`Uploading ${offset + i + 1} of ${selection.length}\u2026`);
            uploaded.current.push(await upload(files[i], i, controller.signal));
          }
          checkJob(job);
          if (message) {
            var latest = await request("get", path);
            var existing = checkEdit(latest, job, files.length);
            checkJob(job);
            setStatus("Adding attachments\u2026");
            try {
              await request("patch", path, {
                attachments: [...existing, ...uploaded.current]
              });
            } catch (failure) {
              if (failure instanceof RequestError && (!failure.status || failure.status === 408 || failure.status >= 500)) {
                setEditUnconfirmed(true);
                throw new Error("Discord did not confirm the edit. Check the message before adding these files again.");
              }
              throw failure;
            }
          } else {
            if (!progress.nonce) progress.nonce = nonce();
            if (progress.caption === void 0) progress.caption = caption;
            setStatus(`Sending message ${progress.batch + 1} of ${totalBatches}\u2026`);
            (_a = progress.attemptedAt) != null ? _a : progress.attemptedAt = Date.now();
            try {
              var result = await request("post", path, {
                content: progress.batch === 0 ? progress.caption : "",
                allowed_mentions: {
                  parse: []
                },
                attachments: uploaded.current,
                nonce: progress.nonce,
                enforce_nonce: true
              });
              if (!(result == null ? void 0 : result.id)) throw new RequestError();
            } catch (failure) {
              if (failure instanceof RequestError && failure.status && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
                progress.attemptedAt = void 0;
              }
              throw failure;
            }
          }
          progress.batch++;
          progress.nonce = "";
          progress.attemptedAt = void 0;
          uploaded.current = [];
        }
        if (!controller.signal.aborted) {
          onClose();
          toast(message ? "Attachments added." : `Sent ${pluralize(selection.length, "file")} in ${pluralize(totalBatches, "message")}.`, "success");
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setStatus("");
          var completed = progress.batch;
          setError(completed ? `Sent ${completed} of ${totalBatches} messages. ${messageFor(failure)}` : messageFor(failure));
        }
      } finally {
        lock.current = false;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    var summary = message ? `Add ${pluralize(selection.length, "file")} to this message?` : `Send ${pluralize(selection.length, "file")} in ${pluralize(totalBatches, "message")}${channel.name ? ` to #${channel.name}` : ""}?`;
    var button = error && !message ? "Retry remaining" : message ? "Add Attachments" : "Send";
    return /* @__PURE__ */(0, import_jsx_runtime.jsx)(AlertModal, {
      title: message ? "Add Attachments" : "Bulk Attachments",
      content: /* @__PURE__ */(0, import_jsx_runtime.jsxs)(import_react_native.View, {
        style: {
          gap: 12
        },
        children: [/* @__PURE__ */(0, import_jsx_runtime.jsx)(Text, {
          variant: "body-md/normal",
          children: summary
        }), /* @__PURE__ */(0, import_jsx_runtime.jsxs)(Text, {
          variant: "body-sm/normal",
          numberOfLines: 3,
          children: [selection.slice(0, 4).map(fileName).join(", "), selection.length > 4 ? ` and ${selection.length - 4} more` : ""]
        }), !message && batches.current.caption === void 0 && /* @__PURE__ */(0, import_jsx_runtime.jsx)(TextInput, {
          label: "Caption (optional)",
          placeholder: "Shown on the first message",
          value: caption,
          onChangeText: setCaption,
          maxLength: 2e3,
          multiline: true
        }), !!(status || error) && /* @__PURE__ */(0, import_jsx_runtime.jsx)(Text, {
          variant: "body-sm/normal",
          accessibilityLiveRegion: "polite",
          children: status || error
        })]
      }),
      actions: /* @__PURE__ */(0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, {
        children: [!editUnconfirmed && /* @__PURE__ */(0, import_jsx_runtime.jsx)(AlertActionButton, {
          text: button,
          loading: busy,
          disabled: busy,
          onPress: () => void send()
        }), /* @__PURE__ */(0, import_jsx_runtime.jsx)(AlertActionButton, {
          text: busy ? "Stop sending" : error ? "Close" : "Cancel",
          variant: "secondary",
          onPress: onClose
        })]
      })
    });
  }
  var cleanSession;
  function stop() {
    var clean = cleanSession;
    cleanSession = void 0;
    clean == null ? void 0 : clean();
  }
  var index_default = plugin({
    start({
      plugin: plugin2
    }) {
      stop();
      var active;
      var stopped = false;
      var cleanups = [];
      var dispose = callback => {
        try {
          callback();
        } catch (error) {
          plugin2.reportError(error);
        }
      };
      var cleanup = (...callbacks) => {
        for (var callback of callbacks) {
          if (typeof callback !== "function") continue;
          if (stopped) dispose(callback);else cleanups.push(callback);
        }
      };
      var close = (job, dismiss) => {
        if (active !== job) return;
        active = void 0;
        job.controller.abort();
        if (dismiss) import_actions2.AlertActionCreators.dismissAlert(ALERT_KEY);
      };
      var open = async (channel, message) => {
        if (stopped || active) return;
        var userId = accountId();
        if (!userId) return;
        var job = {
          channel,
          message,
          userId,
          controller: new AbortController()
        };
        active = job;
        var dialogOpened = false;
        try {
          checkJob(job);
          if (message && message.attachments.length >= MAX_FILES) {
            throw new Error("This message already has 10 attachments.");
          }
          var selection = await pickFiles();
          if (!selection.length || active !== job) return;
          checkJob(job);
          if (message) {
            var latest = await request("get", targetPath(job));
            checkEdit(latest, job, selection.length);
          }
          if (active !== job) return;
          import_actions2.AlertActionCreators.openAlert(ALERT_KEY, /* @__PURE__ */(0, import_jsx_runtime.jsx)(UploadDialog, {
            job,
            selection,
            onClose: () => close(job, true)
          }), () => close(job, false), {
            dismissable: false
          });
          dialogOpened = true;
        } catch (error) {
          if (active === job) toast(messageFor(error), "critical");
        } finally {
          if (!dialogOpened) close(job, false);
        }
      };
      cleanSession = () => {
        stopped = true;
        var job = active;
        if (job) dispose(() => close(job, true));
        for (var callback of cleanups.splice(0).reverse()) dispose(callback);
      };
      enableNativeGrid(cleanup, error => plugin2.reportError(error));
      var withChatActions = (0, import_filters3.createFilterGenerator)((_args, _id, value) => {
        var _a;
        return ((_a = value == null ? void 0 : value.type) == null ? void 0 : _a.displayName) === "ChatInputActions";
      }, () => "bulkAttachments.ChatInputActions");
      cleanup((0, import_finders4.getModules)(withChatActions(), component => {
        var chat = component;
        cleanup((0, import_patcher2.instead)(chat, "type", function (args, original) {
          var tree = Reflect.apply(original, this, args);
          var [{
            channel,
            canUpload
          }] = args;
          if (!channel || !canUpload) return tree;
          try {
            return rewriteFirst(tree, node => {
              var props = node.props;
              return props.triggerOnLongPress === true && Array.isArray(props.items);
            }, node => {
              var _a;
              return (0, import_react.cloneElement)(node, {
                items: [...((_a = node.props.items) != null ? _a : []), {
                  label: "Bulk Attachments",
                  IconComponent: (0, import_discord.lookupGeneratedIconComponent)("FileIcon"),
                  action: () => {
                    void open(channel);
                  }
                }]
              });
            });
          } catch (error) {
            plugin2.reportError(error);
            return tree;
          }
        }));
      }, {
        max: 1
      }));
      var patchedSheets = /* @__PURE__ */new WeakSet();
      var patchMessageSheet = module2 => {
        if (typeof module2.default !== "function" || patchedSheets.has(module2)) return;
        patchedSheets.add(module2);
        cleanup((0, import_patcher2.instead)(module2, "default", function (args, original) {
          var tree = Reflect.apply(original, this, args);
          var [{
            channel,
            message,
            onClose
          }] = args;
          try {
            var userId = accountId();
            if (!channel || !userId || !canEdit(message, userId)) return tree;
            var {
              ActionSheet,
              ActionSheetRow
            } = import_design.Design;
            var Row = ActionSheetRow;
            var row = /* @__PURE__ */(0, import_jsx_runtime.jsx)(ActionSheetRow.Group, {
              hasIcons: true,
              children: /* @__PURE__ */(0, import_jsx_runtime.jsx)(Row, {
                label: "Add Attachments",
                icon: /* @__PURE__ */(0, import_jsx_runtime.jsx)(ActionSheetRow.Icon, {
                  IconComponent: (0, import_discord.lookupGeneratedIconComponent)("FileIcon")
                }),
                onPress: () => {
                  if (onClose) onClose();else import_actions2.ActionSheetActionCreators.hideActionSheet();
                  void open(channel, message);
                }
              })
            }, "add-attachments");
            return rewriteFirst(tree, node => node.type === ActionSheet || "showGradient" in node.props && "header" in node.props, node => (0, import_react.cloneElement)(node, {
              children: [row, ...[node.props.children].flat()]
            }));
          } catch (error) {
            plugin2.reportError(error);
            return tree;
          }
        }));
      };
      cleanup((0, import_finders5.getModuleWithImportedPath)("modules/messages/native/long_press/LongPressMessageActionSheet.tsx", patchMessageSheet), (0, import_finders4.getModules)((0, import_filters3.withName)("LongPressMessageActionSheet"), module2 => patchMessageSheet(module2), {
        returnNamespace: true,
        max: 1
      }));
    },
    stop
  });
  return module.exports;
})();
