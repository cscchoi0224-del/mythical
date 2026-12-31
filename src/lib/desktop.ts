export type DesktopPlayBody = {
  urls: string[];
  titles: string[];
  theme?: string;
  pictureRev?: number;
  pictureEnabled?: boolean;
  nvidiaSr?: boolean;
  nvidiaHdr?: boolean;
  superResolution?: boolean;
  hdr?: boolean;
  openHdr?: boolean;
  interpolate?: boolean;
  fullscreen?: boolean;
  sharpen?: string;
  sharpenLevel?: string;
  denoise?: string;
  denoiseLevel?: string;
  deband?: string;
  closeOnEnd?: boolean;
  referrer?: string;
  autoplay?: boolean;
  volume?: number;
  fresh?: boolean;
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
  ai?: {
    mode: "off" | "detect" | "translate";
    nodeUrl: string;
    accessToken: string;
    gcid: string;
    fileId: string;
    mediaId?: string;
    url: string;
    targetLanguage: string;
    sourceLanguage?: string;
    supportedLanguages?: { code: string; name: string }[];
    error?: string;
  } | null;
};

export type DesktopDownloadProgress = {
  id: string;
  loaded: number;
  total: number;
  threads: number;
};

export type DesktopLink = {
  ok?: boolean;
  mode?: "local" | "remote" | "off" | string;
  url?: string;
  home?: string;
  error?: string;
  localError?: string;
  warning?: string;
  shell?: string;
  web?: string;
  build?: string;
  expectedWeb?: string;
  match?: boolean;
  media?: boolean;
};

export type MobileLanUrl = { name: string; ip: string; url: string };
export type MobileSessionInfo = {
  sid: string;
  device: string;
  mode: "lan" | "public" | string;
  ip: string;
  createdAt: number;
  lastSeen: number;
};
export type MobileVaultSummary = {
  username: string;
  hasCreds: boolean;
  tagCount: number;
  filmTagCount: number;
  localFolderName: string;
  hasLocalFolder: boolean;
  updatedAt: number;
};
export type MobileAccessStatus = {
  ok?: boolean;
  enabled: boolean;
  running: boolean;
  port: number;
  publicTunnel: boolean;
  lanUrls: MobileLanUrl[];
  publicUrl: string;
  tunnelProvider?: string;
  tunnelBusy: boolean;
  tunnelVerified?: boolean;
  tunnelError: string;
  tunnelWarning?: string;
  firewallAllowed?: boolean;
  dpapi: boolean;
  passcode: string;
  passcodeUpdatedAt: number;
  sessions: MobileSessionInfo[];
  vault: MobileVaultSummary;
  transcodeAvailable: boolean;
};

