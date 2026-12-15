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

/** 收藏、評分、已貼標籤都算口味。沒有這些信號時是空的。 */
export function tasteFromBook(book: TagBook): Taste {
  const mark = book.films.map((film) => `${film.key}:${film.tagIds.join(".")}:${film.shelf}`).join("|");
  const stars = readStars();
  const rates = readRatings();
  const starMark = Object.keys(stars).filter((id) => stars[id]).sort().join(",");
  const rateMark = Object.entries(rates).map(([key, score]) => `${key}:${score}`).sort().join(",");
  return cached(`taste:${mark}:${starMark}:${rateMark}`, () => {
    const names = new Map(book.tags.map((tag) => [tag.id, tag.name.trim().toLowerCase()]));
    const taste: Taste = new Map();
    const add = (name: string, weight: number) => {
      const key = name.trim().toLowerCase();
      if (!key || weight <= 0) return;
      taste.set(key, (taste.get(key) || 0) + weight);
    };
    for (const film of book.films) {
      const starred = Boolean(stars[film.id] || stars[film.key]);
      const rate = rates[film.key] || rates[film.id] || 0;
      const weight = (starred ? 3 : 0) + rate * 0.8 + (film.tagIds.length || film.shelf ? 0.5 : 0);
      if (weight <= 0) continue;
      for (const id of film.tagIds) add(names.get(id) || "", weight);
      if (film.shelf) add(film.shelf, weight);
    }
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

function libraryTags<T extends { id?: string; local?: boolean; localPath?: string; key?: string }>(file: T, index: FilmIndex) {
  const film = index.byKey.get(filmKey(file)) || (file.id ? index.byId.get(String(file.id)) : undefined);
  if (!film) return [];
  const tags: string[] = [];
  for (const id of film.tagIds) {
    const name = index.names.get(id);
    if (name) tags.push(name);
  }
  if (film.shelf) tags.push(film.shelf);
  return tags;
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

export function rankLibrary<T extends { id: string; local?: boolean; localPath?: string; key?: string }>(files: T[], book: TagBook) {
  const taste = tasteFromBook(book);
  const index = indexFilms(book);
  return rankByTaste(files, (file) => libraryTags(file, index), taste);
}

/** 只留下跟口味有關的作品，分數高的在前。沒有口味時是空的。 */
export function recommendLibrary<T extends { id: string; local?: boolean; localPath?: string; key?: string }>(files: T[], book: TagBook) {
  const taste = tasteFromBook(book);
  if (!taste.size) return [];
  const index = indexFilms(book);
  return files
    .map((file, indexAt) => ({ file, indexAt, score: tasteScore(libraryTags(file, index), taste) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.indexAt - b.indexAt)
    .map((row) => row.file);
}

export function rankDiscover<T extends { id: string; actresses?: string[]; maker?: string }>(items: T[], book: TagBook) {
  const taste = tasteFromBook(book);
  return rankByTaste(items, (item) => (item.actresses || []).concat(item.maker || ""), taste);
}
