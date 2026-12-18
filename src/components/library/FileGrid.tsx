import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { FileCard, type FileCardBridge } from "@/components/library/FileCard";
import { isStarredFile, rowCount } from "@/lib/library/present";
import type { CarryHit, LibraryFile } from "@/lib/library/types";
import { withAppPrefix } from "@/lib/prefix";
import { nativeThumb } from "@/lib/pikpak/native-thumb";
import { noteScroll } from "@/lib/scroll-lane";
import { useSmoothScroll } from "@/lib/use-smooth-scroll";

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
  onNearEnd?: () => void;
};

const COL_GAP = 12;

function columnsFor(size: string, wide: boolean) {
  if (!wide) {
    if (size === "lg") return 1;
    if (size === "sm") return 3;
    return 2;
  }
  return rowCount(size);
}

/** 卡片是 16:9，列高跟著欄寬走，量完再修正。 */
function rowEstimate(width: number, cols: number) {
  const safe = width > 0 ? width : 1024;
  const col = (safe - COL_GAP * Math.max(0, cols - 1)) / Math.max(1, cols);
  return Math.max(64, Math.round((col * 9) / 16));
}

/**
 * 列表自己捲動，只畫看得見的列。捲近底部時通知外面繼續載入。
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
  onNearEnd,
}: FileGridProps) {
  const [wide, setWide] = useState(true);
  const [laneWidth, setLaneWidth] = useState(0);
  const parentRef = useRef<HTMLDivElement | null>(null);
  const widthRef = useRef(0);
  const observerRef = useRef<ResizeObserver | null>(null);
  useSmoothScroll(parentRef, 0.12, files.length > 0 || paging);
  const endRef = useRef(onNearEnd);
  endRef.current = onNearEnd;
  const setParent = useCallback((node: HTMLDivElement | null) => {
    parentRef.current = node;
    if (scrollRef) scrollRef.current = node;
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (!node) return;
    const read = () => {
      const next = node.clientWidth;
      if (Math.abs(next - widthRef.current) < 2) return;
      widthRef.current = next;
      setLaneWidth(next);
    };
    const observer = new ResizeObserver(read);
    observerRef.current = observer;
    observer.observe(node);
    read();
  }, [scrollRef]);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  const cols = columnsFor(cardSize, wide);
  const rows = Math.ceil(files.length / cols);
  const estimate = rowEstimate(laneWidth, cols);
  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimate,
    overscan: 2,
    gap: COL_GAP,
    initialRect: { width: 1024, height: 720 },
    getItemKey: (index) => files[index * cols]?.id ?? index,
  });
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, estimate, cols]);
  useEffect(() => {
    const node = parentRef.current;
    if (!node || !files.length || paging) return;
    const gap = node.scrollHeight - node.scrollTop - node.clientHeight;
    if (gap > 700) return;
    endRef.current?.();
  }, [files.length, paging, estimate]);
  if (!files.length && !paging) return null;
  const items = virtualizer.getVirtualItems();
  return (
    <div className="relative h-0 min-h-0 w-full flex-1">
      <div
        ref={setParent}
        className="lane absolute inset-0 overflow-y-auto overscroll-contain"
        onScroll={(event) => {
          const node = event.currentTarget;
          noteScroll(node);
          if (node.scrollHeight - node.scrollTop - node.clientHeight > 900) return;
          endRef.current?.();
        }}
      >
        <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {items.map((row) => (
          <div
            key={row.key}
            data-index={row.index}
            ref={virtualizer.measureElement}
            className="shelf-grid absolute top-0 left-0 w-full"
            data-size={cardSize}
            style={{
              ["--cols" as string]: String(cols),
              transform: `translateY(${row.start}px)`,
            }}
          >
            {files.slice(row.index * cols, row.index * cols + cols).map((file) => {
              const saved = covers[file.id];
              const cover = saved && saved !== file.thumbnailLink ? saved : "";
              const raw = file.thumbnailLink || file.thumbAlt || "";
              const link = raw.startsWith("data:") || raw.startsWith("blob:") || raw.startsWith("/") ? raw : nativeThumb(raw);
              const direct = link.startsWith("data:") || link.startsWith("blob:") || link.startsWith("/") || file.local;
              const thumb = link ? direct ? link : withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`) : "";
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
    </div>
  );
});
