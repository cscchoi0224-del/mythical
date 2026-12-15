import { readRatings, readStars } from "@/lib/library/prefs";
import { filmKey, type TagBook } from "@/lib/tags";

/** 一筆可推薦的作品。標籤用穩定字串，收藏是正面信號。 */
export type RecItem = {
  id: string;
  tags: string[];
  starred?: boolean;
};

type Taste = Map<string, number>;

const cache = new Map<string, unknown>();

function cached<T>(key: string, build: () => T): T {
  const hit = cache.get(key);
  if (hit) return hit as T;
  const value = build();
  if (cache.size > 24) cache.clear();
  cache.set(key, value);
  return value;
}

/** 標籤越少見，權重越高。 */
export function idfOf(items: RecItem[]) {
  const df = new Map<string, number>();
  for (const item of items) {
    for (const tag of new Set(item.tags)) df.set(tag, (df.get(tag) || 0) + 1);
  }
  const total = Math.max(1, items.length);
  const idf = new Map<string, number>();
  for (const [tag, count] of df) idf.set(tag, Math.log((total + 1) / (count + 1)) + 1);
  return idf;
}

function overlap(left: Set<string>, tags: string[], idf: Map<string, number>, damp: Map<string, number>) {
  let score = 0;
  for (const tag of tags) {
    if (!left.has(tag)) continue;
    score += (idf.get(tag) || 1) * (damp.get(tag) ?? 1);
  }
  return score;
}

/**
 * 跟種子作品共用標籤的其他作品。
 * 已收藏預設跳過。連續挑到同一標籤時降低它，避免一整排都一樣。
 */
