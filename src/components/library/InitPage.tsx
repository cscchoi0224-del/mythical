import { useEffect, useRef, useState } from "react";
import { pikpakList } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { useShelf } from "@/lib/shelf";
import { loadThumb, recallThumb } from "@/lib/thumb-cache";

type AuthResult = { creds?: unknown; code?: string; captchaUrl?: string };
type Count = { seen: number; saved: number; hit: number; empty: number; fail: number };

const emptyCount = (): Count => ({ seen: 0, saved: 0, hit: 0, empty: 0, fail: 0 });

/** 初始化頁。目前只做一件事：把雲端縮圖抓下來存成 blob。 */
export function InitPage({ onAuth }: { onAuth: (result: AuthResult) => void }) {
  const [phase, setPhase] = useState<"idle" | "run" | "done" | "stopped">("idle");
  const [note, setNote] = useState("");
  const [count, setCount] = useState<Count>(emptyCount);
  const stopRef = useRef(false);
  const countRef = useRef<Count>(emptyCount());

  useEffect(() => () => {
    stopRef.current = true;
  }, []);

  function paint() {
    setCount({ ...countRef.current });
  }

  async function start() {
    if (phase === "run") return;
    const creds = useShelf.getState().creds;
    if (!creds) {
      setNote("還沒登入雲端。");
      return;
    }
    stopRef.current = false;
    countRef.current = emptyCount();
    paint();
    setPhase("run");
    setNote("正在讀取雲端清單…");
    let token = "";
    let credsNow = creds;
    let guard = 0;
    try {
      while (!stopRef.current && guard < 400) {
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
        onAuth(result);
        if (result?.creds) credsNow = result.creds;
        if (stopRef.current) break;
        if (!result?.ok) {
          setNote(result?.message || "讀取雲端失敗。");
          setPhase("stopped");
          return;
        }
        const files = (result.files ?? []).filter((file) => file?.kind === "drive#file");
        let cursor = 0;
        const take = async () => {
          while (!stopRef.current) {
            const file = files[cursor];
            cursor += 1;
            if (!file) return;
            countRef.current.seen += 1;
            if (countRef.current.seen % 4 === 0) paint();
            const link = String(file.thumbnailLink || "");
            if (!/^https?:\/\//i.test(link)) {
              countRef.current.empty += 1;
              continue;
            }
            const remote = withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`);
            try {
              const known = await recallThumb(file.id, [remote]);
              if (known) {
                countRef.current.hit += 1;
                continue;
              }
              const saved = await loadThumb(file.id, remote, undefined, false);
              if (saved) countRef.current.saved += 1;
              else countRef.current.fail += 1;
            } catch {
              countRef.current.fail += 1;
            }
          }
        };
        await Promise.all([take(), take(), take(), take()]);
        paint();
        const next = String(result.nextPageToken || "");
        if (!next || next === token) break;
        token = next;
        setNote("正在把縮圖存成 blob…");
      }
      paint();
      setPhase(stopRef.current ? "stopped" : "done");
      setNote(stopRef.current ? "已停止。已存下來的 blob 會留著。" : "這一批雲端縮圖已經存進本機。");
    } catch {
      paint();
      setPhase("stopped");
      setNote("讀取中斷。已存下來的 blob 會留著。");
    }
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col gap-4 overflow-y-auto px-3 py-8 sm:px-4">
      <div>
        <h1 className="text-lg font-semibold">初始化</h1>
        <p className="mt-1 text-sm text-mist">目前只有這一個功能。其他之後再加。</p>
      </div>
      <section className="rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold">讀取雲端縮圖</h2>
        <p className="mt-1 text-sm text-mist">把雲端現成的縮圖抓下來，存成這台電腦上的 blob。之後翻頁會先用這份。</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="h-10 rounded-lg glass-select px-4 text-sm font-semibold text-brass disabled:opacity-60"
            disabled={phase === "run"}
            onClick={() => void start()}
          >
            {phase === "run" ? "讀取中…" : "開始讀取"}
          </button>
          {phase === "run" ? (
            <button
              type="button"
              className="h-10 rounded-lg border border-line px-4 text-sm"
              onClick={() => {
                stopRef.current = true;
              }}
            >
              停止
            </button>
          ) : null}
        </div>
        {phase === "idle" ? null : (
          <p className="mt-4 text-sm tabular-nums text-mist">
            看到 {count.seen}，新存 {count.saved}，本來就有 {count.hit}，沒有縮圖 {count.empty}，失敗 {count.fail}
          </p>
        )}
        {note ? <p className="mt-2 text-sm text-ivory">{note}</p> : null}
      </section>
    </div>
  );
}
