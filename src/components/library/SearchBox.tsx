import { useEffect, useRef } from "react";
import { Clock, Film, Folder, Image, Search, Send, Share2, Star, Upload, X } from "lucide-react";

export const SEARCH_FILTERS = [
  { id: "star", label: "已加星標", icon: Star },
  { id: "image", label: "圖片", icon: Image },
  { id: "video", label: "視頻", icon: Film },
  { id: "folder", label: "資料夾", icon: Folder },
  { id: "pornhub", label: "Pornhub", icon: null },
  { id: "share", label: "Share", icon: Share2 },
  { id: "telegram", label: "Telegram", icon: Send },
  { id: "upload", label: "Upload", icon: Upload },
] as const;

const HISTORY_KEY = "phoenix-search-history";

export function readSearchHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string" && item.trim()).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function writeSearchHistory(items: string[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 12)));
}

type SearchBoxProps = {
  query: string;
  placeholder: string;
  open: boolean;
  cloud: boolean;
  folderName: string;
  inFolder: boolean;
  filter: string;
  history: string[];
  onQuery: (value: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onInFolder: (value: boolean) => void;
  onFilter: (id: string) => void;
  onHistory: (value: string) => void;
  onClearHistory: () => void;
  onShare: () => void;
};

export function SearchBox({
  query,
  placeholder,
  open,
  cloud,
  folderName,
  inFolder,
  filter,
  history,
  onQuery,
  onOpen,
  onClose,
  onInFolder,
  onFilter,
  onHistory,
  onClearHistory,
  onShare,
}: SearchBoxProps) {
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [onClose, open]);
  if (!open) {
    return (
      <button
        type="button"
        className="icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line"
        aria-label="搜索"
        data-tip="搜索"
        onClick={onOpen}
      >
        <Search className={`size-4 ${query ? "text-brass" : ""}`} />
      </button>
    );
  }
  return (
    <div ref={root} className="shelf-search search-shell relative min-w-0 flex-1 rounded-lg sm:max-w-md">
      <Search className="pointer-events-none absolute top-3 left-3 z-10 size-4 text-mist" />
      <input
        ref={field}
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        onFocus={() => cloud && onOpen()}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        placeholder={placeholder}
        aria-label="搜索"
        className="search-input h-10 w-full rounded-lg border border-line bg-panel pr-16 pl-10 text-sm"
      />
      <div className="absolute top-1 right-1 z-10 flex h-8 items-center gap-0.5">
        {query ? (
          <button type="button" className="search-inline-btn grid size-8 place-items-center" aria-label="清除搜索" onClick={() => onQuery("")}>
            <X className="size-4" />
          </button>
        ) : null}
        {cloud ? (
          <button type="button" className="search-inline-btn grid size-8 place-items-center" aria-label="搜索" onClick={onOpen}>
            <Search className="size-4" />
          </button>
        ) : null}
      </div>
      {cloud && open ? (
        <div className="search-dropdown absolute top-12 left-0 z-50 max-h-[70vh] w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-line bg-panel/92 p-3">
          {folderName ? (
            <div className="mb-3 flex items-center justify-between gap-3 border-b border-line pb-3">
              <span className="min-w-0 truncate text-sm">在 {folderName} 內搜索</span>
              <button
                type="button"
                role="switch"
                aria-checked={inFolder}
                aria-label={`在 ${folderName} 內搜索`}
                onClick={() => onInFolder(!inFolder)}
                className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${inFolder ? "glass-select" : "border-line bg-ink"}`}
              >
                <span className={`switch-thumb block size-4 rounded-full bg-white shadow-sm ring-1 ring-black/15 ${inFolder ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>
          ) : null}
          <div className="mb-2 flex items-center justify-between text-xs text-mist">
            <span>搜索歷史</span>
            {history.length ? (
              <button type="button" className="text-mist" onClick={onClearHistory}>清空</button>
            ) : null}
          </div>
          {history.length ? (
            <div className="mb-3 space-y-1">
              {history.map((item) => (
                <button key={item} type="button" className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left text-sm" onClick={() => onHistory(item)}>
                  <Clock className="size-4 shrink-0 text-mist" />
                  <span className="min-w-0 truncate">{item}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="mb-3 text-sm text-mist">還沒有搜索歷史。</p>
          )}
          <p className="mb-2 text-xs text-mist">過濾器</p>
          <div className="flex flex-wrap gap-2">
            {SEARCH_FILTERS.map((item) => {
              const Icon = item.icon;
              const on = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onFilter(on ? "" : item.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm ${on ? "glass-select text-brass" : "border-line text-mist"}`}
                >
                  {Icon ? <Icon className="size-3.5" /> : null}
                  {item.label}
                </button>
              );
            })}
          </div>
          {query.trim() ? (
            <button type="button" className="mt-3 flex w-full items-center gap-2 border-t border-line pt-3 text-left text-sm text-brass" onClick={onShare} title="分享代碼是別人分享給你的檔案。貼上連結或代碼就可以查看並儲存。">
              <Share2 className="size-4 shrink-0" />
              <span className="min-w-0 truncate">查看分享代碼 {query.trim()}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
