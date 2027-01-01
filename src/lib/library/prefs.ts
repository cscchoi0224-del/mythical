import type { CoverBook, HandOrder, SlidePace, StarBook } from "@/lib/library/types";

const COVER_KEY = "pianxia-covers";
const STAR_KEY = "phoenix-stars";
const SLIDE_KEY = "mythical-slide";
const HAND_KEY = "mythical-hand-order";

export function samePath(a: unknown, b: unknown) {
  const left = String(a || "").replace(/[\\/]+/g, "/").toLowerCase();
  const right = String(b || "").replace(/[\\/]+/g, "/").toLowerCase();
  return Boolean(left) && left === right;
}

let coverCache: CoverBook | null = null;
let starCache: StarBook | null = null;
let handCache: HandOrder | null = null;

export function readCovers(): CoverBook {
  if (coverCache) return coverCache;
  try {
    const raw = localStorage.getItem(COVER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    coverCache = parsed && typeof parsed === "object" ? (parsed as CoverBook) : {};
  } catch {
    coverCache = {};
  }
  return coverCache;
}

export function writeCover(id: string, url: string) {
  const all = readCovers();
  all[id] = url;
  coverCache = all;
  localStorage.setItem(COVER_KEY, JSON.stringify(all));
}

export function forgetCover(id: string) {
  const all = readCovers();
  if (!all[id]) return;
  delete all[id];
  coverCache = all;
  localStorage.setItem(COVER_KEY, JSON.stringify(all));
}

export function readStars(): StarBook {
  if (starCache) return starCache;
  try {
    const raw = localStorage.getItem(STAR_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    starCache = parsed && typeof parsed === "object" ? (parsed as StarBook) : {};
  } catch {
    starCache = {};
  }
  return starCache;
}

export function writeStars(all: StarBook) {
  const keys = Object.keys(all);
  if (keys.length > 4e3) for (const key of keys.slice(0, keys.length - 4e3)) delete all[key];
  starCache = all;
  localStorage.setItem(STAR_KEY, JSON.stringify(all));
}

export function toPin(file: {
  id: string;
  name: string;
  kind: "drive#file" | "drive#folder";
  category?: string;
  mimeType?: string;
  extension?: string;
}) {
  return {
    id: file.id,
    name: file.name,
    kind: file.kind,
    category: file.category,
    mimeType: file.mimeType,
    extension: file.extension,
  };
}

export function pinAsFile(pin: {
  id: string;
  name: string;
  kind: "drive#file" | "drive#folder";
  category?: string;
  mimeType?: string;
  extension?: string;
}) {
  return {
    id: pin.id,
    name: pin.name,
    kind: pin.kind,
    size: 0,
    modifiedTime: "",
    thumbnailLink: "",
    category: pin.category ?? "",
    mimeType: pin.mimeType ?? "",
    extension: pin.extension ?? "",
    duration: 0,
    width: 0,
    height: 0,
    starred: false,
  };
}

export function readSlidePref(): { auto: boolean; pace: SlidePace } {
  try {
    const raw = JSON.parse(localStorage.getItem(SLIDE_KEY) || "") as { auto?: boolean; pace?: string } | null;
    const pace: SlidePace = raw?.pace === "mid" || raw?.pace === "slow" ? raw.pace : "fast";
    return { auto: raw?.auto !== false, pace };
  } catch {
    return { auto: true, pace: "fast" };
  }
}

export function writeSlidePref(auto: boolean, pace: string) {
  localStorage.setItem(
    SLIDE_KEY,
    JSON.stringify({ auto: Boolean(auto), pace: pace === "mid" || pace === "slow" ? pace : "fast" }),
  );
}

export function readHand(): HandOrder {
  if (handCache) return handCache;
  try {
    const data: unknown = JSON.parse(localStorage.getItem(HAND_KEY) || "{}");
    handCache = data && typeof data === "object" ? (data as HandOrder) : {};
  } catch {
    handCache = {};
  }
  return handCache;
}

export function writeHand(next: HandOrder): HandOrder {
  const slim: HandOrder = {};
  for (const key of Object.keys(next).slice(-40)) {
    const ids = next[key];
    if (Array.isArray(ids) && ids.length) slim[key] = ids.slice(0, 2000);
  }
  localStorage.setItem(HAND_KEY, JSON.stringify(slim));
  handCache = slim;
  return slim;
}

const RATE_KEY = "phoenix-ratings";
let rateCache: Record<string, number> | null = null;

export function readRatings(): Record<string, number> {
  if (rateCache) return rateCache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RATE_KEY) || "{}");
    const next: Record<string, number> = {};
    if (parsed && typeof parsed === "object") {
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        const score = Number(value);
        if (key && score >= 1 && score <= 5) next[key] = score;
      }
    }
    rateCache = next;
  } catch {
    rateCache = {};
  }
  return rateCache;
}

