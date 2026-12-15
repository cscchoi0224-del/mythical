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

type RecFile = { id: string; local?: boolean; localPath?: string; key?: string; starred?: boolean };

const SHELF_COMMON = 0.55;
const SHELF_PICKS = 48;
const SHELF_TAIL = 12;

function mixId(id: string) {
  let hash = 2166136261;
  const text = String(id || "");
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function lookupFilm<T extends RecFile>(file: T, index: FilmIndex) {
  return index.byKey.get(filmKey(file)) || (file.id ? index.byId.get(String(file.id)) : undefined);
}

type Profile<T> = {
  file: T;
  tags: string[];
  shelf: string;
  rate: number;
  starred: boolean;
};

function profileOf<T extends RecFile>(
  file: T,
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
  return { file, tags, shelf: (film?.shelf || "").trim().toLowerCase(), rate, starred };
}

function idf(count: number, total: number) {
  return Math.log((total + 1) / (count + 1)) + 1;
}

/** 沒有個人口味時，按類型錯開，不要沿用雲端讀取順序。 */
function mixByShelf<T extends RecFile>(profiles: Profile<T>[], skip: Set<string>, limit: number, common?: Map<string, number>) {
  const groups = new Map<string, T[]>();
  for (const row of profiles) {
    if (!row.shelf || (row.rate > 0 && row.rate <= 2)) continue;
    if (common && (common.get(row.shelf) || 0) >= SHELF_COMMON) continue;
    const id = String(row.file.id || "");
    if (skip.has(id)) continue;
    const list = groups.get(row.shelf) || [];
    list.push(row.file);
    groups.set(row.shelf, list);
  }
  if (!groups.size) return [];
  for (const list of groups.values()) list.sort((a, b) => mixId(String(a.id)) - mixId(String(b.id)));
  const keys = [...groups.keys()].sort((a, b) => (groups.get(a)!.length - groups.get(b)!.length) || a.localeCompare(b, "zh-Hant"));
  const mixed: T[] = [];
  let hop = true;
  while (hop && mixed.length < limit) {
    hop = false;
    for (const key of keys) {
      const list = groups.get(key)!;
      if (!list.length) continue;
      const next = list.shift();
      if (!next) continue;
      mixed.push(next);
      hop = true;
      if (mixed.length >= limit) break;
    }
  }
  return mixed;
}

/** 只留下跟口味有關的作品。收藏和評分在前；大批相同的類型不會整庫照抄。 */
export function recommendLibrary<T extends RecFile>(
  files: T[],
  book: TagBook,
  stars?: Record<string, boolean>,
  rates?: Record<string, number>,
): { files: T[]; mode: "taste" | "shelf" | "empty" } {
  const starBook = { ...(stars || readStars()) };
  for (const file of files) if (file?.starred && file.id) starBook[String(file.id)] = true;
  const rateBook = rates || readRatings();
  const taste = tasteFromBook(book, starBook, rateBook);
  const index = indexFilms(book);
  const profiles = files.map((file) => profileOf(file, index, starBook, rateBook));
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
  const primary: { file: T; score: number }[] = [];
  const shelfTail = new Map<string, { file: T; score: number }[]>();
  for (const row of profiles) {
    if (row.rate > 0 && row.rate <= 2) continue;
    const personal = row.starred || row.rate >= 3;
    let score = 0;
    if (row.starred) score += 100;
    if (row.rate >= 3) score += row.rate * 12;
    let tagHit = false;
    for (const tag of row.tags) {
      const pref = taste.get(tag) || 0;
      if (pref <= 0) continue;
      const share = profiles.length ? (tagCount.get(tag) || 0) / profiles.length : 1;
      if (share >= SHELF_COMMON) continue;
      tagHit = true;
      score += pref * idf(tagCount.get(tag) || 1, Math.max(profiles.length, 1)) * 2;
    }
    const share = row.shelf && classified ? (shelfCount.get(row.shelf) || 0) / classified : 1;
    const shelfPref = row.shelf ? taste.get(row.shelf) || 0 : 0;
    const shelfHit = Boolean(row.shelf) && shelfPref > 0 && share < SHELF_COMMON;
    if (shelfHit) score += shelfPref * idf(shelfCount.get(row.shelf) || 1, Math.max(classified, 1));
    if (!personal && !tagHit && !shelfHit) continue;
    if (score <= 0 && !personal) continue;
    if (!personal && !tagHit && shelfHit && row.shelf) {
      const bucket = shelfTail.get(row.shelf) || [];
      bucket.push({ file: row.file, score });
      shelfTail.set(row.shelf, bucket);
      continue;
    }
    primary.push({ file: row.file, score });
  }
  primary.sort((a, b) => b.score - a.score || mixId(String(a.file.id)) - mixId(String(b.file.id)));
  const picked = primary.map((row) => row.file);
  const seen = new Set(picked.map((file) => String(file.id)));
  if (shelfTail.size) {
    for (const bucket of shelfTail.values()) {
      bucket.sort((a, b) => b.score - a.score || mixId(String(a.file.id)) - mixId(String(b.file.id)));
    }
    const keys = [...shelfTail.keys()].sort((a, b) => a.localeCompare(b, "zh-Hant"));
    const cursors = new Map(keys.map((key) => [key, 0]));
    let hop = true;
    let added = 0;
    while (hop && added < SHELF_TAIL * keys.length) {
      hop = false;
      for (const key of keys) {
        const bucket = shelfTail.get(key)!;
        let cursor = cursors.get(key) || 0;
        while (cursor < bucket.length && seen.has(String(bucket[cursor].file.id))) cursor += 1;
        if (cursor >= bucket.length || cursor >= SHELF_TAIL) {
          cursors.set(key, cursor);
          continue;
        }
        picked.push(bucket[cursor].file);
        seen.add(String(bucket[cursor].file.id));
        cursors.set(key, cursor + 1);
        added += 1;
        hop = true;
      }
    }
  }
  if (picked.length >= 8) return { files: picked, mode: "taste" };
  const shares = new Map([...shelfCount].map(([key, count]) => [key, classified ? count / classified : 1]));
  const filler = picked.length
    ? mixByShelf(profiles, seen, SHELF_PICKS - picked.length, shares)
    : mixByShelf(profiles, seen, SHELF_PICKS);
  if (picked.length || filler.length) {
    return { files: picked.concat(filler), mode: picked.length ? "taste" : "shelf" };
  }
  return { files: [], mode: "empty" };
}

export function rankDiscover<T extends { id: string; actresses?: string[]; maker?: string }>(items: T[], book: TagBook) {
  const taste = tasteFromBook(book);
  return rankByTaste(items, (item) => (item.actresses || []).concat(item.maker || ""), taste);
}
