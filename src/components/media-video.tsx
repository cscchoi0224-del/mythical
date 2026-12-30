import { useEffect, useState } from "react";
import type { WheelEvent } from "react";
import { desktopBridge } from "@/lib/desktop";
import { mobileTranscodeUrl } from "@/lib/mobile-client";
import { withAppPrefix } from "@/lib/prefix";

function resolveMediaSrc(url: string, blob: boolean, transcode: boolean) {
  if (!url) return "";
  if (transcode) {
    const transcoded = mobileTranscodeUrl(url);
    if (transcoded) return transcoded;
  }
  if (blob || url.startsWith("/api/mobile/")) return url;
  return withAppPrefix(`/api/media?u=${encodeURIComponent(url)}`);
}

export function MediaVideo({
  url,
  blob = false,
  transcode = false,
  className,
  poster,
  autoPlay = false,
  onEnded,
  onWheel,
  onVideo,
  onTranscodeFallback,
}: {
  url: string;
  blob?: boolean;
  transcode?: boolean;
  className?: string;
  poster?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
  onWheel?: (event: WheelEvent<HTMLVideoElement>) => void;
  onVideo?: (node: HTMLVideoElement | null) => void;
  onTranscodeFallback?: () => void;
}) {
  const [src, setSrc] = useState(() => resolveMediaSrc(url, blob, transcode));
  const [tried, setTried] = useState(false);

  useEffect(() => {
    setTried(false);
    setSrc(resolveMediaSrc(url, blob, transcode));
  }, [blob, transcode, url]);

  return (
    <video
      key={src}
      src={src}
      poster={poster}
      controls
      autoPlay={autoPlay}
      playsInline
      className={className}
      onWheel={onWheel}
      onEnded={onEnded}
      ref={onVideo}
      onError={() => {
        if (tried || !url) return;
        setTried(true);
        if (!transcode) {
          const transcoded = mobileTranscodeUrl(url);
          if (transcoded && transcoded !== src) {
            setSrc(transcoded);
            onTranscodeFallback?.();
            return;
          }
        }
        if (blob) return;
        const fallback = desktopBridge()?.mediaFallback;
        if (!fallback) return;
        void fallback(url).then((result) => {
          if (result?.ok && result.url) setSrc(result.url);
        });
      }}
    />
  );
}
