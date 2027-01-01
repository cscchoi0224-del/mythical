import { readRatings, readStars, readWatchHistory, type WatchBook } from "./library/prefs.ts";
import { filmKey, type TagBook } from "./tags.ts";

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

/** 收藏、評分、觀看次數與另外貼上的標籤才算口味。整庫批量標的類型不是口味。 */
export function tasteFromBook(
  book: TagBook,
  stars?: Record<string, boolean>,
  rates?: Record<string, number>,
  watches?: WatchBook,
): Taste {
  const starBook = stars || readStars();
  const rateBook = rates || readRatings();
  const watchBook = watches || readWatchHistory();
  const mark = book.films.map((film) => `${film.key}:${film.tagIds.join(".")}:${film.shelf}`).join("|");
  const starMark = Object.keys(starBook).filter((id) => starBook[id]).sort().join(",");
  const rateMark = Object.entries(rateBook).map(([key, score]) => `${key}:${score}`).sort().join(",");
  const watchMark = Object.entries(watchBook).map(([key, row]) => `${key}:${row.count}`).sort().join(",");
  return cached(`taste:${mark}:${starMark}:${rateMark}:${watchMark}`, () => {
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
      const watchCount = Number(watchBook[film.key]?.count || watchBook[film.id]?.count || 0) || 0;
      const tagged = film.tagIds.length > 0;
      if (!starred && rate <= 0 && watchCount <= 0 && !tagged) continue;
      let weight = 0;
      if (starred) weight += 5;
      if (rate >= 1) weight += (rate - 3) * 2;
      if (watchCount >= 1) weight += Math.min(3, watchCount);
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
  byKey: Map<string, TagBook["films"][number]>;
  byId: Map<string, TagBook["films"][number]>;
};

function indexFilms(book: TagBook): FilmIndex {
  const index: FilmIndex = { byKey: new Map(), byId: new Map() };
  for (const film of book.films) {
    if (film.key) index.byKey.set(film.key, film);
    if (film.id) index.byId.set(film.id, film);
  }
  return index;
}

type RecFile = { id: string; local?: boolean; localPath?: string; key?: string; starred?: boolean };

/** 片庫依收藏、評分與觀看學習排序，一部都不拿掉。分數相同就留在原來的位置。 */
export function rankLibrary<T extends RecFile>(files: T[], book: TagBook) {
  return recommendLibrary(files, book).files;
}

function lookupFilm<T extends RecFile>(file: T, index: FilmIndex) {
  return index.byKey.get(filmKey(file)) || (file.id ? index.byId.get(String(file.id)) : undefined);
}

type Profile<T> = {
  file: T;
  index: number;
  rate: number;
  starred: boolean;
  watchCount: number;
};

function profileOf<T extends RecFile>(
  file: T,
  indexAt: number,
  index: FilmIndex,
  stars: Record<string, boolean>,
  rates: Record<string, number>,
  watches: WatchBook,
): Profile<T> {
  const film = lookupFilm(file, index);
  const key = film?.key || filmKey(file);
  const id = String(file.id || "");
  const rate = Number(rates[key] || rates[film?.id || ""] || rates[id] || 0) || 0;
  const watchCount = Number(watches[key]?.count || watches[film?.id || ""]?.count || watches[id]?.count || 0) || 0;
  const starred = id && stars[id] === false ? false : Boolean(
    file.starred
    || (film && (stars[film.id] || stars[film.key]))
    || stars[key]
    || stars[id],
  );
  return { file, index: indexAt, rate, starred, watchCount };
}

/**
 * 推介按收藏、評分與觀看學習權重排序。
 * 低分排到後面，但仍留在清單裡。沒有任何信號時維持原順序。
 */
export function recommendLibrary<T extends RecFile>(
  files: T[],
  book: TagBook,
  stars?: Record<string, boolean>,
  rates?: Record<string, number>,
  watches?: WatchBook,
): { files: T[]; mode: "taste" | "keep" } {
  const starBook = { ...(stars || readStars()) };
  for (const file of files) {
    const id = String(file?.id || "");
    if (file?.starred && id && starBook[id] !== false) starBook[id] = true;
  }
  const rateBook = rates || readRatings();
  const watchBook = watches || readWatchHistory();
  const index = indexFilms(book);
  const ranked = files.map((file, indexAt) => {
    const row = profileOf(file, indexAt, index, starBook, rateBook, watchBook);
    let score = 0;
    if (row.starred) score += 50;
    if (row.rate >= 1) score += (row.rate - 3) * 12;
    if (row.watchCount >= 1) score += Math.min(18, row.watchCount * 6);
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

/** 探索頁仍用標籤去對演員和片商。推介頁不走這裡。 */
export function rankDiscover<T extends { id: string; actresses?: string[]; maker?: string }>(items: T[], book: TagBook) {
  const taste = tasteFromBook(book);
  return rankByTaste(items, (item) => (item.actresses || []).concat(item.maker || ""), taste);
}
