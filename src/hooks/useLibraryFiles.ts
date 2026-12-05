import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { onIdle } from "@/lib/library/idle";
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
) {
  const hand = handOrder[sortKey];
  const screen = useMemo(
    () => presentScreen(files, tagBook, view, pickedTags, query, sort, hand, fileKind, SCREEN),
    [fileKind, files, hand, pickedTags, query, sort, tagBook, view],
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
  const [full, setFull] = useState<{ screen: typeof screen; list: typeof stableHead } | null>(null);
  useEffect(() => {
    if (!screen.partial) return;
    let cancel = false;
    const stop = onIdle(() => {
      if (cancel) return;
      const publish = (list: typeof stableHead) => {
        startTransition(() => {
          if (!cancel) setFull({ screen, list: reusePrefix(headRef.current, list) });
        });
      };
      publish(
        applyHand(presentFiles(files, tagBook, view, pickedTags, query, sort), hand).filter((file) => keepKind(file, fileKind)),
      );
    }, 160);
    return () => {
      cancel = true;
      stop();
    };
  }, [fileKind, files, hand, pickedTags, query, screen, sort, tagBook, view]);
  if (!screen.partial) return stableHead;
  if (full && full.screen === screen) return full.list;
  return stableHead;
}
