import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { pikpakOfflineList, pikpakOfflineSave } from "@/lib/pikpak/fns";
import { magnetFolder, useMagnetQueue } from "@/lib/magnet-queue";
import { useShelf } from "@/lib/shelf";
import { formatBytes } from "@/lib/files";

type Card = {
  id: number;
  url: string;
  name: string;
  size: number;
  phase: string;
  progress: number;
  message: string;
  taskId: string;
};

function phaseLabel(phase: string) {
  if (phase === "PHASE_TYPE_COMPLETE") return "完成";
  if (phase === "PHASE_TYPE_ERROR") return "失敗";
  if (phase === "PHASE_TYPE_PENDING") return "等待";
  if (phase === "PHASE_TYPE_RUNNING") return "保存中";
  return "處理中";
}

export function MagnetDock() {
  const nonce = useMagnetQueue((state) => state.nonce);
  const [cards, setCards] = useState<Card[]>([]);
  const cardsRef = useRef(cards);
  const seen = useRef(0);
  cardsRef.current = cards;

  useEffect(() => {
    if (!nonce || nonce === seen.current) return;
    seen.current = nonce;
    const url = useMagnetQueue.getState().url.trim();
    useMagnetQueue.getState().clear();
    if (!url) return;
    const id = nonce;
    setCards((list) => [{ id, url, name: url, size: 0, phase: "PHASE_TYPE_PENDING", progress: 0, message: "正在保存…", taskId: "" }, ...list].slice(0, 4));
    const creds = useShelf.getState().creds;
    if (!creds) {
      setCards((list) => list.map((card) => (card.id === id ? { ...card, phase: "PHASE_TYPE_ERROR", message: "請先在 Phoenix 登入 PikPak" } : card)));
      return;
    }
    void pikpakOfflineSave({ data: { creds, url, parentId: magnetFolder() } })
      .then((result) => {
        const saved = result as {
          ok?: boolean;
          message?: string;
          creds?: typeof creds;
          tasks?: Array<{ id?: string; name?: string; size?: number; phase?: string; progress?: number; message?: string }>;
        };
        if (saved.creds) useShelf.getState().setCreds(saved.creds);
        const task = saved.tasks?.[0];
        setCards((list) =>
          list.map((card) =>
            card.id === id
              ? {
                  ...card,
                  taskId: task?.id || "",
                  name: task?.name || card.name,
                  size: task?.size || 0,
                  phase: saved.ok ? task?.phase || "PHASE_TYPE_PENDING" : "PHASE_TYPE_ERROR",
                  progress: task?.progress || 0,
                  message: saved.ok ? task?.message || saved.message || "已送出" : saved.message || "沒有保存。",
                }
              : card,
          ),
        );
      })
      .catch(() => {
        setCards((list) => list.map((card) => (card.id === id ? { ...card, phase: "PHASE_TYPE_ERROR", message: "沒有保存。" } : card)));
      });
  }, [nonce]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const pending = cardsRef.current.some((card) => card.phase !== "PHASE_TYPE_COMPLETE" && card.phase !== "PHASE_TYPE_ERROR");
      const creds = useShelf.getState().creds;
      if (!pending || !creds) return;
      void pikpakOfflineList({ data: { creds } }).then((result) => {
        const body = result as { ok?: boolean; creds?: typeof creds; items?: Array<{ id: string; name: string; size: number; phase: string; progress: number; message: string }> };
        if (body.creds) useShelf.getState().setCreds(body.creds);
        if (!body.ok || !body.items) return;
        setCards((list) =>
          list.map((card) => {
            const task = body.items?.find((item) => item.id === card.taskId) || body.items?.find((item) => card.taskId.startsWith("pending:") && item.name && card.url.includes(item.name.slice(0, 12)));
            if (!task) return card;
            return { ...card, taskId: task.id, name: task.name || card.name, size: task.size, phase: task.phase, progress: task.progress, message: task.message || phaseLabel(task.phase) };
          }),
        );
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  if (!cards.length) return null;
  return (
    <div className="fixed right-4 bottom-4 z-[120] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {cards.map((card) => (
        <section key={card.id} className="rounded-2xl border border-line bg-panel p-3 text-ink shadow-lg">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">磁力</p>
              <p className="truncate text-sm font-medium">{card.name}</p>
            </div>
            <button type="button" className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-mist" aria-label="關閉" onClick={() => setCards((list) => list.filter((item) => item.id !== card.id))}>
              <X className="size-4" />
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">
            {phaseLabel(card.phase)}
            {card.size > 0 ? ` · ${formatBytes(card.size)}` : ""}
            {card.message && card.message !== phaseLabel(card.phase) ? ` · ${card.message}` : ""}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-brass" style={{ width: `${card.phase === "PHASE_TYPE_COMPLETE" ? 100 : Math.max(4, card.progress)}%` }} />
          </div>
        </section>
      ))}
    </div>
  );
}
