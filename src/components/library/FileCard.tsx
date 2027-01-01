import { memo, useRef, type MouseEvent, type PointerEvent, type RefObject, type TransitionEvent } from "react";
import { Check, Folder, Menu, Pencil, Star, X } from "lucide-react";
import { FilmThumb, FolderCover } from "@/components/library/thumbs";
import { formatBytes, formatDuration } from "@/lib/files";
import type { LibraryFile } from "@/lib/library/types";

function tagCacheId(file: LibraryFile) {
  const thumbId = String(file.thumbId || "");
  if (thumbId) return thumbId;
  const key = String(file.key || "");
  if (key.startsWith("cloud:")) {
    const id = key.slice("cloud:".length);
    if (id && !/[\\/]/.test(id)) return id;
  }
  return "";
}

/** 卡片不直接關狀態。事件發生時才讀最新的 bridge，所以 note／上傳進度不會讓每張卡重繪。 */
export type FileCardBridge = {
  onCardPointerDown: (event: PointerEvent<HTMLButtonElement>, file: LibraryFile) => void;
  onCardClick: (event: MouseEvent<HTMLButtonElement>, file: LibraryFile) => void;
  onCardDoubleClick: (event: MouseEvent<HTMLButtonElement>, file: LibraryFile) => void;
  onCardContextMenu: (event: MouseEvent<HTMLElement>, file: LibraryFile) => void;
  onPrefetch: (file: LibraryFile) => void;
  onPrefetchCancel?: (file: LibraryFile) => void;
  onNamePointerDown: (event: PointerEvent<HTMLDivElement>, file: LibraryFile) => void;
  onNameContextMenu: (event: MouseEvent<HTMLDivElement>) => void;
  onNameClick: (event: MouseEvent<HTMLDivElement>, file: LibraryFile) => void;
  onDraft: (value: string) => void;
  onCommit: (file: LibraryFile) => void;
  onCancelName: () => void;
  onCoverFail: (file: LibraryFile) => void;
  onLocalThumb?: (file: LibraryFile) => void;
  onToggleStar: (file: LibraryFile) => void;
  onOpenMenuButton: (file: LibraryFile, x: number, y: number) => void;
  onToggle: (id: string) => void;
  onRename: (file: LibraryFile) => void;
  onUnpin: (id: string) => void;
};

export type FileCardProps = {
  file: LibraryFile;
  selected: boolean;
  thumb: string;
  rawThumb?: string;
  cover: string;
  tagLabel?: string;
  naming: boolean;
  draft: string;
  view: string;
  pinAt: string;
  fade: boolean;
  starred: boolean;
  deferThumbs?: boolean;
  eager?: boolean;
  showDuration?: boolean;
  showSize?: boolean;
  showTag?: boolean;
  showStar?: boolean;
  bridge: RefObject<FileCardBridge | null>;
};

function sameCard(prev: FileCardProps, next: FileCardProps) {
  if (prev.naming || next.naming) {
    if (prev.draft !== next.draft || prev.naming !== next.naming) return false;
  }
  return (
    prev.file === next.file &&
    prev.selected === next.selected &&
    prev.thumb === next.thumb &&
    (prev.rawThumb || "") === (next.rawThumb || "") &&
    prev.cover === next.cover &&
    (prev.tagLabel || "") === (next.tagLabel || "") &&
    prev.naming === next.naming &&
    prev.view === next.view &&
    prev.pinAt === next.pinAt &&
    prev.fade === next.fade &&
    prev.starred === next.starred &&
    prev.deferThumbs === next.deferThumbs &&
    prev.eager === next.eager &&
    (prev.showDuration !== false) === (next.showDuration !== false) &&
    (prev.showSize !== false) === (next.showSize !== false) &&
    (prev.showTag !== false) === (next.showTag !== false) &&
    (prev.showStar !== false) === (next.showStar !== false) &&
    prev.bridge === next.bridge
  );
}

let reducedMotion: boolean | null = null;
function prefersReducedMotion() {
  if (typeof document !== "undefined" && document.documentElement.dataset.motion === "reduced") return true;
  if (reducedMotion !== null) return reducedMotion;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotion = mq.matches;
  mq.addEventListener?.("change", (event) => {
    reducedMotion = event.matches;
  });
  return reducedMotion;
}

function liveCard(node: HTMLElement) {
  if (prefersReducedMotion()) return;
  if (typeof document !== "undefined" && document.documentElement.dataset.cardHover === "off") return;
  node.classList.add("is-live");
}

