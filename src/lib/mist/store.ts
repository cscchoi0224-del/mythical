import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  DIRECTORY,
  REPLIES,
  barsFrom,
  buildSeed,
  uid,
  type Chat,
  type Filter,
  type Message,
  type ReactionIcon,
} from "@/lib/mist/model";

export type ReplyTarget = { chatId: string; messageId: string };
export type CallState = { chatId: string; kind: "voice" | "video" };

type MistState = {
  chats: Chat[];
  messages: Record<string, Message[]>;
  activeId: string | null;
  filter: Filter;
  query: string;
  listMode: "inbox" | "archived";
  theme: "light" | "dark";
  compact: boolean;
  frame: "sm" | "md" | "lg";
  listWidth: number;
  readReceipts: boolean;
  showPreview: boolean;
  reply: ReplyTarget | null;
  chatMenuId: string | null;
  settingsOpen: boolean;
  newOpen: boolean;
  profileId: string | null;
  forward: ReplyTarget | null;
  attachOpen: boolean;
  call: CallState | null;
  focusTick: number;
  toast: string | null;
  openChat: (id: string) => void;
  closeChat: () => void;
  setFilter: (filter: Filter) => void;
  setQuery: (query: string) => void;
  setListMode: (mode: "inbox" | "archived") => void;
  setDraft: (id: string, draft: string) => void;
  setReply: (reply: ReplyTarget | null) => void;
  sendText: (chatId: string) => void;
  sendVoice: (chatId: string, seconds: number) => void;
  sendFile: (chatId: string) => void;
  sendPlace: (chatId: string) => void;
  toggleReaction: (chatId: string, messageId: string, icon: ReactionIcon) => void;
  deleteMessage: (chatId: string, messageId: string) => void;
  forwardTo: (toChatId: string) => void;
  togglePin: (id: string) => void;
  toggleMute: (id: string) => void;
  toggleArchive: (id: string) => void;
  markUnread: (id: string) => void;
  markRead: (id: string) => void;
  deleteChat: (id: string) => void;
  createChat: (id: string) => void;
  setTheme: (theme: "light" | "dark") => void;
  setCompact: (compact: boolean) => void;
  setFrame: (frame: "sm" | "md" | "lg") => void;
  setListWidth: (listWidth: number) => void;
  setReadReceipts: (on: boolean) => void;
  setShowPreview: (on: boolean) => void;
  setChatMenu: (id: string | null) => void;
  setSettingsOpen: (open: boolean) => void;
  setNewOpen: (open: boolean) => void;
  setProfileId: (id: string | null) => void;
  setForward: (target: ReplyTarget | null) => void;
  setAttachOpen: (open: boolean) => void;
  startCall: (chatId: string, kind: "voice" | "video") => void;
  endCall: () => void;
  bumpFocus: () => void;
  closeTransient: () => void;
  flash: (text: string) => void;
  resetDemo: () => void;
};

const seed = buildSeed();

const memoryStorage = {
  getItem: (name: string) => (typeof window === "undefined" ? null : localStorage.getItem(name)),
  setItem: (name: string, value: string) => {
    if (typeof window !== "undefined") localStorage.setItem(name, value);
  },
  removeItem: (name: string) => {
    if (typeof window !== "undefined") localStorage.removeItem(name);
  },
};

const replyTimers = new Map<string, ReturnType<typeof setTimeout>>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function armToast() {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    useMist.setState({ toast: null });
  }, 1500);
}

function patchMessage(chatId: string, id: string, status: Message["status"]) {
  const st = useMist.getState();
  const list = st.messages[chatId];
  if (!list?.some((m) => m.id === id)) return;
  useMist.setState({
    messages: {
      ...st.messages,
      [chatId]: list.map((m) => (m.id === id ? { ...m, status } : m)),
    },
  });
}

function settle(chatId: string, id: string) {
  setTimeout(() => patchMessage(chatId, id, "sent"), 280);
  setTimeout(() => {
    if (!useMist.getState().readReceipts) return;
    patchMessage(chatId, id, "read");
  }, 720);
}

