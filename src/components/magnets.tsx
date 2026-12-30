import { useEffect, useState } from "react";
import { Magnet, Sparkles, CheckCircle2, AlertCircle, Clock, Loader2 } from "lucide-react";
import { pikpakOfflineList, pikpakOfflineSave } from "@/lib/pikpak/fns";
import { useShelf } from "@/lib/shelf";
import { formatBytes } from "@/lib/files";
import { VirtualRows } from "@/components/virtual-rows";

type Task = {
  id: string;
  name: string;
  size: number;
  phase: string;
  progress: number;
  message: string;
};

function phaseLabel(phase: string) {
  if (phase === "PHASE_TYPE_COMPLETE") return "完成";
  if (phase === "PHASE_TYPE_ERROR") return "失敗";
  if (phase === "PHASE_TYPE_PENDING") return "等待";
  if (phase === "PHASE_TYPE_RUNNING") return "保存中";
  return "處理中";
}

function phaseBadgeClass(phase: string) {
  if (phase === "PHASE_TYPE_COMPLETE") {
    return "border-brass/35 bg-brass/15 text-brass";
  }
  if (phase === "PHASE_TYPE_ERROR") {
    return "border-danger/40 bg-danger/15 text-danger";
  }
  if (phase === "PHASE_TYPE_RUNNING") {
    return "border-brass/45 bg-brass/20 text-ivory";
  }
  return "border-line/70 bg-panel-2/60 text-mist";
}

