import { useEffect, useRef, useState } from "react";
import { Captions, X } from "lucide-react";
import { AiSubtitlePopover } from "@/components/library/AiSubtitleSheet";
import { useClosablePresence } from "@/hooks/useAnimatedPresence";
import { pikpakDetail, pikpakShareFile } from "@/lib/pikpak/fns";
import { setCachedCloudLinks } from "@/lib/pikpak/link-cache";
import { loadAiPlay } from "@/lib/pikpak/ai-play";
import { attachLiveAi } from "@/lib/pikpak/ai-live";
import { AI_PREF_KEY, cueAt, cutCues, mergeCue, type AiCue, type AiLanguage } from "@/lib/pikpak/ai-subtitle";
import { attachProgressMemory, formatResumeTime } from "@/lib/library/prefs";
import { picturePayload, useShelf } from "@/lib/shelf";
import { MediaVideo } from "@/components/media-video";
import { desktopBridge, desktopPlay } from "@/lib/desktop";
import { withAppPrefix } from "@/lib/prefix";
import type { CloudFile, Creds, PlayChoice } from "@/lib/pikpak/types";

type Result = {
  ok: boolean;
  message?: string;
  code?: string;
  creds?: Creds;
  captchaUrl?: string;
  file?: CloudFile;
  choices?: PlayChoice[];
};

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

function playbackHostNote(url: string) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pikpak = /mypikpak\.(?:com|net|me)|pikpak\.me/i.test(host);
    const dl = host.startsWith("dl-") || host.startsWith("dl.");
    const path = parsed.pathname || "";
    const fast = pikpak && dl && (path.startsWith("/download") || parsed.searchParams.has("sign") || parsed.searchParams.has("pk"));
    return `${fast ? "直鏈" : "非直鏈"} · ${host}`;
  } catch {
    return "";
  }
}

