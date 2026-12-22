import { useEffect, useState } from "react";
import type { WheelEvent } from "react";
import { desktopBridge } from "@/lib/desktop";
import { withAppPrefix } from "@/lib/prefix";

export function MediaVideo({
  url,
  blob = false,
  className,
  poster,
  autoPlay = false,
  onEnded,
  onWheel,
  onVideo,
}: {
  url: string;
  blob?: boolean;
  className?: string;
  poster?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
  onWheel?: (event: WheelEvent<HTMLVideoElement>) => void;
  onVideo?: (node: HTMLVideoElement | null) => void;
}) {
  const [src, setSrc] = useState("");
  const [tried, setTried] = useState(false);

  useEffect(() => {
    setTried(false);
    setSrc(blob ? url : withAppPrefix(`/api/media?u=${encodeURIComponent(url)}`));
  }, [blob, url]);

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
        if (tried || blob || !url) return;
        setTried(true);
        const fallback = desktopBridge()?.mediaFallback;
        if (!fallback) return;
        void fallback(url).then((result) => {
          if (result?.ok && result.url) setSrc(result.url);
        });
      }}
    />
  );
}
