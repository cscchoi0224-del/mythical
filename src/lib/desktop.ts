export type DesktopPlayBody = {
  urls: string[];
  titles: string[];
  theme?: string;
  superResolution?: boolean;
  hdr?: boolean;
  openHdr?: boolean;
  fullscreen?: boolean;
  sharpen?: string;
  sharpenLevel?: string;
  denoise?: string;
  denoiseLevel?: string;
  deband?: string;
  closeOnEnd?: boolean;
  renderer?: string;
  gpuApi?: string;
  scale?: string;
  shader?: string;
  dlss5?: boolean;
  dlaa?: boolean;
  dlssNeural?: boolean;
  dlssScale?: "100" | "75" | "50";
  dlssPasses?: "1" | "2" | "3" | "4";
  dlssStrength?: "low" | "mid" | "high";
  dlssNetwork?: "a" | "b";
  dlssMask?: boolean;
};

export type DesktopDownloadProgress = {
  id: string;
  loaded: number;
  total: number;
  threads: number;
};

type DesktopBridge = {
  desktop?: boolean;
  play?: (body: DesktopPlayBody) => Promise<{ ok?: boolean; message?: string; dlss?: string; hdr?: string }>;
  playFile?: (body: { url: string; title?: string }) => Promise<{ ok?: boolean; message?: string }>;
  setHome?: (url: string) => Promise<{ ok?: boolean; message?: string }>;
  pickFolder?: () => Promise<{ ok?: boolean; path?: string; name?: string }>;
  download?: (body: { id: string; url: string; directory: string; name: string }) => Promise<{ ok?: boolean; message?: string }>;
  cancelDownload?: (id: string) => Promise<{ ok?: boolean }>;
  listDir?: (body: { directory: string; relative?: string }) => Promise<{ name: string; path?: string; kind: "drive#file" | "drive#folder"; size: number; modifiedTime: string }[]>;
  mkdir?: (body: { directory: string; relative: string }) => Promise<{ ok?: boolean; message?: string }>;
  thumbs?: (body: { directory: string; files: { path: string; size?: number; modifiedTime?: string }[] }) => Promise<{ ok?: boolean; items?: { path: string; thumbnail: string }[] }>;
  onThumb?: (callback: (payload: { path: string; thumbnail: string }) => void) => () => void;
  onDownload?: (callback: (payload: DesktopDownloadProgress) => void) => () => void;
};

export function desktopBridge(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as Window & { pianxia?: DesktopBridge }).pianxia;
  return bridge?.desktop ? bridge : null;
}

export function desktopPlay(body: DesktopPlayBody) {
  const play = desktopBridge()?.play;
  return play ? play(body) : null;
}
