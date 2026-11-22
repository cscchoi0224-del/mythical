import {
  ArrowDown,
  Bookmark,
  Check,
  CheckCheck,
  ChevronLeft,
  Clock,
  Copy,
  FileText,
  Forward,
  Heart,
  MapPin,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pause,
  Phone,
  Play,
  Reply,
  Search,
  Send,
  Sparkles,
  ThumbsUp,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/mist/Avatar";
import {
  EMPTY_MESSAGES,
  REACTION_ICONS,
  clock,
  dayKey,
  dayLabel,
  formatDuration,
  listTime,
  snippet,
  type Message,
  type ReactionIcon,
} from "@/lib/mist/model";
import { useMist } from "@/lib/mist/store";
import { cn } from "@/lib/utils";

const ICONS = {
  heart: Heart,
  spark: Sparkles,
  up: ThumbsUp,
  mark: Bookmark,
} as const;

export function Thread({ chatId }: { chatId: string }) {
  const chat = useMist((s) => s.chats.find((c) => c.id === chatId));
  const messages = useMist((s) => s.messages[chatId] ?? EMPTY_MESSAGES);
  const closeChat = useMist((s) => s.closeChat);
  const setChatMenu = useMist((s) => s.setChatMenu);
  const startCall = useMist((s) => s.startCall);
  const [searching, setSearching] = useState(false);
  const [threadQuery, setThreadQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    setSearching(false);
    setThreadQuery("");
    setSelected(null);
  }, [chatId]);

  if (!chat) {
    return (
      <div className="grid h-full place-items-center text-sm text-muted">這個對話不在了</div>
    );
  }

  const q = threadQuery.trim().toLowerCase();
  const shown = q
    ? messages.filter((m) => snippet(m).toLowerCase().includes(q) || m.from.toLowerCase().includes(q))
    : messages;

  const subtitle = chat.typing
    ? "正在輸入…"
    : chat.kind === "saved"
      ? "備忘"
      : chat.kind === "channel"
        ? "頻道 · 只讀"
        : chat.kind === "group"
          ? `${chat.members.length + 1} 位成員`
          : chat.online
            ? "在線上"
            : `最後上線 ${listTime(chat.lastSeen)}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="pt-safe shrink-0 border-b border-line bg-panel">
        {searching ? (
          <div className="flex h-14 items-center gap-2 px-2">
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-full"
              aria-label="關閉搜尋"
              onClick={() => {
                setSearching(false);
                setThreadQuery("");
              }}
            >
              <X className="size-5" />
            </button>
            <input
              autoFocus
              value={threadQuery}
              onChange={(e) => setThreadQuery(e.target.value)}
              placeholder="搜尋此對話"
              aria-label="搜尋此對話"
              className="h-11 min-w-0 flex-1 rounded-full bg-mist px-4 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
            />
          </div>
        ) : (
          <div className="flex h-14 items-center gap-1 px-1">
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-full md:hidden"
              aria-label="返回"
              onClick={closeChat}
            >
              <ChevronLeft className="size-6" />
            </button>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl px-1 text-left"
              onClick={() => useMist.getState().setProfileId(chat.id)}
            >
              <Avatar name={chat.title} size="sm" online={chat.online && chat.kind === "dm"} />
              <span className="min-w-0">
                <span className="block truncate font-semibold leading-tight">{chat.title}</span>
                <span className={cn("block truncate text-xs", chat.typing ? "text-mint" : "text-muted")}>
                  {subtitle}
                </span>
              </span>
            </button>
            {chat.kind === "dm" || chat.kind === "group" ? (
              <>
                <button
                  type="button"
                  className="grid size-11 shrink-0 place-items-center rounded-full"
                  aria-label="語音通話"
                  onClick={() => startCall(chat.id, "voice")}
                >
                  <Phone className="size-5" />
                </button>
                <button
                  type="button"
                  className="hidden size-11 shrink-0 place-items-center rounded-full sm:grid"
                  aria-label="視訊通話"
                  onClick={() => startCall(chat.id, "video")}
                >
                  <Video className="size-5" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-full"
              aria-label="搜尋此對話"
              onClick={() => setSearching(true)}
            >
              <Search className="size-5" />
            </button>
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center rounded-full"
              aria-label="對話選項"
              onClick={() => setChatMenu(chat.id)}
            >
              <MoreHorizontal className="size-5" />
            </button>
          </div>
        )}
      </header>
      <MessagePane
        chatId={chatId}
        messages={shown}
        all={messages}
        typing={chat.typing}
        named={chat.kind === "group"}
        emptyLabel={q ? "沒有符合的訊息" : "還沒有訊息。說一聲吧。"}
        selected={selected}
        onSelect={setSelected}
      />
      {selected ? (
        <ActionBar
          chatId={chatId}
          message={messages.find((m) => m.id === selected) ?? null}
          onClear={() => setSelected(null)}
        />
      ) : null}
      <Composer chatId={chatId} readOnly={chat.kind === "channel"} />
    </div>
  );
}

export function EmptyThread() {
  return (
    <div className="grid h-full place-items-center px-8 text-center">
      <div>
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-mint text-on-mint">
          <span className="text-2xl font-semibold">霧</span>
        </span>
        <h2 className="mt-4 text-2xl font-semibold text-balance">霧訊</h2>
        <p className="mt-2 max-w-xs text-sm text-pretty text-muted">
          選一個對話，或開一則新的。訊息留在這部裝置，重開還在。
        </p>
      </div>
    </div>
  );
}

function MessagePane({
  chatId,
  messages,
  all,
  typing,
  emptyLabel,
  selected,
  onSelect,
  named,
}: {
  chatId: string;
  messages: Message[];
  all: Message[];
  typing: boolean;
  emptyLabel: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
  named: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [jump, setJump] = useState(false);
  const byId = useMemo(() => new Map(all.map((m) => [m.id, m])), [all]);

  useLayoutEffect(() => {
    stick.current = true;
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatId]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !stick.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, typing, chatId]);

  useLayoutEffect(() => {
    if (!selected) return;
    const node = scroller.current?.querySelector(`[data-mid="${selected}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = gap < 72;
    setJump(!stick.current);
  };

  const scrollDown = () => {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scroller} onScroll={onScroll} className="scroll h-full overflow-y-auto" role="log">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-1 px-3 py-3">
          {messages.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted">{emptyLabel}</p>
          ) : (
            messages.map((m, i) => {
              const prev = messages[i - 1];
              const day = !prev || dayKey(prev.at) !== dayKey(m.at);
              const cluster =
                !!prev &&
                !day &&
                prev.from === m.from &&
                m.at - prev.at < 5 * 60_000 &&
                prev.kind === "text" &&
                m.kind === "text";
              return (
                <div key={m.id}>
                  {day ? (
                    <div className="my-3 grid place-items-center">
                      <span className="rounded-full bg-panel px-3 py-1 text-xs text-muted">
                        {dayLabel(m.at)}
                      </span>
                    </div>
                  ) : null}
                  <Bubble
                    message={m}
                    reply={m.replyId ? byId.get(m.replyId) : undefined}
                    missingReply={Boolean(m.replyId && !byId.get(m.replyId))}
                    cluster={cluster}
                    named={named}
                    selected={selected === m.id}
                    onSelect={() => onSelect(selected === m.id ? null : m.id)}
                  />
                </div>
              );
            })
          )}
          {typing ? (
            <div className="mist-rise mr-auto rounded-2xl rounded-bl-md bg-them px-4 py-3 text-sm text-muted">
              正在輸入…
            </div>
          ) : null}
        </div>
      </div>
      {jump ? (
        <button
          type="button"
          onClick={scrollDown}
          className="absolute right-4 bottom-4 grid size-11 place-items-center rounded-full bg-panel text-ink shadow-sm ring-1 ring-line"
          aria-label="回到最新"
        >
          <ArrowDown className="size-5" />
        </button>
      ) : null}
    </div>
  );
}

