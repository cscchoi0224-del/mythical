import { desktopBridge } from "@/lib/desktop";
import { readDownloadPath } from "@/lib/download-manager";
import { useShelf } from "@/lib/shelf";
import { readTagBook, writeTagBook, type TagBook } from "@/lib/tags";

export type MobileGatewayState = {
  mobileGateway: boolean;
  device: string;
  mode: "lan" | "public" | string;
  localFolder: { available: boolean; name: string };
  transcodeAvailable: boolean;
  mpvStreamAvailable: boolean;
  mpvNvenc: boolean;
};

let state: MobileGatewayState = {
  mobileGateway: false,
  device: "",
  mode: "",
  localFolder: { available: false, name: "" },
  transcodeAvailable: false,
  mpvStreamAvailable: false,
  mpvNvenc: false,
};

let bootstrapped = false;
let bootstrapPromise: Promise<MobileGatewayState> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  }
}

export function subscribeMobileGateway(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getMobileGatewayState(): MobileGatewayState {
  return state;
}

export function isMobileGateway() {
  return state.mobileGateway;
}

export async function syncDesktopVaultToMobile() {
  const push = desktopBridge()?.mobileSyncPush;
  if (!push) return null;
  const shelf = useShelf.getState();
  const folder = readDownloadPath();
  const tagBook = readTagBook();
  try {
    return await push({
      username: shelf.username || "",
      creds: shelf.creds || null,
      tagBook,
      localFolder: folder?.path ? { path: folder.path, name: folder.name || "本地" } : null,
    });
  } catch {
    return null;
  }
}

function mergeTagBooks(localBook: TagBook, remoteBook: TagBook): TagBook {
  const typeMap = new Map(localBook.types.map((t) => [t.id, t]));
  for (const t of remoteBook.types || []) {
    if (t?.id && !typeMap.has(t.id)) typeMap.set(t.id, t);
  }
  const tagMap = new Map(localBook.tags.map((t) => [t.id, t]));
  for (const t of remoteBook.tags || []) {
    if (t?.id && !tagMap.has(t.id)) tagMap.set(t.id, t);
  }
  const filmMap = new Map(localBook.films.map((f) => [f.key, f]));
  for (const f of remoteBook.films || []) {
    if (!f?.key) continue;
    const prev = filmMap.get(f.key);
    if (!prev) {
      filmMap.set(f.key, f);
    } else {
      const mergedTagIds = Array.from(new Set([...(prev.tagIds || []), ...(f.tagIds || [])]));
      filmMap.set(f.key, {
        ...prev,
        ...f,
        tagIds: mergedTagIds,
        shelf: f.shelf || prev.shelf,
      });
    }
  }
  return {
    types: Array.from(typeMap.values()),
    tags: Array.from(tagMap.values()),
    films: Array.from(filmMap.values()),
  };
}

export async function bootstrapMobileGateway(): Promise<MobileGatewayState> {
  if (typeof window === "undefined" || desktopBridge()) return state;
  if (bootstrapped) return state;
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
    try {
      const res = await fetch("/api/mobile/bootstrap", {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (res.status === 401) {
        const body = await res.json().catch(() => null);
        if (body?.authRequired) {
          window.location.replace("/mobile-auth");
        }
        return state;
      }
      if (!res.ok) return state;
      const type = res.headers.get("content-type") || "";
      if (!type.includes("application/json")) return state;
      const data = await res.json();
      if (!data?.mobileGateway) return state;

      state = {
        mobileGateway: true,
        device: String(data.device || ""),
        mode: String(data.mode || ""),
        localFolder: {
          available: Boolean(data.localFolder?.available),
          name: String(data.localFolder?.name || "本地"),
        },
        transcodeAvailable: Boolean(data.transcodeAvailable),
        mpvStreamAvailable: Boolean(data.mpvStreamAvailable),
        mpvNvenc: Boolean(data.mpvNvenc),
      };

      if (data.creds && data.creds.accessToken) {
        const cur = useShelf.getState();
        if (!cur.creds?.accessToken || cur.creds.userId !== data.creds.userId) {
          cur.setSession(String(data.username || "PikPak"), data.creds);
        }
      }

      if (data.tagBook && typeof data.tagBook === "object") {
        try {
          const merged = mergeTagBooks(readTagBook(), data.tagBook as TagBook);
          writeTagBook(merged);
          window.dispatchEvent(new Event("phoenix:tags-synced"));
        } catch {
          /* ignore tag merge errors */
        }
      }

      bootstrapped = true;
      notify();
      return state;
    } catch {
      return state;
    } finally {
      bootstrapPromise = null;
    }
  })();
  return bootstrapPromise;
}

export async function pushMobileTagSync(tagBook: TagBook) {
  if (!state.mobileGateway) return;
  try {
    await fetch("/api/mobile/sync-tags", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagBook }),
    });
  } catch {
    /* optional background sync */
  }
}

