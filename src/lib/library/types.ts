import type { CloudFile } from "@/lib/pikpak/types";

/** 片庫列表裡的檔案。在雲端欄位之外，帶上本地、標籤與縮圖備援。 */
export type LibraryFile = CloudFile & {
  local?: boolean;
  localPath?: string;
  localFile?: File;
  path?: string;
  thumbAlt?: string;
  tagLabel?: string;
  tagNames?: string;
  tagIds?: string[];
  online?: boolean;
  source?: "missav" | "jable";
  key?: string;
  /** 標籤頁用檔名對回已存的雲端封面。 */
  thumbId?: string;
};

export type Crumb = { id: string; name: string };

export type SlidePace = "fast" | "mid" | "slow";

export type HandOrder = Record<string, string[]>;

export type StarBook = Record<string, boolean>;

export type CoverBook = Record<string, string>;

/** 拖曳卡片時的落點。overMode 沿用原本的 crumb / into / place。 */
export type CarryHit = {
  ids: string[];
  x: number;
  y: number;
  overId: string;
  overMode: string;
  overIndex: number;
  overName: string;
};

export type ListedFile = {
  id: string;
  name: string;
  kind: string;
  size: number;
  modifiedTime: string;
  tagNames?: string;
  tagIds?: string[];
  local?: boolean;
  localPath?: string;
  thumbnailLink?: string;
  category?: string;
  mimeType?: string;
  extension?: string;
  duration?: number;
  width?: number;
  height?: number;
  starred?: boolean;
  tagLabel?: string;
  key?: string;
  /** 標籤頁用檔名對到的雲端 id。只在卡片進畫面時才拿這張 blob。 */
  thumbId?: string;
};
