import { isImage, isVideo } from "@/lib/files";
import { labelFor, namesFor, filmKey, type TagBook } from "@/lib/tags";
import { rankLibrary } from "@/lib/recommend";
import { readRating } from "@/lib/library/prefs";
import type { ListedFile } from "@/lib/library/types";

export type CachedPage<T> = { files: T[]; done: boolean };

export function orderOf(sort: string) {
  if (sort === "name") return "name asc";
  if (sort === "size") return "size desc";
  return "modified_time desc";
}

const nameCollator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });

function compareListed(sort: string) {
  if (sort === "keep") return () => 0;
  return (a: ListedFile, b: ListedFile) => {
    const folder = (a.kind === "drive#folder" ? 0 : 1) - (b.kind === "drive#folder" ? 0 : 1);
    if (folder) return folder;
    if (sort === "name") return nameCollator.compare(a.name, b.name);
    if (sort === "size") return b.size - a.size;
    if (sort === "score") {
      const rate = rated(b) - rated(a);
      if (rate) return rate;
    }
    const bt = b.modifiedTime || "";
    const at = a.modifiedTime || "";
    return bt < at ? -1 : bt > at ? 1 : 0;
  };
}

export function keepKind(file: ListedFile, fileKind: string) {
  if (!fileKind || fileKind === "all" || file.kind === "drive#folder") return true;
  return fileKind === "video" ? isVideo(file as never) : isImage(file as never);
}

function decorate<T extends ListedFile>(file: T, book: TagBook): T & { tagLabel: string; tagNames: string } {
  const tagLabel = labelFor(book, file);
  const tagNames = namesFor(book, file);
  const existing = file as T & { tagLabel?: string; tagNames?: string };
  if (typeof existing.tagLabel === "string" && typeof existing.tagNames === "string" && existing.tagLabel === tagLabel && existing.tagNames === tagNames) {
    return existing as T & { tagLabel: string; tagNames: string };
  }
  return { ...file, tagLabel, tagNames };
}


function rated(file: ListedFile) {
  return readRating(String(file.key || filmKey(file) || ""));
}

function tagIndex(book: TagBook) {
  return new Map(book.films.map((film) => [film.key, film.tagIds]));
}

function idsOf(file: ListedFile, book: TagBook, index?: Map<string, string[]>) {
  if (file.tagIds && file.tagIds.length) return file.tagIds;
  const key = filmKey(file);
  if (index) return index.get(key) || [];
  return book.films.find((film) => film.key === key)?.tagIds || [];
}

function matches(file: ListedFile & { tagNames?: string }, book: TagBook, wanted: string[], needle: string, score: number | null, index?: Map<string, string[]>) {
  const ids = idsOf(file, book, index);
  if (wanted.length && !wanted.every((id) => ids.includes(id))) return false;
  if (score != null && rated(file) !== score) return false;
  if (!needle) return true;
  if (file.name.toLowerCase().includes(needle)) return true;
  const names = (file.tagNames || namesFor(book, file)).toLowerCase();
  return names.includes(needle);
}

/** 只要前 k 筆的順序，不必把整包排完。 */
function topK<T>(items: T[], compare: (a: T, b: T) => number, k: number) {
  if (items.length <= k) return items.slice().sort(compare);
  const heap: T[] = [];
  for (const item of items) {
    if (heap.length < k) {
      heap.push(item);
      if (heap.length === k) heap.sort(compare);
      continue;
    }
    if (compare(item, heap[k - 1]) >= 0) continue;
    let lo = 0;
    let hi = k - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (compare(heap[mid], item) <= 0) lo = mid + 1;
      else hi = mid;
    }
    heap.splice(lo, 0, item);
    heap.pop();
  }
  if (heap.length < k) heap.sort(compare);
  return heap;
}

export function arrange<T extends ListedFile>(list: T[], needle: string, sort: string): T[] {
  const filtered = needle
    ? list.filter((file) => file.name.toLowerCase().includes(needle) || String(file.tagNames || "").toLowerCase().includes(needle))
    : list.slice();
  if (sort === "keep") return filtered;
  return filtered.sort(compareListed(sort));
}

export function applyHand<T extends { id: string }>(list: T[], order: string[] | undefined): T[] {
  if (!Array.isArray(order) || !order.length) return list;
  const byId = new Map(list.map((file) => [file.id, file]));
  const used = new Set<string>();
  const next: T[] = [];
  for (const id of order) {
    const file = byId.get(id);
    if (!file || used.has(id)) continue;
    used.add(id);
    next.push(file);
  }
  for (const file of list) if (!used.has(file.id)) next.push(file);
  return next;
}

export function mergeFiles<T extends { id: string; name?: string; thumbnailLink?: string; thumbAlt?: string }>(current: T[], incoming: T[]): T[] {
  if (!current.length) return incoming;
  const byId = new Map(incoming.map((file) => [file.id, file]));
  const seen = new Set<string>();
  const next = current.map((file) => {
    seen.add(file.id);
    const fresh = byId.get(file.id);
    if (!fresh) return file;
    return {
      ...file,
      ...fresh,
      thumbnailLink: fresh.thumbnailLink || file.thumbnailLink,
      thumbAlt: fresh.thumbAlt || file.thumbAlt,
    };
  });
  for (const file of incoming) {
    if (seen.has(file.id)) continue;
    seen.add(file.id);
    next.push(file);
  }
  return next;
}

export function rowCount(size: string) {
  if (size === "sm") return 10;
  if (size === "md") return 8;
  return 6;
}