function settleCard(event: TransitionEvent<HTMLElement>) {
  if (event.propertyName !== "transform") return;
  if (event.target !== event.currentTarget.querySelector(".card-lift")) return;
  if (event.currentTarget.matches(":hover, :focus-within")) return;
  event.currentTarget.classList.remove("is-live");
}

export const FileCard = memo(function FileCard({
  file,
  selected,
  thumb,
  rawThumb,
  cover,
  tagLabel,
  naming,
  draft,
  view,
  pinAt,
  fade,
  starred,
  deferThumbs = false,
  eager = false,
  showDuration = true,
  showSize = true,
  showTag = true,
  showStar = true,
  bridge,
}: FileCardProps) {
  const duration = formatDuration(file.duration);
  const shownTag = tagLabel ?? file.tagLabel ?? "";
  const holdTimer = useRef(0);
  const holdStart = useRef<{ x: number; y: number } | null>(null);
  const holdFired = useRef(false);
  const clearHold = () => {
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = 0;
    }
    holdStart.current = null;
  };
  return (
    <article
      className={`group relative ${file.kind === "drive#folder" ? "folder-card" : "film-card"} ${selected ? "is-hot" : ""}`}
      data-file-card=""
      data-file-id={file.id}
      data-file-kind={file.kind}
      data-selection-keep={selected ? "" : undefined}
      onPointerEnter={(event) => liveCard(event.currentTarget)}
      onTransitionEnd={settleCard}
      onContextMenu={(event) => bridge.current?.onCardContextMenu(event, file)}
    >
      <div className="card-lift overflow-hidden rounded-card border border-line bg-panel">
      <button
        type="button"
        className="card-main-btn block w-full text-left"
        data-drop={file.kind === "drive#folder" ? "into" : "place"}
        onDragStart={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          holdFired.current = false;
          if (event.pointerType === "touch") {
            clearHold();
            const x = event.clientX;
            const y = event.clientY;
            holdStart.current = { x, y };
            holdTimer.current = window.setTimeout(() => {
              holdTimer.current = 0;
              holdFired.current = true;
              bridge.current?.onOpenMenuButton(file, x, y);
            }, 500);
          }
          bridge.current?.onCardPointerDown(event, file);
        }}
        onPointerMove={(event) => {
          if (!holdStart.current) return;
          if (Math.hypot(event.clientX - holdStart.current.x, event.clientY - holdStart.current.y) > 10) {
            clearHold();
          }
        }}
        onPointerUp={clearHold}
        onPointerCancel={clearHold}
        onClick={(event) => {
          if (holdFired.current) {
            holdFired.current = false;
            event.preventDefault();
            event.stopPropagation();
            return;
          }
          bridge.current?.onCardClick(event, file);
        }}
        onDoubleClick={(event) => bridge.current?.onCardDoubleClick(event, file)}
        onMouseEnter={() => bridge.current?.onPrefetch(file)}
        onMouseLeave={() => bridge.current?.onPrefetchCancel?.(file)}
        onFocus={() => bridge.current?.onPrefetch(file)}
        onBlur={() => bridge.current?.onPrefetchCancel?.(file)}
      >
        <div className="relative aspect-video overflow-hidden bg-panel-2">
          <div className="card-media-zoom">
            {file.kind === "drive#folder" ? (
              <FolderCover name={file.name} thumb={cover} defer={deferThumbs} onFail={() => bridge.current?.onCoverFail(file)} />
            ) : (
              <FilmThumb
                id={file.id}
                cacheId={tagCacheId(file) || (view === "tags" && file.localPath ? file.localPath : "") || (String(file.key || "").startsWith("cloud:") ? String(file.key).slice("cloud:".length) : "")}
                name={file.online ? "" : file.name}
                remote={thumb}
                raw={rawThumb ?? file.thumbnailLink ?? ""}
                alt={file.thumbAlt || ""}
                cloud={view === "tags" ? Boolean(tagCacheId(file)) : view !== "tags" && !file.online && !file.local}
                fade={fade}
                defer={deferThumbs}
                eager={eager}
                keepBlob
                paced={view === "tags"}
                onMiss={file.local && !thumb ? () => bridge.current?.onLocalThumb?.(file) : undefined}
              />
            )}
          </div>
          {showDuration && duration ? (
            <span className="absolute right-2 bottom-12 rounded-md bg-black/75 px-2 py-0.5 text-xs text-white tabular-nums">{duration}</span>
          ) : null}
        </div>
      </button>
      <div
        className="space-y-1 p-3"
        data-drop="place"
        data-namebar=""
        onPointerDown={(event) => bridge.current?.onNamePointerDown(event, file)}
        onContextMenu={(event) => bridge.current?.onNameContextMenu(event)}
        onClick={(event) => bridge.current?.onNameClick(event, file)}
      >
        {naming ? (
          <input
            autoFocus
            value={draft}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => bridge.current?.onDraft(event.target.value)}
            onBlur={() => bridge.current?.onCommit(file)}
            onKeyDown={(event) => {
              if (event.key === "Enter") bridge.current?.onCommit(file);
              if (event.key === "Escape") bridge.current?.onCancelName();
            }}
            className="h-8 w-full rounded-md border border-line bg-ink px-2 text-sm"
          />
        ) : file.kind === "drive#folder" ? (
          <div className="flex items-center gap-2">
            <Folder className="size-4 shrink-0 text-brass" />
            <h2 className="min-w-0 flex-1 truncate text-sm select-text">{file.name}</h2>
            {showSize ? <span className="shrink-0 text-xs text-mist">資料夾</span> : null}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 flex-1 truncate cursor-text text-sm select-text">{file.name}</h2>
            {showSize ? (
              <span className="shrink-0 cursor-text text-xs text-mist tabular-nums select-text">{file.online ? (file.source === "jable" ? "Jable" : "MissAV") : formatBytes(file.size)}</span>
            ) : null}
          </div>
        )}
        {showTag && shownTag ? <p className="truncate text-xs text-brass select-text">{shownTag}</p> : null}
      </div>
      {showStar && file.kind === "drive#file" && !file.local && !file.online ? (
        <button
          type="button"
          aria-label={starred ? "已收藏" : "未收藏"}
          title={starred ? "已收藏" : "未收藏"}
          className={`card-star-btn card-action-btn absolute top-2 left-2 z-20 grid size-8 place-items-center rounded-full border border-white/10 bg-black/70 text-white lg:size-7 ${starred ? "is-starred" : ""}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            bridge.current?.onToggleStar(file);
          }}
        >
          <Star className={`size-3.5 ${starred ? "fill-brass text-brass" : "fill-none text-white/70"}`} strokeWidth={1.75} />
        </button>
      ) : null}
      <div
        className="card-actions pointer-events-none absolute top-2 right-2 z-20 flex flex-nowrap items-center justify-end gap-1"
      >
        <button
          type="button"
          aria-label="選單"
          title="選單"
          className="card-action-btn pointer-events-auto grid size-8 place-items-center rounded-lg border border-white/10 bg-black/75 text-white lg:size-6"
          onClick={(event) => {
            event.stopPropagation();
            const rect = event.currentTarget.getBoundingClientRect();
            bridge.current?.onOpenMenuButton(file, rect.left, rect.bottom + 6);
          }}
        >
          <Menu className="size-3.5 lg:size-3" />
        </button>
        <button
          type="button"
          aria-label="選取"
          title="選取"
          className={`card-action-btn pointer-events-auto grid size-8 place-items-center rounded-lg border lg:size-6 ${selected ? "border-brass bg-brass/25 text-brass" : "border-white/10 bg-black/75 text-white"}`}
          onClick={(event) => {
            event.stopPropagation();
            bridge.current?.onToggle(file.id);
          }}
        >
          <Check className={`size-3.5 lg:size-3 ${selected ? "text-brass" : ""}`} />
        </button>
        {view !== "local" ? (
          <button
            type="button"
            aria-label="重新命名"
            title="重新命名"
            className="card-action-btn pointer-events-auto grid size-8 place-items-center rounded-lg border border-white/10 bg-black/75 text-white lg:size-6"
            onClick={(event) => {
              event.stopPropagation();
              bridge.current?.onRename(file);
            }}
          >
            <Pencil className="size-3.5 lg:size-3" />
          </button>
        ) : null}
        {view === "pins" && !pinAt ? (
          <button
            type="button"
            aria-label="移出常用"
            className="card-action-btn pointer-events-auto grid size-8 place-items-center rounded-lg border border-white/10 bg-black/75 text-white lg:size-6"
            onClick={(event) => {
              event.stopPropagation();
              bridge.current?.onUnpin(file.id);
            }}
          >
            <X className="size-3.5 lg:size-3" />
          </button>
        ) : null}
      </div>
      <span className="card-sheen" aria-hidden="true" />
      <span className="card-select-ring" aria-hidden="true" />
      <span className="card-specular" aria-hidden="true" />
      </div>
    </article>
  );
}, sameCard);