export function related(items: RecItem[], seedId: string, limit = 8, skipStarred = true) {
  const seed = items.find((item) => item.id === seedId);
  if (!seed || !seed.tags.length) return [];
  const idf = idfOf(items);
  const have = new Set(seed.tags);
  const damp = new Map<string, number>();
  const used = new Set<string>([seedId]);
  const picked: RecItem[] = [];
  const pool = items.filter((item) => item.id !== seedId && !(skipStarred && item.starred) && item.tags.length);
  while (picked.length < limit) {
    let best: RecItem | null = null;
    let bestScore = 0;
    for (const item of pool) {
      if (used.has(item.id)) continue;
      const score = overlap(have, item.tags, idf, damp);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    if (!best) break;
    picked.push(best);
    used.add(best.id);
    for (const tag of best.tags) damp.set(tag, (damp.get(tag) ?? 1) * 0.65);
  }
  return picked;
}

/** 收藏、評分、另外貼上的標籤才算口味。整庫批量標的類型不是口味。 */
export function tasteFromBook(
  book: TagBook,
  stars?: Record<string, boolean>,
  rates?: Record<string, number>,
): Taste {
  const starBook = stars || readStars();
  const rateBook = rates || readRatings();
  const mark = book.films.map((film) => `${film.key}:${film.tagIds.join(".")}:${film.shelf}`).join("|");
  const starMark = Object.keys(starBook).filter((id) => starBook[id]).sort().join(",");
  const rateMark = Object.entries(rateBook).map(([key, score]) => `${key}:${score}`).sort().join(",");
  return cached(`taste:${mark}:${starMark}:${rateMark}`, () => {
    const names = new Map(book.tags.map((tag) => [tag.id, tag.name.trim().toLowerCase()]));
    const taste: Taste = new Map();
    const add = (name: string, weight: number) => {
      const key = name.trim().toLowerCase();
      if (!key || !weight) return;
      taste.set(key, (taste.get(key) || 0) + weight);
    };
    for (const film of book.films) {
      const starred = Boolean(starBook[film.id] || starBook[film.key]);
      const rate = Number(rateBook[film.key] || rateBook[film.id] || 0) || 0;
      const tagged = film.tagIds.length > 0;
      if (!starred && rate <= 0 && !tagged) continue;
      let weight = 0;
      if (starred) weight += 5;
      if (rate >= 1) weight += (rate - 3) * 2;
      if (tagged) weight += 2;
      if (!weight) continue;
      for (const id of film.tagIds) add(names.get(id) || "", weight);
      if (film.shelf) add(film.shelf, weight * 0.45);
    }
    for (const [key, weight] of taste) if (!weight) taste.delete(key);
    return taste;
  });
}

export function tasteScore(tags: string[], taste: Taste) {
  let score = 0;
  for (const tag of tags) score += taste.get(tag.trim().toLowerCase()) || 0;
  return score;
}

/** 分數高的在前。分數相同就留在原來的位置。 */
export function rankByTaste<T>(items: T[], tags: (item: T) => string[], taste: Taste): T[] {
  if (!taste.size) return items.slice();
  return items
    .map((item, index) => ({ item, index, score: tasteScore(tags(item), taste) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.item);
}

type FilmIndex = {
  byKey: Map<string, { id: string; key: string; tagIds: string[]; shelf: string }>;
  byId: Map<string, { id: string; key: string; tagIds: string[]; shelf: string }>;
  names: Map<string, string>;
};

function indexFilms(book: TagBook): FilmIndex {
  const names = new Map(book.tags.map((tag) => [tag.id, tag.name]));
  const index: FilmIndex = { byKey: new Map(), byId: new Map(), names };
  for (const film of book.films) {
    if (film.key) index.byKey.set(film.key, film);
    if (film.id) index.byId.set(film.id, film);
  }
  return index;
}

type RecFile = { id: string; local?: boolean; localPath?: string; key?: string; starred?: boolean };

/** 片庫依口味排序，一部都不拿掉。分數相同就留在原來的位置。 */
export function rankLibrary<T extends RecFile>(files: T[], book: TagBook) {
  return recommendLibrary(files, book).files;
}

/** 超過一半的庫都是同一個類型時開始降權，但不歸零、也不排除。 */
const SHELF_COMMON = 0.55;

function soften(share: number) {
  if (!(share > SHELF_COMMON)) return 1;
  const extra = (share - SHELF_COMMON) / (1 - SHELF_COMMON);
  return 1 - extra * 0.65;
}

function lookupFilm<T extends RecFile>(file: T, index: FilmIndex) {
  return index.byKey.get(filmKey(file)) || (file.id ? index.byId.get(String(file.id)) : undefined);
}

type Profile<T> = {
  file: T;
  index: number;
  tags: string[];
  shelf: string;
  rate: number;
  starred: boolean;
};

function profileOf<T extends RecFile>(
  file: T,
  indexAt: number,
  index: FilmIndex,
  stars: Record<string, boolean>,
  rates: Record<string, number>,
): Profile<T> {
  const film = lookupFilm(file, index);
  const tags: string[] = [];
  if (film) {
    for (const id of film.tagIds) {
      const name = index.names.get(id);
      if (name) tags.push(name.trim().toLowerCase());
    }
  }
  const rate = Number(rates[film?.key || ""] || rates[film?.id || ""] || rates[String(file.id || "")] || 0) || 0;
  const starred = Boolean(
    file.starred
    || (film && (stars[film.id] || stars[film.key]))
    || stars[String(file.id || "")],
  );
  return { file, index: indexAt, tags, shelf: (film?.shelf || "").trim().toLowerCase(), rate, starred };
}

/**
 * 依收藏、評分、標籤和類型把整份片庫排序。
 * 常見類型只降權。低分排到後面，但仍留在清單裡。沒有口味時維持原順序。
 */
export function recommendLibrary<T extends RecFile>(
  files: T[],
  book: TagBook,
  stars?: Record<string, boolean>,
  rates?: Record<string, number>,
): { files: T[]; mode: "taste" | "keep" } {
  const starBook = { ...(stars || readStars()) };
  for (const file of files) if (file?.starred && file.id) starBook[String(file.id)] = true;
  const rateBook = rates || readRatings();
  const taste = tasteFromBook(book, starBook, rateBook);
  const index = indexFilms(book);
  const profiles = files.map((file, indexAt) => profileOf(file, indexAt, index, starBook, rateBook));
  const shelfCount = new Map<string, number>();
  const tagCount = new Map<string, number>();
  let classified = 0;
  for (const row of profiles) {
    if (row.shelf) {
      classified += 1;
      shelfCount.set(row.shelf, (shelfCount.get(row.shelf) || 0) + 1);
    }
    if (!row.tags.length) continue;
    for (const tag of new Set(row.tags)) tagCount.set(tag, (tagCount.get(tag) || 0) + 1);
  }
  const total = Math.max(profiles.length, 1);
  const ranked = profiles.map((row) => {
    let score = 0;
    if (row.starred) score += 50;
    if (row.rate >= 1) score += (row.rate - 3) * 12;
    for (const tag of row.tags) {
      const pref = taste.get(tag) || 0;
      if (!pref) continue;
      score += pref * soften((tagCount.get(tag) || 0) / total);
    }
    if (row.shelf) {
      const pref = taste.get(row.shelf) || 0;
      if (pref) {
        const share = classified ? (shelfCount.get(row.shelf) || 0) / classified : 1;
        score += pref * soften(share);
      }
    }
    return { ...row, score };
  });
  ranked.sort((a, b) => {
    const diff = b.score - a.score;
    if (Math.abs(diff) > 1e-9) return diff;
    return a.index - b.index;
  });
  const tasted = ranked.some((row) => Math.abs(row.score) > 1e-9);
  return { files: ranked.map((row) => row.file), mode: tasted ? "taste" : "keep" };
}

/** 探索頁用同一套口味去對演員和片商，不排序使用者自己的片庫。 */
export function rankDiscover<T extends { id: string; actresses?: string[]; maker?: string }>(items: T[], book: TagBook) {
  const taste = tasteFromBook(book);
  return rankByTaste(items, (item) => (item.actresses || []).concat(item.maker || ""), taste);
}
