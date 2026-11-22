import {
  Archive,
  Bell,
  BellOff,
  FileText,
  MapPin,
  Moon,
  Phone,
  Pin,
  Sun,
  Video,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/mist/Avatar";
import { DIRECTORY, EMPTY_MESSAGES, formatDuration, snippet, sortChats } from "@/lib/mist/model";
import { useMist } from "@/lib/mist/store";
import { cn } from "@/lib/utils";

export function Sheets() {
  return (
    <>
      <SettingsSheet />
      <NewChatSheet />
      <ChatMenuSheet />
      <ProfileSheet />
      <ForwardSheet />
      <AttachSheet />
      <CallOverlay />
    </>
  );
}

function Scrim({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="mist-fade fixed inset-0 z-sheet">
      <button type="button" aria-label="關閉" className="absolute inset-0 bg-scrim" onClick={onClose} />
      {children}
    </div>
  );
}

function SettingsSheet() {
  const open = useMist((s) => s.settingsOpen);
  const theme = useMist((s) => s.theme);
  const compact = useMist((s) => s.compact);
  const readReceipts = useMist((s) => s.readReceipts);
  const showPreview = useMist((s) => s.showPreview);
  const setTheme = useMist((s) => s.setTheme);
  const setCompact = useMist((s) => s.setCompact);
  const setReadReceipts = useMist((s) => s.setReadReceipts);
  const setShowPreview = useMist((s) => s.setShowPreview);
  const setSettingsOpen = useMist((s) => s.setSettingsOpen);
  const resetDemo = useMist((s) => s.resetDemo);
  if (!open) return null;
  return (
    <Scrim onClose={() => setSettingsOpen(false)}>
      <aside className="mist-drawer absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-panel text-ink">
        <SheetHead title="設定" onClose={() => setSettingsOpen(false)} />
        <div className="scroll min-h-0 flex-1 overflow-y-auto px-4 pb-8">
          <p className="pt-2 pb-2 text-xs font-medium text-faint">外觀</p>
          <div className="grid grid-cols-2 gap-2">
            <ThemeButton on={theme === "light"} label="淺色" icon={<Sun className="size-4" />} onClick={() => setTheme("light")} />
            <ThemeButton on={theme === "dark"} label="深色" icon={<Moon className="size-4" />} onClick={() => setTheme("dark")} />
          </div>
          <div className="mt-6 flex flex-col">
            <SwitchRow label="緊湊列表" detail="對話列收短一點" on={compact} onToggle={() => setCompact(!compact)} />
            <SwitchRow label="已讀回條" detail="送出後顯示雙勾" on={readReceipts} onToggle={() => setReadReceipts(!readReceipts)} />
            <SwitchRow label="訊息預覽" detail="列表顯示最後一句" on={showPreview} onToggle={() => setShowPreview(!showPreview)} />
          </div>
          <p className="pt-6 text-sm leading-relaxed text-muted">
            霧訊是順滑的第三方訊息介面。對話存在這部裝置，不經過另一個帳號。長按對話可以置頂、靜音或封存。
          </p>
          <button
            type="button"
            onClick={resetDemo}
            className="mt-6 h-11 w-full rounded-full bg-mist text-sm font-medium"
          >
            還原示範對話
          </button>
        </div>
      </aside>
    </Scrim>
  );
}

function ThemeButton({
  on,
  label,
  icon,
  onClick,
}: {
  on: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium",
        on ? "bg-brass text-on-mint" : "bg-mist text-muted",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function SwitchRow({
  label,
  detail,
  on,
  onToggle,
}: {
  label: string;
  detail: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5", on ? "bg-mint" : "bg-line")}
      >
        <span className={cn("size-6 rounded-full bg-panel transition-transform", on && "translate-x-5")} />
      </button>
    </div>
  );
}

function NewChatSheet() {
  const open = useMist((s) => s.newOpen);
  const chats = useMist((s) => s.chats);
  const setNewOpen = useMist((s) => s.setNewOpen);
  const createChat = useMist((s) => s.createChat);
  const openChat = useMist((s) => s.openChat);
  if (!open) return null;
  const known = new Set(chats.map((c) => c.id));
  const fresh = DIRECTORY.filter((p) => !known.has(p.id));
  const recent = chats.filter((c) => !c.archived);
  return (
    <Scrim onClose={() => setNewOpen(false)}>
      <div className="mist-sheet absolute inset-x-0 bottom-0 max-h-[80%] rounded-t-3xl bg-panel pb-safe">
        <SheetHead title="新對話" onClose={() => setNewOpen(false)} />
        <div className="scroll max-h-[60vh] overflow-y-auto px-2 pb-4">
          {fresh.map((p) => (
            <RowButton key={p.id} name={p.title} detail={p.about} onClick={() => createChat(p.id)} />
          ))}
          {recent.map((c) => (
            <RowButton
              key={c.id}
              name={c.title}
              detail={c.about}
              onClick={() => {
                openChat(c.id);
                setNewOpen(false);
              }}
            />
          ))}
        </div>
      </div>
    </Scrim>
  );
}

function RowButton({ name, detail, onClick, disabled }: { name: string; detail: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left disabled:opacity-40"
    >
      <Avatar name={name} size="sm" />
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        <span className="block truncate text-xs text-muted">{detail}</span>
      </span>
    </button>
  );
}

function ChatMenuSheet() {
  const id = useMist((s) => s.chatMenuId);
  const chat = useMist((s) => s.chats.find((c) => c.id === id));
  const setChatMenu = useMist((s) => s.setChatMenu);
  const togglePin = useMist((s) => s.togglePin);
  const toggleMute = useMist((s) => s.toggleMute);
  const toggleArchive = useMist((s) => s.toggleArchive);
  const markUnread = useMist((s) => s.markUnread);
  const markRead = useMist((s) => s.markRead);
  const deleteChat = useMist((s) => s.deleteChat);
  const setProfileId = useMist((s) => s.setProfileId);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => setConfirm(false), [id]);
  if (!chat) return null;
  return (
    <Scrim onClose={() => setChatMenu(null)}>
      <div className="mist-sheet absolute inset-x-0 bottom-0 rounded-t-3xl bg-panel pb-safe">
        <SheetHead title={chat.title} onClose={() => setChatMenu(null)} />
        <div className="flex flex-col px-3 pb-3">
          <MenuBtn label="對話資料" onClick={() => setProfileId(chat.id)} />
          <MenuBtn label={chat.pinned ? "取消置頂" : "置頂"} onClick={() => togglePin(chat.id)} icon={<Pin className="size-4" />} />
          <MenuBtn
            label={chat.muted ? "取消靜音" : "靜音"}
            onClick={() => toggleMute(chat.id)}
            icon={chat.muted ? <Bell className="size-4" /> : <BellOff className="size-4" />}
          />
          <MenuBtn label={chat.archived ? "移出封存" : "封存"} onClick={() => toggleArchive(chat.id)} icon={<Archive className="size-4" />} />
          {chat.unread > 0 ? (
            <MenuBtn label="標為已讀" onClick={() => markRead(chat.id)} />
          ) : (
            <MenuBtn label="標為未讀" onClick={() => markUnread(chat.id)} />
          )}
          <MenuBtn
            label={confirm ? "再按一次就刪除" : "刪除對話"}
            onClick={() => {
              if (!confirm) {
                setConfirm(true);
                return;
              }
              deleteChat(chat.id);
            }}
          />
        </div>
      </div>
    </Scrim>
  );
}

function MenuBtn({ label, onClick, icon }: { label: string; onClick: () => void; icon?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 items-center gap-3 rounded-2xl px-3 text-left text-sm font-medium">
      {icon}
      {label}
    </button>
  );
}

function ProfileSheet() {
  const id = useMist((s) => s.profileId);
  const chat = useMist((s) => s.chats.find((c) => c.id === id));
  const messages = useMist((s) => (id ? (s.messages[id] ?? EMPTY_MESSAGES) : EMPTY_MESSAGES));
  const setProfileId = useMist((s) => s.setProfileId);
  const toggleMute = useMist((s) => s.toggleMute);
  const togglePin = useMist((s) => s.togglePin);
  const toggleArchive = useMist((s) => s.toggleArchive);
  if (!chat) return null;
  const shared = messages.filter((m) => m.kind !== "text").length;
  return (
    <Scrim onClose={() => setProfileId(null)}>
      <aside className="mist-drawer absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-panel">
        <SheetHead title="對話資料" onClose={() => setProfileId(null)} />
        <div className="scroll min-h-0 flex-1 overflow-y-auto px-5 pb-8">
          <div className="grid place-items-center pt-4 text-center">
            <Avatar name={chat.title} size="lg" online={chat.online && chat.kind === "dm"} />
            <h3 className="mt-3 text-xl font-semibold">{chat.title}</h3>
            <p className="mt-1 max-w-xs text-sm text-pretty text-muted">{chat.about}</p>
          </div>
          {chat.kind === "group" ? (
            <div className="mt-6">
              <p className="pb-2 text-xs font-medium text-faint">成員</p>
              {["你", ...chat.members].map((name) => (
                <div key={name} className="flex items-center gap-3 py-2">
                  <Avatar name={name} size="sm" />
                  <span className="text-sm">{name}</span>
                </div>
              ))}
            </div>
          ) : null}
          <p className="mt-6 text-sm text-muted">
            {messages.length} 則訊息
            {shared > 0 ? ` · ${shared} 個附件` : ""}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Mini label={chat.pinned ? "已置頂" : "置頂"} onClick={() => togglePin(chat.id)} />
            <Mini label={chat.muted ? "已靜音" : "靜音"} onClick={() => toggleMute(chat.id)} />
            <Mini label={chat.archived ? "已封存" : "封存"} onClick={() => toggleArchive(chat.id)} />
          </div>
        </div>
      </aside>
    </Scrim>
  );
}

function Mini({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-11 rounded-full bg-mist text-sm font-medium">
      {label}
    </button>
  );
}

function ForwardSheet() {
  const forward = useMist((s) => s.forward);
  const chats = useMist((s) => s.chats);
  const messages = useMist((s) => s.messages);
  const setForward = useMist((s) => s.setForward);
  const forwardTo = useMist((s) => s.forwardTo);
  if (!forward) return null;
  const src = messages[forward.chatId]?.find((m) => m.id === forward.messageId);
  const list = sortChats(
    chats.filter((c) => !c.archived),
    messages,
  );
  return (
    <Scrim onClose={() => setForward(null)}>
      <div className="mist-sheet absolute inset-x-0 bottom-0 max-h-[80%] rounded-t-3xl bg-panel pb-safe">
        <SheetHead title="轉發到" onClose={() => setForward(null)} />
        {src ? <p className="truncate px-5 pb-2 text-sm text-muted">{snippet(src)}</p> : null}
        <div className="scroll max-h-[55vh] overflow-y-auto px-2 pb-4">
          {list.map((c) => (
            <RowButton
              key={c.id}
              name={c.title}
              detail={c.kind === "channel" ? "頻道不能接收" : c.about}
              disabled={c.kind === "channel"}
              onClick={() => forwardTo(c.id)}
            />
          ))}
        </div>
      </div>
    </Scrim>
  );
}

function AttachSheet() {
  const open = useMist((s) => s.attachOpen);
  const activeId = useMist((s) => s.activeId);
  const setAttachOpen = useMist((s) => s.setAttachOpen);
  const sendFile = useMist((s) => s.sendFile);
  const sendPlace = useMist((s) => s.sendPlace);
  if (!open || !activeId) return null;
  return (
    <Scrim onClose={() => setAttachOpen(false)}>
      <div className="mist-sheet absolute inset-x-0 bottom-0 rounded-t-3xl bg-panel pb-safe">
        <SheetHead title="附件" onClose={() => setAttachOpen(false)} />
        <div className="flex flex-col px-3 pb-4">
          <button
            type="button"
            className="flex h-14 items-center gap-3 rounded-2xl px-3 text-left"
            onClick={() => sendFile(activeId)}
          >
            <span className="grid size-10 place-items-center rounded-xl bg-soft text-mint">
              <FileText className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">夜市海報-v3.pdf</span>
              <span className="block text-xs text-muted">1.8 MB · 檔案</span>
            </span>
          </button>
          <button
            type="button"
            className="flex h-14 items-center gap-3 rounded-2xl px-3 text-left"
            onClick={() => sendPlace(activeId)}
          >
            <span className="grid size-10 place-items-center rounded-xl bg-soft text-mint">
              <MapPin className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">天水圍站</span>
              <span className="block text-xs text-muted">輕鐵 · 出口 A</span>
            </span>
          </button>
        </div>
      </div>
    </Scrim>
  );
}

function CallOverlay() {
  const call = useMist((s) => s.call);
  const chat = useMist((s) => s.chats.find((c) => c.id === call?.chatId));
  const endCall = useMist((s) => s.endCall);
  const [connected, setConnected] = useState(false);
  const [sec, setSec] = useState(0);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!call) return;
    setConnected(false);
    setSec(0);
    setMuted(false);
    const wait = window.setTimeout(() => setConnected(true), 900);
    return () => window.clearTimeout(wait);
  }, [call]);

  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => setSec((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  if (!call || !chat) return null;
  return (
    <div className="mist-fade fixed inset-0 z-modal flex flex-col items-center bg-call text-call-ink">
      <p className="pt-safe mt-16 text-sm opacity-80">{call.kind === "video" ? "視訊通話" : "語音通話"}</p>
      <div className="mt-8">
        <Avatar name={chat.title} size="lg" tone="inverse" />
      </div>
      <h2 className="mt-4 text-2xl font-semibold">{chat.title}</h2>
      <p className="mt-2 text-sm tabular-nums opacity-80">
        {connected ? formatDuration(sec) : "正在接通…"}
        {muted ? " · 已靜音" : ""}
      </p>
      {call.kind === "video" ? (
        <p className="mt-6 max-w-xs px-6 text-center text-sm opacity-70">鏡頭在這個畫面裡保持關閉，只接通聲音。</p>
      ) : null}
      <div className="mt-auto mb-10 flex items-center gap-4 pb-safe">
        <button
          type="button"
          onClick={() => setMuted((v) => !v)}
          className="grid h-12 min-w-28 place-items-center rounded-full bg-call-ink/10 px-4 text-sm"
        >
          {muted ? "取消靜音" : "靜音"}
        </button>
        <button
          type="button"
          onClick={endCall}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-call-ink px-5 text-sm font-medium text-call"
        >
          {call.kind === "video" ? <Video className="size-4" /> : <Phone className="size-4" />}
          結束
        </button>
      </div>
    </div>
  );
}

function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex h-14 items-center gap-2 px-2">
      <h2 className="min-w-0 flex-1 truncate px-2 text-base font-semibold">{title}</h2>
      <button type="button" aria-label="關閉" onClick={onClose} className="grid size-11 place-items-center rounded-full">
        <X className="size-5" />
      </button>
    </div>
  );
}
