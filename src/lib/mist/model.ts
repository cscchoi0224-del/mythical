export type ChatKind = "dm" | "group" | "channel" | "saved";
export type Folder = "personal" | "work";
export type Filter = "all" | "personal" | "group" | "channel" | "work";
export type MsgKind = "text" | "voice" | "file" | "place";
export type ReactionIcon = "heart" | "spark" | "up" | "mark";

export type Reaction = { icon: ReactionIcon; mine: boolean };

export type Message = {
  id: string;
  chatId: string;
  from: string;
  text: string;
  at: number;
  kind: MsgKind;
  replyId?: string;
  forwarded?: string;
  reactions: Reaction[];
  status: "sending" | "sent" | "read";
  voice?: { seconds: number; bars: number[] };
  file?: { name: string; size: string };
  place?: { title: string; detail: string };
};

export type Chat = {
  id: string;
  title: string;
  kind: ChatKind;
  folder: Folder;
  members: string[];
  pinned: boolean;
  muted: boolean;
  archived: boolean;
  unread: number;
  draft: string;
  online: boolean;
  lastSeen: number;
  typing: boolean;
  about: string;
};

export type PersonSeed = {
  id: string;
  title: string;
  about: string;
  folder: Folder;
};

export const DIRECTORY: PersonSeed[] = [
  { id: "keung", title: "阿強", about: "朋友 · 還沒有對話", folder: "personal" },
  { id: "siu", title: "小滿", about: "夜跑小隊", folder: "personal" },
];

export const EMPTY_MESSAGES: Message[] = [];

export const REACTION_ICONS: ReactionIcon[] = ["heart", "spark", "up", "mark"];

const MIN = 60_000;
const HOUR = 60 * MIN;

let seq = 0;
export function uid(prefix = "m") {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}

export function clock(ts: number) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function dayStart(ts: number) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function dayLabel(ts: number, now = Date.now()) {
  const diff = Math.round((dayStart(now) - dayStart(ts)) / 86_400_000);
  if (diff <= 0) return "今天";
  if (diff === 1) return "昨天";
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function listTime(ts: number, now = Date.now()) {
  const diff = Math.round((dayStart(now) - dayStart(ts)) / 86_400_000);
  if (diff <= 0) return clock(ts);
  if (diff === 1) return "昨天";
  if (diff < 7) return `週${"日一二三四五六"[new Date(ts).getDay()]}`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function snippet(m: Message) {
  if (m.kind === "voice") return "語音訊息";
  if (m.kind === "file") return m.file?.name ?? "檔案";
  if (m.kind === "place") return m.place?.title ?? "位置";
  return m.text.replace(/\s+/g, " ");
}

export function matchFilter(chat: Chat, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "personal") return chat.folder === "personal" && chat.kind !== "channel";
  if (filter === "work") return chat.folder === "work";
  if (filter === "group") return chat.kind === "group";
  return chat.kind === "channel";
}

export function lastAt(messages: Message[] | undefined) {
  if (!messages?.length) return 0;
  return messages[messages.length - 1]?.at ?? 0;
}

export function sortChats(chats: Chat[], messages: Record<string, Message[]>) {
  return [...chats].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return lastAt(messages[b.id]) - lastAt(messages[a.id]);
  });
}

export function barsFrom(seed: number, count = 22) {
  return Array.from({ length: count }, (_, i) =>
    28 + Math.round((Math.sin(seed * 0.37 + i * 0.85) * 0.5 + 0.5) * 72),
  );
}

function text(
  chatId: string,
  id: string,
  from: string,
  body: string,
  at: number,
  extra?: Partial<Message>,
): Message {
  return {
    id,
    chatId,
    from,
    text: body,
    at,
    kind: "text",
    reactions: [],
    status: "read",
    ...extra,
  };
}