function deliverReply(chatId: string) {
  const pack = REPLIES[chatId];
  const st = useMist.getState();
  if (!pack || !st.chats.some((c) => c.id === chatId)) {
    useMist.setState({
      chats: st.chats.map((c) => (c.id === chatId ? { ...c, typing: false } : c)),
    });
    return;
  }
  const list = st.messages[chatId] ?? [];
  const line = pack.lines[list.length % pack.lines.length] ?? pack.lines[0] ?? "好。";
  const msg: Message = {
    id: uid("m"),
    chatId,
    from: pack.from,
    text: line,
    at: Date.now(),
    kind: "text",
    reactions: [],
    status: "read",
  };
  const active = st.activeId === chatId;
  useMist.setState({
    messages: { ...st.messages, [chatId]: [...list, msg] },
    chats: st.chats.map((c) =>
      c.id === chatId ? { ...c, typing: false, unread: active ? 0 : c.unread + 1 } : c,
    ),
  });
}

function queueReply(chatId: string) {
  const prev = replyTimers.get(chatId);
  if (prev) clearTimeout(prev);
  const st = useMist.getState();
  const chat = st.chats.find((c) => c.id === chatId);
  if (!chat || chat.kind === "channel" || chat.kind === "saved" || !REPLIES[chatId]) return;
  useMist.setState({
    chats: st.chats.map((c) => (c.id === chatId ? { ...c, typing: true } : c)),
  });
  const delay = 900 + (chatId.length % 4) * 120;
  replyTimers.set(
    chatId,
    setTimeout(() => {
      replyTimers.delete(chatId);
      deliverReply(chatId);
    }, delay),
  );
}