export function readRating(key: string) {
  return readRatings()[key] || 0;
}

export function writeRating(key: string, score: number) {
  writeRatings([[key, score]]);
}

export function writeRatings(pairs: Array<[string, number]>) {
  if (!pairs?.length) return;
  const all = { ...readRatings() };
  for (const [key, score] of pairs) {
    if (!key) continue;
    const next = Math.round(Number(score));
    if (next >= 1 && next <= 5) all[key] = next;
    else delete all[key];
  }
  rateCache = all;
  localStorage.setItem(RATE_KEY, JSON.stringify(all));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mythical-ratings"));
}

export function replaceRatings(incoming: Record<string, number>) {
  const next: Record<string, number> = {};
  for (const [key, value] of Object.entries(incoming || {})) {
    const score = Math.round(Number(value));
    if (key && score >= 1 && score <= 5) next[key] = score;
  }
  rateCache = next;
  if (typeof localStorage !== "undefined") localStorage.setItem(RATE_KEY, JSON.stringify(next));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mythical-ratings"));
}

export function clearCovers() {
  coverCache = {};
  if (typeof localStorage !== "undefined") localStorage.removeItem(COVER_KEY);
}

const WATCH_KEY = "phoenix-watch";
export type WatchEntry = { count: number; at: number };
export type WatchBook = Record<string, WatchEntry>;
let watchCache: WatchBook | null = null;

export function readWatchHistory(): WatchBook {
  if (watchCache) return watchCache;
  if (typeof localStorage === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(WATCH_KEY) || "{}");
    const next: WatchBook = {};
    if (parsed && typeof parsed === "object") {
      for (const [key, raw] of Object.entries(parsed as Record<string, unknown>)) {
        if (!key || !raw || typeof raw !== "object") continue;
        const row = raw as { count?: unknown; at?: unknown };
        const count = Math.max(1, Math.min(999, Math.round(Number(row.count) || 0)));
        const at = Number(row.at) || 0;
        if (count > 0) next[key] = { count, at };
      }
    }
    watchCache = next;
  } catch {
    watchCache = {};
  }
  return watchCache;
}

export function recordWatch(key: string) {
  const id = String(key || "").trim();
  if (!id || typeof localStorage === "undefined") return;
  const all = { ...readWatchHistory() };
  const prev = all[id];
  all[id] = { count: Math.min(999, (prev?.count || 0) + 1), at: Date.now() };
  const keys = Object.keys(all);
  if (keys.length > 500) {
    keys
      .sort((a, b) => (all[a]?.at || 0) - (all[b]?.at || 0))
      .slice(0, keys.length - 500)
      .forEach((dropKey) => {
        delete all[dropKey];
      });
  }
  watchCache = all;
  localStorage.setItem(WATCH_KEY, JSON.stringify(all));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mythical-watch"));
}

export function clearWatchHistory() {
  watchCache = {};
  if (typeof localStorage !== "undefined") localStorage.removeItem(WATCH_KEY);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mythical-watch"));
}

export function countWatchHistory() {
  return Object.keys(readWatchHistory()).length;
}

const PROGRESS_KEY = "phoenix-progress";
export type PlayProgressEntry = { time: number; duration: number; at: number };
type ProgressBook = Record<string, PlayProgressEntry>;
let progressCache: ProgressBook | null = null;