export function buildSeed(now = Date.now()) {
  const chats: Chat[] = [
    {
      id: "qing",
      title: "林曉晴",
      kind: "dm",
      folder: "personal",
      members: [],
      pinned: true,
      muted: false,
      archived: false,
      unread: 2,
      draft: "",
      online: true,
      lastSeen: now - 2 * MIN,
      typing: false,
      about: "平面設計。正在改夜市海報。",
    },
    {
      id: "run",
      title: "夜跑小隊",
      kind: "group",
      folder: "personal",
      members: ["阿澤", "小滿"],
      pinned: false,
      muted: false,
      archived: false,
      unread: 2,
      draft: "",
      online: false,
      lastSeen: now,
      typing: false,
      about: "河濱來回。遲到的人請豆漿。",
    },
    {
      id: "client",
      title: "委託・南灣",
      kind: "dm",
      folder: "work",
      members: [],
      pinned: false,
      muted: false,
      archived: false,
      unread: 1,
      draft: "",
      online: false,
      lastSeen: now - 3 * HOUR,
      typing: false,
      about: "橱窗與小樣。下週二前要看。",
    },
    {
      id: "aze",
      title: "阿澤",
      kind: "dm",
      folder: "personal",
      members: [],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      draft: "週末河濱見",
      online: false,
      lastSeen: now - 40 * MIN,
      typing: false,
      about: "跑者。話不多。",
    },
    {
      id: "mom",
      title: "媽媽",
      kind: "dm",
      folder: "personal",
      members: [],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      draft: "",
      online: false,
      lastSeen: now - 5 * HOUR,
      typing: false,
      about: "家。湯在爐上。",
    },
    {
      id: "studio",
      title: "工作室・週會",
      kind: "group",
      folder: "work",
      members: ["周念", "老克", "阿晴"],
      pinned: false,
      muted: true,
      archived: false,
      unread: 3,
      draft: "",
      online: false,
      lastSeen: now,
      typing: false,
      about: "每週三中午對進度。",
    },
    {
      id: "board",
      title: "霧訊佈告",
      kind: "channel",
      folder: "personal",
      members: [],
      pinned: false,
      muted: false,
      archived: false,
      unread: 1,
      draft: "",
      online: false,
      lastSeen: now,
      typing: false,
      about: "使用備忘。這個頻道只讀。",
    },
    {
      id: "saved",
      title: "我的收藏",
      kind: "saved",
      folder: "personal",
      members: [],
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      draft: "",
      online: false,
      lastSeen: now,
      typing: false,
      about: "只給自己看的備忘。",
    },
    {
      id: "book",
      title: "慢頁書店",
      kind: "dm",
      folder: "personal",
      members: [],
      pinned: false,
      muted: false,
      archived: true,
      unread: 0,
      draft: "",
      online: false,
      lastSeen: now - 6 * 86_400_000,
      typing: false,
      about: "獨立書店。週二公休。",
    },
  ];

  const qing: Message[] = [
    text("qing", "q1", "林曉晴", "主標我想換成「夜市以後」，會不會太靜？", now - 26 * HOUR),
    text("qing", "q2", "me", "靜比較耐看。上一版字滿到沒有路。", now - 25.5 * HOUR),
    text("qing", "q3", "林曉晴", "副標就用細黑體，顏色收成墨綠。", now - 25 * HOUR),
    text("qing", "q4", "me", "好。我把左右留白再拉開。", now - 24.4 * HOUR),
    text("qing", "q5", "林曉晴", "印刷廠星期五要檔，這次別再壓線。", now - 24 * HOUR),
    text("qing", "q6", "me", "出血我照 3mm 留。檔案晚上給你。", now - 23.5 * HOUR),
    text("qing", "q7", "林曉晴", "他們說銅版紙沒貨，改灰卡可以嗎？", now - 5 * HOUR),
    text("qing", "q8", "me", "灰卡更適合這個調。表面不要太亮。", now - 4.7 * HOUR),
    text("qing", "q9", "林曉晴", "那就灰卡，300g。", now - 4.5 * HOUR),
    text("qing", "q10", "me", "收到。我把色票一起放進資料夾。", now - 4.2 * HOUR),
    text("qing", "q11", "林曉晴", "色票用昨晚那組，別用螢幕上看起來的亮綠。", now - 80 * MIN, {
      replyId: "q10",
      reactions: [{ icon: "heart", mine: true }],
    }),
    text("qing", "q12", "me", "知道，我會對著印刷樣。", now - 70 * MIN),
    text("qing", "q13", "林曉晴", "你今晚有空看一版嗎？", now - 18 * MIN),
    text("qing", "q14", "林曉晴", "未定稿我先放這，你直接在上面改就好。", now - 9 * MIN),
  ];

  const run: Message[] = [
    text("run", "r1", "小滿", "今晚還跑嗎？天色看起來會晴。", now - 20 * HOUR),
    text("run", "r2", "阿澤", "我可以。鞋昨天到了。", now - 19.5 * HOUR),
    text("run", "r3", "me", "我把水帶上。", now - 19 * HOUR),
    text("run", "r4", "小滿", "今晚七點半，天水圍站集合？", now - 46 * MIN),
    text("run", "r5", "阿澤", "我可以，先到先伸展。", now - 40 * MIN),
    {
      id: "r6",
      chatId: "run",
      from: "小滿",
      text: "",
      at: now - 34 * MIN,
      kind: "voice",
      reactions: [],
      status: "read",
      voice: { seconds: 8, bars: barsFrom(8) },
    },
    text("run", "r7", "me", "語音我聽了。我晚十分鐘。", now - 28 * MIN),
    text("run", "r8", "小滿", "沒問題，我們在閘機等。", now - 12 * MIN),
    {
      id: "r9",
      chatId: "run",
      from: "阿澤",
      text: "",
      at: now - 8 * MIN,
      kind: "place",
      reactions: [],
      status: "read",
      place: { title: "天水圍站", detail: "輕鐵 · 出口 A 閘機" },
    },
    text("run", "r10", "小滿", "記得伸展，上次小腿緊。", now - 4 * MIN),
  ];

  const client: Message[] = [
    text("client", "c1", "南灣", "橱窗海報可以沿用夜市那套字嗎？", now - 2 * 86_400_000),
    text("client", "c2", "me", "可以，我會改成橫式，字再收一點。", now - 2 * 86_400_000 + HOUR),
    {
      id: "c3",
      chatId: "client",
      from: "me",
      text: "",
      at: now - 26 * HOUR,
      kind: "file",
      reactions: [],
      status: "read",
      file: { name: "南灣橱窗-橫式.pdf", size: "2.4 MB" },
    },
    text("client", "c4", "南灣", "下週二前要看到小樣，淺底就可以。", now - 25 * MIN),
  ];

  const aze: Message[] = [
    text("aze", "a1", "阿澤", "跑鞋到了，輕得有點不真實。", now - 30 * HOUR),
    text("aze", "a2", "me", "哪一雙？", now - 29 * HOUR),
    text("aze", "a3", "阿澤", "那雙灰的。週末試一下河濱。", now - 28 * HOUR),
    text("aze", "a4", "me", "行，我帶水。", now - 27.5 * HOUR),
  ];

  const mom: Message[] = [
    text("mom", "o1", "媽媽", "今晚回來吃飯嗎？", now - 6 * HOUR),
    text("mom", "o2", "me", "回來，不用等太晚。", now - 5.6 * HOUR),
    text("mom", "o3", "媽媽", "有湯。慢慢走。", now - 5.4 * HOUR),
  ];

  const studio: Message[] = [
    text("studio", "s1", "周念", "週三照舊十二點半，帶各自的進度。", now - 3 * 86_400_000),
    text("studio", "s2", "老克", "南灣那件我還沒看到橫式。", now - 2 * 86_400_000),
    text("studio", "s3", "阿晴", "色票我放在共用夾第二層。", now - 27 * HOUR),
    text("studio", "s4", "周念", "印刷報價晚點補上，先不要對外講日期。", now - 26 * HOUR),
    text("studio", "s5", "老克", "灰卡 300g 我跟廠確認過，有貨。", now - 6 * HOUR),
  ];

  const board: Message[] = [
    text("board", "b1", "霧訊佈告", "霧訊把對話留在這部裝置。關掉再打開，還在。", now - 4 * 86_400_000),
    text("board", "b2", "霧訊佈告", "點一下訊息，就能回覆、複製、轉發或刪除。", now - 3 * 86_400_000),
    text("board", "b3", "霧訊佈告", "長按左邊的對話，可以置頂、靜音或封存。", now - 2 * 86_400_000),
    text("board", "b4", "霧訊佈告", "麥克風可以留語音。這個頻道本身只讀。", now - 3 * HOUR),
  ];

  const saved: Message[] = [
    text("saved", "v1", "me", "印刷：灰卡 300g，出血 3mm，色票對印刷樣。", now - 4 * HOUR),
    text("saved", "v2", "me", "夜跑：天水圍站閘機，遲到十分鐘，帶水。", now - 20 * MIN),
  ];

  const book: Message[] = [
    text("book", "k1", "慢頁", "窗邊新到一批詩集，週二公休。", now - 9 * 86_400_000),
    text("book", "k2", "me", "週四我過去坐一下。", now - 8 * 86_400_000),
  ];

  const messages: Record<string, Message[]> = {
    qing,
    run,
    client,
    aze,
    mom,
    studio,
    board,
    saved,
    book,
  };

  return { chats, messages };
}

export const REPLIES: Record<string, { from: string; lines: string[] }> = {
  qing: {
    from: "林曉晴",
    lines: ["我看完回你。", "這個方向對，字距再收一點。", "好，我標在檔案上。", "晚上前我回一版。"],
  },
  aze: { from: "阿澤", lines: ["收到。", "哈哈好。", "那我先過去。"] },
  mom: { from: "媽媽", lines: ["好。", "慢慢來，不用趕。", "記得吃東西。"] },
  run: { from: "小滿", lines: ["收到！", "那我們閘機等你。", "今天風不大。"] },
  client: { from: "南灣", lines: ["好的，麻煩你。", "小樣用淺底就可以。", "謝謝，我轉給店長。"] },
  studio: { from: "周念", lines: ["記下了。", "週會我補進文件。", "這個先不展開。"] },
  keung: { from: "阿強", lines: ["喔，看到了。", "好啊，約。"] },
  siu: { from: "小滿", lines: ["我在。", "今晚見。"] },
  book: { from: "慢頁", lines: ["歡迎再來坐。", "新到的詩集在窗邊。"] },
};
