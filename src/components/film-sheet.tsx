import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { pikpakDetail, pikpakShareFile } from "@/lib/pikpak/fns";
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
    };
    const stamp = playbackHostNote(list[0] || "");
    setNote("");
    try {
      const local = await desktopPlay(payload);
      const data = local ?? await fetch(withAppPrefix("/api/play"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }).then((response) => response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (local?.ok) setNote([stamp, local.dlss, local.hdr].filter(Boolean).join(" "));
      else if (!data?.ok && !local?.ok) setNote([stamp, data?.message || "沒有打開 MPV。"].filter(Boolean).join(" "));
    } catch {
      setNote("沒有打開 MPV。");
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/80 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={detail.name || "影片"}>
      <div className="rise-in flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-card border border-line bg-panel sm:rounded-card">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs tracking-widest text-brass">影片</p>
            <h2 className="truncate font-display text-xl text-ivory">{detail.name || file.name}</h2>
          </div>
          <button type="button" onClick={onClose} className="grid size-11 place-items-center rounded-lg text-ivory" aria-label="關閉">
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="overflow-hidden rounded-xl bg-ink">
            {current ? (
              <MediaVideo url={current.url} className="aspect-video w-full bg-black" poster={detail.thumbnailLink ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(detail.thumbnailLink)}`) : undefined} />
            ) : (
              <div className="grid aspect-video place-items-center text-sm text-mist">{busy ? "正在取得直鏈" : "這部影片暫時沒有可播放的連結。"}</div>
            )}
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
