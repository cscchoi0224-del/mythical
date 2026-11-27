import { withAppPrefix } from "@/lib/prefix";

export type DesktopDownloadProgress = {
  id: string;
  loaded: number;
  total: number;
  threads: number;
};

type DesktopBridge = {
  desktop?: boolean;
  browserSettings?: () => Promise<{ ok?: boolean; message?: string }>;
  closeSettings?: () => Promise<{ ok?: boolean }>;
  setHome?: (url: string) => Promise<{ ok?: boolean; message?: string }>;
  search?: () => Promise<{ engine?: string }>;
  setSearch?: (engine: string) => Promise<{ ok?: boolean; engine?: string }>;
  update?: (body: { url: string }) => Promise<{ ok?: boolean; message?: string }>;
  pickFolder?: () => Promise<{ ok?: boolean; path?: string; name?: string }>;
  download?: (body: { id: string; url: string; directory: string; name: string; threads?: number }) => Promise<{ ok?: boolean; message?: string }>;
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

export async function desktopShellUpdate(): Promise<{ ok: boolean; message: string }> {
  const update = desktopBridge()?.update;
  if (!update) return { ok: false, message: "請先下載並安裝這一次新的 Windows 版。之後這個按鈕就會自動更新。" };
  const url = new URL(withAppPrefix("/windows-shell.zip"), window.location.href).href;
  try {
    const result = await update({ url });
    return { ok: Boolean(result?.ok), message: result?.message || (result?.ok ? "正在更新，完成後會自己打開。" : "沒有更新。") };
  } catch {
    return { ok: false, message: "沒有更新。" };
  }
}
