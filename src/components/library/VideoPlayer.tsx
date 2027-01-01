import { useEffect, useRef, useState } from "react";
import { Captions, MonitorPlay, RefreshCw, X } from "lucide-react";
import { AiSubtitlePopover } from "@/components/library/AiSubtitleSheet";
import { MpvRemotePlayer } from "@/components/library/MpvRemotePlayer";
import { MediaVideo } from "@/components/media-video";
import { attachProgressMemory, formatResumeTime } from "@/lib/library/prefs";
import { getMobileGatewayState } from "@/lib/mobile-client";
import { attachLiveAi } from "@/lib/pikpak/ai-live";
import { AI_PREF_KEY, cueAt, cutCues, mergeCue, type AiCue, type AiLanguage } from "@/lib/pikpak/ai-subtitle";
import { useShelf } from "@/lib/shelf";

type PlayItem = { url: string; title?: string; blob?: boolean; fileId?: string; gcid?: string; mediaId?: string };

export function WebPlayer({
  items,
  index,
  onIndex,
  onClose,
}: {
  items: PlayItem[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const item = items[index];
  const creds = useShelf((state) => state.creds);
  const rememberProgress = useShelf((state) => state.rememberProgress);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const cuesRef = useRef<AiCue[]>([]);
  const [sheet, setSheet] = useState(false);
  const [count, setCount] = useState(0);
  const [line, setLine] = useState("");
  const [detected, setDetected] = useState("");
  const [languages, setLanguages] = useState<AiLanguage[]>([]);
  const [note, setNote] = useState("");
  const [prefTick, setPrefTick] = useState(0);
  const [transcode, setTranscode] = useState(false);
  const [mpvRemote, setMpvRemote] = useState(false);
  const mobileState = getMobileGatewayState();
  const canTranscode = mobileState.mobileGateway && mobileState.transcodeAvailable;
  const canMpvStream = mobileState.mobileGateway && mobileState.mpvStreamAvailable;

  useEffect(() => {
    const bump = () => setPrefTick((n) => n + 1);
    window.addEventListener(AI_PREF_KEY, bump);
    return () => window.removeEventListener(AI_PREF_KEY, bump);
  }, []);

  useEffect(() => {
    cuesRef.current = [];
    setCount(0);
    setLine("");
    setNote("");
    setDetected("");
    setTranscode(false);
    setMpvRemote(false);
  }, [item?.url, prefTick]);

  useEffect(() => {
    if (!videoEl || !item) return;
    const progressKey = item.fileId || item.gcid || item.mediaId || item.title || item.url;
    return attachProgressMemory(videoEl, progressKey, rememberProgress !== false, (saved) => {
      setNote(`已從 ${formatResumeTime(saved)} 續播`);
    });
  }, [videoEl, item?.fileId, item?.gcid, item?.mediaId, item?.title, item?.url, rememberProgress]);

  useEffect(() => {
    if (!videoEl || !item) return;
    const bag: AiCue[] = [];
    cuesRef.current = bag;
    const onSeeked = () => {
      cutCues(bag, (videoEl.currentTime || 0) * 1000);
      setLine(cueAt(bag, (videoEl.currentTime || 0) * 1000));
    };
    videoEl.addEventListener("seeked", onSeeked);
    const detach = attachLiveAi(
      videoEl,
      { creds, gcid: item.gcid, fileId: item.fileId, mediaId: item.mediaId, url: item.url },
      {
        onCue(cue) {
          mergeCue(bag, cue);
          setCount(bag.length);
          setLine(cueAt(bag, (videoEl.currentTime || 0) * 1000));
        },
        onDetected(code) {
          setDetected(code);
        },
        onLanguages(list) {
          setLanguages(list);
        },
        onNote(message) {
          setNote(message);
        },
      },
    );
    return () => {
      videoEl.removeEventListener("seeked", onSeeked);
      detach();
    };
  }, [videoEl, item, creds, prefTick]);

  useEffect(() => {
    if (!videoEl) return;
    const tick = () => {
      setLine(cueAt(cuesRef.current, (videoEl.currentTime || 0) * 1000));
    };
    videoEl.addEventListener("timeupdate", tick);
    videoEl.addEventListener("seeked", tick);
    const timer = window.setInterval(tick, 150);
    return () => {
      window.clearInterval(timer);
      videoEl.removeEventListener("timeupdate", tick);
      videoEl.removeEventListener("seeked", tick);
    };
  }, [videoEl, item?.url]);

  if (!item) return null;
  if (mpvRemote) {
    return (
      <MpvRemotePlayer
        url={item.url}
        title={item.title || "影片"}
        defaultQuality={mobileState.mode === "public" ? "720p30" : "1080p60"}
        onBackToWeb={() => setMpvRemote(false)}
        onClose={onClose}
      />
    );
  }
  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-ink pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      role="dialog"
      aria-modal="true"
      aria-label={item.title || "播放"}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="min-w-0 truncate text-sm text-ivory">{item.title || "影片"}</p>
        <div className="flex items-center gap-1.5">
          {canMpvStream ? (
            <button
              type="button"
              onClick={() => setMpvRemote(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brass/50 bg-brass/10 px-2.5 text-xs font-semibold text-brass"
              title="在電腦端用 MPV（含 SVP 補幀與畫質增強）渲染並串流到手機"
            >
              <MonitorPlay className="size-3.5" />
              MPV 串流
            </button>
          ) : null}
          {canTranscode ? (
            <button
              type="button"
              onClick={() => setTranscode((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${
                transcode ? "glass-select text-brass" : "border-line bg-panel/70 text-mist hover:text-ivory"
              }`}
              title="若無聲音或格式不支援，可切換由電腦端 FFmpeg 即時轉碼"
            >
              <RefreshCw className="size-3.5" />
              {transcode ? "相容轉碼" : "原畫直出"}
            </button>
          ) : null}
          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg text-ivory" aria-label="關閉" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
      </div>
      <div className="relative min-h-0 w-full flex-1 bg-black">
        <MediaVideo
          url={item.url}
          blob={Boolean(item.blob)}
          transcode={transcode}
          autoPlay
          className="h-full w-full bg-black"
          onVideo={setVideoEl}
          onTranscodeFallback={() => {
            setTranscode(true);
            setNote("此格式手機無法原畫解碼，已自動切換為電腦即時轉碼串流。");
          }}
          onWheel={(event) => {
            const video = event.currentTarget;
            if (!video.duration || !Number.isFinite(video.duration)) return;
            event.preventDefault();
            const delta = event.deltaY || event.deltaX;
            if (!delta) return;
            const scale = Math.min(8, Math.max(0.2, Math.abs(delta) / 100));
            const step = Math.sign(delta) * 5 * scale;
            video.currentTime = Math.min(video.duration, Math.max(0, (video.currentTime || 0) + step));
          }}
          onEnded={() => {
            if (index + 1 < items.length) onIndex(index + 1);
          }}
        />
        <button
          type="button"
          className="absolute right-3 top-3 flex h-10 items-center gap-1 rounded-lg bg-black/70 px-3 text-sm text-white"
          onClick={() => setSheet((open) => !open)}
        >
          <Captions className="size-4" />
          字幕
        </button>
        <AiSubtitlePopover open={sheet} note={note} count={count} detected={detected} languages={languages} onClose={() => setSheet(false)} />
        {line ? (
          <p className="pointer-events-none absolute inset-x-6 bottom-12 z-10 text-center text-lg font-medium text-white" style={{ textShadow: "0 1px 3px #000, 0 0 10px #000" }}>
            {line}
          </p>
        ) : null}
        {note && !sheet ? <p className="absolute left-4 top-3 max-w-[70%] rounded bg-black/70 px-2 py-1 text-xs text-ivory">{note}</p> : null}
      </div>
      {items.length > 1 ? (
        <div className="flex items-center gap-2 px-4 py-3">
          <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40" disabled={index <= 0} onClick={() => onIndex(index - 1)}>
            上一支
          </button>
          <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40" disabled={index + 1 >= items.length} onClick={() => onIndex(index + 1)}>
            下一支
          </button>
          <p className="text-sm text-mist">{`${index + 1} / ${items.length}`}</p>
        </div>
      ) : null}
    </div>
  );
}