type DesktopBridge = {
  desktop?: boolean;
  play?: (body: DesktopPlayBody) => Promise<{ ok?: boolean; message?: string; dlss?: string; hdr?: string; embedded?: boolean }>;
  playMore?: (body: DesktopPlayBody) => Promise<{ ok?: boolean; message?: string }>;
  warm?: (body?: Partial<DesktopPlayBody>) => Promise<{ ok?: boolean }>;
  setVolume?: (value: number) => Promise<{ ok?: boolean; volume?: number }>;
  playEmbed?: (body: DesktopPlayBody & { rect: { x: number; y: number; width: number; height: number } }) => Promise<{ ok?: boolean; message?: string; dlss?: string; hdr?: string; embedded?: boolean }>;
  placeEmbed?: (rect: { x: number; y: number; width: number; height: number }) => Promise<{ ok?: boolean }>;
  closeEmbed?: () => Promise<{ ok?: boolean }>;
  embedStatus?: () => Promise<{ ok?: boolean; time?: number; duration?: number; paused?: boolean }>;
  embedKey?: (key: string) => Promise<{ ok?: boolean }>;
  embedSeek?: (seconds: number) => Promise<{ ok?: boolean }>;
  onEmbedEnd?: (callback: () => void) => () => void;
  playFile?: (body: { url: string; title?: string }) => Promise<{ ok?: boolean; message?: string }>;
  playLocalStart?: (body: { name?: string; title?: string }) => Promise<{ ok?: boolean; id?: string; message?: string }>;
  playLocalChunk?: (body: { id: string; bytes: Uint8Array | string }) => Promise<{ ok?: boolean; message?: string }>;
  playLocalFinish?: (body: { id: string } & Partial<DesktopPlayBody>) => Promise<{ ok?: boolean; message?: string; dlss?: string; hdr?: string }>;
  browserApp?: (realm: "phoenix" | "chimera") => Promise<{ ok?: boolean; message?: string }>;
  browserSettings?: (tab?: "phoenix" | "chimera" | "browser" | "app") => Promise<{ ok?: boolean; message?: string }>;
  closeSettings?: () => Promise<{ ok?: boolean }>;
  setHome?: (url: string) => Promise<{ ok?: boolean; message?: string; mode?: string; url?: string }>;
  link?: () => Promise<DesktopLink>;
  useLocal?: () => Promise<{ ok?: boolean; message?: string; url?: string }>;
  openGrokTunnel?: () => Promise<{ ok?: boolean; url?: string; message?: string }>;
  mobileStatus?: () => Promise<MobileAccessStatus>;
  mobileSet?: (patch: {
    enabled?: boolean;
    publicTunnel?: boolean;
    passcode?: string;
    regeneratePasscode?: boolean;
  }) => Promise<{ ok?: boolean; message?: string; status?: MobileAccessStatus }>;
  mobilePairTicket?: () => Promise<{ ok?: boolean; ticket?: string; expiresAt?: number }>;
  mobileRevoke?: (body: { sid?: string; all?: boolean }) => Promise<{ ok?: boolean; status?: MobileAccessStatus }>;
  mobileSyncPush?: (patch: {
    username?: string;
    creds?: unknown;
    tagBook?: unknown;
    localFolder?: { path: string; name: string } | null;
  }) => Promise<{ ok?: boolean; vault?: MobileVaultSummary }>;
  mobileFirewallAllow?: () => Promise<{ ok?: boolean; allowed?: boolean; message?: string; status?: MobileAccessStatus }>;
  mobileTunnelReconnect?: () => Promise<{ ok?: boolean; message?: string; status?: MobileAccessStatus }>;
  mediaFallback?: (url: string) => Promise<{ ok?: boolean; url?: string; message?: string }>;
  localPlayUrl?: (filePath: string) => Promise<{ ok?: boolean; url?: string; message?: string }>;
  saveQueue?: (cards: unknown) => Promise<{ ok?: boolean }>;
  loadQueue?: () => Promise<{ ok?: boolean; cards?: unknown[] }>;
  search?: () => Promise<{ engine?: string }>;
  setSearch?: (engine: string) => Promise<{ ok?: boolean; engine?: string }>;
  update?: (body: { url: string; kind?: "shell" | "web" | "all" }) => Promise<{ ok?: boolean; message?: string }>;
  pickFolder?: () => Promise<{ ok?: boolean; path?: string; name?: string }>;
  download?: (body: { id: string; url: string; directory: string; name: string; threads?: number }) => Promise<{ ok?: boolean; message?: string }>;
  cancelDownload?: (id: string) => Promise<{ ok?: boolean }>;
  listDir?: (body: { directory: string; relative?: string; limit?: number; offset?: number; sort?: string }) => Promise<{ name: string; path?: string; kind: "drive#file" | "drive#folder"; size: number; modifiedTime: string }[] | { items: { name: string; path?: string; kind: "drive#file" | "drive#folder"; size: number; modifiedTime: string }[]; total: number; done: boolean }>;
  gcid?: (body: { id: string; path: string; size?: number }) => Promise<{ ok?: boolean; gcid?: string; message?: string }>;
  cancelGcid?: (id: string) => Promise<{ ok?: boolean }>;
  onlineCatalog?: () => Promise<{ ok?: boolean; files?: { title: string; href: string; cover: string; stream?: string; source: "missav" | "jable" }[] }>;
  onlineMore?: () => Promise<{ ok?: boolean; files?: { title: string; href: string; cover: string; stream?: string; source: "missav" | "jable" }[] }>;
  onlineResolve?: (href: string) => Promise<{ ok?: boolean; stream?: string; cover?: string }>;
  discoverPage?: (body: { url: string; code: string }) => Promise<{ ok?: boolean; html?: string; url?: string; reason?: string }>;
  ltxLinks?: (code: string) => Promise<{ ok?: boolean; items?: { name: string; magnet: string; size?: string }[] }>;
  onOnline?: (callback: (files: { title: string; href: string; cover: string; stream?: string; source: "missav" | "jable" }[]) => void) => () => void;
  browserOpen?: (url: string) => Promise<unknown>;
  image?: (body: { path: string }) => Promise<{ ok?: boolean; url?: string; message?: string }>;
  mkdir?: (body: { directory: string; relative: string }) => Promise<{ ok?: boolean; message?: string }>;
  thumbs?: (body: { directory: string; files: { path: string; size?: number; modifiedTime?: string }[] }) => Promise<{ ok?: boolean; items?: { path: string; thumbnail: string }[] }>;
  frame?: (body: { id: string; url: string }) => Promise<{ ok?: boolean; thumbnail?: string }>;
  preview?: (body: { path: string; size?: number; modifiedTime?: string }) => Promise<{ ok?: boolean; frames?: string[] }>;
  onThumb?: (callback: (payload: { path: string; thumbnail: string }) => void) => () => void;
  onDownload?: (callback: (payload: DesktopDownloadProgress) => void) => () => void;
  onGcid?: (callback: (payload: { id: string; ratio: number }) => void) => () => void;
};