export const useMist = create<MistState>()(
  persist(
    (set, get) => {
      const flash: MistState["flash"] = (text) => {
        set({ toast: text });
        armToast();
      };

      const append = (
        chatId: string,
        fields: Pick<Message, "kind" | "text"> & Partial<Pick<Message, "voice" | "file" | "place">>,
        clearDraft: boolean,
      ) => {
        const chat = get().chats.find((c) => c.id === chatId);
        if (!chat) return;
        if (chat.kind === "channel") {
          flash("這個頻道不能發言");
          return;
        }
        const reply = get().reply;
        const replyId = reply?.chatId === chatId ? reply.messageId : undefined;
        const msg: Message = {
          id: uid("m"),
          chatId,
          from: "me",
          text: fields.text,
          at: Date.now(),
          kind: fields.kind,
          replyId,
          reactions: [],
          status: chat.kind === "saved" ? "read" : "sending",
          voice: fields.voice,
          file: fields.file,
          place: fields.place,
        };
        const list = get().messages[chatId] ?? [];
        set({
          messages: { ...get().messages, [chatId]: [...list, msg] },
          reply: replyId ? null : get().reply,
          attachOpen: false,
          chats: get().chats.map((c) => (c.id === chatId && clearDraft ? { ...c, draft: "" } : c)),
        });
        if (chat.kind !== "saved") settle(chatId, msg.id);
        queueReply(chatId);
      };

      return {
        chats: seed.chats,
        messages: seed.messages,
        activeId: null,
        filter: "all",
        query: "",
        listMode: "inbox",
        theme: "dark",
        compact: false,
        frame: "md",
        listWidth: 384,
        readReceipts: true,
        showPreview: true,
        reply: null,
        chatMenuId: null,
        settingsOpen: false,
        newOpen: false,
        profileId: null,
        forward: null,
        attachOpen: false,
        call: null,
        focusTick: 0,
        toast: null,
        openChat: (id) =>
          set({
            activeId: id,
            reply: get().reply?.chatId === id ? get().reply : null,
            chats: get().chats.map((c) => (c.id === id ? { ...c, unread: 0 } : c)),
          }),
        closeChat: () => set({ activeId: null, reply: null }),
        setFilter: (filter) => set({ filter }),
        setQuery: (query) => set({ query }),
        setListMode: (listMode) => set({ listMode }),
        setDraft: (id, draft) =>
          set({ chats: get().chats.map((c) => (c.id === id ? { ...c, draft } : c)) }),
        setReply: (reply) => set({ reply }),
        sendText: (chatId) => {
          const chat = get().chats.find((c) => c.id === chatId);
          const text = chat?.draft.trim() ?? "";
          if (!text) return;
          append(chatId, { kind: "text", text }, true);
        },
        sendVoice: (chatId, seconds) => {
          const safe = Math.max(1, Math.min(60, Math.round(seconds)));
          append(
            chatId,
            { kind: "voice", text: "", voice: { seconds: safe, bars: barsFrom(safe + chatId.length) } },
            false,
          );
        },
        sendFile: (chatId) =>
          append(
            chatId,
            { kind: "file", text: "", file: { name: "夜市海報-v3.pdf", size: "1.8 MB" } },
            false,
          ),
        sendPlace: (chatId) =>
          append(
            chatId,
            { kind: "place", text: "", place: { title: "天水圍站", detail: "輕鐵 · 出口 A" } },
            false,
          ),
        toggleReaction: (chatId, messageId, icon) => {
          const list = get().messages[chatId] ?? [];
          set({
            messages: {
              ...get().messages,
              [chatId]: list.map((m) => {
                if (m.id !== messageId) return m;
                const has = m.reactions.some((r) => r.icon === icon);
                return {
                  ...m,
                  reactions: has
                    ? m.reactions.filter((r) => r.icon !== icon)
                    : [...m.reactions, { icon, mine: true }],
                };
              }),
            },
          });
        },
        deleteMessage: (chatId, messageId) => {
          const list = (get().messages[chatId] ?? []).filter((m) => m.id !== messageId);
          const reply = get().reply;
          set({
            messages: { ...get().messages, [chatId]: list },
            reply: reply?.messageId === messageId ? null : reply,
          });
          flash("已刪除");
        },
        forwardTo: (toChatId) => {
          const targetRef = get().forward;
          if (!targetRef) return;
          const src = (get().messages[targetRef.chatId] ?? []).find((m) => m.id === targetRef.messageId);
          const fromChat = get().chats.find((c) => c.id === targetRef.chatId);
          const to = get().chats.find((c) => c.id === toChatId);
          if (!src || !to) return;
          if (to.kind === "channel") {
            flash("不能轉發到頻道");
            return;
          }
          const msg: Message = {
            ...src,
            id: uid("m"),
            chatId: toChatId,
            from: "me",
            at: Date.now(),
            status: to.kind === "saved" ? "read" : "sending",
            replyId: undefined,
            reactions: [],
            forwarded: src.from === "me" ? (fromChat?.title ?? "你") : src.from,
          };
          const list = get().messages[toChatId] ?? [];
          set({
            messages: { ...get().messages, [toChatId]: [...list, msg] },
            forward: null,
          });
          if (to.kind !== "saved") settle(toChatId, msg.id);
          flash(`已轉發到${to.title}`);
        },
        togglePin: (id) => {
          const chat = get().chats.find((c) => c.id === id);
          if (!chat) return;
          const pinned = !chat.pinned;
          set({
            chatMenuId: null,
            chats: get().chats.map((c) => (c.id === id ? { ...c, pinned } : c)),
          });
          flash(pinned ? "已置頂" : "已取消置頂");
        },
        toggleMute: (id) => {
          const chat = get().chats.find((c) => c.id === id);
          if (!chat) return;
          const muted = !chat.muted;
          set({
            chatMenuId: null,
            chats: get().chats.map((c) => (c.id === id ? { ...c, muted } : c)),
          });
          flash(muted ? "已靜音" : "已取消靜音");
        },
        toggleArchive: (id) => {
          const chat = get().chats.find((c) => c.id === id);
          if (!chat) return;
          const archived = !chat.archived;
          set({
            chatMenuId: null,
            profileId: null,
            activeId: archived && get().activeId === id ? null : get().activeId,
            chats: get().chats.map((c) => (c.id === id ? { ...c, archived } : c)),
          });
          flash(archived ? "已封存" : "已移出封存");
        },
        markUnread: (id) =>
          set({
            chatMenuId: null,
            activeId: get().activeId === id ? null : get().activeId,
            chats: get().chats.map((c) => (c.id === id ? { ...c, unread: Math.max(1, c.unread) } : c)),
          }),
        markRead: (id) =>
          set({
            chatMenuId: null,
            chats: get().chats.map((c) => (c.id === id ? { ...c, unread: 0 } : c)),
          }),
        deleteChat: (id) => {
          const messages = { ...get().messages };
          delete messages[id];
          set({
            messages,
            chats: get().chats.filter((c) => c.id !== id),
            activeId: get().activeId === id ? null : get().activeId,
            chatMenuId: null,
            profileId: get().profileId === id ? null : get().profileId,
          });
          flash("已刪除對話");
        },
        createChat: (id) => {
          const existing = get().chats.find((c) => c.id === id);
          if (existing) {
            get().openChat(id);
            set({ newOpen: false });
            return;
          }
          const person = DIRECTORY.find((p) => p.id === id);
          if (!person) return;
          const chat: Chat = {
            id: person.id,
            title: person.title,
            kind: "dm",
            folder: person.folder,
            members: [],
            pinned: false,
            muted: false,
            archived: false,
            unread: 0,
            draft: "",
            online: false,
            lastSeen: Date.now(),
            typing: false,
            about: person.about,
          };
          set({
            chats: [chat, ...get().chats],
            messages: { ...get().messages, [chat.id]: [] },
            activeId: chat.id,
            newOpen: false,
            listMode: "inbox",
          });
        },
        setTheme: (theme) => set({ theme }),
        setCompact: (compact) => set({ compact }),
        setFrame: (frame) => set({ frame }),
        setListWidth: (listWidth) => set({ listWidth }),
        setReadReceipts: (readReceipts) => set({ readReceipts }),
        setShowPreview: (showPreview) => set({ showPreview }),
        setChatMenu: (chatMenuId) => set({ chatMenuId }),
        setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
        setNewOpen: (newOpen) => set({ newOpen }),
        setProfileId: (profileId) => set({ profileId, chatMenuId: null }),
        setForward: (forward) => set({ forward }),
        setAttachOpen: (attachOpen) => set({ attachOpen }),
        startCall: (chatId, kind) => set({ call: { chatId, kind } }),
        endCall: () => set({ call: null }),
        bumpFocus: () => set({ focusTick: get().focusTick + 1 }),
        closeTransient: () =>
          set({
            settingsOpen: false,
            newOpen: false,
            chatMenuId: null,
            profileId: null,
            forward: null,
            attachOpen: false,
          }),
        flash,
        resetDemo: () => {
          replyTimers.forEach((t) => clearTimeout(t));
          replyTimers.clear();
          const next = buildSeed(Date.now());
          set({
            chats: next.chats,
            messages: next.messages,
            activeId: null,
            filter: "all",
            query: "",
            listMode: "inbox",
            reply: null,
            chatMenuId: null,
            settingsOpen: false,
            newOpen: false,
            profileId: null,
            forward: null,
            attachOpen: false,
            call: null,
            toast: "已還原示範對話",
          });
          armToast();
        },
      };
    },
    {
      name: "mist-v1",
      skipHydration: true,
      storage: createJSONStorage(() => memoryStorage),
      partialize: (s) => ({
        chats: s.chats.map((c) => ({ ...c, typing: false })),
        messages: s.messages,
        theme: s.theme,
        compact: s.compact,
        frame: s.frame,
        listWidth: s.listWidth,
        readReceipts: s.readReceipts,
        showPreview: s.showPreview,
      }),
      merge: (persisted, current) => {
        if (!persisted || typeof persisted !== "object") return current;
        const p = persisted as Partial<MistState>;
        const chats = Array.isArray(p.chats) ? p.chats.map((c) => ({ ...c, typing: false })) : current.chats;
        const messages =
          p.messages && typeof p.messages === "object" ? p.messages : current.messages;
        return {
          ...current,
          theme: p.theme === "dark" ? "dark" : p.theme === "light" ? "light" : current.theme,
          compact: typeof p.compact === "boolean" ? p.compact : current.compact,
          frame: p.frame === "sm" || p.frame === "lg" ? p.frame : "md",
          listWidth: typeof p.listWidth === "number" && p.listWidth >= 220 && p.listWidth <= 760 ? p.listWidth : 384,
          readReceipts: typeof p.readReceipts === "boolean" ? p.readReceipts : current.readReceipts,
          showPreview: typeof p.showPreview === "boolean" ? p.showPreview : current.showPreview,
          chats,
          messages,
        };
      },
    },
  ),
);
