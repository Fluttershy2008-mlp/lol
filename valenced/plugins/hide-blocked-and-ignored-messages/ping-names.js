/* SPDX-License-Identifier: CC0-1.0 */
// Notification Center has its own message records. Keep IDs, tap targets,
// pagination and the underlying Discord user/message objects intact.
function createPingNames(V, isFilteredUser, mentions) {
  const { React } = V.metro.common;
  const storage = V.plugin.storage;
  const alias = 'Hidden user';
  const nameKeys = ['username', 'globalName', 'global_name', 'displayName', 'display_name', 'nick', 'nickname'];
  const senderKeys = ['authorName', 'author_name', 'senderName', 'sender_name', 'message_author_username', 'messageAuthorUsername'];
  const ids = new Map();
  let cache = new WeakMap();
  const enabled = () => storage.hidePingNames !== false || storage.removeMentions !== false;
  function clear() { cache = new WeakMap(); ids.clear(); }
  function hidden(id) {
    if (!id) return false;
    const answer = isFilteredUser(id);
    if (ids.size < 4096) ids.set(id, answer);
    return answer;
  }
  function changed() {
    for (const [id, before] of ids) if (isFilteredUser(id) !== before) return true;
    return ids.size === 4096;
  }

  // Preserve MessageRecord and UserRecord methods, including on frozen rows.
  function copy(source, changes) {
    const keys = Object.keys(changes).filter(key => source[key] !== changes[key]);
    if (!keys.length) return source;
    const descriptors = Object.getOwnPropertyDescriptors(source);
    for (const key of keys) descriptors[key] = {
      value: changes[key], writable: true, configurable: true, enumerable: descriptors[key]?.enumerable ?? true,
    };
    return Object.create(Object.getPrototypeOf(source), descriptors);
  }
  function mask(source, keys, changes = {}) {
    for (const key of keys) if (typeof source[key] === 'string' && source[key]) changes[key] = alias;
    return copy(source, changes);
  }
  function namesFor(person, id, guild, set) {
    const collect = user => {
      for (const key of nameKeys) if (typeof user?.[key] === 'string' && user[key]) set.add(user[key]);
    };
    collect(person);
    try { collect(V.metro.findByStoreName('UserStore')?.getUser?.(id)); } catch {}
    try { if (guild) collect(V.metro.findByStoreName('GuildMemberStore')?.getMember?.(guild, id)); } catch {}
  }
  function prepare(entry) {
    if (!enabled() || !entry || typeof entry !== 'object') return;
    if (cache.has(entry)) return cache.get(entry);
    const m = entry.message ?? entry;
    if (typeof m !== 'object' || !(m.channel_id ?? m.channelId ?? entry.message_channel_id
      ?? entry.messageChannelId ?? entry.channel_id ?? entry.channelId)) return;
    if (/reaction|friend|follow|invite|scheduled|quest/i.test(String(entry.notification_type ?? entry.type))) return;
    const guild = m.guild_id ?? m.guildId ?? entry.guild_id ?? entry.guildId;
    const author = m.author ?? entry.message_author ?? entry.messageAuthor ?? entry.author ?? entry.sender ?? entry.user;
    const authorId = m.author?.id ?? m.author_id ?? m.authorId ?? entry.message_author_id ?? entry.messageAuthorId
      ?? author?.id ?? entry.senderId ?? entry.sender_id ?? entry.author_id ?? entry.authorId;
    const hideSender = storage.hidePingNames !== false && hidden(authorId);
    const tags = new Set(), sender = new Set(), hiddenTags = new Set();
    const tag = user => {
      const id = typeof user === 'string' ? user : user?.id;
      if (!id || hiddenTags.has(id) || !hidden(id)) return;
      hiddenTags.add(id);
      namesFor(user, id, guild, tags);
    };
    if (storage.removeMentions !== false) {
      if (Array.isArray(m.mentions)) m.mentions.forEach(tag);
      // A notification can arrive before the mentions array has hydrated.
      for (const content of [m.content, entry.body, entry.message_content]) {
        if (typeof content !== 'string') continue;
        const tokens = /<@!?(\d+)>/g;
        let match;
        while ((match = tokens.exec(content))) tag(match[1]);
      }
    }
    if (!hideSender && !hiddenTags.size) { cache.set(entry, null); return; }
    if (hideSender) {
      namesFor(author, authorId, guild, sender);
      if (m.member?.nick) sender.add(m.member.nick);
      for (const key of senderKeys) if (entry[key]) sender.add(entry[key]);
    }

    // Formatted previews can contain resolved names instead of <@id>. Only
    // remove whole tags belonging to IDs in this message, never plain prose.
    const longestFirst = (a, b) => b.length - a.length;
    const tagNames = [...tags].sort(longestFirst);
    const senderNames = [...sender].sort(longestFirst);
    function clean(value, header) {
      if (typeof value !== 'string') return value;
      let text = value;
      if (header && hideSender) {
        for (const name of senderNames) {
          if (text === name || text.startsWith(name + ' ')) { text = alias + text.slice(name.length); break; }
        }
      }
      if (!hiddenTags.size || !text.includes('@')) return text;
      text = text.replace(/<@!?(\d+)>[ \t]?/g, (token, id) => hiddenTags.has(id) ? '' : token);
      for (const name of tagNames) {
        if (!text.includes('@' + name) || name === 'everyone' || name === 'here') continue;
        const pieces = text.split('@' + name);
        text = pieces[0];
        for (const tail of pieces.slice(1)) {
          const left = !text || /[\s([{"'“]$/.test(text);
          const right = !tail || /^(?:[\s,!?;:)=\]}"'”]|\.(?:\s|$))/.test(tail);
          text += left && right ? tail.replace(/^[ \t]/, '') : '@' + name + tail;
        }
      }
      return text;
    }
    function fields(record) {
      const changes = {};
      if (hideSender) {
        for (const key of ['author', 'user', 'sender', 'message_author', 'messageAuthor']) {
          const person = record[key];
          if (person?.id === authorId) changes[key] = mask(person, nameKeys);
        }
        if (record.member && typeof record.member === 'object') {
          const user = record.member.user;
          changes.member = mask(record.member, ['nick', 'nickname'],
            user?.id === authorId ? { user: mask(user, nameKeys) } : {});
        }
        for (const key of senderKeys) if (record[key]) changes[key] = alias;
      }
      for (const key of ['title', 'accessibilityLabel', 'body', 'preview', 'content', 'message_content']) {
        if (typeof record[key] === 'string') changes[key] = clean(record[key], key === 'title' || key === 'accessibilityLabel');
      }
      return changes;
    }
    const message = copy(mentions.project(m), fields(m));
    const view = entry === m ? message : copy(entry, { ...fields(entry), message });
    const info = { view, clean, hiddenTags };
    cache.set(entry, info);
    if (view !== entry) cache.set(view, info);
    return info;
  }
  function project(entry) {
    try { return prepare(entry)?.view ?? entry; } catch { return entry; }
  }
  function list(rows, suppressed) {
    let view;
    rows.forEach((row, index) => {
      const skip = suppressed?.(row);
      const item = skip ? undefined : project(row);
      if (!view && (skip || row !== item)) view = rows.slice(0, index);
      if (view && !skip) view.push(item);
    });
    return view ?? rows;
  }

  // A native row may resolve its title again from UserStore or a guild nick.
  // Only walk that notification's rendered text. Leave links and handlers alone.
  function render(element, entry, key) {
    try {
      const info = prepare(entry);
      if (!info || !React.isValidElement(element)) return element;
      function visit(node, depth) {
        if (depth > 10) return node;
        if (typeof node === 'string') return info.clean(node, true);
        if (Array.isArray(node)) {
          const children = node.map(child => visit(child, depth + 1));
          return children.some((child, i) => child !== node[i]) ? children : node;
        }
        if (!React.isValidElement(node)) return node;
        const props = node.props, changes = {};
        if (depth === 0 && key && props[key] !== info.view) changes[key] = info.view;
        if (depth && info.hiddenTags.has(props.userId ?? props.user?.id)
          && ((typeof props.children === 'string' && props.children.startsWith('@'))
            || /UserMention/.test(node.type?.displayName ?? node.type?.name))) return null;
        for (const prop of ['accessibilityLabel', 'title', 'text', 'children']) {
          if (props[prop] === undefined) continue;
          const value = prop === 'children' ? visit(props.children, depth + 1) : info.clean(props[prop], true);
          if (value !== props[prop]) changes[prop] = value;
        }
        return Object.keys(changes).length ? React.cloneElement(node, changes) : node;
      }
      return visit(element, 0);
    } catch { return element; }
  }
  return { enabled, clear, changed, project, list, render };
}
