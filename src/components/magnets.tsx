import { useEffect, useState } from "react";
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
      <div className="flex w-full shrink-0 flex-col gap-3 px-3 pt-4 sm:px-4">
        <div>
          <h2 className="font-display text-lg">磁力</h2>
          <p className="text-sm text-mist">保存到{parentId ? "目前資料夾" : "雲端"}，進度會自動更新。</p>
        </div>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <textarea
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="磁力或下載連結，一行一個"
            rows={3}
            className="min-h-20 w-full flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm text-ivory"
          />
          <button type="submit" disabled={busy || !link.trim()} className="h-11 shrink-0 rounded-lg glass-select px-4 font-semibold text-brass disabled:opacity-40">
            {busy ? "保存中" : "保存"}
          </button>
        </form>
        {message ? <p className="text-sm text-danger">{message}</p> : null}
      </div>
      {!items.length ? <p className="py-16 text-center text-sm text-mist">還沒有保存任務。</p> : (
        <VirtualRows
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-4 sm:px-4"
          items={items}
          estimate={84}
          gap={12}
          getKey={(item) => item.id}
          render={(item) => {
            const pct = item.phase === "PHASE_TYPE_COMPLETE" ? 1 : Math.max(0, Math.min(100, item.progress || 0)) / 100;
            const failed = item.phase === "PHASE_TYPE_ERROR";
            const active = !failed && item.phase !== "PHASE_TYPE_COMPLETE";
            const waiting = active && pct <= 0;
            return (
              <article className="surface-highlight rounded-xl border border-line bg-panel p-3">
                <p className="truncate text-sm">{item.name || "未命名"}</p>
                <p className={`mt-1 text-xs ${failed ? "text-danger" : "text-mist"}`}>
                  {phaseLabel(item.phase)}
                  {item.size ? ` · ${formatBytes(item.size)}` : ""}
                  {item.message ? ` · ${item.message}` : ""}
                </p>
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
      )}
    </div>
  );
}
