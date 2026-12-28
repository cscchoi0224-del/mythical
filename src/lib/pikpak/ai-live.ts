import { withAppPrefix } from "@/lib/prefix";
import { readAiPref, resolveTargetLanguage, type AiCue, type AiLanguage } from "@/lib/pikpak/ai-subtitle";
import { pikpakAiNode } from "@/lib/pikpak/fns";
import type { Creds } from "@/lib/pikpak/types";
import { useShelf } from "@/lib/shelf";

type Handlers = {
  onCue: (cue: AiCue) => void;
  onDetected: (code: string) => void;
  onNote: (message: string) => void;
  onLanguages?: (languages: AiLanguage[]) => void;
};

export function attachLiveAi(
  video: HTMLVideoElement,
  input: { creds?: Creds | null; gcid?: string; fileId?: string; mediaId?: string; url?: string },
  handlers: Handlers,
) {
  const pref = readAiPref();
  const creds = input.creds;
  const gcid = input.gcid || "";
  const fileId = input.fileId || "";
  const mediaUrl = input.url || "";
  if (pref.mode === "off") return () => {};
  if (!creds) {
    handlers.onNote("還沒登入 PikPak。");
    return () => {};
  }
  if (!gcid || !fileId || !mediaUrl) {
    handlers.onNote(!gcid ? "這部影片沒有 GCID，不能開 AI 字幕。" : "這部影片沒有可送給 PikPak 的直鏈。");
    return () => {};
  }

  let stopped = false;
  let session = "";
  let stream: EventSource | null = null;
  let clockTimer = 0;
  let gotError = false;

  const sendControl = (type: string, extra: Record<string, unknown> = {}) => {
    if (!session || stopped) return;
    void fetch(withAppPrefix("/api/ai-subs?op=control"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ session, type, ...extra }),
    }).catch(() => {});
  };

  const syncClock = () => {
    sendControl("clock", {
      position: Math.round((video.currentTime || 0) * 1000),
      paused: video.paused,
    });
  };

  const onPause = () => syncClock();
  const onPlay = () => syncClock();
  const onSeek = () => syncClock();
  video.addEventListener("pause", onPause);
  video.addEventListener("play", onPlay);
  video.addEventListener("seeked", onSeek);

  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(clockTimer);
    video.removeEventListener("pause", onPause);
    video.removeEventListener("play", onPlay);
    video.removeEventListener("seeked", onSeek);
    if (session) {
      void fetch(withAppPrefix("/api/ai-subs?op=control"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session, type: "stop" }),
      }).catch(() => {});
    }
    stream?.close();
  };

  clockTimer = window.setInterval(syncClock, 700);
  handlers.onNote(pref.mode === "translate" ? "正在連上 PikPak，準備翻譯…" : "正在連上 PikPak，準備聽寫…");

  void (async () => {
    const node = await pikpakAiNode({ data: { creds, gcid } });
    if (stopped) return;
    if (node?.creds) useShelf.getState().setCreds(node.creds);
    if (!node?.ok || !node.url) {
      handlers.onNote(node?.message || "沒有打開 PikPak AI 字幕。");
      return;
    }
    if (node.sourceLanguage) handlers.onDetected(String(node.sourceLanguage));
    const languages = Array.isArray(node.languages) ? (node.languages as AiLanguage[]) : [];
    if (languages.length) handlers.onLanguages?.(languages);

    const requestedTarget = pref.mode === "translate" ? pref.target : "";
    const resolvedTarget = resolveTargetLanguage(requestedTarget, languages);

    const opened = await fetch(withAppPrefix("/api/ai-subs?op=open"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nodeUrl: node.url,
        accessToken: node.creds?.accessToken || creds.accessToken,
        gcid,
        fileId,
        mediaId: input.mediaId || fileId,
        mediaUrl,
        targetLanguage: resolvedTarget,
        supportedLanguages: languages,
      }),
    })
      .then((response) => response.json())
      .catch(() => null);
    if (stopped) return;
    if (!opened?.ok || !opened.id) {
      handlers.onNote(opened?.message || "PikPak AI 字幕沒有連上。");
      return;
    }
    session = String(opened.id);
    handlers.onNote(pref.mode === "translate" ? "PikPak 正在翻譯字幕" : "PikPak 正在聽寫");
    stream = new EventSource(withAppPrefix(`/api/ai-subs?session=${encodeURIComponent(session)}`));
    stream.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload?.type === "cue" && payload.cue?.text) {
          gotError = false;
          handlers.onCue(payload.cue as AiCue);
          if (payload.cue.language) handlers.onDetected(String(payload.cue.language));
          handlers.onNote("");
        } else if (payload?.type === "stop" && payload.quotaExceeded) {
          gotError = true;
          handlers.onNote("AI 字幕額度已用完。");
        } else if (payload?.type === "error" && payload.description) {
          if (payload.recoverable === false) gotError = true;
          handlers.onNote(String(payload.description));
        }
      } catch {
        /* ignore malformed event */
      }
    };
    stream.onerror = () => {
      if (stopped || gotError) return;
      if (stream?.readyState === EventSource.CLOSED) {
        handlers.onNote("PikPak AI 字幕連線已中斷。");
      }
    };
    syncClock();
  })().catch(() => {
    if (!stopped) handlers.onNote("PikPak AI 字幕沒有連上。");
  });

  return stop;
}
