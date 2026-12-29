import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import {
  applyHand,
  applyIndices,
  filterIndices,
  prepareSortPayload,
  presentScreen,
  reusePrefix,
} from "@/lib/library/present";
import { readRatings } from "@/lib/library/prefs";
import { runSortPayload, SORT_WORKER_THRESHOLD, sortPayloadInWorker } from "@/lib/library/sort-worker";
import type { HandOrder, ListedFile } from "@/lib/library/types";
import type { TagBook } from "@/lib/tags";

export { mergeFiles, orderOf, presentFiles, publishList } from "@/lib/library/present";

const SCREEN = 96;
const EMPTY_TAG_BOOK: TagBook = { types: [], tags: [], films: [] };

let nextRefId = 1;
const refIds = new WeakMap<object, number>();
function objectRefId(value: object | null | undefined): number {
  if (!value) return 0;
  let id = refIds.get(value);
  if (!id) {
    id = nextRefId;
    nextRefId += 1;
    refIds.set(value, id);
  }
  return id;
}

function reuseKnown<T extends ListedFile>(prev: T[], next: T[]) {
  if (prev === next || !prev.length || !next.length) return next;
  const byId = new Map<string, T>();
  for (let i = 0; i < prev.length; i += 1) byId.set(prev[i].id, prev[i]);
  let changed = false;
  const out = new Array<T>(next.length);
  for (let i = 0; i < next.length; i += 1) {
    const item = next[i];
    const hit = byId.get(item.id);
    if (
      hit
      && (
        hit === item
        || (
          hit.name === item.name
          && hit.size === item.size
          && hit.modifiedTime === item.modifiedTime
          && (hit.tagLabel || "") === (item.tagLabel || "")
          && (hit.thumbnailLink || "") === (item.thumbnailLink || "")
          && (hit.thumbId || "") === (item.thumbId || "")
        )
      )
    ) {
      out[i] = hit;
    } else {
      changed = true;
      out[i] = item;
    }
  }
  if (!changed && out.length === prev.length) {
    let sameOrder = true;
    for (let i = 0; i < out.length; i += 1) {
      if (out[i] !== prev[i]) {
        sameOrder = false;
        break;
      }
    }
    if (sameOrder) return prev;
  }
  return out;
}

/**
 * 第一屏先以同一比較器秒出；超過門檻（> 800 筆）時，完整排序交給背景 Web Worker 執行，
 * 僅回傳 Transferable Int32Array 索引，主執行緒 O(N) 重組既有物件引用，畫面與排序完全不跳動。
 */
export function usePresentedFiles<T extends ListedFile>(
  files: T[],
  tagBook: TagBook,
  view: string,
  pickedTags: string[],
  query: string,
  sort: string,
  handOrder: HandOrder,
  sortKey: string,
  fileKind = "all",
  score: number | null = null,
  revision = 0,
  scopeKey = "",
) {
  const hand = handOrder[sortKey];
  const usesTagBook = pickedTags.length > 0 || query.trim().length > 0 || sort === "taste";
  const effectiveTagBook = usesTagBook ? tagBook : EMPTY_TAG_BOOK;

  const screen = useMemo(
    () => presentScreen(files, effectiveTagBook, view, pickedTags, query, sort, hand, fileKind, SCREEN, score),
    [effectiveTagBook, fileKind, files, hand, pickedTags, query, revision, score, sort, view],
  );

  const headRef = useRef(screen.files);
  let stableHead = screen.files;
  if (headRef.current !== screen.files) {
    const reused = reusePrefix(headRef.current, screen.files);
    let unchanged = reused.length === headRef.current.length;
    for (let index = 0; unchanged && index < reused.length; index += 1) {
      if (reused[index] !== headRef.current[index]) unchanged = false;
    }
    stableHead = unchanged ? headRef.current : reused;
  }
  headRef.current = stableHead;

  const [full, setFull] = useState<{ id: string; list: T[] } | null>(null);
  const fullRef = useRef(full);
  fullRef.current = full;

  const tagId = usesTagBook ? objectRefId(effectiveTagBook) : 0;
  const handId = hand?.length ? objectRefId(hand) : 0;
  const identity = `${scopeKey}|${view}|${sort}|${query}|${fileKind}|${pickedTags.join(",")}|${score ?? ""}|${revision}|${tagId}|${handId}`;

  useEffect(() => {
    if (!screen.partial) return;
    let cancelled = false;

    const commitList = (ordered: T[]) => {
      if (cancelled) return;
      const prefixed = reusePrefix(headRef.current, ordered);
      const hasPrevFull = fullRef.current?.id === identity && fullRef.current.list.length > 0;
      const next = hasPrevFull ? reuseKnown(fullRef.current!.list, prefixed) : prefixed;
      startTransition(() => {
        if (cancelled) return;
        setFull((prev) => (prev?.id === identity && prev.list === next ? prev : { id: identity, list: next }));
      });
    };

    // sort === "keep" 且無任何篩選／手動順序時，直接沿用原陣列引用，零額外工作。
    if (
      sort === "keep"
      && !hand?.length
      && !pickedTags.length
      && !query.trim()
      && score == null
      && (!fileKind || fileKind === "all")
    ) {
      commitList(files);
      return () => {
        cancelled = true;
      };
    }

    const rateBook = sort === "score" || score != null || sort === "taste" ? readRatings() : undefined;
    const kept = screen.keptIndices ?? filterIndices(files, effectiveTagBook, pickedTags, query, fileKind, score, rateBook);

    if (kept.length <= SORT_WORKER_THRESHOLD) {
      const { payload, needsMainHand } = prepareSortPayload(files, kept, effectiveTagBook, sort, hand, rateBook);
      const sortedIndices = runSortPayload(payload);
      const ordered = applyIndices(files, sortedIndices);
      commitList(needsMainHand && hand?.length ? applyHand(ordered, hand) : ordered);
      return () => {
        cancelled = true;
      };
    }

    let needsMainHand = false;
    const cancelWorker = sortPayloadInWorker(
      () => {
        const prepared = prepareSortPayload(files, kept, effectiveTagBook, sort, hand, rateBook);
        needsMainHand = prepared.needsMainHand;
        return prepared.payload;
      },
      (sortedIndices) => {
        if (cancelled) return;
        const ordered = applyIndices(files, sortedIndices);
        commitList(needsMainHand && hand?.length ? applyHand(ordered, hand) : ordered);
      },
    );

    return () => {
      cancelled = true;
      cancelWorker();
    };
  }, [effectiveTagBook, fileKind, files, hand, identity, pickedTags, query, revision, score, screen.keptIndices, screen.partial, sort]);

  if (!screen.partial) return stableHead;
  if (full?.id === identity && full.list.length) return full.list;
  return stableHead;
}
