import { memo, useEffect, useState, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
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
  scrollRef?: RefObject<HTMLElement | null>;
  paging?: boolean;
};

function columnsFor(size: string, wide: boolean) {
  if (!wide) {
    if (size === "lg") return 1;
    if (size === "sm") return 3;
    return 2;
  }
  return rowCount(size);
}

function rowHeight(size: string) {
  if (size === "sm") return 168;
  if (size === "md") return 196;
  return 228;
}

function scrollOffset(node: HTMLElement, scroll: HTMLElement) {
  let top = 0;
  let current: HTMLElement | null = node;
  while (current && current !== scroll) {
    top += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  return top;
}

/**
 * 只畫可視範圍內的列。卡片本身不改，捲動父層是片庫的 scroller。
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
  scrollRef,
  paging = false,
}: FileGridProps) {
  const [wide, setWide] = useState(true);
  const [margin, setMargin] = useState(0);
  const [listNode, setListNode] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  const cols = columnsFor(cardSize, wide);
  const rows = Math.ceil(files.length / cols);
  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollRef?.current ?? null,
    estimateSize: () => rowHeight(cardSize),
    overscan: 4,
    scrollMargin: margin,
    measureElement: (element) => element.getBoundingClientRect().height,
  });
  useEffect(() => {
    const scroll = scrollRef?.current;
    if (!listNode || !scroll) return;
    const apply = () => setMargin(scrollOffset(listNode, scroll));
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(scroll);
    return () => observer.disconnect();
  }, [listNode, scrollRef, files.length, cardSize, cols]);
  if (!files.length && !paging) return null;
  const items = virtualizer.getVirtualItems();
  return (
    <div ref={setListNode}>
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((row) => (
          <div
            key={row.key}
            data-index={row.index}
            ref={virtualizer.measureElement}
            className="shelf-grid absolute left-0 w-full"
            data-size={cardSize}
            style={{
              ["--cols" as string]: String(cols),
              transform: `translateY(${row.start - margin}px)`,
              paddingBottom: "0.75rem",
            }}
          >
            {files.slice(row.index * cols, row.index * cols + cols).map((file) => {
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
        ))}
      </div>
      {paging ? <p className="py-3 text-center text-sm text-mist">載入更多…</p> : null}
    </div>
  );
});
