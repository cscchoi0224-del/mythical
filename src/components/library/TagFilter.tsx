import { useState } from "react";
import { createPortal } from "react-dom";
import { Filter, SlidersHorizontal, Star } from "lucide-react";
import type { FilmTag, TagBook, TagType } from "@/lib/tags";
import { SHELVES } from "@/lib/tags";

const PRESET = new Set(["內容", "女優", "片商"]);
const PAGE_SIZE = 20;

type TagFilterProps = {
  tagBook: TagBook;
  typeName: string;
  pickedTags: string[];
  onTypeName: (value: string) => void;
  onAddType: (name: string) => void;
  onClearTags: () => void;
  onWipe: (mode: "picked" | "all") => void;
  onToggleTag: (tagId: string) => void;
  onOpenType: (type: TagType) => void;
  onOpenTag: (tag: FilmTag) => void;
  onAddTag: (typeId: string, name: string) => boolean;
  pullingAv?: boolean;
  shelf?: string;
  onShelf?: (name: string) => void;
  score?: number | null;
  onScore?: (score: number | null) => void;
};

export function TagFilter({
  tagBook,
  typeName,
  pickedTags,
  onTypeName,
  onAddType,
  onClearTags,
  onWipe,
  onToggleTag,
  onOpenType,
  onOpenTag,
  onAddTag,
  pullingAv,
  shelf = "AV",
  onShelf,
  score = null,
  onScore,
}: TagFilterProps) {
  const [manage, setManage] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [groupId, setGroupId] = useState("");
  const [page, setPage] = useState(0);
  const used = new Set(tagBook.films.filter((film) => film.shelf === shelf).flatMap((film) => film.tagIds));
  const order = ["內容", "女優", "片商"];
  const types = [...tagBook.types].sort((a, b) => {
    const ai = order.indexOf(a.name);
    const bi = order.indexOf(b.name);
    return (ai < 0 ? order.length : ai) - (bi < 0 ? order.length : bi);
  });
  const onThisShelf = (type: TagType) => shelf === "AV" || !PRESET.has(type.name);
  const manageTypes = types.filter(onThisShelf);
  const groups = types.filter(onThisShelf).map((type) => ({
    type,
    tags: tagBook.tags.filter((tag) => tag.typeId === type.id && used.has(tag.id)),
  })).filter((group) => group.tags.length);
  const active = groups.find((group) => group.type.id === groupId) || groups[0];
  const pageCount = Math.max(1, Math.ceil((active?.tags.length || 0) / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const shown = active ? active.tags.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE) : [];
  return (
    <div data-tag-browser="" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {SHELVES.map((name) => (
          <button key={name} type="button" className={`h-9 rounded-full border px-3 text-sm ${shelf === name ? "glass-select text-brass" : "border-line"}`} aria-pressed={shelf === name} onClick={() => { setGroupId(""); setPage(0); onShelf?.(name); }}>
            {name}
          </button>
        ))}
        <button type="button" className={`grid size-9 place-items-center rounded-lg border ${filtering || pickedTags.length || score != null ? "glass-select text-brass" : "border-line"}`} aria-label="標籤篩選" aria-pressed={filtering} onClick={() => setFiltering(true)}>
          <Filter className="size-4" />
        </button>
        <button type="button" className={`grid size-9 place-items-center rounded-lg border ${manage ? "glass-select text-brass" : "border-line"}`} aria-label="標籤管理" aria-pressed={manage} onClick={() => setManage((open) => !open)}>
          <SlidersHorizontal className="size-4" />
        </button>
        {pullingAv ? <span className="text-xs text-mist">正在讀取 AV 標籤…</span> : null}
      </div>
      {manage ? (
        <div className="space-y-3 rounded-xl border border-line p-3">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onAddType(typeName);
            }}
          >
            <input
              value={typeName}
              onChange={(event) => onTypeName(event.target.value)}
              placeholder="類型名稱，用、分開"
              aria-label="類型名稱"
              className="h-9 w-36 rounded-lg border border-line bg-ink px-2 text-sm"
            />
            <button type="submit" className="h-9 rounded-lg border border-line px-3 text-sm">
              新增類型
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            {pickedTags.length ? (
              <button type="button" className="h-9 px-2 text-sm text-danger" onClick={() => onWipe("picked")}>
                刪除已選
              </button>
            ) : null}
            {pickedTags.length ? (
              <button type="button" className="h-9 px-2 text-sm text-mist" onClick={onClearTags}>
                清除篩選
              </button>
            ) : null}
          </div>
          {manageTypes.map((type) => (
            <form
              key={type.id}
              className="flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const input = event.currentTarget.elements.namedItem("tag");
                if (!(input instanceof HTMLInputElement)) return;
                if (onAddTag(type.id, input.value)) input.value = "";
              }}
            >
              <span className="w-12 text-sm">{type.name}</span>
              <input
                name="tag"
                placeholder="標籤名稱，用、分開"
                aria-label={`${type.name}的標籤名稱`}
                className="h-9 w-36 rounded-lg border border-line bg-ink px-2 text-sm"
              />
              <button type="submit" className="h-9 rounded-lg border border-line px-3 text-sm">
                新增標籤
              </button>
            </form>
          ))}
          {tagBook.tags.length || tagBook.types.length ? (
            <div className="flex justify-end">
              <button type="button" className="h-9 px-2 text-sm text-danger" onClick={() => onWipe("all")}>
                全部刪除
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {filtering && typeof document !== "undefined" ? createPortal(
        <div className="fixed inset-0 z-[80] grid place-items-center overflow-hidden bg-ink/80 p-3" role="dialog" aria-modal="true" aria-label="標籤篩選" onMouseDown={() => setFiltering(false)}>
          <div className="rise-in max-h-full w-[min(64rem,calc(100vw-1.5rem))] min-w-0 max-w-full overflow-x-hidden overflow-y-auto rounded-card border border-line bg-panel" onMouseDown={(event) => event.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-panel px-4 py-3">
              <p className="min-w-0 truncate text-sm text-brass">標籤篩選</p>
              <button type="button" className="ml-auto grid size-9 place-items-center rounded-lg text-lg text-ivory" aria-label="關閉" onClick={() => setFiltering(false)}>×</button>
            </div>
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
              <div className="flex items-center gap-1" role="group" aria-label="依評分篩選">
                <button type="button" className={`grid size-8 place-items-center text-sm ${score === 0 ? "text-brass" : "text-mist"}`} aria-label="0 星" aria-pressed={score === 0} onClick={() => onScore?.(score === 0 ? null : 0)}>0</button>
                {[1, 2, 3, 4, 5].map((mark) => (
                  <button key={mark} type="button" className="grid size-8 place-items-center" aria-label={`${mark} 星`} aria-pressed={score != null && score >= mark} onClick={() => onScore?.(score === mark ? null : mark)}>
                    <Star className={`size-4 ${score != null && score >= mark ? "fill-brass text-brass" : "text-mist"}`} strokeWidth={1.75} />
                  </button>
                ))}
              </div>
              {score != null || pickedTags.length ? (
                <button type="button" className="h-8 rounded-full border border-line px-3 text-xs text-mist" onClick={() => { onScore?.(null); onClearTags(); }}>清除篩選</button>
              ) : null}
            </div>
            <div className="space-y-2 p-4">
              {active ? (
                <>
              <div className="flex flex-wrap items-center gap-2">
                {groups.map((group) => (
                  <button
                    key={group.type.id}
                    type="button"
                    className={`h-8 rounded-full border px-3 text-xs ${group.type.id === active.type.id ? "glass-select text-brass" : "border-line"}`}
                    aria-pressed={group.type.id === active.type.id}
                    onClick={() => { setGroupId(group.type.id); setPage(0); }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      onOpenType(group.type);
                    }}
                  >
                    {group.type.name}
                  </button>
                ))}
                {pageCount > 1 ? (
                  <div className="ml-auto flex items-center gap-2">
                    <button type="button" className="h-8 rounded-lg border border-line px-2 text-xs disabled:opacity-40" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>上一頁</button>
                    <span className="text-xs text-mist">{safePage + 1}/{pageCount}</span>
                    <button type="button" className="h-8 rounded-lg border border-line px-2 text-xs disabled:opacity-40" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>下一頁</button>
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {shown.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => onToggleTag(tag.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      onOpenTag(tag);
                    }}
                    className={`h-9 rounded-lg border px-3 text-sm ${pickedTags.includes(tag.id) ? "glass-select text-brass" : "border-line"}`}
                  >
                    {tag.name}
                  </button>
                ))}
              </div>
                </>
              ) : <p className="text-sm text-mist">這個類型還沒有標籤。</p>}
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