function Bubble({
  message,
  reply,
  missingReply,
  cluster,
  named,
  selected,
  onSelect,
}: {
  message: Message;
  reply?: Message;
  missingReply: boolean;
  cluster: boolean;
  named: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const mine = message.from === "me";
  return (
      <div className={cn("flex", mine ? "justify-end" : "justify-start", cluster ? "mt-0.5" : "mt-2")} data-mid={message.id}>
      <div
        role="presentation"
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect();
          }
        }}
        className={cn(
          "max-w-xs rounded-2xl px-3 py-2 text-left text-sm leading-relaxed",
          mine
            ? "rounded-br-md bg-bubble text-bubble-ink"
            : "rounded-bl-md bg-them text-ink",
          selected && "ring-2 ring-mint",
          message.id.startsWith("m") && "mist-rise",
        )}
      >
        {named && !mine && !cluster ? (
          <span className="mb-0.5 block text-xs font-medium text-mint">{message.from}</span>
        ) : null}
        {message.forwarded ? (
          <span className="mb-1 block text-xs text-mint">轉自 {message.forwarded}</span>
        ) : null}
        {reply ? (
          <span className="mb-1 block border-l-2 border-mint pl-2">
            <span className="block text-xs font-medium text-mint">{reply.from === "me" ? "你" : reply.from}</span>
            <span className="line-clamp-2 text-xs text-muted">{snippet(reply)}</span>
          </span>
        ) : missingReply ? (
          <span className="mb-1 block text-xs text-muted">原訊息已刪除</span>
        ) : null}
        {message.kind === "text" ? <p className="wrap-break-word whitespace-pre-wrap">{message.text}</p> : null}
        {message.kind === "voice" && message.voice ? <VoiceBody voice={message.voice} /> : null}
        {message.kind === "file" && message.file ? (
          <span className="flex items-center gap-3 py-1">
            <span className="grid size-10 place-items-center rounded-xl bg-soft text-mint">
              <FileText className="size-5" />
            </span>
            <span>
              <span className="block font-medium">{message.file.name}</span>
              <span className="text-xs text-muted">{message.file.size}</span>
            </span>
          </span>
        ) : null}
        {message.kind === "place" && message.place ? (
          <span className="block py-1">
            <span className="mb-1 flex items-center gap-2 font-medium">
              <MapPin className="size-4 text-mint" />
              {message.place.title}
            </span>
            <span className="text-xs text-muted">{message.place.detail}</span>
          </span>
        ) : null}
        <span className="mt-1 flex items-center justify-end gap-1 text-xs text-muted">
          <span className="tabular-nums">{clock(message.at)}</span>
          {mine ? <Ticks status={message.status} /> : null}
        </span>
        {message.reactions.length > 0 ? (
          <span className="mt-1 flex flex-wrap gap-1">
            {message.reactions.map((r) => {
              const Icon = ICONS[r.icon];
              return (
                <span key={r.icon} className="inline-flex items-center gap-1 rounded-full bg-soft px-2 py-0.5 text-mint">
                  <Icon className="size-3.5" />
                </span>
              );
            })}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function Ticks({ status }: { status: Message["status"] }) {
  if (status === "sending") return <Clock className="size-3" aria-label="傳送中" />;
  if (status === "read") return <CheckCheck className="size-3.5 text-mint" aria-label="已讀" />;
  return <Check className="size-3.5" aria-label="已送出" />;
}

function VoiceBody({ voice }: { voice: { seconds: number; bars: number[] } }) {
  const [play, setPlay] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!play) return;
    const started = performance.now();
    let frame = 0;
    const loop = (now: number) => {
      const t = (now - started) / (voice.seconds * 1000);
      if (t >= 1) {
        setPlay(false);
        setProgress(0);
        return;
      }
      setProgress(t);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [play, voice.seconds]);

  return (
    <span className="flex items-center gap-2 py-1">
      <button
        type="button"
        aria-label={play ? "暫停語音" : "播放語音"}
        onClick={(e) => {
          e.stopPropagation();
          setPlay((v) => !v);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-on-mint"
      >
        {play ? <Pause className="size-4" /> : <Play className="size-4" />}
      </button>
      <span className="flex h-8 items-end gap-0.5" aria-hidden="true">
        {voice.bars.map((b, i) => (
          <span
            key={i}
            className={cn(
              "w-0.5 rounded-full",
              i / voice.bars.length < progress ? "bg-mint" : "bg-current opacity-30",
            )}
            style={{ height: `${Math.max(18, b)}%` }}
          />
        ))}
      </span>
      <span className="text-xs tabular-nums text-muted">{formatDuration(voice.seconds)}</span>
    </span>
  );
}

function ActionBar({
  chatId,
  message,
  onClear,
}: {
  chatId: string;
  message: Message | null;
  onClear: () => void;
}) {
  const setReply = useMist((s) => s.setReply);
  const bumpFocus = useMist((s) => s.bumpFocus);
  const toggleReaction = useMist((s) => s.toggleReaction);
  const deleteMessage = useMist((s) => s.deleteMessage);
  const setForward = useMist((s) => s.setForward);
  const flash = useMist((s) => s.flash);
  if (!message) return null;

  const copy = async () => {
    const text = snippet(message);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    flash("已複製");
    onClear();
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl items-center gap-1 overflow-x-auto px-3 py-2">
      <IconBtn
        label="回覆"
        onClick={() => {
          setReply({ chatId, messageId: message.id });
          bumpFocus();
          onClear();
        }}
      >
        <Reply className="size-5" />
      </IconBtn>
      <IconBtn label="複製" onClick={() => void copy()}>
        <Copy className="size-5" />
      </IconBtn>
      <IconBtn
        label="轉發"
        onClick={() => {
          setForward({ chatId, messageId: message.id });
          onClear();
        }}
      >
        <Forward className="size-5" />
      </IconBtn>
      {REACTION_ICONS.map((icon) => (
        <IconBtn
          key={icon}
          label="回應"
          onClick={() => toggleReaction(chatId, message.id, icon)}
          active={message.reactions.some((r) => r.icon === icon)}
        >
          <ReactionGlyph icon={icon} />
        </IconBtn>
      ))}
      <IconBtn
        label="刪除"
        onClick={() => {
          deleteMessage(chatId, message.id);
          onClear();
        }}
      >
        <Trash2 className="size-5" />
      </IconBtn>
    </div>
  );
}

function ReactionGlyph({ icon }: { icon: ReactionIcon }) {
  const Icon = ICONS[icon];
  return <Icon className="size-5" />;
}

function IconBtn({
  label,
  onClick,
  children,
  active = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full",
        active ? "bg-soft text-mint" : "bg-mist text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Composer({ chatId, readOnly }: { chatId: string; readOnly: boolean }) {
  const draft = useMist((s) => s.chats.find((c) => c.id === chatId)?.draft ?? "");
  const reply = useMist((s) => (s.reply?.chatId === chatId ? s.reply : null));
  const messages = useMist((s) => s.messages[chatId] ?? EMPTY_MESSAGES);
  const setDraft = useMist((s) => s.setDraft);
  const setReply = useMist((s) => s.setReply);
  const sendText = useMist((s) => s.sendText);
  const sendVoice = useMist((s) => s.sendVoice);
  const setAttachOpen = useMist((s) => s.setAttachOpen);
  const focusTick = useMist((s) => s.focusTick);
  const area = useRef<HTMLTextAreaElement>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(0);
  const skipFocus = useRef(true);

  const quoted = reply ? messages.find((m) => m.id === reply.messageId) : undefined;

  useEffect(() => {
    if (skipFocus.current) {
      skipFocus.current = false;
      return;
    }
    area.current?.focus();
  }, [focusTick]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [draft, chatId]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setElapsed(Math.min(60, (Date.now() - started.current) / 1000));
    }, 200);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    setRecording(false);
    setElapsed(0);
  }, [chatId]);

  if (readOnly) {
    return (
      <footer className="pb-safe shrink-0 border-t border-line bg-panel">
        <p className="px-4 py-4 text-center text-sm text-muted">這個頻道只讀</p>
      </footer>
    );
  }

  const finishVoice = () => {
    const seconds = Math.max(1, elapsed || (Date.now() - started.current) / 1000);
    setRecording(false);
    setElapsed(0);
    sendVoice(chatId, seconds);
  };

  return (
    <footer className="pb-safe shrink-0 border-t border-line bg-panel">
      {quoted ? (
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 pt-2">
          <span className="min-w-0 flex-1 border-l-2 border-mint pl-2">
            <span className="block text-xs font-medium text-mint">{quoted.from === "me" ? "你" : quoted.from}</span>
            <span className="block truncate text-xs text-muted">{snippet(quoted)}</span>
          </span>
          <button type="button" aria-label="取消回覆" className="grid size-11 place-items-center" onClick={() => setReply(null)}>
            <X className="size-5" />
          </button>
        </div>
      ) : null}
      <form
        className="mx-auto flex w-full max-w-3xl items-end gap-1 px-2 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (recording) finishVoice();
          else sendText(chatId);
        }}
      >
        {recording ? (
          <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-mist px-4 text-sm">
            <span className="mist-pulse size-2.5 rounded-full bg-mint" />
            <span className="text-mint">錄音中</span>
            <span className="tabular-nums text-muted">{formatDuration(elapsed)}</span>
            <button
              type="button"
              className="ml-auto text-sm text-muted"
              onClick={() => {
                setRecording(false);
                setElapsed(0);
              }}
            >
              取消
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              aria-label="附件"
              className="grid size-11 shrink-0 place-items-center rounded-full text-muted"
              onClick={() => setAttachOpen(true)}
            >
              <Paperclip className="size-5" />
            </button>
            <textarea
              ref={area}
              rows={1}
              value={draft}
              aria-label="訊息"
              placeholder="訊息"
              onChange={(e) => setDraft(chatId, e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                if (window.matchMedia("(pointer: coarse)").matches) return;
                e.preventDefault();
                sendText(chatId);
              }}
              className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl bg-mist px-4 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
            />
          </>
        )}
        {draft.trim() || recording ? (
          <button
            type="submit"
            aria-label="傳送"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-on-mint"
          >
            <Send className="size-5" />
          </button>
        ) : (
          <button
            type="button"
            aria-label="語音訊息"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-mint text-on-mint"
            onClick={() => {
              started.current = Date.now();
              setElapsed(0);
              setRecording(true);
            }}
          >
            <Mic className="size-5" />
          </button>
        )}
      </form>
    </footer>
  );
}