export function desktopBridge(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as Window & { pianxia?: DesktopBridge }).pianxia;
  return bridge?.desktop ? bridge : null;
}

export const APP_VERSION = "8.70";
export const APP_BUILD = "310";

const SHELL_RELEASE = `https://github.com/cscchoi0224-del/mythical/releases/download/v${APP_VERSION}/windows-shell.zip`;
const WEB_RELEASE = `https://github.com/cscchoi0224-del/mythical/releases/download/v${APP_VERSION}/windows-web.zip`;

function isLoopback(url: string) {
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
}

async function runUpdate(kind: "shell" | "web" | "all", release: string, samePath: string) {
  const update = desktopBridge()?.update;
  if (!update) return { ok: false, message: "請先下載並安裝這一次新的 Windows 版。之後這個按鈕就會自動更新。" };
  const sameOrigin = new URL(samePath, window.location.href).href;
  const notes = [];
  for (const url of [release, sameOrigin]) {
    if (isLoopback(url)) continue;
    try {
      const result = await update({ url, kind });
      if (result?.ok) return { ok: true, message: result.message || "正在更新，完成後會自己打開。" };
      if (result?.message) notes.push(result.message);
    } catch {
      notes.push("沒有更新。");
    }
  }
  const useful = notes.filter((item) => !item.startsWith("這不是 Mythical 的更新包"));
  return { ok: false, message: [...new Set(useful.length ? useful : notes)].join(" ") || "沒有更新。" };
}

export async function desktopShellUpdate(): Promise<{ ok: boolean; message: string }> {
  return runUpdate("shell", SHELL_RELEASE, "/windows-shell.zip");
}

export async function desktopWebUpdate(): Promise<{ ok: boolean; message: string }> {
  return runUpdate("web", WEB_RELEASE, "/windows-web.zip");
}

export async function desktopUpdate(): Promise<{ ok: boolean; message: string }> {
  const all = await runUpdate("all", SHELL_RELEASE, "/windows-shell.zip");
  if (all.ok) return all;
  if (/已經是最新/.test(all.message)) return { ok: true, message: "已經是最新。" };
  const web = await desktopWebUpdate();
  if (web.ok) return web;
  const note = `${all.message} ${web.message}`;
  if (/舊包|沒有更新|已經是最新/.test(note)) return { ok: true, message: "已經是最新。" };
  return { ok: false, message: web.message || all.message || "沒有更新。" };
}

type DockRect = { x: number; y: number; width: number; height: number };
let openDock: (title: string) => Promise<DockRect | null> = async () => null;
let shutDock: () => void = () => {};

export function bindPlayerDock(open: (title: string) => Promise<DockRect | null>, close: () => void) {
  openDock = open;
  shutDock = close;
  return () => {
    openDock = async () => null;
    shutDock = () => {};
  };
}