function readProgressBook(): ProgressBook {
  if (progressCache) return progressCache;
  if (typeof localStorage === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    const next: ProgressBook = {};
    if (parsed && typeof parsed === "object") {
      for (const [key, raw] of Object.entries(parsed as Record<string, unknown>)) {
        if (!key || !raw || typeof raw !== "object") continue;
        const row = raw as { time?: unknown; duration?: unknown; at?: unknown };
        const time = Number(row.time) || 0;
        const duration = Number(row.duration) || 0;
        const at = Number(row.at) || 0;
        if (Number.isFinite(time) && time >= 5) {
          next[key] = { time, duration: Number.isFinite(duration) && duration > 0 ? duration : 0, at };
        }
      }
    }
    progressCache = next;
  } catch {
    progressCache = {};
  }
  return progressCache;
}

function saveProgressBook(book: ProgressBook) {
  const keys = Object.keys(book);
  if (keys.length > 500) {
    keys
      .sort((a, b) => (book[a]?.at || 0) - (book[b]?.at || 0))
      .slice(0, keys.length - 500)
      .forEach((dropKey) => {
        delete book[dropKey];
      });
  }
  progressCache = book;
  if (typeof localStorage !== "undefined") localStorage.setItem(PROGRESS_KEY, JSON.stringify(book));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mythical-progress"));
}

export function readPlayProgress(key: string): number {
  const id = String(key || "").trim();
  if (!id) return 0;
  const row = readProgressBook()[id];
  if (!row || !Number.isFinite(row.time) || row.time < 5) return 0;
  if (row.duration > 0 && row.time >= row.duration - 10) return 0;
  return row.time;
}

export function writePlayProgress(key: string, time: number, duration = 0) {
  const id = String(key || "").trim();
  if (!id) return;
  const book = { ...readProgressBook() };
  const finiteTime = Number.isFinite(time) ? time : 0;
  const finiteDur = Number.isFinite(duration) && duration > 0 ? duration : 0;
  if (finiteTime < 5 || (finiteDur > 0 && finiteTime >= finiteDur - 10)) {
    if (!(id in book)) return;
    delete book[id];
    saveProgressBook(book);
    return;
  }
  book[id] = { time: Math.round(finiteTime * 10) / 10, duration: Math.round(finiteDur), at: Date.now() };
  saveProgressBook(book);
}

export function clearPlayProgress() {
  progressCache = {};
  if (typeof localStorage !== "undefined") localStorage.removeItem(PROGRESS_KEY);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("mythical-progress"));
}

export function countPlayProgress() {
  return Object.keys(readProgressBook()).length;
}

export function formatResumeTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function attachProgressMemory(
  video: HTMLVideoElement,
  key: string,
  enabled: boolean,
  onResumed?: (seconds: number) => void,
): () => void {
  const id = String(key || "").trim();
  if (!video || !id || !enabled) return () => {};
  let restored = false;
  let lastSavedAt = 0;

  const tryRestore = () => {
    if (restored) return;
    restored = true;
    const saved = readPlayProgress(id);
    if (saved < 5) return;
    const dur = Number.isFinite(video.duration) ? video.duration : 0;
    if (dur > 0 && saved >= dur - 10) return;
    try {
      video.currentTime = saved;
      onResumed?.(saved);
    } catch {
      /* ignore seek errors before metadata */
    }
  };

  const flush = (force = false) => {
    const now = Date.now();
    if (!force && now - lastSavedAt < 2000) return;
    lastSavedAt = now;
    writePlayProgress(id, video.currentTime || 0, video.duration || 0);
  };

  const onTimeUpdate = () => flush(false);
  const onPause = () => flush(true);
  const onEnded = () => writePlayProgress(id, 0, video.duration || 0);

  if (video.readyState >= 1) tryRestore();
  video.addEventListener("loadedmetadata", tryRestore);
  video.addEventListener("timeupdate", onTimeUpdate);
  video.addEventListener("pause", onPause);
  video.addEventListener("ended", onEnded);

  return () => {
    flush(true);
    video.removeEventListener("loadedmetadata", tryRestore);
    video.removeEventListener("timeupdate", onTimeUpdate);
    video.removeEventListener("pause", onPause);
    video.removeEventListener("ended", onEnded);
  };
}