export async function logoutMobileSession() {
  if (!state.mobileGateway) return false;
  try {
    await fetch("/api/mobile/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    /* proceed to redirect */
  }
  window.location.replace("/mobile-auth");
  return true;
}

export type MobileLocalBridge = {
  mobileRemote: true;
  localFolderName: string;
  listDir: (body: {
    directory?: string;
    relative?: string;
    limit?: number;
    offset?: number;
    sort?: string;
  }) => Promise<{
    items: { name: string; path?: string; kind: "drive#file" | "drive#folder"; size: number; modifiedTime: string }[];
    total: number;
    done: boolean;
  }>;
  thumbs: (body: {
    directory?: string;
    files: { path: string; size?: number; modifiedTime?: string }[];
  }) => Promise<{ ok?: boolean; items?: { path: string; thumbnail: string }[] }>;
  localPlayUrl: (filePath: string, transcode?: boolean) => Promise<{ ok: boolean; url: string }>;
  image: (body: { path: string }) => Promise<{ ok: boolean; url: string }>;
  mkdir: (body: { directory?: string; relative: string }) => Promise<{ ok?: boolean; message?: string }>;
};

const cachedRemoteBridge: MobileLocalBridge = {
  mobileRemote: true,
  get localFolderName() {
    return state.localFolder.name || "電腦本地";
  },
  async listDir(body) {
    const params = new URLSearchParams();
    if (body.relative) params.set("relative", body.relative);
    if (body.limit) params.set("limit", String(body.limit));
    if (body.offset) params.set("offset", String(body.offset));
    if (body.sort) params.set("sort", body.sort);
    const res = await fetch(`/api/mobile/local/list?${params.toString()}`, { credentials: "same-origin" });
    if (res.status === 401) {
      window.location.replace("/mobile-auth");
      throw new Error("auth");
    }
    const data = await res.json();
    if (!res.ok || !data?.ok) throw new Error(data?.message || "無法讀取電腦本地資料夾。");
    return {
      items: Array.isArray(data.items) ? data.items : [],
      total: Number(data.total) || 0,
      done: Boolean(data.done),
    };
  },
  async thumbs(body) {
    const res = await fetch("/api/mobile/local/thumbs", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ files: body.files }),
    });
    if (!res.ok) return { ok: false, items: [] };
    return (await res.json()) as { ok?: boolean; items?: { path: string; thumbnail: string }[] };
  },
  async localPlayUrl(filePath, transcode = false) {
    const url = `/api/mobile/local/stream?p=${encodeURIComponent(filePath)}${transcode ? "&transcode=1" : ""}`;
    return { ok: true, url };
  },
  async image(body) {
    return { ok: true, url: `/api/mobile/local/image?p=${encodeURIComponent(body.path)}` };
  },
  async mkdir(body) {
    const res = await fetch("/api/mobile/local/mkdir", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ relative: body.relative }),
    });
    return (await res.json()) as { ok?: boolean; message?: string };
  },
};

export function mobileLocalBridge(): MobileLocalBridge | null {
  if (!state.mobileGateway || !state.localFolder.available) return null;
  return cachedRemoteBridge;
}

export function mobileTranscodeUrl(rawUrl: string, startSec = 0): string {
  if (!state.mobileGateway || !state.transcodeAvailable || !rawUrl) return "";
  const t = startSec > 0 ? `&t=${Math.floor(startSec)}` : "";
  if (rawUrl.startsWith("/api/mobile/local/stream")) {
    const hasTranscode = rawUrl.includes("transcode=1");
    const base = hasTranscode ? rawUrl : `${rawUrl}${rawUrl.includes("?") ? "&" : "?"}transcode=1`;
    return `${base}${t}`;
  }
  if (/^https:\/\//i.test(rawUrl)) {
    return `/api/mobile/transcode?u=${encodeURIComponent(rawUrl)}${t}`;
  }
  return "";
}
