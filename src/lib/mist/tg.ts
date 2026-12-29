import type { TelegramClient } from "teleproto";

const CREDS_KEY = "mist-tg-creds";
const SESSION_KEY = "mist-tg-session";

export type Creds = { apiId: number; apiHash: string; phone?: string };

export type LiveRow = {
  key: string;
  title: string;
  preview: string;
  unread: number;
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  kind: "dm" | "group" | "channel";
  contact: boolean;
  bot: boolean;
  date: number;
  online: boolean;
};

export type LiveMsg = {
  id: number;
  out: boolean;
  from: string;
  text: string;
  media: string;
  visual: "" | "photo" | "video" | "animation";
  seconds?: number;
  date: number;
  replyId?: number;
  group: string;
  fileName: string;
  fileSize: string;
  links: { start: number; end: number; url: string }[];
  buttons: { text: string; url: string; data: string }[];
  comments: number;
  page?: { url: string; title: string; description: string; site: string };
  forward?: LiveForward;
};

export type LiveForward = {
  name: string;
  chatKey: string;
  messageId?: number;
};

type Ask = {
  onCode: (detail: string) => Promise<string>;
  onPassword: (hint?: string) => Promise<string>;
  onError: (err: unknown) => void;
};

let client: TelegramClient | null = null;
let pikpakBot: unknown = null;
let credSig = "";
const dialogs = new Map<string, AnyDialog>();
const rawMessages = new Map<string, AnyMsg>();
const blobUrls = new Map<string, string>();
const pinnedBlobs = new Set<string>();
const blobPinCount = new Map<string, number>();
type SharedFlight = {
  promise: Promise<string | null>;
  ac: AbortController;
  users: number;
};
const inflightMedia = new Map<string, Promise<string | null>>();
const sharedFlights = new Map<string, SharedFlight>();
const videoDownloads = new Map<string, AbortController>();
let selfId = "";

const MAX_TG_BLOBS = 260;

function trimTgBlobs() {
  if (blobUrls.size <= MAX_TG_BLOBS) return;
  for (const [key, url] of blobUrls) {
    if (blobUrls.size <= MAX_TG_BLOBS) break;
    if (pinnedBlobs.has(key)) continue;
    blobUrls.delete(key);
    URL.revokeObjectURL(url);
  }
}

export function holdTgMedia(cacheKey: string) {
  if (!cacheKey) return;
  blobPinCount.set(cacheKey, (blobPinCount.get(cacheKey) || 0) + 1);
  pinnedBlobs.add(cacheKey);
}

export function releaseTgMedia(cacheKey: string) {
  if (!cacheKey) return;
  const next = (blobPinCount.get(cacheKey) || 0) - 1;
  if (next > 0) {
    blobPinCount.set(cacheKey, next);
    return;
  }
  blobPinCount.delete(cacheKey);
  pinnedBlobs.delete(cacheKey);
  trimTgBlobs();
}

function clearMediaCache() {
  for (const controller of videoDownloads.values()) controller.abort();
  videoDownloads.clear();
  for (const flight of sharedFlights.values()) flight.ac.abort();
  sharedFlights.clear();
  rawMessages.clear();
  inflightMedia.clear();
  pinnedBlobs.clear();
  blobPinCount.clear();
  for (const url of blobUrls.values()) URL.revokeObjectURL(url);
  blobUrls.clear();
}

type AnyDialog = {
  id?: { toString(): string };
  title?: string;
  name?: string;
  message?: AnyMsg;
  date?: number;
  unreadCount: number;
  pinned: boolean;
  archived: boolean;
  isUser: boolean;
  isGroup: boolean;
  isChannel: boolean;
  entity?: unknown;
  inputEntity: unknown;
  dialog?: { notifySettings?: { muteUntil?: number } };
  markAsRead: () => Promise<boolean>;
  pin: (pinned?: boolean) => Promise<boolean>;
  archive: () => Promise<unknown>;
  unarchive: () => Promise<unknown>;
};

type DocAttr = { className?: string; voice?: boolean; roundMessage?: boolean; duration?: number; fileName?: string };
type Thumb = { className?: string; type?: string; size?: number; sizes?: number[]; w?: number; h?: number; bytes?: { length?: number } };

type AnyMsg = {
  id: number;
  out?: boolean;
  date?: number;
  message?: string;
  text?: string;
  peerId?: Peer;
  replyTo?: { replyToMsgId?: number };
  sender?: { firstName?: string; lastName?: string; title?: string };
  media?: {
    className?: string;
    photo?: { sizes?: Thumb[] };
    document?: { mimeType?: string; size?: { toString(): string } | number; attributes?: DocAttr[]; thumbs?: Thumb[] };
    webpage?: { className?: string; url?: string; displayUrl?: string; title?: string; description?: string; siteName?: string };
  };
  className?: string;
  replies?: { replies?: number; comments?: boolean };
  action?: unknown;
  groupedId?: { toString(): string } | string | number;
  entities?: { className?: string; offset?: number; length?: number; url?: string }[];
  replyMarkup?: { rows?: { buttons?: { className?: string; text?: string; url?: string; data?: unknown }[] }[] };
};

type Peer = { userId?: { toString(): string }; chatId?: { toString(): string }; channelId?: { toString(): string } };

type FwdHeader = {
  fromId?: Peer;
  fromName?: string;
  channelPost?: number;
  postAuthor?: string;
  savedFromPeer?: Peer;
  savedFromMsgId?: number;
  savedFromName?: string;
};

type NamedEntity = { title?: string; firstName?: string; lastName?: string; username?: string };

type MsgWithForward = AnyMsg & {
  fwdFrom?: FwdHeader;
  forward?: { chat?: NamedEntity; sender?: NamedEntity };
};

