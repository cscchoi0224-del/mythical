import { Archive, BellOff, MessageCircle, Pencil, Pin, Search, Settings } from "lucide-react";
import { useMemo, useRef } from "react";
import { Avatar } from "@/components/mist/Avatar";
import { listTime, matchFilter, snippet, sortChats, type Chat, type Filter, type Message } from "@/lib/mist/model";
import { useMist } from "@/lib/mist/store";
import { cn } from "@/lib/utils";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "personal", label: "個人" },
  { id: "group", label: "群組" },
  { id: "channel", label: "頻道" },
  { id: "work", label: "工作" },
];

export function ChatList() {
  const chats = useMist((s) => s.chats);
  const messages = useMist((s) => s.messages);
  const filter = useMist((s) => s.filter);
  const query = useMist((s) => s.query);
  const listMode = useMist((s) => s.listMode);
  const activeId = useMist((s) => s.activeId);
  const compact = useMist((s) => s.compact);
  const showPreview = useMist((s) => s.showPreview);
  const setFilter = useMist((s) => s.setFilter);
  const setQuery = useMist((s) => s.setQuery);
  const setListMode = useMist((s) => s.setListMode);
  const openChat = useMist((s) => s.openChat);
  const setChatMenu = useMist((s) => s.setChatMenu);
  const setNewOpen = useMist((s) => s.setNewOpen);

  const archivedCount = chats.filter((c) => c.archived).length;
  const q = query.trim().toLowerCase();

  const visible = useMemo(() => {
    const base = chats.filter((c) => (listMode === "archived" ? c.archived : !c.archived));
    const filtered = base.filter((c) => {
      if (listMode === "inbox" && !matchFilter(c, filter)) return false;
      if (!q) return true;
      const blob = [c.title, c.about, ...c.members, ...(messages[c.id] ?? []).map((m) => m.text)]
        .join("\n")
        .toLowerCase();
      return blob.includes(q);
    });
    return sortChats(filtered, messages);
  }, [chats, messages, filter, q, listMode]);

  const unreadOf = (id: Filter) =>
    chats.filter((c) => !c.archived && matchFilter(c, id) && c.unread > 0).length;

  const showSections = listMode === "inbox" && !q && visible.some((c) => c.pinned);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel">
      <header className="pt-safe shrink-0 px-4">
        <div className="flex h-14 items-center gap-3">
          {listMode === "archived" ? (
            <button
              type="button"
              className="grid size-11 place-items-center rounded-full text-ink"
              onClick={() => setListMode("inbox")}
              aria-label="返回對話"
            >
              <Archive className="size-5" />
            </button>
          ) : (
            <span className="grid size-9 place-items-center rounded-2xl bg-mint text-on-mint">
              <MessageCircle className="size-5" strokeWidth={2.2} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold leading-tight">
              {listMode === "archived" ? "已封存" : "霧訊"}
            </h1>
            <p className="truncate text-xs text-muted">對話留在這部裝置</p>
          </div>
          {listMode === "inbox" ? (
            <div className="flex items-center">
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full text-ink"
                aria-label="新對話"
                onClick={() => setNewOpen(true)}
              >
                <Pencil className="size-5" />
              </button>
              <button
                type="button"
                className="grid size-11 place-items-center rounded-full text-ink"
                aria-label="設定"
                onClick={() => {
                  const open = (window as Window & { __mythicalOpenSettings?: (next?: string) => void }).__mythicalOpenSettings;
                  if (open) open("chimera");
                }}
              >
                <Settings className="size-5" />
              </button>
            </div>
          ) : null}
        </div>
        <label className="relative mb-3 block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={listMode === "archived" ? "搜尋封存" : "搜尋對話或訊息"}
            aria-label="搜尋"
            className="h-11 w-full rounded-full bg-mist pr-4 pl-10 text-sm text-ink outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
          />
        </label>
        {listMode === "inbox" ? (
          <div className="scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-3">
            {FILTERS.map((tab) => {
              const on = filter === tab.id;
              const count = unreadOf(tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    "relative h-10 shrink-0 rounded-full px-4 text-sm font-medium",
                    on ? "bg-brass text-on-mint" : "bg-mist text-muted",
                  )}
                >
                  {tab.label}
                  {count > 0 ? (
                    <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-mint" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </header>
      <div className="scroll min-h-0 flex-1 overflow-y-auto">
        {listMode === "inbox" && archivedCount > 0 && !q ? (
          <button
            type="button"
            onClick={() => setListMode("archived")}
            className="flex h-14 w-full items-center gap-3 px-4 text-left"
          >
            <span className="grid size-12 place-items-center rounded-full bg-mist text-mint">
              <Archive className="size-5" />
            </span>
            <span className="min-w-0 flex-1 border-b border-line py-3">
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">已封存</span>
                <span className="text-sm tabular-nums text-muted">{archivedCount}</span>
              </span>
            </span>
          </button>
        ) : null}
        {visible.length === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-muted">
            {q ? "沒有符合的對話" : "這個分類還沒有對話"}
          </p>
        ) : (
          visible.map((chat, index) => {
            const prev = visible[index - 1];
            const label =
              showSections && chat.pinned && !prev?.pinned
                ? "置頂"
                : showSections && prev?.pinned && !chat.pinned
                  ? "對話"
                  : null;
            return (
              <div key={chat.id}>
                {label ? (
                  <p className="px-4 pt-3 pb-1 text-xs font-medium tracking-wide text-faint">{label}</p>
                ) : null}
                <ChatRow
                  chat={chat}
                  active={activeId === chat.id}
                  compact={compact}
                  time={listTime(messages[chat.id]?.at(-1)?.at ?? chat.lastSeen)}
                  preview={previewLine(chat, messages[chat.id], showPreview)}
                  onOpen={() => openChat(chat.id)}
                  onMenu={() => setChatMenu(chat.id)}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function previewLine(chat: Chat, list: Message[] | undefined, showPreview: boolean) {
  if (chat.typing) return { kind: "typing" as const, text: "正在輸入…" };
  if (chat.draft.trim()) {
    return { kind: "draft" as const, text: showPreview ? chat.draft.trim() : "" };
  }
  const last = list?.at(-1);
  if (!last) return { kind: "text" as const, text: "尚未有訊息" };
  if (!showPreview) return { kind: "text" as const, text: "訊息" };
  const body = snippet(last);
  if (last.from === "me") return { kind: "text" as const, text: `你：${body}` };
  if (chat.kind === "group") return { kind: "text" as const, text: `${last.from}：${body}` };
  return { kind: "text" as const, text: body };
}

function ChatRow({
  chat,
  active,
  compact,
  time,
  preview,
  onOpen,
  onMenu,
}: {
  chat: Chat;
  active: boolean;
  compact: boolean;
  time: string;
  preview: { kind: "typing" | "draft" | "text"; text: string };
  onOpen: () => void;
  onMenu: () => void;
}) {
  const timer = useRef<number | null>(null);
  const held = useRef(false);

  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <button
      type="button"
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onOpen();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu();
      }}
      onPointerDown={() => {
        held.current = false;
        clear();
        timer.current = window.setTimeout(() => {
          held.current = true;
          onMenu();
        }, 460);
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      className={cn(
        "flex w-full items-center gap-3 px-4 text-left select-none",
        compact ? "py-1.5" : "py-0.5",
        active && "bg-mist",
      )}
    >
      <Avatar name={chat.title} online={chat.online && chat.kind === "dm"} />
      <span className="min-w-0 flex-1 border-b border-line py-3">
        <span className="flex items-baseline justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate font-medium">{chat.title}</span>
            {chat.pinned ? <Pin className="size-3 shrink-0 text-faint" aria-label="已置頂" /> : null}
            {chat.muted ? <BellOff className="size-3 shrink-0 text-faint" aria-label="已靜音" /> : null}
          </span>
          <span className={cn("shrink-0 text-xs tabular-nums", chat.unread > 0 && !chat.muted ? "text-mint" : "text-muted")}>
            {time}
          </span>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-3">
          <span className="truncate text-sm text-muted">
            {preview.kind === "typing" ? (
              <span className="text-mint">{preview.text}</span>
            ) : preview.kind === "draft" ? (
              <>
                <span className="text-mint">草稿：</span>
                {preview.text}
              </>
            ) : (
              preview.text
            )}
          </span>
          {chat.unread > 0 ? (
            <span
              className={cn(
                "grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                chat.muted ? "bg-mist text-muted" : "bg-mint text-on-mint",
              )}
            >
              {chat.unread}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
