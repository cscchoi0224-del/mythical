import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { pikpakOfflineCancel, pikpakOfflineList, pikpakOfflineSave, pikpakShareOpen, pikpakShareSave } from "@/lib/pikpak/fns";
import { magnetFolder, useMagnetQueue } from "@/lib/magnet-queue";
import { desktopBridge } from "@/lib/desktop";
import { useShelf, preferredFolder } from "@/lib/shelf";
import { formatBytes, parseShare } from "@/lib/files";
import { magnetFromTorrent } from "@/lib/torrent";

type Task = {
  id: string;
  name: string;
  size: number;
  phase: string;
  progress: number;
  message: string;
  url?: string;
  updatedTime?: string;
};

type Card = {
  id: number;
  kind: "magnet" | "share" | "torrent";
  url: string;
  name: string;
  size: number;
  phase: string;
  progress: number;
  message: string;
  taskId: string;
  captchaUrl: string;
  known: string[];
  chatKey: string;
  messageId: number;
  leaving?: boolean;
  movedAt?: number;
};

function phaseLabel(phase: string) {
  if (phase === "ask") return "要保存嗎？";
  if (phase === "PHASE_TYPE_COMPLETE") return "完成";
  if (phase === "PHASE_TYPE_ERROR") return "失敗";
  if (phase === "PHASE_TYPE_PENDING") return "等待";
  if (phase === "PHASE_TYPE_RUNNING") return "保存中";
  return "處理中";
}

function magnetTitle(url: string) {
  if (/^ed2k:/i.test(url)) {
    const name = url.split("|")[2] || "";
    try { return decodeURIComponent(name) || "eD2K"; } catch { return name || "eD2K"; }
  }
  try {
    const name = new URL(url).searchParams.get("dn");
    if (name) return name;
  } catch { /* keep the short hash */ }
  const hash = url.match(/btih:([a-z0-9]+)/i)?.[1] || "";
  return hash ? `磁力 ${hash.slice(0, 8)}` : "磁力連結";
}

function hashOf(url: string) {
  const magnet = url.match(/btih:([a-z0-9]+)/i)?.[1];
  if (magnet) return magnet.toLowerCase();
  const parts = url.split("|");
  return /^ed2k:/i.test(url) && parts[4] ? parts[4].toLowerCase() : "";
}

function matches(card: Card, task: Task) {
  if (card.taskId && !card.taskId.startsWith("pending:") && task.id === card.taskId) return true;
  const hash = hashOf(card.url);
  const hay = `${task.url ?? ""} ${task.name} ${task.message}`.toLowerCase();
  if (hash) return hay.includes(hash);
  const needle = card.url.trim().toLowerCase();
  const taskUrl = String(task.url || "").trim().toLowerCase();
  if (!needle.startsWith("http") || !taskUrl) return false;
  return hay.includes(needle) || needle.includes(taskUrl);
}

const CARD_KEY = "mythical-offline-cards";

function reviveCards(raw: unknown): Card[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index) => {
    const card = item as Card;
    if (!card?.url || card.leaving || card.phase === "PHASE_TYPE_COMPLETE") return [];
    if (card.kind !== "magnet" && card.kind !== "share" && card.kind !== "torrent") return [];
    return [{ ...card, id: Date.now() + index, leaving: false }];
  }).slice(0, 4);
}

function readStoredCards() {
  try {
    return reviveCards(JSON.parse(localStorage.getItem(CARD_KEY) || "[]"));
  } catch {
    return [];
  }
}