export function loadCreds(): Creds | null {
  try {
    const raw = localStorage.getItem(CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Creds;
    if (!parsed.apiId || !parsed.apiHash) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCreds(creds: Creds) {
  localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
}

export function humanize(err: unknown) {
  const coded = err as { errorMessage?: string; message?: string };
  const msg = `${coded.errorMessage ?? ""} ${coded.message ?? ""}`.trim() || String(err);
  if (/API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(msg)) return "api_id 或 api_hash 不對。到 my.telegram.org 核對。";
  if (/PHONE_NUMBER_INVALID|PHONE_NUMBER_BANNED/.test(msg)) return "電話號碼格式不對，要連國碼，例如 +852。";
  if (/PHONE_CODE_INVALID|PHONE_CODE_EMPTY/.test(msg)) return "驗證碼不對，請再輸入。";
  if (/PHONE_CODE_EXPIRED/.test(msg)) return "驗證碼過期了，請重新取得。";
  if (/PASSWORD_HASH_INVALID|Password is empty/.test(msg)) return "兩步驗證密碼不對。";
  if (/No account is registered/.test(msg)) return "這個號碼還沒有 Telegram 帳號。";
  if (/payment to send the login code|SentCodePaymentRequired/.test(msg)) return "這個號碼要官方 App 才能收驗證碼。";
  if (/login email/.test(msg)) return "這個帳號要先在官方 App 設定登入電郵。";
  if (/YOU_BLOCKED_USER|USER_IS_BLOCKED/.test(msg)) return "你封鎖了 @PikPak_Bot，請先解除封鎖。";
  if (/CHAT_FORWARDS_RESTRICTED|CHAT_SEND_PLAIN_FORBIDDEN/.test(msg)) return "這個對話不允許轉發。";
  if (/找不到 @PikPak_Bot/.test(msg)) return "找不到 @PikPak_Bot。請先在 Telegram 搜尋並開啟它。";
  const flood = msg.match(/FLOOD_WAIT_(\d+)/) ?? msg.match(/A wait of (\d+) seconds/);
  if (flood) return `操作太密，請等 ${flood[1]} 秒。`;
  if (/TIMEOUT|timeout|WebSocket|CONNECTION|Not connected|network/i.test(msg)) {
    return "連不上 Telegram。檢查網絡後再試。";
  }
  return msg || "連線失敗";
}

function ms(n?: number) {
  if (!n) return 0;
  return n > 1e12 ? n : n * 1000;
}

function peerKey(peer?: Peer) {
  if (!peer) return "";
  if (peer.channelId) return `-100${peer.channelId.toString()}`;
  if (peer.chatId) return `-${peer.chatId.toString()}`;
  if (peer.userId) return peer.userId.toString();
  return "";
}

function rowKey(d: AnyDialog) {
  return d.id?.toString() ?? "";
}

function classify(m: AnyMsg) {
  const attrs = m.media?.document?.attributes ?? [];
  const mime = m.media?.document?.mimeType ?? "";
  const cls = m.media?.className ?? "";
  if (attrs.some((a) => a.className === "DocumentAttributeSticker")) return { label: "貼圖", visual: "" as const };
  if (attrs.some((a) => a.className === "DocumentAttributeAudio" && a.voice)) return { label: "語音訊息", visual: "" as const };
  if (attrs.some((a) => a.className === "DocumentAttributeAnimated") || mime === "image/gif") {
    return { label: "動畫", visual: "animation" as const };
  }
  const video = attrs.find((a) => a.className === "DocumentAttributeVideo");
  if (video || mime.startsWith("video/")) {
    return {
      label: video?.roundMessage ? "視訊訊息" : "影片",
      visual: "video" as const,
      seconds: typeof video?.duration === "number" ? video.duration : undefined,
    };
  }
  if (cls.includes("Photo") || mime.startsWith("image/")) return { label: "相片", visual: "photo" as const };
  if (cls.includes("Document")) {
    const named = attrs.find((a) => a.className === "DocumentAttributeFilename")?.fileName || "";
    const torrent = /\.torrent$/i.test(named) || mime === "application/x-bittorrent";
    return { label: torrent ? "Torrent" : "檔案", visual: "" as const };
  }
  if (cls.includes("Geo") || cls.includes("Venue")) return { label: "位置", visual: "" as const };
  if (m.action) return { label: "服務訊息", visual: "" as const };
  if (cls.includes("WebPage")) return { label: "", visual: "" as const };
  if (m.media) return { label: "附件", visual: "" as const };
  return { label: "", visual: "" as const };
}

function mediaLabel(m: AnyMsg) {
  return classify(m).label;
}

function senderName(m: AnyMsg) {
  if (m.out) return "me";
  const s = m.sender;
  if (s?.firstName) return [s.firstName, s.lastName].filter(Boolean).join(" ");
  if (s?.title) return s.title;
  return "";
}

function personName(entity?: NamedEntity) {
  if (!entity) return "";
  const full = entity.title || [entity.firstName, entity.lastName].filter(Boolean).join(" ");
  if (full) return full;
  return entity.username ? `@${entity.username}` : "";
}

function positiveId(value: unknown) {
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

function forwardOf(m: AnyMsg): LiveForward | undefined {
  const raw = m as MsgWithForward;
  const fwd = raw.fwdFrom;
  if (!fwd && !raw.forward) return undefined;
  const fromName = fwd?.fromName || personName(raw.forward?.chat) || personName(raw.forward?.sender) || "";
  const savedName = fwd?.savedFromName || "";
  const savedPeer = fwd?.savedFromPeer;
  const fromPeer = fwd?.fromId;
  const target = savedPeer || fromPeer;
  const messageId = savedPeer ? positiveId(fwd?.savedFromMsgId) : positiveId(fwd?.channelPost);
  const author = fwd?.postAuthor && fwd.postAuthor !== fromName ? fwd.postAuthor : "";
  const name = [savedPeer ? savedName || fromName : fromName, author].filter(Boolean).join(" · ");
  if (!name && !target) return undefined;
  return {
    name: name || "原訊息",
    chatKey: target ? peerKey(target) : "",
    messageId,
  };
}

export function mapMessage(m: AnyMsg, fallback = ""): LiveMsg {
  const rawText = m.message || "";
  const lead = rawText.length - rawText.trimStart().length;
  const text = rawText.trim();
  const info = classify(m);
  return {
    id: m.id,
    out: Boolean(m.out),
    from: senderName(m) || fallback,
    text,
    media: info.label,
    visual: info.visual,
    seconds: info.seconds,
    date: ms(m.date),
    replyId: m.replyTo?.replyToMsgId,
    group: m.groupedId && String(m.groupedId) !== "0" ? String(m.groupedId) : "",
    fileName: fileNameOf(m),
    fileSize: fileSizeOf(m),
    links: linksOf(m, rawText).flatMap((link) => {
      const start = link.start - lead;
      const end = link.end - lead;
      if (start < 0 || end > text.length || end <= start) return [];
      return [{ start, end, url: link.url }];
    }),
    buttons: buttonsOf(m),
    comments: commentCount(m),
    page: pageOf(m),
    forward: forwardOf(m),
  };
}

function commentCount(m: AnyMsg) {
  const replies = m.replies;
  if (!replies) return -1;
  const count = Number(replies.replies) || 0;
  if (replies.comments || count > 0) return count;
  return -1;
}

function linksOf(m: AnyMsg, text: string) {
  const links = [];
  for (const entity of m.entities ?? []) {
    const start = Number(entity.offset) || 0;
    const length = Number(entity.length) || 0;
    const end = start + length;
    if (length <= 0 || start < 0 || end > text.length) continue;
    const kind = entity.className || "";
    if (kind.includes("TextUrl") && entity.url) links.push({ start, end, url: String(entity.url) });
    else if (kind.endsWith("EntityUrl")) links.push({ start, end, url: text.slice(start, end) });
  }
  return links;
}

function buttonBytes(data: unknown) {
  if (!data || typeof data === "string") return "";
  const view = data as Uint8Array;
  if (!view.byteLength || view.byteLength > 256) return "";
  let binary = "";
  for (let index = 0; index < view.byteLength; index += 1) binary += String.fromCharCode(view[index]);
  return btoa(binary);
}

function buttonsOf(m: AnyMsg) {
  const buttons = [];
  for (const row of m.replyMarkup?.rows ?? []) {
    for (const button of row.buttons ?? []) {
      const text = String(button.text || "").trim();
      if (!text) continue;
      const url = button.url ? String(button.url) : "";
      const data = url ? "" : buttonBytes(button.data);
      if (!url && !data) continue;
      buttons.push({ text, url, data });
    }
  }
  return buttons;
}

function pageOf(m: AnyMsg) {
  const page = m.media?.webpage;
  if (!page || /Empty|Pending|NotModified/i.test(page.className || "")) return undefined;
  const url = String(page.url || "");
  const title = String(page.title || page.siteName || page.displayUrl || "");
  const description = String(page.description || "");
  const site = String(page.siteName || "");
  if (!url && !title && !description) return undefined;
  return { url, title, description, site };
}

function fileSizeOf(m: AnyMsg) {
  const size = m.media?.document?.size;
  const n = typeof size === "number" ? size : Number(size?.toString?.() ?? 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function fileNameOf(m: AnyMsg) {
  const attrs = m.media?.document?.attributes ?? [];
  return String(attrs.find((item) => item.className === "DocumentAttributeFilename")?.fileName || "");
}

function stash(key: string, m: AnyMsg) {
  if (key && m?.id) rawMessages.set(`${key}:${m.id}`, m);
}

function mapStored(key: string, m: AnyMsg, fallback = "") {
  stash(key, m);
  return mapMessage(m, fallback);
}

function mapDialog(d: AnyDialog): LiveRow {
  const msg = d.message;
  const text = msg ? (msg.message || "").trim() : "";
  const media = msg && !text ? mediaLabel(msg) : "";
  const who = msg && !msg.out && d.isGroup ? senderName(msg) : "";
  const body = text || media;
  const preview = body ? (msg?.out ? `你：${body}` : who ? `${who}：${body}` : body) : "尚未有訊息";
  const muteUntil = d.dialog?.notifySettings?.muteUntil ?? 0;
  const entity = d.entity as { status?: { className?: string }; bot?: boolean; contact?: boolean; mutualContact?: boolean } | undefined;
  return {
    key: rowKey(d),
    title: d.title || d.name || "未命名",
    preview,
    unread: d.unreadCount || 0,
    pinned: Boolean(d.pinned),
    muted: muteUntil > Math.floor(Date.now() / 1000),
    archived: Boolean(d.archived),
    kind: d.isGroup ? "group" : d.isChannel ? "channel" : "dm",
    contact: Boolean(d.isUser && (entity?.contact || entity?.mutualContact)),
    bot: Boolean(entity?.bot),
    date: ms(d.date ?? msg?.date),
    online: d.isUser && entity?.status?.className === "UserStatusOnline",
  };
}

async function libs() {
  const [{ TelegramClient }, { StringSession }, events] = await Promise.all([
    import("teleproto"),
    import("teleproto/sessions"),
    import("teleproto/events"),
  ]);
  return { TelegramClient, StringSession, NewMessage: events.NewMessage };
}

let opening: Promise<TelegramClient> | null = null;

async function ensure(creds: Creds) {
  const sig = `${creds.apiId}:${creds.apiHash}`;
  if (client && credSig === sig) return client;
  if (opening) return opening;
  opening = (async () => {
    if (client) {
      try {
        await client.disconnect();
      } catch {
        /* already closed */
      }
      client = null;
      pikpakBot = null;
      dialogs.clear();
      clearMediaCache();
    }
    const { TelegramClient, StringSession } = await libs();
    const session = new StringSession(localStorage.getItem(SESSION_KEY) ?? "");
    client = new TelegramClient(session, creds.apiId, creds.apiHash, {
      connectionRetries: 4,
      timeout: 12,
      deviceModel: "奇美拉",
      systemVersion: "web",
      appVersion: "1.0",
    });
    credSig = sig;
    return client;
  })();
  try {
    return await opening;
  } finally {
    opening = null;
  }
}

function persistSession() {
  if (!client) return;
  const saved = client.session.save();
  if (typeof saved === "string" && saved) localStorage.setItem(SESSION_KEY, saved);
}

export async function restore(creds: Creds) {
  const c = await ensure(creds);
  await c.connect();
  const ok = await c.checkAuthorization();
  if (!ok) return false;
  const me = await c.getMe();
  selfId = String((me as { id?: { toString(): string } }).id ?? "");
  persistSession();
  return true;
}

function retryable(err: unknown) {
  const coded = err as { errorMessage?: string; message?: string };
  const msg = `${coded.errorMessage ?? ""} ${coded.message ?? ""}`;
  return /PHONE_CODE_INVALID|PASSWORD_HASH_INVALID/.test(msg);
}

function codeDetail(viaApp: boolean, info: unknown) {
  const kind = (info as { type?: string } | undefined)?.type;
  if (kind === "sms") return "驗證碼已用短訊寄出";
  if (kind === "call") return "Telegram 會打電話讀出驗證碼";
  if (kind === "email") return "驗證碼已寄到登入電郵";
  if (kind === "app" || viaApp) return "驗證碼已發到 Telegram 應用程式";
  return "請輸入 Telegram 發來的驗證碼";
}

export async function login(creds: Creds, phone: string, ask: Ask) {
  saveCreds({ ...creds, phone });
  const c = await ensure(creds);
  try {
    await c.start({
      phoneNumber: phone,
      phoneCode: (viaApp, info) => ask.onCode(codeDetail(Boolean(viaApp), info)),
      password: (hint) => ask.onPassword(hint),
      onError: async (err) => {
        ask.onError(err);
        return !retryable(err);
      },
    });
  } catch (err) {
    try {
      await c.disconnect();
    } catch {
      /* already closed */
    }
    if (client === c) {
      client = null;
      pikpakBot = null;
      credSig = "";
    }
    throw err;
  }
  const me = await c.getMe();
  selfId = String((me as { id?: { toString(): string } }).id ?? "");
  persistSession();
}

export type TgFolder = {
  id: number;
  title: string;
  emoticon: string;
  pinned: string[];
  include: string[];
  exclude: string[];
  contacts: boolean;
  nonContacts: boolean;
  groups: boolean;
  broadcasts: boolean;
  bots: boolean;
  excludeMuted: boolean;
  excludeRead: boolean;
  excludeArchived: boolean;
};

function idText(value: unknown) {
  if (value == null) return "";
  return String(value);
}

function inputPeerKey(peer?: { userId?: unknown; chatId?: unknown; channelId?: unknown }) {
  if (!peer) return "";
  if (peer.channelId != null) return `-100${idText(peer.channelId)}`;
  if (peer.chatId != null) return `-${idText(peer.chatId)}`;
  if (peer.userId != null) return idText(peer.userId);
  return "";
}

function textOf(title: unknown) {
  if (typeof title === "string") return title;
  if (title && typeof title === "object" && "text" in title) return String((title as { text?: unknown }).text ?? "");
  return "";
}

type AnyFilter = {
  className?: string;
  id?: unknown;
  title?: unknown;
  emoticon?: string;
  contacts?: boolean;
  nonContacts?: boolean;
  groups?: boolean;
  broadcasts?: boolean;
  bots?: boolean;
  excludeMuted?: boolean;
  excludeRead?: boolean;
  excludeArchived?: boolean;
  pinnedPeers?: unknown[];
  includePeers?: unknown[];
  excludePeers?: unknown[];
};

export async function loadFolders(): Promise<TgFolder[]> {
  if (!client) return [];
  const { Api } = await import("teleproto");
  const result = await client.invoke(new Api.messages.GetDialogFilters());
  const filters = ((result as { filters?: AnyFilter[] }).filters ?? []).filter((item) => item.className !== "DialogFilterDefault");
  return filters.flatMap((filter) => {
    const title = textOf(filter.title).trim();
    if (!title || filter.id == null) return [];
    const peers = (list?: unknown[]) => (list ?? []).map((peer) => inputPeerKey(peer as { userId?: unknown; chatId?: unknown; channelId?: unknown })).filter(Boolean);
    return [{
      id: Number(filter.id),
      title,
      emoticon: filter.emoticon || "",
      pinned: peers(filter.pinnedPeers),
      include: peers(filter.includePeers),
      exclude: peers(filter.excludePeers),
      contacts: Boolean(filter.contacts),
      nonContacts: Boolean(filter.nonContacts),
      groups: Boolean(filter.groups),
      broadcasts: Boolean(filter.broadcasts),
      bots: Boolean(filter.bots),
      excludeMuted: Boolean(filter.excludeMuted),
      excludeRead: Boolean(filter.excludeRead),
      excludeArchived: Boolean(filter.excludeArchived),
    }];
  });
}

export function inFolder(row: LiveRow, folder: TgFolder) {
  if (folder.exclude.includes(row.key)) return false;
  if (folder.excludeArchived && row.archived) return false;
  if (folder.include.includes(row.key) || folder.pinned.includes(row.key)) return true;
  if (folder.excludeMuted && row.muted) return false;
  if (folder.excludeRead && row.unread <= 0) return false;
  if (folder.contacts && row.kind === "dm" && row.contact && !row.bot) return true;
  if (folder.nonContacts && row.kind === "dm" && !row.contact && !row.bot) return true;
  if (folder.groups && row.kind === "group") return true;
  if (folder.broadcasts && row.kind === "channel") return true;
  if (folder.bots && row.bot) return true;
  return false;
}

function unixSeconds(value: unknown) {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) && time > 0 ? Math.floor(time / 1000) : undefined;
  }
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return Math.floor(value > 1e12 ? value / 1000 : value);
  }
  return undefined;
}

export async function loadDialogs(archived = false, offsetKey?: string): Promise<LiveRow[]> {
  if (!client) return [];
  const offset = offsetKey ? dialogs.get(offsetKey) : undefined;
  const offsetDate = offset ? unixSeconds(offset.message?.date ?? offset.date) : undefined;
  const list = await client.getDialogs({
    limit: offset ? 40 : archived ? 40 : 80,
    archived,
    ...(offset && offsetDate
      ? {
          offsetDate,
          offsetId: offset.message?.id ?? 0,
          offsetPeer: offset.inputEntity as never,
          ignorePinned: true,
        }
      : {}),
  });
  const rows: LiveRow[] = [];
  for (const item of list) {
    const d = item as unknown as AnyDialog;
    d.archived = archived;
    const row = mapDialog(d);
    dialogs.set(row.key, d);
    rows.push(row);
  }
  return rows;
}

export async function searchMessages(key: string, query: string, offsetId?: number): Promise<LiveMsg[]> {
  const d = dialogs.get(key);
  if (!client || !d) return [];
  const list = await client.getMessages(d.inputEntity as never, {
    limit: 40,
    search: query,
    ...(offsetId ? { offsetId } : {}),
  });
  const title = d.title || d.name || "";
  return [...list].reverse().map((m) => mapStored(key, m as unknown as AnyMsg, title));
}

export async function loadMessages(key: string, offsetId?: number): Promise<LiveMsg[]> {
  const d = dialogs.get(key);
  if (!client || !d) return [];
  const list = await client.getMessages(d.inputEntity as never, {
    limit: 40,
    ...(offsetId ? { offsetId } : {}),
  });
  const title = d.title || d.name || "";
  return [...list].reverse().map((m) => mapStored(key, m as unknown as AnyMsg, title));
}

export async function loadAround(key: string, messageId: number): Promise<LiveMsg[]> {
  const dialog = dialogs.get(key);
  if (!client || !dialog || !messageId) return [];
  const older = await client.getMessages(dialog.inputEntity as never, { limit: 20, offsetId: messageId });
  const hit = await client.getMessages(dialog.inputEntity as never, { ids: [messageId] });
  const list = [...(Array.isArray(older) ? older : []), ...(Array.isArray(hit) ? hit : hit ? [hit] : [])];
  const title = dialog.title || dialog.name || "";
  const mapped = list.filter((item) => item && (item as { id?: number }).id).map((item) => mapStored(key, item as unknown as AnyMsg, title));
  return [...new Map(mapped.map((item) => [item.id, item])).values()].sort((a, b) => a.id - b.id);
}

type BareEntity = {
  className?: string;
  id?: { toString(): string } | string | number;
  title?: string;
  firstName?: string;
  lastName?: string;
  username?: string;
  megagroup?: boolean;
  gigagroup?: boolean;
  broadcast?: boolean;
  bot?: boolean;
};

function entityKey(entity: BareEntity) {
  const id = entity.id == null ? "" : String(entity.id).replace(/^-100/, "");
  const kind = entity.className || "";
  if (!id) return "";
  if (kind.includes("Channel")) return `-100${id}`;
  if (kind.includes("Chat")) return `-${id.replace(/^-/, "")}`;
  return id;
}

async function rememberEntity(entity: BareEntity): Promise<LiveRow> {
  if (!client) throw new Error("還沒連上 Telegram");
  const key = entityKey(entity);
  if (!key) throw new Error("這個 Telegram 連結打不開。");
  const existing = dialogs.get(key);
  if (existing) return mapDialog(existing);
  const input = await client.getInputEntity(entity as never);
  const kind = entity.className || "";
  const group = kind.includes("Chat") || Boolean(entity.megagroup || entity.gigagroup);
  const channel = kind.includes("Channel") && !group;
  const title = entity.title || [entity.firstName, entity.lastName].filter(Boolean).join(" ") || entity.username || "Telegram";
  const dialog = {
    id: { toString: () => key },
    title,
    name: title,
    unreadCount: 0,
    pinned: false,
    archived: false,
    isUser: kind.includes("User"),
    isGroup: group,
    isChannel: channel,
    entity,
    inputEntity: input,
    markAsRead: async () => {
      try {
        await client?.markAsRead?.(input as never);
      } catch {
        /* read state is best-effort */
      }
      return true;
    },
    pin: async () => false,
    archive: async () => undefined,
    unarchive: async () => undefined,
  } as AnyDialog;
  dialogs.set(key, dialog);
  return mapDialog(dialog);
}

function telegramTarget(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const messageId = (value: string | null | undefined) => {
    const id = Number(value);
    return Number.isFinite(id) && id > 0 ? id : undefined;
  };
  if (host === "t.me" || host === "telegram.me" || host === "telegram.dog") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length) return null;
    if (parts[0] === "joinchat" && parts[1]) return { invite: parts[1], username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
    if (parts[0].startsWith("+")) return { invite: parts[0].slice(1), username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
    if (parts[0] === "c" && parts[1]) return { invite: "", username: "", channelId: parts[1], userId: "", messageId: messageId(parts[2]) };
    if (parts[0] === "s" && parts[1]) return { invite: "", username: parts[1], channelId: "", userId: "", messageId: messageId(parts[2]) };
    if (["share", "proxy", "socks", "addstickers", "iv", "login"].includes(parts[0])) return { invite: "", username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
    const post = url.searchParams.get("post") || parts[1];
    return { invite: "", username: parts[0].replace(/^@/, ""), channelId: "", userId: "", messageId: messageId(post) };
  }
  if (host === "web.telegram.org") {
    const hash = decodeURIComponent(url.hash.replace(/^#/, ""));
    if (!hash) return { invite: "", username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
    if (hash.startsWith("@")) {
      const [name, post] = hash.slice(1).split("/");
      return { invite: "", username: name, channelId: "", userId: "", messageId: messageId(post) };
    }
    const [peer, post] = hash.split("/");
    if (/^-100\d+$/.test(peer)) return { invite: "", username: "", channelId: peer.slice(4), userId: "", messageId: messageId(post) };
    if (/^-?\d+$/.test(peer)) return { invite: "", username: "", channelId: "", userId: peer.replace(/^-/, ""), messageId: messageId(post) };
    return { invite: "", username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
  }
  if (url.protocol === "tg:") {
    const path = (url.hostname || url.pathname.replace(/^\//, "")).toLowerCase();
    if (path === "resolve") return { invite: "", username: url.searchParams.get("domain") || "", channelId: "", userId: "", messageId: messageId(url.searchParams.get("post")) };
    if (path === "join") return { invite: url.searchParams.get("invite") || "", username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
    if (path === "privatepost") return { invite: "", username: "", channelId: url.searchParams.get("channel") || "", userId: "", messageId: messageId(url.searchParams.get("post")) };
    if (path === "openmessage" || path === "user") return { invite: "", username: "", channelId: "", userId: url.searchParams.get("user_id") || url.searchParams.get("id") || "", messageId: messageId(url.searchParams.get("message_id")) };
    return { invite: "", username: "", channelId: "", userId: "", messageId: undefined as number | undefined };
  }
  return null;
}

export function isTelegramLink(raw: string) {
  return telegramTarget(raw.trim()) != null;
}

export async function openTelegramLink(raw: string): Promise<{ row: LiveRow; messageId?: number }> {
  if (!client) throw new Error("還沒連上 Telegram");
  const target = telegramTarget(raw.trim());
  if (!target) throw new Error("這不是 Telegram 連結。");
  if (target.invite) {
    const { Api } = await import("teleproto");
    const checked = (await client.invoke(new Api.messages.CheckChatInvite({ hash: target.invite }))) as { className?: string; chat?: BareEntity };
    if (checked.className === "ChatInviteAlready" && checked.chat) return { row: await rememberEntity(checked.chat) };
    const imported = (await client.invoke(new Api.messages.ImportChatInvite({ hash: target.invite }))) as { chats?: BareEntity[] };
    const chat = imported.chats?.[0];
    if (!chat) throw new Error("這個邀請連結打不開。");
    return { row: await rememberEntity(chat) };
  }
  if (target.channelId) {
    const key = `-100${target.channelId}`;
    const known = dialogs.get(key);
    if (known) return { row: mapDialog(known), messageId: target.messageId };
    const entity = (await client.getEntity(key as never)) as BareEntity;
    return { row: await rememberEntity(entity), messageId: target.messageId };
  }
  if (target.userId) {
    const known = dialogs.get(target.userId);
    if (known) return { row: mapDialog(known), messageId: target.messageId };
    const entity = (await client.getEntity(target.userId as never)) as BareEntity;
    return { row: await rememberEntity(entity), messageId: target.messageId };
  }
  if (target.username) {
    const entity = (await client.getEntity(target.username)) as BareEntity;
    return { row: await rememberEntity(entity), messageId: target.messageId };
  }
  throw new Error("這個 Telegram 連結打不開。");
}

export async function openForwardTarget(forward: LiveForward): Promise<{ row: LiveRow; messageId?: number }> {
  if (!forward.chatKey) throw new Error("這則轉發沒有原來的位置。");
  const known = dialogs.get(forward.chatKey);
  if (known) return { row: mapDialog(known), messageId: forward.messageId };
  if (!client) throw new Error("還沒連上 Telegram");
  try {
    const entity = (await client.getEntity(forward.chatKey as never)) as BareEntity;
    return { row: await rememberEntity(entity), messageId: forward.messageId };
  } catch (err) {
    const text = humanize(err);
    if (/CHANNEL_PRIVATE|PEER_ID_INVALID|USER_ID_INVALID|Could not find|input entity/i.test(text)) {
      throw new Error("找不到原來的對話，可能已退出或沒有權限。");
    }
    throw err;
  }
}

export async function sendText(key: string, text: string, replyId?: number) {
  const d = dialogs.get(key);
  if (!client || !d) throw new Error("對話不在了");
  const sent = await client.sendMessage(d.inputEntity as never, {
    message: text,
    ...(replyId ? { replyTo: replyId } : {}),
  });
  persistSession();
  return mapStored(key, sent as unknown as AnyMsg, "me");
}

export async function sendFile(key: string, file: File, caption: string) {
  const d = dialogs.get(key);
  if (!client || !d) throw new Error("對話不在了");
  const sent = await client.sendFile(d.inputEntity as never, {
    file,
    caption: caption || undefined,
  });
  persistSession();
  return mapStored(key, sent as unknown as AnyMsg, "me");
}

export async function markRead(key: string) {
  const d = dialogs.get(key);
  if (!d) return;
  try {
    await d.markAsRead();
  } catch {
    /* read state is best-effort */
  }
}

export async function togglePin(key: string) {
  const d = dialogs.get(key);
  if (!d) return;
  await d.pin(!d.pinned);
  d.pinned = !d.pinned;
}

export async function toggleArchive(key: string) {
  const d = dialogs.get(key);
  if (!d) return;
  if (d.archived) await d.unarchive();
  else await d.archive();
  d.archived = !d.archived;
}

export async function toggleMute(key: string, muted: boolean) {
  const d = dialogs.get(key);
  if (!client || !d) return;
  await client.updateNotifySettings(d.inputEntity as never, {
    muteUntil: muted ? 0 : 2147483647,
  });
}

export async function forwardMessage(fromKey: string, messageId: number | number[], toKey: string) {
  const from = dialogs.get(fromKey);
  const to = dialogs.get(toKey);
  if (!client || !from || !to) throw new Error("不能轉發");
  const messages = (Array.isArray(messageId) ? messageId : [messageId]).filter((id) => Number.isFinite(id));
  if (!messages.length) throw new Error("不能轉發");
  await client.forwardMessages(to.inputEntity as never, {
    messages,
    fromPeer: from.inputEntity as never,
  });
}

export async function sendToPikPak(fromKey: string, messageId: number, text?: string) {
  const from = dialogs.get(fromKey);
  if (!client || !from) throw new Error("不能送到 PikPak");
  if (!pikpakBot) {
    try {
      pikpakBot = await client.getEntity("PikPak_Bot");
    } catch {
      throw new Error("找不到 @PikPak_Bot。請先在 Telegram 搜尋並開啟它。");
    }
  }
  try {
    await client.forwardMessages(pikpakBot as never, {
      messages: [messageId],
      fromPeer: from.inputEntity as never,
    });
  } catch (err) {
    const coded = err as { errorMessage?: string; message?: string };
    const msg = `${coded.errorMessage ?? ""} ${coded.message ?? ""}`;
    if (text && /FORWARD|PROTECTED|RESTRICTED/i.test(msg)) {
      await client.sendMessage(pikpakBot as never, { message: text });
    } else {
      throw err;
    }
  }
  persistSession();
}

export async function loadComments(key: string, id: number): Promise<LiveMsg[]> {
  const dialog = dialogs.get(key);
  if (!client || !dialog) return [];
  const { Api } = await import("teleproto");
  const result = (await client.invoke(new Api.messages.GetReplies({
    peer: dialog.inputEntity as never,
    msgId: id,
    offsetId: 0,
    offsetDate: 0,
    addOffset: 0,
    limit: 40,
    maxId: 0,
    minId: 0,
    hash: BigInt(0) as never,
  }))) as {
    messages?: AnyMsg[];
    users?: { id?: unknown; firstName?: string; lastName?: string; username?: string }[];
  };
  const names = new Map<string, string>();
  for (const user of result.users ?? []) {
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || "";
    const userId = user.id == null ? "" : String(user.id);
    if (userId && name) names.set(userId, name);
  }
  return (result.messages ?? [])
    .filter((item) => item && item.className !== "MessageEmpty" && item.id && item.id !== id)
    .map((item) => {
      const fromId = (item as AnyMsg & { fromId?: { userId?: unknown } }).fromId?.userId;
      const named = fromId != null ? names.get(String(fromId)) : "";
      rawMessages.set(`${key}:reply:${item.id}`, item);
      return mapMessage(item, named || "");
    })
    .sort((a, b) => a.date - b.date || a.id - b.id);
}

export async function pressButton(key: string, id: number, data: string) {
  const dialog = dialogs.get(key);
  if (!client || !dialog) return { url: "", message: "對話不在了" };
  const raw = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  const { Api } = await import("teleproto");
  const result = (await client.invoke(new Api.messages.GetBotCallbackAnswer({
    peer: dialog.inputEntity as never,
    msgId: id,
    data: Buffer.from(raw) as never,
  }))) as { url?: string; message?: string };
  return { url: result.url || "", message: result.message || "" };
}

export async function removeMessage(key: string, messageId: number | number[]) {
  const d = dialogs.get(key);
  if (!client || !d) return;
  const ids = (Array.isArray(messageId) ? messageId : [messageId]).filter((id) => Number.isFinite(id));
  if (!ids.length) return;
  await client.deleteMessages(d.inputEntity as never, ids, { revoke: true });
}

export function messageKey(m: AnyMsg) {
  return peerKey(m.peerId);
}

export type MediaMode = "image" | "thumb" | "poster" | "video";

function fileBytes(m: AnyMsg) {
  const size = m.media?.document?.size;
  if (typeof size === "number") return size;
  if (size && typeof size.toString === "function") {
    const n = Number(size.toString());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function posterIndex(m: AnyMsg) {
  const thumbs = m.media?.document?.thumbs ?? [];
  const score = (t: Thumb) => t.size ?? ((t.w ?? 0) * (t.h ?? 0) || (t.bytes?.length ?? 0));
  const ranked = thumbs
    .map((t, index) => ({ t, index, score: score(t) }))
    .sort((a, b) => a.score - b.score || a.index - b.index);
  const indexed = ranked.filter((item) => item.t.className !== "PhotoPathSize");
  const stills = indexed.filter((item) => item.t.className !== "VideoSize");
  if (!stills.length) return undefined;
  return indexed.indexOf(stills[stills.length - 1]);
}

function photoThumbType(m: AnyMsg): string | undefined {
  const sizes = m.media?.photo?.sizes ?? [];
  if (!sizes.length) return undefined;
  const available = new Set(
    sizes
      .filter((s) => s.className !== "PhotoPathSize" && s.className !== "PhotoSizeEmpty" && s.type)
      .map((s) => String(s.type)),
  );
  for (const pref of ["x", "m", "y"]) {
    if (available.has(pref)) return pref;
  }
  return undefined;
}

function mimeFor(m: AnyMsg, mode: MediaMode) {
  const mime = m.media?.document?.mimeType ?? "";
  if (mode === "video") return mime.startsWith("video/") ? mime : "video/mp4";
  if (mode === "image" && mime.startsWith("image/")) return mime;
  return "image/jpeg";
}

function bytesToUrl(data: unknown, mime: string) {
  const copy = bytesCopy(data);
  if (!copy) return null;
  return URL.createObjectURL(new Blob([copy], { type: mime }));
}

function bytesCopy(data: unknown) {
  if (!data || typeof data === "string") return null;
  const view = data as Uint8Array;
  if (!view.byteLength) return null;
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy;
}

export async function originalFile(key: string, id: number) {
  let raw = rawMessages.get(`${key}:${id}`);
  if (!raw && client) {
    const dialog = dialogs.get(key);
    if (dialog) {
      const got = await client.getMessages(dialog.inputEntity as never, { ids: [id] });
      const msg = Array.isArray(got) ? got.find((item) => item && (item as { id?: number }).id === id) : got;
      if (msg) {
        raw = msg as unknown as AnyMsg;
        rawMessages.set(`${key}:${id}`, raw);
      }
    }
  }
  if (!client || !raw?.media) return null;
  const bytes = await client.downloadMedia(raw as never, {});
  const copy = bytesCopy(bytes);
  if (!copy) return null;
  const mime = raw.media?.document?.mimeType || (String(raw.media?.className ?? "").includes("Photo") ? "image/jpeg" : "application/octet-stream");
  const attrs = raw.media?.document?.attributes ?? [];
  const named = attrs.find((item) => item.className === "DocumentAttributeFilename")?.fileName;
  const ext = mime === "image/jpeg" ? ".jpg" : mime === "image/png" ? ".png" : mime.includes("mp4") ? ".mp4" : "";
  const name = String(named || `telegram-${id}${ext}`).replace(/[\\/]/g, "_").slice(0, 255);
  return new File([copy], name, { type: mime });
}

function isAbort(err: unknown) {
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  return name === "AbortError" || name === "MediaAbortError" || /abort/i.test(message);
}

const TG_MEDIA_CAP = 5;
let tgMediaActive = 0;
type MediaWaiter = { wake: () => void; aborted: boolean };
const tgMediaWait: MediaWaiter[] = [];

function takeTgMediaSlot(signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  if (tgMediaActive < TG_MEDIA_CAP) {
    tgMediaActive += 1;
    return Promise.resolve(true);
  }
  return new Promise<boolean>((resolve) => {
    const entry: MediaWaiter = {
      aborted: false,
      wake: () => {
        signal?.removeEventListener("abort", onAbort);
        resolve(true);
      },
    };
    const onAbort = () => {
      if (entry.aborted) return;
      entry.aborted = true;
      const idx = tgMediaWait.indexOf(entry);
      if (idx >= 0) tgMediaWait.splice(idx, 1);
      resolve(false);
    };
    tgMediaWait.push(entry);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function releaseTgMediaSlot() {
  while (tgMediaWait.length) {
    const next = tgMediaWait.shift();
    if (next && !next.aborted) {
      next.wake();
      return;
    }
  }
  tgMediaActive = Math.max(0, tgMediaActive - 1);
}

export function mediaCacheKey(key: string, id: number, mode: MediaMode) {
  return `${key}:${id}:${mode}`;
}

export function peekMediaUrl(key: string, id: number, mode: MediaMode) {
  const cacheKey = mediaCacheKey(key, id, mode);
  const hit = blobUrls.get(cacheKey);
  if (!hit) return "";
  blobUrls.delete(cacheKey);
  blobUrls.set(cacheKey, hit);
  return hit;
}

export function cancelVideoDownload(key: string, id: number) {
  videoDownloads.get(`${key}:${id}:video`)?.abort();
}

export function beginVideoDownload(key: string, id: number) {
  const cacheKey = `${key}:${id}:video`;
  for (const [other, controller] of videoDownloads) {
    if (other !== cacheKey) controller.abort();
  }
  videoDownloads.get(cacheKey)?.abort();
  const controller = new AbortController();
  videoDownloads.set(cacheKey, controller);
  controller.signal.addEventListener(
    "abort",
    () => {
      if (videoDownloads.get(cacheKey) === controller) videoDownloads.delete(cacheKey);
      inflightMedia.delete(cacheKey);
    },
    { once: true },
  );
  return controller.signal;
}

export function mediaObjectUrl(key: string, id: number, mode: MediaMode, onProgress?: (ratio: number) => void, signal?: AbortSignal) {
  const cacheKey = mediaCacheKey(key, id, mode);
  const hit = peekMediaUrl(key, id, mode);
  if (hit) return Promise.resolve(hit);
  if (signal?.aborted) return Promise.resolve(null);
  if (mode === "video") {
    const pending = inflightMedia.get(cacheKey);
    if (pending) return pending;
    const job = fetchMedia(key, id, mode, onProgress, signal).then(
      (url) => {
        inflightMedia.delete(cacheKey);
        if (url) {
          blobUrls.delete(cacheKey);
          blobUrls.set(cacheKey, url);
          trimTgBlobs();
        }
        return url;
      },
      (err) => {
        inflightMedia.delete(cacheKey);
        if (isAbort(err) || signal?.aborted) return null;
        throw err;
      },
    );
    inflightMedia.set(cacheKey, job);
    return job;
  }
  let flight = sharedFlights.get(cacheKey);
  if (!flight || flight.ac.signal.aborted) {
    const ac = new AbortController();
    const box: { flight: SharedFlight | null } = { flight: null };
    const promise = (async () => {
      const taken = await takeTgMediaSlot(ac.signal);
      if (!taken) return null;
      try {
        const url = await fetchMedia(key, id, mode, onProgress, ac.signal);
        if (url && !ac.signal.aborted) {
          blobUrls.delete(cacheKey);
          blobUrls.set(cacheKey, url);
          trimTgBlobs();
          return url;
        }
        if (url) URL.revokeObjectURL(url);
        return null;
      } catch (err) {
        if (isAbort(err) || ac.signal.aborted) return null;
        throw err;
      } finally {
        releaseTgMediaSlot();
        if (box.flight && sharedFlights.get(cacheKey) === box.flight) sharedFlights.delete(cacheKey);
      }
    })();
    flight = { promise, ac, users: 0 };
    box.flight = flight;
    sharedFlights.set(cacheKey, flight);
  }
  const current = flight;
  current.users += 1;
  let dropped = false;
  const drop = () => {
    if (dropped) return;
    dropped = true;
    current.users -= 1;
    if (current.users <= 0) current.ac.abort();
  };
  if (signal) {
    if (signal.aborted) drop();
    else signal.addEventListener("abort", drop, { once: true });
  }
  return current.promise;
}

async function fetchMedia(key: string, id: number, mode: MediaMode, onProgress?: (ratio: number) => void, signal?: AbortSignal) {
  const raw = rawMessages.get(`${key}:${id}`);
  if (!client || !raw?.media) return null;
  let thumb: number | string | undefined;
  let asPoster = mode === "poster";
  if (mode === "thumb") {
    const photoType = photoThumbType(raw);
    if (photoType) {
      thumb = photoType;
      asPoster = true;
    } else if (fileBytes(raw) > 400_000) {
      thumb = posterIndex(raw);
      asPoster = thumb !== undefined;
    }
  } else if (mode === "poster" || (mode === "image" && fileBytes(raw) > 12_000_000)) {
    thumb = posterIndex(raw);
    if (mode === "poster" && thumb === undefined) return null;
    asPoster = thumb !== undefined;
  }
  const bytes = await client.downloadMedia(raw as never, {
    ...(thumb !== undefined ? { thumb: thumb as never } : {}),
    signal,
    progressCallback: onProgress
      ? (downloaded, total) => {
          if (signal?.aborted) return;
          const whole = Number(total);
          const got = Number(downloaded);
          if (whole > 0) onProgress(Math.min(1, got / whole));
        }
      : undefined,
  });
  if (signal?.aborted) return null;
  return bytesToUrl(bytes, mimeFor(raw, asPoster ? "poster" : mode));
}

export async function listen(onMessage: (key: string, msg: LiveMsg) => void) {
  if (!client) return () => {};
  const { NewMessage } = await libs();
  const builder = new NewMessage({});
  const handler = (event: { message: AnyMsg }) => {
    const key = messageKey(event.message);
    if (!key) return;
    const cached = dialogs.get(key);
    const title = cached?.title || cached?.name || "";
    onMessage(key, mapStored(key, event.message, title));
  };
  client.addEventHandler(handler as never, builder);
  return () => {
    client?.removeEventHandler(handler as never, builder);
  };
}

export async function whoAmI() {
  if (!client) return "";
  const me = (await client.getMe()) as { firstName?: string; lastName?: string; username?: string };
  return [me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || "已登入";
}

export async function logout(forgetCreds = false) {
  try {
    await client?.logOut();
  } catch {
    try {
      await client?.disconnect();
    } catch {
      /* ignore */
    }
  }
  client = null;
  pikpakBot = null;
  credSig = "";
  dialogs.clear();
  clearMediaCache();
  selfId = "";
  localStorage.removeItem(SESSION_KEY);
  if (forgetCreds) localStorage.removeItem(CREDS_KEY);
}

export function signedInHint() {
  return selfId;
}
