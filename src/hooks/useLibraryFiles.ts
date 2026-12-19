import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { applyHand, keepKind, presentFiles, presentScreen, reusePrefix } from "@/lib/library/present";
import type { HandOrder, ListedFile } from "@/lib/library/types";
import type { TagBook } from "@/lib/tags";

export { mergeFiles, orderOf, presentFiles, publishList } from "@/lib/library/present";

const SCREEN = 96;

/**
 * 第一屏先排序、過濾、裝飾。整包結果等空檔再補，而且沿用第一屏同一批物件，避免卡片重掛。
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
) {
  const hand = handOrder[sortKey];
  const screen = useMemo(
    () => presentScreen(files, tagBook, view, pickedTags, query, sort, hand, fileKind, SCREEN, score),
    [fileKind, files, hand, pickedTags, query, revision, score, sort, tagBook, view],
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
  const [full, setFull] = useState<{ id: string; list: typeof stableHead } | null>(null);
  const tagMark = useMemo(
    () => `${tagBook.tags.map((tag) => `${tag.id}:${tag.name}`).join(",")}|${tagBook.films.map((film) => `${film.key}:${film.tagIds.join(".")}`).join(",")}`,
    [tagBook],
  );
  const identity = `${view}|${sort}|${query}|${fileKind}|${pickedTags.join(",")}|${score ?? ""}|${revision}|${tagMark}`;
  useEffect(() => {
    if (!screen.partial) return;
    const list = applyHand(presentFiles(files, tagBook, view, pickedTags, query, sort, score), hand).filter((file) => keepKind(file, fileKind));
    const next = reusePrefix(headRef.current, list);
    startTransition(() => {
      setFull({ id: identity, list: next });
    });
  }, [fileKind, files, hand, identity, pickedTags, query, score, screen.partial, sort, tagBook, view]);
  if (!screen.partial) return stableHead;
  if (full?.id === identity && full.list.length) return full.list;
  return stableHead;
}
