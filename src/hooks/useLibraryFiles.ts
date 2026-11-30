import { useMemo } from "react";
import { applyHand, presentFiles } from "@/lib/library/present";
import type { HandOrder, ListedFile } from "@/lib/library/types";
import type { TagBook } from "@/lib/tags";

export { mergeFiles, orderOf, presentFiles, publishList } from "@/lib/library/present";

/**
 * 搜尋、排序、標籤與手動排序的呈現結果。
 * 清單的分頁載入、本地資料夾與快取仍留在 Library：那段流程同時改導覽、驗證碼與配額，拆出去只會變成另一個巨型 hook。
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
) {
  return useMemo(
    () => applyHand(presentFiles(files, tagBook, view, pickedTags, query, sort), handOrder[sortKey]),
    [files, handOrder, pickedTags, query, sort, sortKey, tagBook, view],
  );
}