export function MagnetsPage({
  parentId,
  seed = "",
  onAuthLost,
  onCaptcha,
}: {
  parentId: string;
  seed?: string;
  onAuthLost: () => void;
  onCaptcha: (url: string) => void;
}) {
  const setCreds = useShelf((s) => s.setCreds);
  const [link, setLink] = useState(seed);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (seed) setLink(seed);
  }, [seed]);
  const [items, setItems] = useState<Task[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const creds = useShelf.getState().creds;
    if (!creds) return;
    const result = await pikpakOfflineList({ data: { creds } }) as {
      ok?: boolean;
      code?: string;
      message?: string;
      captchaUrl?: string;
      creds?: typeof creds;
      items?: Task[];
    };
    if (result.creds) setCreds(result.creds);
    if (!result.ok) {
      if (result.code === "auth") onAuthLost();
      if (result.code === "captcha" && result.captchaUrl) onCaptcha(result.captchaUrl);
      return;
    }
    setItems(result.items ?? []);
  }

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, []);

  async function save() {
    const creds = useShelf.getState().creds;
    const url = link.trim();
    if (!creds || !url) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await pikpakOfflineSave({ data: { creds, url, parentId } }) as {
        ok?: boolean;
        code?: string;
        message?: string;
        captchaUrl?: string;
        creds?: typeof creds;
        tasks?: Task[];
      };
      if (result.creds) setCreds(result.creds);
      if (result.code === "auth") onAuthLost();
      if (result.code === "captcha" && result.captchaUrl) onCaptcha(result.captchaUrl);
      if (!result.ok) {
        setMessage(result.message || "沒有保存。");
        return;
      }
      setLink("");
      setMessage(result.message || "");
      if (result.tasks?.length) {
        setItems((prev) => {
          const seen = new Set(result.tasks?.map((item) => item.id));
          return [...(result.tasks ?? []), ...prev.filter((item) => !seen.has(item.id))];
        });
      }
      void refresh();
    } catch {
      setMessage("沒有保存。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="mx-auto flex w-full max-w-5xl shrink-0 flex-col gap-3 px-3 pt-4 pb-2 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl border border-brass/30 bg-brass/12 text-brass shadow-[inset_0_1px_0_var(--inner-highlight)]">
              <Magnet className="size-4" />
            </div>
            <div>
              <h2 className="font-display text-lg tracking-wide text-ivory">磁力</h2>
              <p className="text-xs text-mist">保存到{parentId ? "目前資料夾" : "雲端"}，進度會自動更新。</p>
            </div>
          </div>
          {items.length > 0 ? (
            <span className="rounded-full border border-line/70 bg-panel/55 px-3 py-1 text-xs tabular-nums text-mist">
              共 {items.length} 項任務
            </span>
          ) : null}
        </div>
        <form
          className="surface-highlight flex flex-col gap-2.5 rounded-2xl border border-line/70 bg-panel/55 p-3 shadow-[0_12px_28px_-14px_rgba(0,0,0,0.55)] backdrop-blur-md sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <textarea
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="貼上磁力、eD2K 或下載連結，一行一個…"
            rows={3}
            className="min-h-20 w-full flex-1 resize-y rounded-xl border border-line/70 bg-ink/55 px-3.5 py-2.5 text-sm text-ivory placeholder:text-faint outline-none transition-[border-color,box-shadow,background-color] duration-200 focus:border-brass/75 focus:bg-ink/75 focus:shadow-[0_0_0_1.5px_rgba(212,161,90,0.35),0_0_18px_rgba(212,161,90,0.16)]"
          />
          <button
            type="submit"
            disabled={busy || !link.trim()}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl glass-select px-5 text-sm font-semibold text-brass disabled:opacity-40 sm:self-stretch"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            <span>{busy ? "保存中" : "保存"}</span>
          </button>
        </form>
        {message ? (
          <p className="rounded-xl border border-danger/35 bg-danger/10 px-3.5 py-2 text-xs text-danger">
            {message}
          </p>
        ) : null}
      </div>
      {!items.length ? (
        <div className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-3 pb-12 sm:px-5">
          <div className="surface-highlight flex max-w-sm flex-col items-center gap-2.5 rounded-2xl border border-line/65 bg-panel/45 px-8 py-10 text-center backdrop-blur-md">
            <div className="grid size-11 place-items-center rounded-2xl border border-brass/25 bg-brass/10 text-brass">
              <Magnet className="size-5" />
            </div>
            <p className="text-sm font-medium text-ivory">還沒有保存任務</p>
            <p className="text-xs leading-relaxed text-mist">在上方貼上磁力或下載連結，雲端會自動離線保存並同步到片庫。</p>
          </div>
        </div>
      ) : (
        <div className={`lane-mask relative min-h-0 flex-1${scrolled ? " is-scrolled" : ""}`}>
          <VirtualRows
            className="h-full overflow-y-auto overscroll-contain px-3 pt-2 pb-6 sm:px-5"
            items={items}
            estimate={96}
            gap={10}
            getKey={(item) => item.id}
            onScroll={(node) => setScrolled(node.scrollTop > 2)}
            render={(item) => {
              const pct = item.phase === "PHASE_TYPE_COMPLETE" ? 1 : Math.max(0, Math.min(100, item.progress || 0)) / 100;
              const failed = item.phase === "PHASE_TYPE_ERROR";
              const complete = item.phase === "PHASE_TYPE_COMPLETE";
              const active = !failed && !complete;
              const waiting = active && pct <= 0;
              return (
                <article className="surface-highlight mx-auto w-full max-w-5xl rounded-2xl border border-line/70 bg-panel/55 p-3.5 transition-colors duration-200 hover:border-brass/45">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ivory">{item.name || "未命名"}</p>
                      <p className={`mt-1 text-xs tabular-nums ${failed ? "text-danger" : "text-mist"}`}>
                        {item.size ? formatBytes(item.size) : "計算大小中"}
                        {active && pct > 0 ? ` · ${Math.round(pct * 100)}%` : ""}
                        {item.message ? ` · ${item.message}` : ""}
                      </p>
                    </div>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${phaseBadgeClass(item.phase)}`}>
                      {complete ? <CheckCircle2 className="size-3" /> : failed ? <AlertCircle className="size-3" /> : active ? <Loader2 className="size-3 animate-spin" /> : <Clock className="size-3" />}
                      {phaseLabel(item.phase)}
                    </span>
                  </div>
                  <div className="progress-track mt-3 h-1.5">
                    {waiting ? (
                      <div className="progress-indeterminate" />
                    ) : (
                      <div
                        className={`progress-fill ${failed ? "bg-danger" : "bg-brass"}${active ? " is-active" : ""}`}
                        style={{ transform: `scaleX(${pct})` }}
                      />
                    )}
                  </div>
                </article>
              );
            }}
          />
        </div>
      )}
    </div>
  );
}
