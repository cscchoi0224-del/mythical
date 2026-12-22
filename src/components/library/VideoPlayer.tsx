import { useEffect, useRef, useState } from "react";
import { Captions, X } from "lucide-react";
import { AiSubtitleSheet } from "@/components/library/AiSubtitleSheet";
import { MediaVideo } from "@/components/media-video";
import { attachLiveAi } from "@/lib/pikpak/ai-live";
import { mergeCue, readAiPref, type AiCue } from "@/lib/pikpak/ai-subtitle";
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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [sheet, setSheet] = useState(false);
  const [cues, setCues] = useState<AiCue[]>([]);
  const [line, setLine] = useState("");
  const [detected, setDetected] = useState("");
  const [note, setNote] = useState("");
  const [modeLabel, setModeLabel] = useState("關閉");

  useEffect(() => {
    const pref = readAiPref();
    setModeLabel(pref.mode === "off" ? "關閉" : pref.mode === "detect" ? "自動偵測" : "自動翻譯");
    setCues([]);
    setLine("");
    setNote("");
    setDetected("");
  }, [item?.url, sheet]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !item || sheet) return;
    const bag: AiCue[] = [];
    return attachLiveAi(video, { creds, gcid: item.gcid, fileId: item.fileId, mediaId: item.mediaId }, {
      onCue(cue) {
        mergeCue(bag, cue);
        setCues(bag.slice());
        setLine(cue.text);
      },
      onDetected(code) {
        setDetected(code);
      },
      onNote(message) {
        setNote(message);
      },
    });
  }, [item, creds, sheet]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const tick = () => {
      const now = video.currentTime * 1000;
      const hit = [...cues].reverse().find((cue) => now >= cue.startMs - 250 && now <= cue.endMs + 700);
      setLine(hit?.text || "");
    };
    video.addEventListener("timeupdate", tick);
    return () => video.removeEventListener("timeupdate", tick);
  }, [cues, item?.url]);

  if (!item) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-ink" role="dialog" aria-modal="true" aria-label={item.title || "播放"}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="min-w-0 truncate text-sm text-ivory">{item.title || "影片"}</p>
        <div className="flex items-center gap-1">
          <button type="button" className="flex h-11 items-center gap-1 rounded-lg px-2 text-sm text-ivory" onClick={() => setSheet(true)}>
            <Captions className="size-5" />
            AI 字幕
            <span className="text-mist">{modeLabel}</span>
          </button>
          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-lg text-ivory" aria-label="關閉" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
      </div>
      <div className="relative min-h-0 w-full flex-1 bg-black">
        <MediaVideo
          url={item.url}
          blob={Boolean(item.blob)}
          autoPlay
          className="h-full w-full bg-black"
          onVideo={(node) => {
            videoRef.current = node;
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
        {line ? (
          <p className="pointer-events-none absolute inset-x-6 bottom-8 text-center text-lg font-medium text-white" style={{ textShadow: "0 1px 2px #000, 0 0 8px #000" }}>
            {line}
          </p>
        ) : null}
        {note ? <p className="absolute left-4 top-3 max-w-[80%] rounded bg-black/70 px-2 py-1 text-xs text-ivory">{note}</p> : null}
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
      <AiSubtitleSheet open={sheet} onClose={() => setSheet(false)} detected={detected} />
    </div>
  );
}
