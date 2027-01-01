import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { FileCard, type FileCardBridge } from "@/components/library/FileCard";
import { isStarredFile, rowCount } from "@/lib/library/present";
import type { LibraryFile } from "@/lib/library/types";
import { withAppPrefix } from "@/lib/prefix";
import { nativeThumb } from "@/lib/pikpak/native-thumb";
import { noteScroll } from "@/lib/scroll-lane";
import { useShelf } from "@/lib/shelf";
import { labelFor, type TagBook } from "@/lib/tags";
import { loadThumb, peekThumb, storedThumb } from "@/lib/thumb-cache";
import { useSmoothScroll } from "@/lib/use-smooth-scroll";

type FileGridProps = {
  files: LibraryFile[];
  cardSize: string;
  picked: ReadonlySet<string>;
  covers: Record<string, string>;
  tagBook?: TagBook;
  localThumbMap?: Record<string, string>;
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
const OVERSCAN = 2;
/** 連續寬度動畫（如側欄 280ms 展開／收合）期間節流虛擬列重算，避免每幀重排。 */
const RESIZE_THROTTLE_MS = 85;
/** 約 10000 px/s，而且要連續約 50ms，才算快速。慢滑的單幀追趕不再關掉插值。 */
const FAST_PX_MS = 10;
const FAST_SAMPLE_MS = 48;
const FAST_SETTLE_MS = 160;

function columnsFor(size: string, wide: boolean) {
  if (!wide) {
    if (size === "lg") return 1;
    if (size === "sm") return 3;
    return 2;
  }
  return rowCount(size);
}

/** 卡片是 16:9，列高跟著欄寬走（扣除 px-2 左右 16px 內距）。 */
function rowEstimate(width: number, cols: number) {
  const safe = width > 0 ? width : 1024;
  const inner = Math.max(64, safe - 16);
  const col = (inner - COL_GAP * Math.max(0, cols - 1)) / Math.max(1, cols);
  return Math.max(64, Math.round((col * 9) / 16));
}

function windowOf(scrollTop: number, height: number, stride: number, rows: number) {
  if (rows <= 0 || stride <= 0) return { start: 0, end: 0 };
  const start = Math.max(0, Math.floor(scrollTop / stride) - OVERSCAN);
  const end = Math.min(rows, Math.ceil((scrollTop + height) / stride) + OVERSCAN);
  return { start: Math.min(start, Math.max(0, rows - 1)), end: Math.max(start, end) };
}

function normLocalPath(value: string) {
  return value.replace(/[\\/]+/g, "/").toLowerCase();
}

function gridThumb(file: LibraryFile, localThumb = "") {
  const raw = localThumb || file.thumbnailLink || file.thumbAlt || "";
  const link = raw.startsWith("data:") || raw.startsWith("blob:") || raw.startsWith("/") || raw.startsWith("http://127.0.0.1:") ? raw : nativeThumb(raw);
  if (!link) return "";
  if (link.startsWith("data:") || link.startsWith("blob:") || link.startsWith("/") || link.startsWith("http://127.0.0.1:")) return link;
  return withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`);
}

function thumbCacheId(file: LibraryFile) {
  const thumbId = String(file.thumbId || "");
  if (thumbId) return thumbId;
  const key = String(file.key || "");
  if (key.startsWith("cloud:")) {
    const id = key.slice("cloud:".length);
    if (id) return id;
  }
  if (file.localPath) return file.localPath;
  return file.id;
}

/**
 * 只畫目前捲到的列。第 i 列永遠是列表的第 i 段，位置是 i * 列距。
 * 列高若和估計不同，同步把捲動位置按同一比例改，避免整段跳到別的影片。
 */
export const FileGrid = memo(function FileGrid({
  files,
  cardSize,
  picked,
  covers,
  tagBook,
  localThumbMap,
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
  const smoothScroll = useShelf((s) => s.smoothScroll);
  const cardGlow = useShelf((s) => s.cardGlow);
  const reduceMotion = useShelf((s) => s.reduceMotion);
  const showDuration = useShelf((s) => s.showCardDuration);
  const showSize = useShelf((s) => s.showCardSize);
  const showTag = useShelf((s) => s.showCardTag);
  const showStar = useShelf((s) => s.showCardStar);
  const [wide, setWide] = useState(true);
  const [laneWidth, setLaneWidth] = useState(0);
  const [frame, setFrame] = useState({ scrollTop: 0, height: 720 });
  const parentRef = useRef<HTMLDivElement | null>(null);
  const widthRef = useRef(0);
  const heightRef = useRef(720);
  const observerRef = useRef<ResizeObserver | null>(null);
  const resizeRef = useRef({ timer: 0, lastAt: 0, pending: 0 });
  const frameRef = useRef(frame);
  const placedRef = useRef(0);
  const frameTick = useRef(0);
  frameRef.current = frame;
  const endRef = useRef(onNearEnd);
  endRef.current = onNearEnd;
  const [deferThumbs, setDeferThumbs] = useState(false);
  useSmoothScroll(parentRef, 0.12, (files.length > 0 || paging) && smoothScroll !== false && !reduceMotion, deferThumbs);
  const speedRef = useRef({ top: 0, at: 0, timer: 0, fast: false });
  const scrollPauseRef = useRef({ active: false, timer: 0 });
  const glowRef = useRef<{ card: HTMLElement | null; raf: number; x: number; y: number; target: EventTarget | null }>({
    card: null,
    raf: 0,
    x: 0,
    y: 0,
    target: null,
  });
  const clearGlow = useCallback(() => {
    const state = glowRef.current;
    if (state.raf) {
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    }
    if (state.card) {
      state.card.classList.remove("is-glow");
      state.card = null;
    }
    state.target = null;
  }, []);
  const markScrolling = useCallback((node: HTMLElement) => {
    const state = scrollPauseRef.current;
    if (!state.active) {
      state.active = true;
      node.classList.add("is-scrolling");
      clearGlow();
    }
    if (state.timer) window.clearTimeout(state.timer);
    state.timer = window.setTimeout(() => {
      state.active = false;
      state.timer = 0;
      node.classList.remove("is-scrolling");
    }, 110);
  }, [clearGlow]);
  const reducedRef = useRef(false);
  const glowEnabledRef = useRef(cardGlow !== false && !reduceMotion);
  glowEnabledRef.current = cardGlow !== false && !reduceMotion;
  useEffect(() => {
    if (!glowEnabledRef.current) clearGlow();
  }, [cardGlow, reduceMotion, clearGlow]);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedRef.current = mq.matches;
    const onChange = (event: MediaQueryListEvent) => {
      reducedRef.current = event.matches;
      if (event.matches) clearGlow();
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [clearGlow]);
  const handlePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" || scrollPauseRef.current.active || reducedRef.current || !glowEnabledRef.current) return;
    const state = glowRef.current;
    state.x = event.clientX;
    state.y = event.clientY;
    state.target = event.target;
    if (state.raf) return;
    state.raf = requestAnimationFrame(() => {
      state.raf = 0;
      if (scrollPauseRef.current.active) {
        clearGlow();
        return;
      }
      const target = state.target instanceof Element ? state.target : null;
      const card = target ? target.closest<HTMLElement>("[data-file-card]") : null;
      if (!card) {
        clearGlow();
        return;
      }
      if (state.card && state.card !== card) {
        state.card.classList.remove("is-glow");
      }
      state.card = card;
      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${Math.round(state.x - rect.left)}px`);
      card.style.setProperty("--my", `${Math.round(state.y - rect.top)}px`);
      card.classList.add("is-glow");
    });
  }, [clearGlow]);
  const noteSpeed = useCallback((node: HTMLElement) => {
    const now = performance.now();
    const top = node.scrollTop;
    const speed = speedRef.current;
    const dt = now - speed.at;
    if (speed.at <= 0 || dt >= 240) {
      speed.top = top;
      speed.at = now;
      return;
    }
    if (dt < FAST_SAMPLE_MS) return;
    const rate = Math.abs(top - speed.top) / dt;
    speed.top = top;
    speed.at = now;
    if (rate >= FAST_PX_MS) {
      if (!speed.fast) {
        speed.fast = true;
        setDeferThumbs(true);
      }
      if (speed.timer) window.clearTimeout(speed.timer);
      speed.timer = window.setTimeout(() => {
        speed.fast = false;
        speed.timer = 0;
        setDeferThumbs(false);
      }, FAST_SETTLE_MS);
    }
  }, []);
  useEffect(() => () => {
    if (speedRef.current.timer) window.clearTimeout(speedRef.current.timer);
    if (scrollPauseRef.current.timer) window.clearTimeout(scrollPauseRef.current.timer);
    if (resizeRef.current.timer) window.clearTimeout(resizeRef.current.timer);
    if (frameTick.current) cancelAnimationFrame(frameTick.current);
    clearGlow();
  }, [clearGlow]);
  const cols = columnsFor(cardSize, wide);
  const estimate = rowEstimate(laneWidth, cols);
  const geomKey = `${cols}:${laneWidth}`;
  const [lock, setLock] = useState({ key: geomKey, height: 0 });
  const rowHeight = (lock.key === geomKey ? lock.height : 0) || estimate;
  const stride = rowHeight + COL_GAP;
  const rows = Math.ceil(files.length / Math.max(1, cols));
  const showAll = files.length > 0 && files.length <= 36;
  const geomRef = useRef({ key: geomKey, estimate, stride, rows });
  geomRef.current = { key: geomKey, estimate, stride, rows };
  const readFrame = useCallback(() => {
    if (frameTick.current) return;
    frameTick.current = requestAnimationFrame(() => {
      frameTick.current = 0;
      const node = parentRef.current;
      if (!node) return;
      const scrollTop = node.scrollTop;
      const height = heightRef.current || node.clientHeight || 720;
      const metrics = geomRef.current;
      const prev = frameRef.current;
      const strideNow = metrics.stride;
      const totalHeight = Math.max(strideNow, metrics.rows * strideNow - COL_GAP);
      if (totalHeight - scrollTop - height <= 900) endRef.current?.();
      const row = strideNow > 0 ? Math.floor(scrollTop / strideNow) : 0;
      const prevRow = strideNow > 0 ? Math.floor(prev.scrollTop / strideNow) : 0;
      const next = { scrollTop, height };
      frameRef.current = next;
      if (row === prevRow && Math.abs(prev.height - height) < 2) return;
      setFrame(next);
    });
  }, []);
  const setParent = useCallback((node: HTMLDivElement | null) => {
    parentRef.current = node;
    if (scrollRef) scrollRef.current = node;
    observerRef.current?.disconnect();
    observerRef.current = null;
    if (resizeRef.current.timer) {
      window.clearTimeout(resizeRef.current.timer);
      resizeRef.current.timer = 0;
    }
    if (!node) return;
    const commitWidth = (nextWidth: number) => {
      if (Math.abs(nextWidth - widthRef.current) < 2) return;
      widthRef.current = nextWidth;
      resizeRef.current.lastAt = performance.now();
      setLaneWidth(nextWidth);
    };
    const read = (entries?: ResizeObserverEntry[]) => {
      const box = entries?.[0]?.contentRect;
      const nextWidth = box ? Math.round(box.width) : node.clientWidth;
      const nextHeight = (box ? Math.round(box.height) : node.clientHeight) || 720;
      heightRef.current = nextHeight;
      if (Math.abs(nextWidth - widthRef.current) >= 2) {
        if (widthRef.current === 0) {
          commitWidth(nextWidth);
        } else {
          const state = resizeRef.current;
          state.pending = nextWidth;
          const elapsed = performance.now() - state.lastAt;
          if (elapsed >= RESIZE_THROTTLE_MS) {
            if (state.timer) {
              window.clearTimeout(state.timer);
              state.timer = 0;
            }
            commitWidth(nextWidth);
          }
          if (state.timer) window.clearTimeout(state.timer);
          state.timer = window.setTimeout(() => {
            state.timer = 0;
            const live = parentRef.current;
            const finalWidth = live ? live.clientWidth : state.pending;
            commitWidth(finalWidth);
            readFrame();
          }, RESIZE_THROTTLE_MS);
        }
      }
      readFrame();
    };
    const observer = new ResizeObserver(read);
    observerRef.current = observer;
    observer.observe(node);
    read();
  }, [readFrame, scrollRef]);
  const measureRow = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const height = Math.round(node.getBoundingClientRect().height);
    if (height < 48) return;
    const metrics = geomRef.current;
    setLock((prev) => {
      const sameKey = prev.key === metrics.key;
      const basis = sameKey && prev.height ? prev.height : metrics.estimate;
      if (sameKey && Math.abs(basis - height) < 2) return prev;
      if (Math.abs(metrics.estimate - height) < 2) return sameKey && prev.height === 0 ? prev : { key: metrics.key, height: 0 };
      return { key: metrics.key, height };
    });
  }, []);
  useLayoutEffect(() => {
    const node = parentRef.current;
    const prev = placedRef.current;
    placedRef.current = stride;
    if (!node || prev <= 0 || Math.abs(prev - stride) < 0.5) return;
    const top = node.scrollTop * (stride / prev);
    if (Math.abs(node.scrollTop - top) < 0.5) return;
    node.scrollTop = top;
    const next = { scrollTop: node.scrollTop, height: node.clientHeight || frameRef.current.height };
    frameRef.current = next;
    setFrame(next);
  }, [stride]);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  const totalHeight = Math.max(stride, rows * stride - COL_GAP);
  const clampedTop = Math.min(Math.max(0, frame.scrollTop), Math.max(0, totalHeight - frame.height));
  const windowed = windowOf(clampedTop, frame.height, stride, rows);
  const { start, end } = showAll ? { start: 0, end: rows } : windowed;
  const viewStart = showAll || stride <= 0 ? 0 : Math.floor(clampedTop / stride);
  const viewEnd = showAll || stride <= 0 ? rows : Math.ceil((clampedTop + frame.height) / stride);
  useEffect(() => {
    const node = parentRef.current;
    if (!node) return;
    if (Math.abs(node.scrollTop - frameRef.current.scrollTop) >= 2) readFrame();
  }, [totalHeight, readFrame]);
  useEffect(() => {
    const node = parentRef.current;
    if (!node || !files.length || paging) return;
    if (totalHeight - clampedTop - frame.height > 700) return;
    endRef.current?.();
  }, [files.length, paging, end, totalHeight, clampedTop, frame.height]);
  useEffect(() => {
    if (deferThumbs || !files.length || stride <= 0) return;
    const from = Math.max(0, start - 2);
    const to = Math.min(rows, end + 2);
    const pending: number[] = [];
    for (let row = from; row < start; row += 1) pending.push(row);
    for (let row = end; row < to; row += 1) pending.push(row);
    if (!pending.length) return;
    let cancel = false;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      if (cancel) return;
      for (const row of pending) {
        for (const file of files.slice(row * cols, row * cols + cols)) {
          const cacheId = thumbCacheId(file);
          if (peekThumb(file.thumbId || "") || peekThumb(cacheId) || peekThumb(file.id)) continue;
          const remote = gridThumb(file);
          void storedThumb([file.thumbId || "", cacheId, file.id], file.online ? "" : file.name || "", file.thumbnailLink || "").then((hit) => {
            if (cancel || ctrl.signal.aborted) return;
            if (hit.url || !remote || !remote.includes("/api/thumb?")) return;
            if (peekThumb(cacheId, remote)) return;
            void loadThumb(cacheId, remote, ctrl.signal, false, true);
          });
        }
      }
    }, 120);
    return () => {
      cancel = true;
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [cols, deferThumbs, end, files, rows, start, stride]);
  if (!files.length && !paging) return null;
  const indexes: number[] = [];
  for (let index = start; index < end; index += 1) indexes.push(index);
  return (
    <div className="lane-mask relative h-0 min-h-0 w-full flex-1">
      <div
        ref={setParent}
        className="lane absolute inset-0 overflow-y-auto overscroll-contain"
        onPointerMove={handlePointerMove}
        onPointerLeave={clearGlow}
        onScroll={(event) => {
          const node = event.currentTarget;
          node.parentElement?.classList.toggle("is-scrolled", node.scrollTop > 2);
          markScrolling(node);
          noteScroll(node);
          noteSpeed(node);
          readFrame();
        }}
      >
        <div className="relative w-full" style={{ height: totalHeight + 16 }}>
          {indexes.map((index) => (
            <div
              key={`row-${index}`}
              data-index={index}
              ref={index === start ? measureRow : undefined}
              className="shelf-grid absolute inset-x-0 top-0 px-2"
              data-size={cardSize}
              style={{
                ["--cols" as string]: String(cols),
                transform: `translate3d(0, ${index * stride + 8}px, 0)`,
                contain: "layout style",
              }}
            >
              {files.slice(index * cols, index * cols + cols).map((file) => {
                const saved = covers[file.id];
                const cover = saved && saved !== file.thumbnailLink ? saved : "";
                const localThumb = file.local && file.localPath && localThumbMap
                  ? (localThumbMap[normLocalPath(file.localPath)] || "")
                  : "";
                const rawThumb = localThumb || file.thumbnailLink || "";
                const thumb = gridThumb(file, localThumb);
                const tagLabel = file.kind === "drive#folder"
                  ? ""
                  : (tagBook ? labelFor(tagBook, file) : (file.tagLabel || ""));
                return (
                  <FileCard
                    key={file.id}
                    file={file}
                    selected={picked.has(file.id)}
                    thumb={thumb}
                    rawThumb={rawThumb}
                    cover={cover}
                    tagLabel={tagLabel}
                    naming={naming === file.id}
                    draft={draft}
                    view={view}
                    pinAt={pinAt}
                    fade={desktop}
                    deferThumbs={deferThumbs}
                    eager={index >= viewStart && index < viewEnd}
                    showDuration={showDuration !== false}
                    showSize={showSize !== false}
                    showTag={showTag !== false}
                    showStar={showStar !== false}
                    starred={isStarredFile(file, starredOverride, starBook, view)}
                    bridge={bridge}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