export function enrichFiles<T extends { id: string; thumbnailLink?: string; thumbAlt?: string }>(
  prevFiles: T[],
  incoming: T[],
): T[] {
  const byId = new Map(incoming.map((file) => [file.id, file]));
  const seen = new Set<string>();
  const merged = prevFiles.map((file) => {
    seen.add(file.id);
    const next = byId.get(file.id);
    if (!next) return file;
    return {
      ...file,
      ...next,
      thumbnailLink: next.thumbnailLink || file.thumbnailLink,
      thumbAlt: next.thumbAlt || file.thumbAlt,
    };
  });
  for (const file of incoming) if (!seen.has(file.id)) merged.push(file);
  return merged;
}

export function publishList<T extends { id: string; thumbnailLink?: string; thumbAlt?: string }>(
  cache: Map<string, CachedPage<T>>,
  key: string,
  incoming: T[],
  done: boolean,
): T[] {
  const prev = cache.get(key);
  const files = !incoming.length && prev?.files.length
    ? prev.files
    : prev && !done && incoming.length < prev.files.length
      ? enrichFiles(prev.files, incoming)
      : incoming;
  if (!cache.has(key) && cache.size >= 48) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, {
    files,
    done: done || Boolean(prev?.done && files === prev.files),
  });
  return files;
}

export function snapKey(snap: {
  view: string;
  crumbs: { id: string }[];
  pinCrumbs: { id: string }[];
  localCrumbs?: { id: string }[];
}) {
  return `${snap.view}|${snap.crumbs.map((crumb) => crumb.id).join("/")}|${snap.pinCrumbs.map((crumb) => crumb.id).join("/")}|${(snap.localCrumbs || []).map((crumb) => crumb.id).join("/")}`;
}

export function presentFiles<T extends ListedFile>(
  list: T[],
  book: TagBook,
  view: string,
  pickedTags: string[] | null | undefined,
  query: string,
  sort: string,
  score: number | null = null,
): Array<T & { tagLabel: string; tagNames: string }> {
  const needle = query.trim().toLowerCase();
  const decorated = list.map((file) => decorate(file, book));
  if (view !== "tags" && !(pickedTags || []).length && score == null) return sort === "taste" ? rankLibrary(decorated, book) : arrange(decorated, needle, sort);
  const index = tagIndex(book);
  const wanted = (pickedTags || []).filter((id) => book.tags.some((tag) => tag.id === id));
  const matched = decorated.filter((file) => {
    const names = String(file.tagNames || "").toLowerCase();
    if (needle && !file.name.toLowerCase().includes(needle) && !names.includes(needle)) return false;
    const ids = idsOf(file, book, index);
    if (wanted.length && !wanted.every((id) => ids.includes(id))) return false;
    return score == null || rated(file) === score;
  });
  return sort === "taste" ? rankLibrary(matched, book) : arrange(matched, "", sort);
}

export function reusePrefix<T extends { id: string; name?: string; tagLabel?: string; thumbnailLink?: string }>(head: T[], full: T[]) {
  let same = 0;
  const limit = Math.min(head.length, full.length);
  while (
    same < limit
    && head[same].id === full[same].id
    && head[same].name === full[same].name
    && (head[same].tagLabel || "") === (full[same].tagLabel || "")
    && (head[same].thumbnailLink || "") === (full[same].thumbnailLink || "")
  ) same += 1;
  if (!same) return full;
  const next = full.slice();
  for (let index = 0; index < same; index += 1) next[index] = head[index];
  return next;
}

/** 開頁只整理第一屏。partial 為真時，其餘稍後再補。 */
export function presentScreen<T extends ListedFile>(
  list: T[],
  book: TagBook,
  view: string,
  pickedTags: string[] | null | undefined,
  query: string,
  sort: string,
  hand: string[] | undefined,
  fileKind: string,
  limit: number,
  score: number | null = null,
) {
  const needle = query.trim().toLowerCase();
  const index = tagIndex(book);
  const wanted = (pickedTags || []).filter((id) => book.tags.some((tag) => tag.id === id));
  const filtered: T[] = [];
  for (const file of list) {
    if (!keepKind(file, fileKind)) continue;
    if (!matches(file, book, wanted, needle, score, index)) continue;
    filtered.push(file);
  }
  const compare = compareListed(sort);
  if (sort === "taste") {
    const ranked = hand?.length ? applyHand(rankLibrary(filtered, book), hand) : rankLibrary(filtered, book);
    return { files: ranked.slice(0, limit).map((file) => decorate(file, book)), partial: ranked.length > limit };
  }
  if (filtered.length <= limit) {
    const ordered = hand?.length ? applyHand(filtered.slice().sort(compare), hand) : filtered.slice().sort(compare);
    return { files: ordered.map((file) => decorate(file, book)), partial: false };
  }
  const head: T[] = [];
  if (hand?.length) {
    const byId = new Map(filtered.map((file) => [file.id, file]));
    const used = new Set<string>();
    for (const id of hand) {
      const file = byId.get(id);
      if (!file || used.has(id)) continue;
      used.add(id);
      head.push(file);
      if (head.length >= limit) break;
    }
    if (head.length < limit) {
      const rest = filtered.filter((file) => !used.has(file.id));
      head.push(...topK(rest, compare, limit - head.length));
    }
  } else {
    head.push(...topK(filtered, compare, limit));
  }
  return { files: head.map((file) => decorate(file, book)), partial: true };
}

export function isStarredFile(
  file: { id: string; starred?: boolean },
  override: Record<string, boolean>,
  book: Record<string, boolean>,
  view: string,
) {
  if (file.id in override) return override[file.id];
  if (file.id in book) return book[file.id];
  return view === "star";
}
