import { useEffect, useState } from "react";
import { pikpakList } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { useShelf } from "@/lib/shelf";
import { cacheThumbOnly, hasThumb, rememberThumbNames } from "@/lib/thumb-cache";

type AuthResult = { creds?: unknown; code?: string; captchaUrl?: string; ok?: boolean; message?: string; files?: Array<{ id?: string; kind?: string; name?: string; thumbnailLink?: string }>; nextPageToken?: string };
type Count = { seen: number; saved: number; hit: number; empty: number; fail: number };
type Phase = "idle" | "run" | "done" | "stopped";
type Job = { phase: Phase; note: string; count: Count; dockClosed: boolean };

const emptyCount = (): Count => ({ seen: 0, saved: 0, hit: 0, empty: 0, fail: 0 });

let job: Job = { phase: "idle", note: "", count: emptyCount(), dockClosed: false };
let stopFlag = false;
let busy = false;
let authHook: (result: AuthResult) => void = () => {};
const listeners = new Set<(snap: Job) => void>();

function emit() {
  const snap = { ...job, count: { ...job.count } };
  for (const listen of listeners) listen(snap);
}

function patch(next: Partial<Job>) {
  job = { ...job, ...next, count: next.count ? { ...next.count } : { ...job.count } };
  emit();
}

function useInitJob() {
  const [snap, setSnap] = useState<Job>(job);
  useEffect(() => {
    const listen = (next: Job) => setSnap(next);
    listeners.add(listen);
    listen({ ...job, count: { ...job.count } });
    return () => {
      listeners.delete(listen);
    };
  }, []);
  return snap;
}

export function stopInit() {
  stopFlag = true;
}

