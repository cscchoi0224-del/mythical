import { isImage, isVideo } from "@/lib/files";
import { filmByKeyOrId, filmKey, hasTagId, namesFor, tagIdsFor, type TagBook } from "@/lib/tags";
import { readRatings, readStars } from "@/lib/library/prefs";
import { runSortPayload, type SortJobPayload } from "@/lib/library/sort-worker";
import type { ListedFile } from "@/lib/library/types";

export type CachedPage<T> = { files: T[]; done: boolean };

export function orderOf(sort: string) {
  if (sort === "name") return "name asc";
  if (sort === "size") return "size desc";
  return "modified_time desc";
}

const nameCollator = new Intl.Collator("zh-Hant", { numeric: true, sensitivity: "base" });

function ratedWith(file: ListedFile, ratings: Record<string, number>) {
  const key = String(file.key || filmKey(file) || "");
  return ratings[key] || 0;
}

function compareListed(sort: string, ratings?: Record<string, number>) {
  if (sort === "keep") return () => 0;
  const rateBook = sort === "score" ? (ratings || readRatings()) : null;
  return (a: ListedFile, b: ListedFile) => {
    const folder = (a.kind === "drive#folder" ? 0 : 1) - (b.kind === "drive#folder" ? 0 : 1);
    if (folder) return folder;
    if (sort === "name") return nameCollator.compare(a.name, b.name);
    if (sort === "size") return (Number(b.size) || 0) - (Number(a.size) || 0);
    if (sort === "score" && rateBook) {
      const rate = ratedWith(b, rateBook) - ratedWith(a, rateBook);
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

function idsOf(file: ListedFile, book: TagBook): readonly string[] {
  if (file.tagIds && file.tagIds.length) return file.tagIds;
  return tagIdsFor(book, file);
}

function matches(
  file: ListedFile,
  book: TagBook,
  wanted: readonly string[],
  needle: string,
  score: number | null,
  ratings: Record<string, number> | null,
) {
  if (wanted.length) {
    const ids = idsOf(file, book);
    for (let i = 0; i < wanted.length; i += 1) {
      if (!ids.includes(wanted[i])) return false;
    }
  }
  if (score != null && ratedWith(file, ratings || readRatings()) !== score) return false;
  if (!needle) return true;
  if (file.name.toLowerCase().includes(needle)) return true;
  const names = (file.tagNames || namesFor(book, file)).toLowerCase();
  return names.includes(needle);
}

/** 只要前 k 筆的順序，不必把整包排完。保持與穩定排序一致的平手順序。 */
function topKPositions(positions: number[], compare: (a: number, b: number) => number, k: number): number[] {
  if (k <= 0) return [];
  if (positions.length <= k) return positions.slice().sort(compare);
  const heap: number[] = [];
  for (let i = 0; i < positions.length; i += 1) {
    const pos = positions[i];
    if (heap.length < k) {
      heap.push(pos);
      if (heap.length === k) heap.sort(compare);
      continue;
    }
    if (compare(pos, heap[k - 1]) >= 0) continue;
    let lo = 0;
    let hi = k - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (compare(heap[mid], pos) <= 0) lo = mid + 1;
      else hi = mid;
    }
    heap.splice(lo, 0, pos);
    heap.pop();
  }
  if (heap.length < k) heap.sort(compare);
  return heap;
}

export function arrange<T extends ListedFile>(list: T[], needle: string, sort: string, book?: TagBook): T[] {
  const filtered = needle
    ? list.filter((file) => {
        if (file.name.toLowerCase().includes(needle)) return true;
        const names = String(file.tagNames || (book ? namesFor(book, file) : "")).toLowerCase();
        return names.includes(needle);
      })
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

/** 過濾清單並回傳通過條件的原始索引（嚴格遞增）。 */
export function filterIndices<T extends ListedFile>(
  list: readonly T[],
  book: TagBook,
  pickedTags: readonly string[] | null | undefined,
  query: string,
  fileKind = "all",
  score: number | null = null,
  ratings?: Record<string, number> | null,
): Int32Array {
  const len = list.length;
  const needle = query.trim().toLowerCase();
  const wanted = (pickedTags || []).filter((id) => hasTagId(book, id));
  const checkKind = Boolean(fileKind && fileKind !== "all");
  if (!checkKind && !wanted.length && !needle && score == null) {
    const all = new Int32Array(len);
    for (let i = 0; i < len; i += 1) all[i] = i;
    return all;
  }
  const rateBook = score != null ? (ratings || readRatings()) : null;
  const kept: number[] = [];
  for (let i = 0; i < len; i += 1) {
    const file = list[i];
    if (checkKind && !keepKind(file, fileKind)) continue;
    if (!matches(file, book, wanted, needle, score, rateBook)) continue;
    kept.push(i);
  }
  return Int32Array.from(kept);
}

function computeTasteScores<T extends ListedFile>(
  list: readonly T[],
  indices: Int32Array,
  book: TagBook,
  stars?: Record<string, boolean>,
  rates?: Record<string, number>,
): Float64Array {
  const len = indices.length;
  const starBook: Record<string, boolean> = { ...(stars || readStars()) };
  for (let p = 0; p < len; p += 1) {
    const file = list[indices[p]];
    const id = String(file?.id || "");
    if (file?.starred && id && starBook[id] !== false) starBook[id] = true;
  }
  const rateBook = rates || readRatings();
  const scores = new Float64Array(len);
  for (let p = 0; p < len; p += 1) {
    const file = list[indices[p]];
    const film = filmByKeyOrId(book, file);
    const key = film?.key || filmKey(file);
    const id = String(file.id || "");
    const rate = Number(rateBook[key] || rateBook[film?.id || ""] || rateBook[id] || 0) || 0;
    const starred = id && starBook[id] === false ? false : Boolean(
      file.starred
      || (film && (starBook[film.id] || starBook[film.key]))
      || starBook[key]
      || starBook[id],
    );
    let score = 0;
    if (starred) score += 50;
    if (rate >= 1) score += (rate - 3) * 12;
    scores[p] = score;
  }
  return scores;
}

/**
 * 預先抽取本次排序所需的最小鍵集，供主執行緒同步排序或背景 Web Worker 使用。
 * 傳出的 TypedArray 均為獨立 buffer，可直接 Transfer 進 Worker 而不會污染呼叫端快取。
 */
export function prepareSortPayload<T extends ListedFile>(
  list: readonly T[],
  keptIndices: Int32Array,
  book: TagBook,
  sort: string,
  hand?: readonly string[],
  ratings?: Record<string, number>,
  stars?: Record<string, boolean>,
): { payload: SortJobPayload; needsMainHand: boolean } {
  const len = keptIndices.length;
  const indices = keptIndices.slice();
  const payload: SortJobPayload = { sort, indices };
  let needsMainHand = false;

  if (Array.isArray(hand) && hand.length && len > 0) {
    const handPos = new Map<string, number>();
    for (let i = 0; i < hand.length; i += 1) {
      const id = hand[i];
      if (!handPos.has(id)) handPos.set(id, i);
    }
    const ranks = new Int32Array(len);
    const seenPinned = new Set<string>();
    let matchedAny = false;
    for (let p = 0; p < len; p += 1) {
      const id = list[indices[p]].id;
      const rank = handPos.get(id);
      if (rank !== undefined) {
        if (seenPinned.has(id)) {
          needsMainHand = true;
          break;
        }
        seenPinned.add(id);
        ranks[p] = rank;
        matchedAny = true;
      } else {
        ranks[p] = -1;
      }
    }
    if (!needsMainHand && matchedAny) payload.handRanks = ranks;
  }

  if (sort === "keep") return { payload, needsMainHand };

  if (sort === "taste") {
    payload.tasteScores = computeTasteScores(list, indices, book, stars, ratings);
    return { payload, needsMainHand };
  }

  const folders = new Uint8Array(len);
  for (let p = 0; p < len; p += 1) {
    folders[p] = list[indices[p]].kind === "drive#folder" ? 1 : 0;
  }
  payload.folders = folders;

  if (sort === "name") {
    const names = new Array<string>(len);
    for (let p = 0; p < len; p += 1) names[p] = String(list[indices[p]].name || "");
    payload.names = names;
  } else if (sort === "size") {
    const sizes = new Float64Array(len);
    for (let p = 0; p < len; p += 1) sizes[p] = Number(list[indices[p]].size) || 0;
    payload.sizes = sizes;
  } else if (sort === "score") {
    const rateBook = ratings || readRatings();
    const ratingsArr = new Uint8Array(len);
    const times = new Array<string>(len);
    for (let p = 0; p < len; p += 1) {
      const file = list[indices[p]];
      ratingsArr[p] = ratedWith(file, rateBook);
      times[p] = String(file.modifiedTime || "");
    }
    payload.ratings = ratingsArr;
    payload.times = times;
  } else {
    const times = new Array<string>(len);
    for (let p = 0; p < len; p += 1) times[p] = String(list[indices[p]].modifiedTime || "");
    payload.times = times;
  }

  return { payload, needsMainHand };
}

/** 依 Worker／同步排序回傳的索引陣列 O(N) 重組既有物件引用，零拷貝。 */
export function applyIndices<T>(list: readonly T[], indices: Int32Array): T[] {
  const len = indices.length;
  const out = new Array<T>(len);
  for (let i = 0; i < len; i += 1) out[i] = list[indices[i]];
  return out;
}

/**
 * 完整過濾與排序（不預複製 decorate；標籤由 FileGrid 渲染可見列時 O(1) 懶讀取）。
 */
export function presentFiles<T extends ListedFile>(
  list: T[],
  book: TagBook,
  _view: string,
  pickedTags: string[] | null | undefined,
  query: string,
  sort: string,
  score: number | null = null,
  fileKind = "all",
  hand?: string[],
): T[] {
  const rateBook = sort === "score" || score != null || sort === "taste" ? readRatings() : undefined;
  const kept = filterIndices(list, book, pickedTags, query, fileKind, score, rateBook);
  if (!kept.length) return [];
  const { payload, needsMainHand } = prepareSortPayload(list, kept, book, sort, hand, rateBook);
  const sortedIndices = runSortPayload(payload);
  const ordered = applyIndices(list, sortedIndices);
  return needsMainHand && hand?.length ? applyHand(ordered, hand) : ordered;
}

export function reusePrefix<T extends { id: string; name?: string; tagLabel?: string; thumbnailLink?: string }>(head: T[], full: T[]) {
  let same = 0;
  const limit = Math.min(head.length, full.length);
  while (
    same < limit
    && (
      head[same] === full[same]
      || (
        head[same].id === full[same].id
        && head[same].name === full[same].name
        && (head[same].tagLabel || "") === (full[same].tagLabel || "")
        && (head[same].thumbnailLink || "") === (full[same].thumbnailLink || "")
      )
    )
  ) same += 1;
  if (!same) return full;
  let allSameRef = true;
  for (let index = 0; index < same; index += 1) {
    if (full[index] !== head[index]) {
      allSameRef = false;
      break;
    }
  }
  if (allSameRef) return full;
  const next = full.slice();
  for (let index = 0; index < same; index += 1) next[index] = head[index];
  return next;
}

export type ScreenResult<T> = {
  files: T[];
  partial: boolean;
  /** 若完整掃過清單，附帶通過過濾的索引供背景排序直接重用，免重跑一次過濾。 */
  keptIndices: Int32Array | null;
};

/** 開頁只整理第一屏（不預複製 decorate）。partial 為真時，其餘由背景補齊。 */
export function presentScreen<T extends ListedFile>(
  list: T[],
  book: TagBook,
  _view: string,
  pickedTags: string[] | null | undefined,
  query: string,
  sort: string,
  hand: string[] | undefined,
  fileKind: string,
  limit: number,
  score: number | null = null,
): ScreenResult<T> {
  const needle = query.trim().toLowerCase();
  const wanted = (pickedTags || []).filter((id) => hasTagId(book, id));
  const hasHand = Array.isArray(hand) && hand.length > 0;
  const rateBook = sort === "score" || score != null || sort === "taste" ? readRatings() : null;

  // keep 排序且沒有手動置頂時，找滿第一屏 + 1 筆即可立即早退。
  if (sort === "keep" && !hasHand) {
    const checkKind = Boolean(fileKind && fileKind !== "all");
    const head: T[] = [];
    let partial = false;
    for (let i = 0; i < list.length; i += 1) {
      const file = list[i];
      if (checkKind && !keepKind(file, fileKind)) continue;
      if (!matches(file, book, wanted, needle, score, rateBook)) continue;
      if (head.length < limit) {
        head.push(file);
      } else {
        partial = true;
        break;
      }
    }
    return { files: head, partial, keptIndices: null };
  }

  const kept = filterIndices(list, book, wanted, needle, fileKind, score, rateBook);
  const len = kept.length;
  if (len === 0) return { files: [], partial: false, keptIndices: kept };

  if (len <= limit) {
    const { payload, needsMainHand } = prepareSortPayload(list, kept, book, sort, hand, rateBook || undefined);
    const ordered = applyIndices(list, runSortPayload(payload));
    return {
      files: needsMainHand && hand?.length ? applyHand(ordered, hand) : ordered,
      partial: false,
      keptIndices: kept,
    };
  }

  // 超過第一屏時，只挑出前 limit 筆（與完整排序使用完全相同的比較與預計算鍵）。
  const head: T[] = [];
  const usedPos = new Uint8Array(len);
  let duplicateHand = false;

  if (hasHand) {
    const byIdPos = new Map<string, number>();
    for (let p = 0; p < len; p += 1) {
      const id = list[kept[p]].id;
      if (byIdPos.has(id)) duplicateHand = true;
      byIdPos.set(id, p);
    }
    if (!duplicateHand) {
      const seenId = new Set<string>();
      for (let i = 0; i < hand.length; i += 1) {
        const id = hand[i];
        if (seenId.has(id)) continue;
        const pos = byIdPos.get(id);
        if (pos === undefined) continue;
        seenId.add(id);
        usedPos[pos] = 1;
        head.push(list[kept[pos]]);
        if (head.length >= limit) break;
      }
    } else {
      // 極端重複 id 情境退回與 applyHand 完全一致的行為。
      const { payload } = prepareSortPayload(list, kept, book, sort, undefined, rateBook || undefined);
      const full = applyHand(applyIndices(list, runSortPayload(payload)), hand);
      return { files: full.slice(0, limit), partial: full.length > limit, keptIndices: kept };
    }
  }

  const remaining = limit - head.length;
  if (remaining > 0) {
    const candidates: number[] = [];
    for (let p = 0; p < len; p += 1) {
      if (!usedPos[p]) candidates.push(p);
    }

    if (sort === "keep") {
      const end = Math.min(remaining, candidates.length);
      for (let i = 0; i < end; i += 1) head.push(list[kept[candidates[i]]]);
    } else if (sort === "taste") {
      const scores = computeTasteScores(list, kept, book, undefined, rateBook || undefined);
      const top = topKPositions(
        candidates,
        (a, b) => {
          const diff = scores[b] - scores[a];
          if (diff > 1e-9 || diff < -1e-9) return diff;
          return a - b;
        },
        remaining,
      );
      for (let i = 0; i < top.length; i += 1) head.push(list[kept[top[i]]]);
    } else if (sort === "score") {
      const ratingsArr = new Uint8Array(len);
      const rateNow = rateBook || readRatings();
      for (let p = 0; p < len; p += 1) ratingsArr[p] = ratedWith(list[kept[p]], rateNow);
      const top = topKPositions(
        candidates,
        (a, b) => {
          const fa = list[kept[a]];
          const fb = list[kept[b]];
          const folder = (fa.kind === "drive#folder" ? 0 : 1) - (fb.kind === "drive#folder" ? 0 : 1);
          if (folder) return folder;
          const rate = ratingsArr[b] - ratingsArr[a];
          if (rate) return rate;
          const bt = fb.modifiedTime || "";
          const at = fa.modifiedTime || "";
          return bt < at ? -1 : bt > at ? 1 : (a - b);
        },
        remaining,
      );
      for (let i = 0; i < top.length; i += 1) head.push(list[kept[top[i]]]);
    } else if (sort === "size") {
      const top = topKPositions(
        candidates,
        (a, b) => {
          const fa = list[kept[a]];
          const fb = list[kept[b]];
          const folder = (fa.kind === "drive#folder" ? 0 : 1) - (fb.kind === "drive#folder" ? 0 : 1);
          if (folder) return folder;
          return ((Number(fb.size) || 0) - (Number(fa.size) || 0)) || (a - b);
        },
        remaining,
      );
      for (let i = 0; i < top.length; i += 1) head.push(list[kept[top[i]]]);
    } else if (sort === "name") {
      const top = topKPositions(
        candidates,
        (a, b) => {
          const fa = list[kept[a]];
          const fb = list[kept[b]];
          const folder = (fa.kind === "drive#folder" ? 0 : 1) - (fb.kind === "drive#folder" ? 0 : 1);
          if (folder) return folder;
          return nameCollator.compare(fa.name, fb.name) || (a - b);
        },
        remaining,
      );
      for (let i = 0; i < top.length; i += 1) head.push(list[kept[top[i]]]);
    } else {
      const top = topKPositions(
        candidates,
        (a, b) => {
          const fa = list[kept[a]];
          const fb = list[kept[b]];
          const folder = (fa.kind === "drive#folder" ? 0 : 1) - (fb.kind === "drive#folder" ? 0 : 1);
          if (folder) return folder;
          const bt = fb.modifiedTime || "";
          const at = fa.modifiedTime || "";
          return bt < at ? -1 : bt > at ? 1 : (a - b);
        },
        remaining,
      );
      for (let i = 0; i < top.length; i += 1) head.push(list[kept[top[i]]]);
    }
  }

  return { files: head, partial: true, keptIndices: kept };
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
