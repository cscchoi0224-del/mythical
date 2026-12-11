import { useEffect, useState } from "react";
import { desktopBridge, type DesktopLink } from "@/lib/desktop";

export function LinkMode() {
  const [link, setLink] = useState<DesktopLink | null>(null);
  const host = typeof window === "undefined" ? "" : window.location.hostname;
  const onLoopback = host === "127.0.0.1" || host === "localhost" || host === "[::1]";
  const bridge = typeof window === "undefined" ? null : desktopBridge();

  useEffect(() => {
    if (!bridge?.link) return;
    void bridge.link().then((next) => setLink(next || null));
  }, [bridge]);

  if (!bridge && !onLoopback) return null;
  const local = onLoopback || link?.mode === "local";
  const failed = Boolean(link && link.ok === false && link.error);
  const label = failed ? "未連上" : local ? "本機" : "遠端";
  const detail = [
    failed ? link?.error : local ? "片庫經這台電腦連 PikPak。沒有網路時介面仍可打開，列表、播放與離線任務仍要連上 PikPak。" : "現在走遠端網址。",
    link?.warning || "",
    link?.shell ? `殼 ${link.shell}` : "",
    link?.web ? `網頁 ${link.web}` : "",
  ].filter(Boolean).join(" ");

  return (
    <div className="link-chip pointer-events-none fixed bottom-3 z-30 flex max-w-[16rem] flex-col gap-1">
      <p
        className={`pointer-events-auto rounded-full border px-3 py-1 text-xs ${failed ? "border-[#e07a5f] text-[#e07a5f]" : local ? "border-[#d4a15a] text-[#d4a15a]" : "border-[#3c342c] text-[#b7ab9d]"} bg-[#14120e]/90`}
        title={detail}
      >
        {label}
        {link?.warning ? " · 版本不一致" : ""}
      </p>
    </div>
  );
}
