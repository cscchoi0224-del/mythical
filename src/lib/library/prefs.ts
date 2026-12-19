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