export function FilmSheet({
  file,
  share,
  onClose,
  onAuthLost,
  onCaptcha,
}: {
  file: CloudFile;
  share?: { shareId: string; passCodeToken: string };
  onClose: () => void;
  onAuthLost: () => void;
  onCaptcha: (url: string) => void;
}) {
  const setCreds = useShelf((s) => s.setCreds);
  const [detail, setDetail] = useState<CloudFile>(file);
  const [choices, setChoices] = useState<PlayChoice[]>([]);
  const [picked, setPicked] = useState("");
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let live = true;
    const creds = useShelf.getState().creds;
    if (!creds) return;
    setBusy(true);
    const job = share
      ? pikpakShareFile({ data: { creds, shareId: share.shareId, fileId: file.id, passCodeToken: share.passCodeToken } })
      : pikpakDetail({ data: { creds, fileId: file.id } });
    void job.then((raw) => {
      if (!live) return;
      const result = raw as Result;
      if (result.creds) setCreds(result.creds);
      if (!result.ok) {
        if (result.code === "auth") onAuthLost();
        if (result.code === "captcha" && result.captchaUrl) onCaptcha(result.captchaUrl);
        setMessage(result.message || "這部影片暫時沒有可播放的連結。");
        setBusy(false);
        return;
      }
      if (result.file) setDetail({ ...file, ...result.file, name: result.file.name || file.name });
      const next = result.choices ?? [];
      setChoices(next);
      if (!share && next.length) {
        const origins = next.filter((choice) => choice.origin && choice.url);
        const list = origins.length ? origins : next.filter((choice) => choice.url).slice(0, 1);
        if (list.length) {
          const gcid = result.file?.hash || file.hash || "";
          setCachedCloudLinks(
            creds.userId || "",
            file.id,
            list.map((choice) => ({
              id: file.id,
              url: choice.url,
              gcid,
              mediaId: choice.id && choice.id !== "fetch" ? choice.id : file.id,
            })),
          );
        }
      }
      const origin = next.find((choice) => choice.origin) ?? next.find((choice) => choice.browserSafe) ?? next[0];
      setPicked(origin?.id ?? "");
      setBusy(false);
    }).catch(() => {
      if (!live) return;
      setMessage("這部影片暫時沒有可播放的連結。");
      setBusy(false);
    });
    return () => {
      live = false;
    };
  }, [file, onAuthLost, onCaptcha, setCreds, share]);

  const current = choices.find((choice) => choice.id === picked) ?? choices[0];

  async function openMpv() {
    const urls = choices.filter((choice) => choice.origin).map((choice) => choice.url);
    const list = urls.length ? urls : current ? [current.url] : [];
    if (!list.length) {
      setNote("這部影片暫時沒有可播放的連結。");
      return;
    }
    const payload = {
      urls: list,
      titles: list.map(() => detail.name),
      theme: useShelf.getState().theme,
      ...picturePayload(),
      referrer: "https://mypikpak.com/",
      ai: await loadAiPlay({
        creds: useShelf.getState().creds,
        fileId: detail.id,
        gcid: detail.hash || "",
        mediaId: current?.id && current.id !== "fetch" ? current.id : detail.id,
        url: list[0] || "",
      }),
    };
    const stamp = playbackHostNote(list[0] || "");
    setNote("");
    try {
      const local = await desktopPlay(payload);
      const data = local ?? await fetch(withAppPrefix("/api/play"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, ai: undefined }),
      }).then((response) => response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (local?.ok) setNote([stamp, local.dlss, local.hdr].filter(Boolean).join(" "));
      else if (!data?.ok && !local?.ok) setNote([stamp, data?.message || "沒有打開 MPV。"].filter(Boolean).join(" "));
    } catch {
      setNote("沒有打開 MPV。");
    }
  }

  const [aiOpen, setAiOpen] = useState(false);
  const [aiLine, setAiLine] = useState("");
  const [aiCount, setAiCount] = useState(0);
  const [aiNote, setAiNote] = useState("");
  const [detected, setDetected] = useState("");
  const [languages, setLanguages] = useState<AiLanguage[]>([]);
  const [prefTick, setPrefTick] = useState(0);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const cuesRef = useRef<AiCue[]>([]);
  const creds = useShelf((state) => state.creds);
  const rememberProgress = useShelf((state) => state.rememberProgress);

  useEffect(() => {
    if (!videoEl || !current) return;
    const progressKey = detail.id || detail.hash || detail.name || current.url;
    return attachProgressMemory(videoEl, progressKey, rememberProgress !== false, (saved) => {
      setNote(`已從 ${formatResumeTime(saved)} 續播`);
    });
  }, [videoEl, detail.id, detail.hash, detail.name, current?.url, rememberProgress]);

  useEffect(() => {
    const bump = () => {
      cuesRef.current = [];
      setPrefTick((n) => n + 1);
      setAiCount(0);
      setAiLine("");
      setAiNote("");
      setDetected("");
    };
    window.addEventListener(AI_PREF_KEY, bump);
    return () => window.removeEventListener(AI_PREF_KEY, bump);
  }, []);

  useEffect(() => {
    if (!videoEl || !current) return;
    const bag: AiCue[] = [];
    cuesRef.current = bag;
    const onSeeked = () => {
      cutCues(bag, (videoEl.currentTime || 0) * 1000);
      setAiLine(cueAt(bag, (videoEl.currentTime || 0) * 1000));
    };
    videoEl.addEventListener("seeked", onSeeked);
    const detach = attachLiveAi(
      videoEl,
      {
        creds,
        gcid: detail.hash,
        fileId: detail.id,
        mediaId: current.id && current.id !== "fetch" ? current.id : detail.id,
        url: current.url,
      },
      {
        onCue(cue) {
          mergeCue(bag, cue);
          setAiCount(bag.length);
          setAiLine(cueAt(bag, (videoEl.currentTime || 0) * 1000));
          setAiNote("");
        },
        onDetected: setDetected,
        onLanguages: setLanguages,
        onNote: setAiNote,
      },
    );
    return () => {
      videoEl.removeEventListener("seeked", onSeeked);
      detach();
    };
  }, [videoEl, creds, current?.id, current?.url, detail.hash, detail.id, prefTick]);

  useEffect(() => {
    if (!videoEl) return;
    const tick = () => {
      setAiLine(cueAt(cuesRef.current, (videoEl.currentTime || 0) * 1000));
    };
    videoEl.addEventListener("timeupdate", tick);
    videoEl.addEventListener("seeked", tick);
    const timer = window.setInterval(tick, 150);
    return () => {
      window.clearInterval(timer);
      videoEl.removeEventListener("timeupdate", tick);
      videoEl.removeEventListener("seeked", tick);
    };
  }, [videoEl, current?.url]);

  const { visible, requestClose } = useClosablePresence(onClose, 180);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  return (
    <div
      className={`modal-backdrop fixed inset-0 z-40 flex items-end justify-center bg-ink/80 p-0 sm:items-center sm:p-6${visible ? " is-on" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={detail.name || "影片"}
      onMouseDown={requestClose}
    >
      <div
        className={`modal-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-card border border-line bg-panel sm:rounded-card${visible ? " is-on" : ""}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs tracking-widest text-brass">影片</p>
            <h2 className="truncate font-display text-xl text-ivory">{detail.name || file.name}</h2>
          </div>
          <button type="button" onClick={requestClose} className="grid size-11 place-items-center rounded-lg text-ivory" aria-label="關閉">
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="relative">
            <div className="overflow-hidden rounded-xl bg-ink">
              {current ? (
                <div className="relative">
                  <MediaVideo url={current.url} className="aspect-video w-full bg-black" poster={detail.thumbnailLink ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(detail.thumbnailLink)}`) : undefined} onVideo={setVideoEl} />
                  {aiLine ? <p className="pointer-events-none absolute inset-x-4 bottom-12 z-10 text-center text-base font-medium text-white" style={{ textShadow: "0 1px 3px #000, 0 0 10px #000" }}>{aiLine}</p> : null}
                </div>
              ) : (
                <div className="grid aspect-video place-items-center text-sm text-mist">{busy ? "正在取得直鏈" : "這部影片暫時沒有可播放的連結。"}</div>
              )}
            </div>
            <button
              type="button"
              className="absolute right-2 top-2 flex h-10 items-center gap-1 rounded-lg bg-black/70 px-3 text-sm text-white"
              onClick={() => setAiOpen((open) => !open)}
            >
              <Captions className="size-4" />
              字幕
            </button>
            <AiSubtitlePopover open={aiOpen} note={aiNote} count={aiCount} detected={detected} languages={languages} onClose={() => setAiOpen(false)} />
          </div>
          {message ? <p className="mt-2 text-sm text-danger">{message}</p> : null}
          {choices.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {choices.map((choice) => (
                <button
                  key={choice.id + choice.url}
                  type="button"
                  onClick={() => setPicked(choice.id)}
                  className={`h-10 rounded-lg border px-3 text-sm ${choice.id === (current?.id ?? "") ? "glass-select" : "border-line text-ivory"}`}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {desktopBridge()?.play ? (
              <button type="button" onClick={() => void openMpv()} className="h-11 rounded-lg glass-select px-4 font-semibold text-brass">
                用 MPV 打開
              </button>
            ) : null}
            <button
              type="button"
              disabled={!current}
              onClick={() => void copyText(current?.url ?? "").then((ok) => { if (!ok) setNote("複製失敗，請再試一次。"); else setNote(""); })}
              className="h-11 rounded-lg border border-line px-4 text-ivory disabled:opacity-40"
            >
              複製直鏈
            </button>
          </div>
          {note ? <p className="mt-3 text-sm text-mist">{note}</p> : null}
        </div>
      </div>
    </div>
  );
}
