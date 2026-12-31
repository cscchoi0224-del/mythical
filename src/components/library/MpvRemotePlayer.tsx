import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

type QualityId = "720p30" | "1080p60" | "1440p60" | "4k60";

const QUALITIES: readonly { id: QualityId; label: string }[] = [
  { id: "720p30", label: "720p" },
  { id: "1080p60", label: "1080p60" },
  { id: "1440p60", label: "2K60" },
  { id: "4k60", label: "4K60" },
];

type MpvStatus = {
  active: boolean;
  time: number;
  duration: number;
  paused: boolean;
  volume: number;
  title: string;
  subVisible: boolean;
  nvenc: boolean;
  hasAudio: boolean;
  captureMode: string;
  captureError: string;
};

type WebkitVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitEnterFullScreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

function fmtTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function MpvRemotePlayer({
  url,
  title,
  defaultQuality = "1080p60",
  onBackToWeb,
  onClose,
}: {
  url: string;
  title: string;
  defaultQuality?: QualityId;
  onBackToWeb: () => void;
  onClose: () => void;
}) {
  const supportsNativeHls = useMemo(() => {
    if (typeof document === "undefined") return false;
    const v = document.createElement("video");
    return Boolean(v.canPlayType("application/vnd.apple.mpegurl") || v.canPlayType("application/x-mpegURL"));
  }, []);

  const [quality, setQuality] = useState<QualityId>(defaultQuality);
  const [captureMode, setCaptureMode] = useState<"auto" | "gdi">("auto");
  const [streamRev, setStreamRev] = useState(1);
  const [launching, setLaunching] = useState(true);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(supportsNativeHls);
  const [immersive, setImmersive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [seeking, setSeeking] = useState<number | null>(null);
  const seekingRef = useRef<number | null>(null);
  const [status, setStatus] = useState<MpvStatus>({
    active: false,
    time: 0,
    duration: 0,
    paused: false,
    volume: 100,
    title: title || "影片",
    subVisible: true,
    nvenc: false,
    hasAudio: false,
    captureMode: "",
    captureError: "",
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Track standard fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Launch PC MPV when opened or URL changes
  useEffect(() => {
    let alive = true;
    setLaunching(true);
    setError("");
    void fetch("/api/mobile/mpv/play", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, title }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!alive) return;
        if (!res.ok || !data?.ok) {
          setError(data?.message || "無法在電腦啟動 MPV。");
          setLaunching(false);
          return;
        }
        setStatus((prev) => ({
          ...prev,
          nvenc: Boolean(data.nvenc),
          hasAudio: Boolean(data.hasAudio),
        }));
        // Give MPV ~1000ms to open fullscreen window before starting capture
        window.setTimeout(() => {
          if (!alive) return;
          setLaunching(false);
          setBuffering(true);
          setStreamRev((n) => n + 1);
        }, 1000);
      })
      .catch(() => {
        if (alive) {
          setError("無法連線至電腦 MPV 服務。");
          setLaunching(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [url, title]);

  const pollStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/mobile/mpv/status", { credentials: "same-origin" });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.ok) return null;
      const next: MpvStatus = {
        active: Boolean(data.active),
        time: Number(data.time) || 0,
        duration: Number(data.duration) || 0,
        paused: Boolean(data.paused),
        volume: Number(data.volume) || 100,
        title: String(data.title || title || "影片"),
        subVisible: data.subVisible !== false,
        nvenc: Boolean(data.nvenc),
        hasAudio: Boolean(data.hasAudio),
        captureMode: String(data.captureMode || ""),
        captureError: String(data.captureError || ""),
      };
      setStatus(next);
      return next;
    } catch {
      return null;
    }
  }, [title]);

  useEffect(() => {
    void pollStatus();
    const timer = window.setInterval(() => void pollStatus(), 800);
    return () => window.clearInterval(timer);
  }, [pollStatus]);

  async function sendControl(action: string, value?: number) {
    // Optimistic UI feedback so buttons & timeline feel instant
    if (action === "togglePause") {
      setStatus((prev) => ({ ...prev, paused: !prev.paused }));
    } else if (action === "seek" && typeof value === "number") {
      setStatus((prev) => ({ ...prev, time: Math.max(0, value) }));
    } else if (action === "seekRel" && typeof value === "number") {
      setStatus((prev) => ({
        ...prev,
        time: Math.max(0, Math.min(prev.duration || Number.MAX_SAFE_INTEGER, prev.time + value)),
      }));
    } else if (action === "toggleSub") {
      setStatus((prev) => ({ ...prev, subVisible: !prev.subVisible }));
    }

    try {
      await fetch("/api/mobile/mpv/control", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, value }),
      });
      window.setTimeout(() => void pollStatus(), 180);
    } catch {
      /* ignore */
    }
  }

  function commitSeek(fallbackVal?: number) {
    const target = seekingRef.current ?? fallbackVal;
    seekingRef.current = null;
    setSeeking(null);
    if (typeof target === "number" && Number.isFinite(target)) {
      void sendControl("seek", target);
    }
  }

  function enterNativeFullscreen() {
    const video = videoRef.current as WebkitVideo | null;
    const container = containerRef.current;

    // Exit if already in standard fullscreen
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    // iOS Safari native <video> fullscreen
    if (video && typeof video.webkitEnterFullscreen === "function") {
      try {
        video.webkitEnterFullscreen();
        return;
      } catch { /* fall through */ }
    }
    if (video && typeof video.webkitEnterFullScreen === "function") {
      try {
        video.webkitEnterFullScreen();
        return;
      } catch { /* fall through */ }
    }
    // Desktop / Android Chrome: fullscreen the whole container so MPV controls remain visible
    if (container && typeof container.requestFullscreen === "function") {
      void container.requestFullscreen().catch(() => {
        if (video && typeof video.requestFullscreen === "function") {
          void video.requestFullscreen().catch(() => {});
        }
      });
      return;
    }
    if (video && typeof video.requestFullscreen === "function") {
      void video.requestFullscreen().catch(() => {});
      return;
    }
    // Fallback: toggle immersive full-viewport mode
    setImmersive((v) => !v);
  }

  function reconnectStream(nextQuality?: QualityId, nextMode?: "auto" | "gdi") {
    if (nextQuality) setQuality(nextQuality);
    if (nextMode) setCaptureMode(nextMode);
    setError("");
    setBuffering(true);
    setStreamRev((n) => n + 1);
  }

  const streamSrc = !launching && !error
    ? supportsNativeHls
      ? `/api/mobile/mpv/hls/index.m3u8?q=${quality}&m=${captureMode}&r=${streamRev}`
      : `/api/mobile/mpv/stream?q=${quality}&m=${captureMode}&r=${streamRev}`
    : "";
  const shownTime = seeking !== null ? seeking : status.time;
  const maxDuration = Math.max(1, Math.floor(status.duration || 0));
  const badgeText = status.nvenc
    ? supportsNativeHls ? "MPV · NVENC · HLS" : "MPV · NVENC"
    : supportsNativeHls ? "MPV · HLS" : "MPV 串流";

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-black pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label="電腦 MPV 串流播放"
    >
      {/* Top Bar (hidden in immersive mode) */}
      {!immersive ? (
        <div className="flex flex-col gap-2 border-b border-line/60 bg-panel/85 px-3 py-2 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <MonitorPlay className="size-4 shrink-0 text-brass" />
              <p className="min-w-0 truncate text-sm font-medium text-ivory">{status.title || title || "影片"}</p>
              <span className="shrink-0 whitespace-nowrap rounded-full border border-brass/40 bg-brass/10 px-2 py-0.5 text-[10px] font-medium text-brass">
                {badgeText}
              </span>
            </div>
            <button
              type="button"
              aria-label="關閉"
              onClick={onClose}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-ivory"
            >
              <X className="size-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-line/70 bg-ink/60 p-0.5">
              {QUALITIES.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => reconnectStream(q.id)}
                  className={`h-7 whitespace-nowrap rounded-md px-2 text-[11px] font-medium ${
                    quality === q.id ? "glass-select text-brass" : "text-mist hover:text-ivory"
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => reconnectStream(undefined, captureMode === "gdi" ? "auto" : "gdi")}
                className={`h-7 shrink-0 whitespace-nowrap rounded-lg border px-2 text-[11px] font-medium ${
                  captureMode === "gdi"
                    ? "border-brass/50 bg-brass/15 text-brass"
                    : "border-line bg-ink/60 text-mist hover:text-ivory"
                }`}
                title="若遇到紫屏或色彩異常，可切換相容擷取模式"
              >
                {captureMode === "gdi" ? "GDI相容" : "紫屏切換"}
              </button>

              <button
                type="button"
                onClick={enterNativeFullscreen}
                className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-brass/40 bg-brass/10 px-2.5 text-[11px] font-medium text-brass"
                aria-label="全螢幕"
                title="全螢幕播放"
              >
                {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                全螢幕
              </button>

              <button
                type="button"
                onClick={onBackToWeb}
                className="h-7 shrink-0 whitespace-nowrap rounded-lg border border-line bg-ink/60 px-2.5 text-[11px] text-mist hover:text-ivory"
              >
                網頁播
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Live Video Stage */}
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center bg-black"
        onClick={() => {
          if (!launching && !error) setImmersive((v) => !v);
        }}
      >
        {launching ? (
          <div className="space-y-2 px-6 text-center">
            <RefreshCw className="mx-auto size-6 animate-spin text-brass" />
            <p className="text-sm text-ivory">正在電腦端啟動 MPV（含 SVP 補幀與畫質增強）…</p>
          </div>
        ) : error ? (
          <div className="max-w-md space-y-3 px-6 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-danger whitespace-pre-wrap break-words">{error}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => reconnectStream()}
                className="h-9 rounded-lg glass-select px-4 text-xs font-medium text-brass"
              >
                重試串流
              </button>
              <button
                type="button"
                onClick={onBackToWeb}
                className="h-9 rounded-lg border border-line bg-panel px-4 text-xs text-ivory"
              >
                返回手機網頁播放
              </button>
            </div>
          </div>
        ) : (
          <>
            <video
              key={streamSrc}
              ref={videoRef}
              src={streamSrc}
              autoPlay
              playsInline
              muted={muted}
              className="h-full w-full object-contain"
              onPlaying={() => setBuffering(false)}
              onCanPlay={() => {
                setBuffering(false);
                void videoRef.current?.play().catch(() => {});
              }}
              onError={() => {
                setBuffering(false);
                void pollStatus().then((latest) => {
                  const detail = latest?.captureError?.trim();
                  setError(
                    detail
                      ? `MPV 串流中斷：${detail}`
                      : "MPV 串流中斷。請確認電腦螢幕未鎖定，且可點「重試串流」重新建立連線。",
                  );
                });
              }}
            />
            {buffering ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50">
                <RefreshCw className="size-6 animate-spin text-brass" />
                <p className="text-xs text-ivory">正在擷取電腦 MPV 畫面並建立串流…</p>
              </div>
            ) : null}
            {!immersive && !status.hasAudio ? (
              <p className="pointer-events-none absolute top-3 left-3 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] text-mist">
                純畫面串流（若需同步聲音，請在 Windows 聲音設定啟用「立體聲混音」或 VB-Cable）
              </p>
            ) : !immersive && muted ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMuted(false);
                }}
                className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-brass/50 bg-black/80 px-3 py-1.5 text-xs font-medium text-brass"
              >
                <VolumeX className="size-3.5" />
                點此開啟聲音
              </button>
            ) : null}
            {immersive ? (
              <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[11px] text-mist/90">
                輕觸畫面顯示時間軸與遙控列
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Bottom MPV Remote Control Bar (hidden in immersive mode) */}
      {!immersive ? (
        <div className="space-y-2.5 border-t border-line/60 bg-panel/85 px-4 py-3 backdrop-blur-md">
          {/* Progress Slider */}
          <div className="flex items-center gap-3 text-xs tabular-nums text-mist">
            <span className="w-12 text-right">{fmtTime(shownTime)}</span>
            <input
              type="range"
              min={0}
              max={maxDuration}
              step={1}
              disabled={status.duration <= 0}
              value={Math.min(Math.floor(shownTime), maxDuration)}
              onChange={(e) => {
                const val = Number(e.target.value);
                seekingRef.current = val;
                setSeeking(val);
              }}
              onMouseUp={(e) => commitSeek(Number(e.currentTarget.value))}
              onTouchEnd={(e) => commitSeek(Number(e.currentTarget.value))}
              onPointerUp={(e) => commitSeek(Number(e.currentTarget.value))}
              className="h-3 flex-1 touch-none accent-[var(--color-brass)] disabled:opacity-40"
            />
            <span className="w-12">{fmtTime(status.duration)}</span>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void sendControl("seekRel", -10)}
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-ink/60 px-3 text-xs text-ivory"
                aria-label="倒退 10 秒"
              >
                <RotateCcw className="size-4" />
                -10s
              </button>
              <button
                type="button"
                onClick={() => void sendControl("togglePause")}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl glass-select px-4 text-xs font-semibold text-brass"
                aria-label={status.paused ? "繼續播放" : "暫停"}
              >
                {status.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                {status.paused ? "播放" : "暫停"}
              </button>
              <button
                type="button"
                onClick={() => void sendControl("seekRel", 10)}
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-ink/60 px-3 text-xs text-ivory"
                aria-label="快轉 10 秒"
              >
                +10s
                <RotateCw className="size-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={enterNativeFullscreen}
                className="grid size-10 place-items-center rounded-xl border border-line bg-ink/60 text-ivory"
                aria-label="全螢幕"
                title="全螢幕播放"
              >
                {isFullscreen ? <Minimize2 className="size-4 text-brass" /> : <Maximize2 className="size-4" />}
              </button>
              <button
                type="button"
                onClick={() => setMuted((v) => !v)}
                className="grid size-10 place-items-center rounded-xl border border-line bg-ink/60 text-ivory"
                aria-label={muted ? "取消靜音" : "靜音"}
              >
                {muted ? <VolumeX className="size-4 text-mist" /> : <Volume2 className="size-4 text-brass" />}
              </button>
              <button
                type="button"
                onClick={() => void sendControl("toggleSub")}
                className={`inline-flex h-10 items-center gap-1 rounded-xl border px-3 text-xs ${
                  status.subVisible ? "border-brass/50 bg-brass/10 text-brass" : "border-line bg-ink/60 text-mist"
                }`}
              >
                <Captions className="size-4" />
                字幕
              </button>
              <button
                type="button"
                onClick={() => reconnectStream()}
                className="grid size-10 place-items-center rounded-xl border border-line bg-ink/60 text-ivory"
                aria-label="重連畫面"
                title="重新連線串流畫面"
              >
                <RefreshCw className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void sendControl("stop").then(() => onClose());
                }}
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-danger/50 bg-danger/10 px-3 text-xs font-medium text-danger"
              >
                <Square className="size-3.5" />
                停止 MPV
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