function savedVolume() {
  try {
    const raw = localStorage.getItem("phoenix-volume");
    if (raw === null || raw === "") return 100;
    const level = Math.round(Number(raw));
    if (!Number.isFinite(level)) return 100;
    return Math.max(0, Math.min(130, level));
  } catch {
    return 100;
  }
}

export function desktopSetVolume(value: number) {
  const level = Math.max(0, Math.min(130, Math.round(Number(value))));
  try { localStorage.setItem("phoenix-volume", String(level)); } catch { /* 記住不了也先調當下的聲音 */ }
  const set = desktopBridge()?.setVolume;
  return set ? set(level) : Promise.resolve(null);
}

let embedActive = false;

export function desktopWarm(body?: Partial<DesktopPlayBody>) {
  const warm = desktopBridge()?.warm;
  return warm ? warm(body ? { ...body, volume: body.volume ?? savedVolume() } : undefined) : Promise.resolve(null);
}

export async function desktopPlay(body: DesktopPlayBody) {
  const bridge = desktopBridge();
  shutDock();
  if (embedActive && bridge?.closeEmbed) {
    embedActive = false;
    await bridge.closeEmbed();
  }
  return bridge?.play ? bridge.play({ ...body, volume: body.volume ?? savedVolume() }) : null;
}

export function desktopPlayMore(body: DesktopPlayBody) {
  const more = desktopBridge()?.playMore;
  return more ? more({ ...body, volume: body.volume ?? savedVolume() }) : Promise.resolve(null);
}

export async function desktopPlayEmbedded(body: DesktopPlayBody) {
  const bridge = desktopBridge();
  if (bridge?.playEmbed) {
    try {
      const rect = await openDock(body.titles?.[0] || "影片");
      if (rect && rect.width >= 80 && rect.height >= 45) {
        embedActive = true;
        const embedded = await bridge.playEmbed({ ...body, rect });
        if (embedded?.ok) return embedded;
        embedActive = false;
      }
    } catch {
      embedActive = false;
    }
    shutDock();
    if (bridge.closeEmbed) {
      embedActive = false;
      await bridge.closeEmbed();
    }
  }
  return bridge?.play ? bridge.play(body) : null;
}

function encodeBase64Chunk(slice: Uint8Array) {
  let text = "";
  const step = 0x8000;
  for (let i = 0; i < slice.length; i += step) {
    text += String.fromCharCode(...slice.subarray(i, Math.min(slice.length, i + step)));
  }
  return btoa(text);
}

export async function desktopPlayBlob(
  objectUrl: string,
  title: string,
  options: Partial<DesktopPlayBody> = {},
): Promise<{ ok?: boolean; message?: string; dlss?: string; hdr?: string } | null> {
  const bridge = desktopBridge();
  if (!bridge?.playLocalStart || !bridge.playLocalChunk || !bridge.playLocalFinish) return null;
  const blob = await fetch(objectUrl).then((response) => response.blob());
  const ext = blob.type.includes("webm") ? ".webm" : blob.type.includes("matroska") || blob.type.includes("mkv") ? ".mkv" : ".mp4";
  const started = await bridge.playLocalStart({ name: `telegram${ext}`, title });
  if (!started?.ok || !started.id) return started ?? { ok: false, message: "沒有開始寫入。" };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const size = 2 * 1024 * 1024;
  let useBase64 = false;
  for (let offset = 0; offset < bytes.length; offset += size) {
    const slice = bytes.subarray(offset, Math.min(bytes.length, offset + size));
    let stepResult = await bridge.playLocalChunk({
      id: started.id,
      bytes: useBase64 ? encodeBase64Chunk(slice) : slice,
    });
    if (!stepResult?.ok && !useBase64 && stepResult?.message === "影片片段不對。") {
      useBase64 = true;
      stepResult = await bridge.playLocalChunk({
        id: started.id,
        bytes: encodeBase64Chunk(slice),
      });
    }
    if (!stepResult?.ok) return stepResult ?? { ok: false, message: "寫入中斷。" };
  }
  return bridge.playLocalFinish({
    ...options,
    id: started.id,
    urls: [],
    titles: [title],
    fresh: options.fresh === true,
  });
}