export function MagnetDock() {
  const nonce = useMagnetQueue((state) => state.nonce);
  const [cards, setCards] = useState<Card[]>(() => readStoredCards());
  const cardsRef = useRef(cards);
  const seen = useRef(0);
  const armed = useRef(new Set<number>());
  const dropped = useRef(new Set<number>());
  const resumed = useRef(false);
  cardsRef.current = cards;

  function stopped(id: number) {
    return dropped.current.has(id);
  }

  async function dropTask(taskId: string) {
    const creds = useShelf.getState().creds;
    if (!creds || !taskId || taskId.startsWith("pending:")) return;
    const result = (await pikpakOfflineCancel({ data: { creds, taskIds: [taskId] } })) as { creds?: typeof creds };
    if (result?.creds) useShelf.getState().setCreds(result.creds);
  }

  function cancelSave(card: Card) {
    dropped.current.add(card.id);
    armed.current.add(card.id);
    if (card.taskId) void dropTask(card.taskId);
    dismiss(card.id);
  }

  function dismiss(id: number) {
    setCards((list) => list.map((item) => (item.id === id ? { ...item, leaving: true } : item)));
    window.setTimeout(() => setCards((list) => list.filter((item) => item.id !== id)), 320);
  }

  useEffect(() => {
    for (const card of cards) {
      if (card.phase !== "PHASE_TYPE_COMPLETE" || card.leaving || armed.current.has(card.id)) continue;
      armed.current.add(card.id);
      window.dispatchEvent(new Event("mythical-folder-refresh"));
      window.setTimeout(() => window.dispatchEvent(new Event("mythical-folder-refresh")), 2000);
      const id = card.id;
      window.setTimeout(() => dismiss(id), 1200);
    }
  }, [cards]);

  function patch(id: number, next: Partial<Card>) {
    setCards((list) => list.map((card) => (card.id === id ? { ...card, ...next } : card)));
  }

  async function saveMagnet(id: number, url: string) {
    const creds = useShelf.getState().creds;
    if (!creds) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "請先在 Phoenix 登入 PikPak" });
      return;
    }
    patch(id, { phase: "PHASE_TYPE_PENDING", progress: 0, message: "0%", captchaUrl: "", movedAt: Date.now() });
    const listed = (await pikpakOfflineList({ data: { creds } })) as { ok?: boolean; items?: Task[]; creds?: typeof creds };
    if (stopped(id)) return;
    if (listed.creds) useShelf.getState().setCreds(listed.creds);
    const known = (listed.items ?? []).map((item) => item.id);
    const result = (await pikpakOfflineSave({ data: { creds: useShelf.getState().creds ?? creds, url, parentId: preferredFolder(magnetFolder()) } })) as {
      ok?: boolean;
      code?: string;
      message?: string;
      captchaUrl?: string;
      creds?: typeof creds;
      tasks?: Task[];
    };
    if (result.creds) useShelf.getState().setCreds(result.creds);
    if (stopped(id)) {
      const created = result.tasks?.[0]?.id || "";
      if (created) void dropTask(created);
      return;
    }
    if (result.code === "captcha") {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "請先完成驗證，再按重試。", captchaUrl: result.captchaUrl || "", known });
      return;
    }
    const task = result.tasks?.[0];
    patch(id, {
      known,
      taskId: task?.id || "",
      name: task?.name && !task.name.startsWith("magnet:") ? task.name : url,
      size: task?.size || 0,
      phase: result.ok ? task?.phase || "PHASE_TYPE_PENDING" : "PHASE_TYPE_ERROR",
      progress: result.ok ? task?.progress || 0 : 0,
      message: result.ok ? `${task?.progress || 0}%` : result.message || "沒有保存。",
      captchaUrl: "",
      movedAt: Date.now(),
    });
    if (!result.ok) return;
    const again = (await pikpakOfflineList({ data: { creds: useShelf.getState().creds ?? creds } })) as { ok?: boolean; items?: Task[]; creds?: typeof creds };
    if (again.creds) useShelf.getState().setCreds(again.creds);
    const fresh = (again.items ?? []).filter((item) => !known.includes(item.id));
    const hash = hashOf(url);
    const hit = fresh.find((item) => hash && `${item.url ?? ""} ${item.name}`.toLowerCase().includes(hash)) || (fresh.length === 1 ? fresh[0] : undefined);
    if (stopped(id)) {
      if (hit?.id) void dropTask(hit.id);
      return;
    }
    if (!hit) return;
    patch(id, {
      taskId: hit.id,
      name: hit.name || url,
      size: hit.size,
      phase: hit.phase || "PHASE_TYPE_PENDING",
      progress: hit.progress || 0,
      message: `${hit.progress || 0}%`,
      movedAt: Date.now(),
    });
  }

  async function saveShare(id: number, url: string) {
    const parsed = parseShare(url);
    const creds = useShelf.getState().creds;
    if (!parsed) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "這不是 PikPak 分享連結。" });
      return;
    }
    if (!creds) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "請先在 Phoenix 登入 PikPak" });
      return;
    }
    patch(id, { phase: "PHASE_TYPE_RUNNING", progress: 25, message: "正在打開分享…", captchaUrl: "" });
    const opened = (await pikpakShareOpen({ data: { creds, shareId: parsed.shareId, passCode: parsed.passCode } })) as {
      ok?: boolean;
      code?: string;
      message?: string;
      captchaUrl?: string;
      creds?: typeof creds;
      passCodeToken?: string;
      files?: Array<{ id: string; name: string }>;
    };
    if (opened.creds) useShelf.getState().setCreds(opened.creds);
    if (stopped(id)) return;
    if (!opened.ok) {
      patch(id, {
        phase: "PHASE_TYPE_ERROR",
        message: opened.code === "captcha" ? "請先完成驗證，再按重試。" : opened.message || "沒有打開分享。",
        captchaUrl: opened.captchaUrl || "",
      });
      return;
    }
    const ids = (opened.files ?? []).map((file) => file.id).filter(Boolean).slice(0, 100);
    const title = opened.files?.[0]?.name || "PikPak 分享";
    if (!ids.length) {
      patch(id, { phase: "PHASE_TYPE_ERROR", name: title, message: "分享裡沒有可保存的檔案。" });
      return;
    }
    patch(id, { name: ids.length > 1 ? `${title} 等 ${ids.length} 項` : title, progress: 60, message: "正在保存…" });
    const saved = (await pikpakShareSave({
      data: { creds: useShelf.getState().creds ?? creds, shareId: parsed.shareId, passCodeToken: opened.passCodeToken || "", fileIds: ids, parentId: preferredFolder("") },
    })) as { ok?: boolean; code?: string; message?: string; captchaUrl?: string; creds?: typeof creds };
    if (saved.creds) useShelf.getState().setCreds(saved.creds);
    if (stopped(id)) return;
    patch(id, saved.ok
      ? { phase: "PHASE_TYPE_COMPLETE", progress: 100, message: saved.message || "已保存到 PikPak", captchaUrl: "" }
      : { phase: "PHASE_TYPE_ERROR", progress: 60, message: saved.code === "captcha" ? "請先完成驗證，再按重試。" : saved.message || "沒有保存。", captchaUrl: saved.captchaUrl || "" });
  }

  async function saveTorrent(id: number, chatKey: string, messageId: number, name: string) {
    const creds = useShelf.getState().creds;
    if (!creds) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "請先在 Phoenix 登入 PikPak" });
      return;
    }
    patch(id, { phase: "PHASE_TYPE_RUNNING", progress: 20, message: "正在讀取 torrent…", captchaUrl: "" });
    const { originalFile } = await import("@/lib/mist/tg");
    const file = await originalFile(chatKey, messageId);
    if (stopped(id)) return;
    if (!file) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "讀不到這個 torrent。" });
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "torrent 檔是空的，或超過 8MB。" });
      return;
    }
    const parsed = await magnetFromTorrent(bytes);
    if (stopped(id)) return;
    if (!parsed) {
      patch(id, { phase: "PHASE_TYPE_ERROR", message: "這個 torrent 讀不出磁力連結。" });
      return;
    }
    patch(id, { url: parsed.magnet, name: parsed.name || name, progress: 40, message: "正在保存…" });
    await saveMagnet(id, parsed.magnet);
    if (stopped(id)) return;
    setCards((list) => list.map((card) => (card.id === id && card.name.startsWith("magnet:") ? { ...card, name: parsed.name } : card)));
  }

  useEffect(() => {
    if (!nonce || nonce === seen.current) return;
    seen.current = nonce;
    const item = useMagnetQueue.getState().item;
    useMagnetQueue.getState().clear();
    if (!item || (item.kind !== "torrent" && !item.url)) return;
    if (item.kind !== "torrent" && cardsRef.current.some((card) => card.url === item.url && !card.leaving)) return;
    const id = nonce;
    const asking = item.kind === "share" || (item.kind === "magnet" && item.ask);
    const card: Card = {
      id,
      kind: item.kind,
      url: item.kind === "torrent" ? "" : item.url,
      name: item.kind === "torrent" ? item.name : item.kind === "magnet" ? magnetTitle(item.url) : item.url,
      size: 0,
      phase: asking ? "ask" : "PHASE_TYPE_PENDING",
      progress: 0,
      message: asking ? "要保存到 PikPak 嗎？" : "正在保存…",
      taskId: "",
      captchaUrl: "",
      known: [],
      chatKey: item.kind === "torrent" ? item.key : "",
      messageId: item.kind === "torrent" ? item.id : 0,
    };
    setCards((list) => [card, ...list].slice(0, 4));
    if (item.kind === "magnet" && !item.ask) void saveMagnet(id, item.url).catch(() => patch(id, { phase: "PHASE_TYPE_ERROR", message: "沒有保存。" }));
    if (item.kind === "torrent") void saveTorrent(id, item.key, item.id, item.name).catch(() => patch(id, { phase: "PHASE_TYPE_ERROR", message: "沒有保存。" }));
  }, [nonce]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const pending = cardsRef.current.some((card) => (card.kind === "magnet" || (card.kind === "torrent" && card.taskId)) && card.phase !== "PHASE_TYPE_COMPLETE" && card.phase !== "PHASE_TYPE_ERROR" && card.phase !== "ask");
      const creds = useShelf.getState().creds;
      if (!pending || !creds) return;
      void pikpakOfflineList({ data: { creds } }).then((result) => {
        const body = result as { ok?: boolean; creds?: typeof creds; items?: Task[] };
        if (body.creds) useShelf.getState().setCreds(body.creds);
        if (!body.ok || !body.items?.length) return;
        setCards((list) =>
          list.map((card) => {
            if (card.leaving || (card.kind !== "magnet" && card.kind !== "torrent") || card.phase === "PHASE_TYPE_COMPLETE" || card.phase === "PHASE_TYPE_ERROR") return card;
            const found = body.items?.filter((item) => matches(card, item)).sort((a, b) => String(b.updatedTime).localeCompare(String(a.updatedTime)))[0];
            if (!found) return card;
            const now = Date.now();
            const progress = found.phase === "PHASE_TYPE_COMPLETE" ? 100 : Math.max(0, Math.min(100, found.progress || 0));
            const phase = found.phase || card.phase;
            const same = progress === card.progress && phase === card.phase;
            const movedAt = same ? card.movedAt || now : now;
            const idle = now - movedAt;
            const http = /^https?:/i.test(card.url);
            let message = phase === "PHASE_TYPE_COMPLETE" ? "已保存" : `${progress}%`;
            let nextPhase = phase;
            if (phase === "PHASE_TYPE_ERROR") message = found.message || "沒有保存。";
            else if (phase !== "PHASE_TYPE_COMPLETE" && http && idle > 90_000) {
              nextPhase = "PHASE_TYPE_ERROR";
              message = progress ? `停在 ${progress}%。PikPak 沒有再下載。` : "卡住了。PikPak 一直是 0%，這個連結不讓它的伺服器下載。";
            } else if (phase !== "PHASE_TYPE_COMPLETE" && idle > 45_000) {
              message = progress ? `停在 ${progress}%，還沒有新的進度。` : "還是 0%。PikPak 還沒有開始下載。";
            }
            return {
              ...card,
              taskId: found.id,
              name: found.name || card.name,
              size: found.size,
              phase: nextPhase,
              progress,
              message,
              movedAt,
            };
          }),
        );
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const keep = cards.filter((card) => !card.leaving && card.phase !== "PHASE_TYPE_COMPLETE" && card.url).slice(0, 4);
    try {
      localStorage.setItem(CARD_KEY, JSON.stringify(keep));
    } catch { /* the shell file is the second copy */ }
    if (keep.length || resumed.current) void desktopBridge()?.saveQueue?.(keep);
  }, [cards]);

  const bootCards = useRef(cards);
  useEffect(() => {
    if (resumed.current) return;
    resumed.current = true;
    const resume = (list: Card[]) => {
      for (const card of list) {
        if (card.kind === "magnet" && card.phase !== "ask" && card.url && !card.taskId) void saveMagnet(card.id, card.url);
      }
    };
    if (bootCards.current.length) {
      resume(bootCards.current);
      return;
    }
    void desktopBridge()?.loadQueue?.().then((result) => {
      const list = reviveCards(result?.cards);
      if (!list.length) return;
      setCards(list);
      resume(list);
    });
  }, []);

  useEffect(() => {
    const page = window as Window & { __mythicalCancel?: (id: number) => void; __mythicalAskMagnet?: (url: string) => void };
    page.__mythicalCancel = (id: number) => {
      const card = cardsRef.current.find((item) => item.id === id);
      if (card) cancelSave(card);
    };
    page.__mythicalAskMagnet = (url: string) => {
      const clean = String(url || "").trim();
      if (!/^magnet:\?/i.test(clean) && !/^ed2k:\/\//i.test(clean)) return;
      useMagnetQueue.getState().pushAsk(clean);
    };
  });

  useEffect(() => {
    const bridge = (window as Window & { pianxia?: { reportDock?: (cards: unknown) => void } }).pianxia;
    bridge?.reportDock?.(
      cards.map((card) => ({
        id: card.id,
        name: card.name,
        url: card.url,
        kind: card.kind,
        phase: card.phase,
        progress: card.progress,
        message: card.message,
        size: card.size,
        leaving: Boolean(card.leaving),
      })),
    );
  }, [cards]);

  if (!cards.length) return null;
  return (
    <div className="pointer-events-none fixed right-0 bottom-0 z-[120] overflow-hidden p-4">
      <div className="pointer-events-auto flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {cards.map((card) => (
        <section key={card.id} className={`dock-card rounded-2xl border border-line bg-panel p-3 text-ivory shadow-lg ${card.leaving ? "is-out" : ""}`}>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">{card.kind === "share" ? "PikPak 分享" : card.kind === "torrent" ? "Torrent" : /^ed2k:/i.test(card.url) ? "eD2K" : card.url.startsWith("magnet:") ? "磁力" : "影片"}</p>
              <p className="truncate text-sm font-medium">{card.name}</p>
            </div>
            <button type="button" className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-mist" aria-label="關閉" onClick={() => dismiss(card.id)}>
              <X className="size-4" />
            </button>
          </div>
          <p className="mt-2 text-sm text-ivory">
            {card.phase === "ask" ? "要保存到 PikPak 嗎？" : `${phaseLabel(card.phase)}${card.size > 0 ? ` · ${formatBytes(card.size)}` : ""}${card.message && card.message !== phaseLabel(card.phase) ? ` · ${card.message}` : ""}`}
          </p>
          {card.phase === "ask" ? (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="h-9 flex-1 rounded-lg glass-select text-sm font-semibold text-brass"
                onClick={() => void (card.kind === "share" ? saveShare(card.id, card.url) : saveMagnet(card.id, card.url)).catch(() => patch(card.id, { phase: "PHASE_TYPE_ERROR", message: "沒有保存。" }))}
              >
                保存
              </button>
              <button type="button" className="h-9 flex-1 rounded-lg border border-line text-sm text-ivory" onClick={() => dismiss(card.id)}>
                先不要
              </button>
            </div>
          ) : (
            <div className="progress-track mt-2 h-1.5">
              {card.phase !== "PHASE_TYPE_COMPLETE" && card.phase !== "PHASE_TYPE_ERROR" && (card.progress || 0) <= 0 ? (
                <div className="progress-indeterminate" />
              ) : (
                <div
                  className={`progress-fill ${card.phase === "PHASE_TYPE_ERROR" ? "bg-danger" : "bg-brass"}${card.phase !== "PHASE_TYPE_COMPLETE" && card.phase !== "PHASE_TYPE_ERROR" ? " is-active" : ""}`}
                  style={{ transform: `scaleX(${card.phase === "PHASE_TYPE_COMPLETE" ? 1 : Math.max(0, Math.min(100, card.progress || 0)) / 100})` }}
                />
              )}
            </div>
          )}
          {card.phase !== "ask" && card.phase !== "PHASE_TYPE_COMPLETE" && card.phase !== "PHASE_TYPE_ERROR" && !card.leaving ? (
            <button type="button" className="mt-2 h-9 w-full rounded-lg glass-select text-sm font-semibold text-brass" onClick={() => cancelSave(card)}>
              取消保存
            </button>
          ) : null}
          {card.phase === "PHASE_TYPE_ERROR" ? (
            <div className="mt-2 flex gap-2">
              {card.captchaUrl ? (
                <span className="text-xs text-mist">驗證頁打不開，請稍後再試。</span>
              ) : null}
              <button
                type="button"
                className="text-xs text-brass underline underline-offset-2"
                onClick={() => void (card.kind === "share" ? saveShare(card.id, card.url) : card.kind === "torrent" ? saveTorrent(card.id, card.chatKey, card.messageId, card.name) : saveMagnet(card.id, card.url)).catch(() => patch(card.id, { message: "沒有保存。" }))}
              >
                重試
              </button>
            </div>
          ) : null}
        </section>
      ))}
      </div>
    </div>
  );
}