export async function startInit() {
  if (busy) return;
  const creds = useShelf.getState().creds;
  if (!creds) {
    patch({ phase: "idle", note: "還沒登入雲端。", dockClosed: false });
    return;
  }
  busy = true;
  stopFlag = false;
  const count = emptyCount();
  job = { phase: "run", note: "正在讀取雲端清單…", count, dockClosed: false };
  emit();
  let token = "";
  let credsNow = creds;
  let guard = 0;
  try {
    while (!stopFlag && guard < 400) {
      guard += 1;
      const result = await pikpakList({
        data: {
          creds: credsNow,
          parentId: "",
          scope: "all",
          pages: 1,
          pageToken: token,
          filesOnly: true,
          limit: 80,
          thumb: "medium",
          order: "modified_time desc",
        },
      });
      authHook(result);
      if (result?.creds) credsNow = result.creds;
      if (stopFlag) break;
      if (!result?.ok) {
        patch({ phase: "stopped", note: result?.message || "讀取雲端失敗。", count: { ...count } });
        return;
      }
      const files = ((result.files ?? []) as Array<{ id?: string; kind?: string; name?: string; thumbnailLink?: string }>).filter((file) => file?.kind === "drive#file");
      rememberThumbNames(files);
      let cursor = 0;
      const take = async () => {
        while (!stopFlag) {
          const file = files[cursor];
          cursor += 1;
          if (!file) return;
          count.seen += 1;
          if (count.seen % 4 === 0) patch({ count: { ...count }, note: "正在把縮圖存成 blob…" });
          const link = String(file.thumbnailLink || "");
          if (!/^https?:\/\//i.test(link)) {
            count.empty += 1;
            continue;
          }
          const remote = withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`);
          try {
            const exists = await hasThumb(file.id || "");
            if (exists) {
              count.hit += 1;
              continue;
            }
            const saved = await cacheThumbOnly(file.id || "", remote);
            if (saved) count.saved += 1;
            else count.fail += 1;
          } catch {
            count.fail += 1;
          }
        }
      };
      await Promise.all([take(), take(), take(), take()]);
      patch({ count: { ...count } });
      const next = String(result.nextPageToken || "");
      if (!next || next === token) break;
      token = next;
      patch({ note: "正在把縮圖存成 blob…" });
    }
    patch({
      phase: stopFlag ? "stopped" : "done",
      note: stopFlag ? "已停止。已存下來的 blob 會留著。" : "這一批雲端縮圖已經存進本機。",
      count: { ...count },
    });
  } catch {
    patch({ phase: "stopped", note: "讀取中斷。已存下來的 blob 會留著。", count: { ...count } });
  } finally {
    busy = false;
  }
}

function Counts({ count }: { count: Count }) {
  return (
    <p className="text-sm tabular-nums text-mist">
      看到 {count.seen}，新存 {count.saved}，本來就有 {count.hit}，沒有縮圖 {count.empty}，失敗 {count.fail}
    </p>
  );
}

/** 初始化頁。工作不跟這個元件走，切頁不會停。 */
export function InitPage({ onAuth }: { onAuth: (result: AuthResult) => void }) {
  const snap = useInitJob();
  useEffect(() => {
    authHook = onAuth;
  }, [onAuth]);
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-4 overflow-y-auto px-3 py-8 sm:px-4">
      <div>
        <h1 className="text-lg font-semibold">初始化</h1>
        <p className="mt-1 text-sm text-mist">目前只有這一個功能。其他之後再加。</p>
      </div>
      <section className="surface-highlight rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold">讀取雲端縮圖</h2>
        <p className="mt-1 text-sm text-mist">把雲端現成的縮圖抓下來，存成這台電腦上的 blob。之後翻頁會先用這份。切到別的頁面會繼續，縮到右下角。</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="h-10 rounded-lg glass-select px-4 text-sm font-semibold text-brass disabled:opacity-60"
            disabled={snap.phase === "run"}
            onClick={() => void startInit()}
          >
            {snap.phase === "run" ? "讀取中…" : "開始讀取"}
          </button>
          {snap.phase === "run" ? (
            <button type="button" className="h-10 rounded-lg border border-line px-4 text-sm" onClick={stopInit}>
              停止
            </button>
          ) : null}
        </div>
        {snap.phase === "run" ? (
          <div className="progress-track mt-4 h-1.5">
            <div className="progress-indeterminate" />
          </div>
        ) : null}
        {snap.phase === "idle" && !snap.note ? null : (
          <div className="mt-4">
            {snap.phase === "idle" ? null : <Counts count={snap.count} />}
            {snap.note ? <p className="mt-2 text-sm text-ivory">{snap.note}</p> : null}
          </div>
        )}
      </section>
    </div>
  );
}

/** 人在別的頁面時，把還在跑（或剛結束）的初始化收成右下角。 */
export function InitDock({ onAuth, hidden, onOpen }: { onAuth: (result: AuthResult) => void; hidden: boolean; onOpen: () => void }) {
  const snap = useInitJob();
  useEffect(() => {
    authHook = onAuth;
  }, [onAuth]);
  if (hidden || snap.dockClosed || snap.phase === "idle") return null;
  return (
    <div className="dock-card fixed bottom-4 right-4 z-40 w-64 rounded-xl border border-line bg-panel p-3">
      <button type="button" className="w-full text-left" onClick={onOpen}>
        <p className="text-sm font-semibold">初始化</p>
        <p className="mt-1 text-xs text-mist">{snap.phase === "run" ? "還在讀取雲端縮圖" : snap.note}</p>
        <p className="mt-2 text-xs tabular-nums text-mist">
          看到 {snap.count.seen} · 新存 {snap.count.saved}
        </p>
      </button>
      {snap.phase === "run" ? (
        <div className="progress-track mt-2.5 h-1">
          <div className="progress-indeterminate" />
        </div>
      ) : null}
      <div className="mt-3 flex justify-end gap-2">
        {snap.phase === "run" ? (
          <button type="button" className="h-8 rounded-lg border border-line px-3 text-xs" onClick={stopInit}>
            停止
          </button>
        ) : (
          <button type="button" className="h-8 rounded-lg border border-line px-3 text-xs" onClick={() => patch({ dockClosed: true })}>
            關閉
          </button>
        )}
      </div>
    </div>
  );
}
