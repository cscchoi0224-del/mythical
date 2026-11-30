import { memo, type RefObject } from "react";
import { FileCard, type FileCardBridge } from "@/components/library/FileCard";
import { isStarredFile, rowCount } from "@/lib/library/present";
import type { CarryHit, LibraryFile } from "@/lib/library/types";
import { withAppPrefix } from "@/lib/prefix";

type FileGridProps = {
  files: LibraryFile[];
  cardSize: string;
  picked: ReadonlySet<string>;
  carry: CarryHit | null;
  covers: Record<string, string>;
  naming: string | null;
  draft: string;
  view: string;
  pinAt: string;
  desktop: boolean;
  starredOverride: Record<string, boolean>;
  starBook: Record<string, boolean>;
  bridge: RefObject<FileCardBridge | null>;
};

/**
 * 網格只負責把列好的檔案畫出來。
 * 虛擬化接點：檔案很多時，把下面的 map 換成只渲染捲動區內的列即可，卡片本身不用改。
 */
export const FileGrid = memo(function FileGrid({
  files,
  cardSize,
  picked,
  carry,
  covers,
  naming,
  draft,
  view,
  pinAt,
  desktop,
  starredOverride,
  starBook,
  bridge,
}: FileGridProps) {
  return (
    <div
      className="shelf-grid"
      data-size={cardSize}
      style={{ ["--cols" as string]: String(rowCount(cardSize)) }}
    >
      {files.map((file) => {
        const saved = covers[file.id];
        const cover = saved && saved !== file.thumbnailLink ? saved : "";
        const thumb = file.thumbnailLink
          ? file.local
            ? file.thumbnailLink
            : withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`)
          : "";
        return (
          <FileCard
            key={file.id}
            file={file}
            selected={picked.has(file.id)}
            held={Boolean(carry?.ids.includes(file.id))}
            intoHere={carry?.overMode === "into" && carry.overId === file.id}
            placeHere={carry?.overMode === "place" && carry.overId === file.id}
            thumb={thumb}
            cover={cover}
            naming={naming === file.id}
            draft={draft}
            view={view}
            pinAt={pinAt}
            fade={desktop}
            starred={isStarredFile(file, starredOverride, starBook, view)}
            bridge={bridge}
          />
        );
      })}
    </div>
  );
});
