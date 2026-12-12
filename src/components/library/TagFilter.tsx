import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { FilmTag, TagBook, TagType } from "@/lib/tags";
import { SHELVES } from "@/lib/tags";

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
}: TagFilterProps) {
  const [manage, setManage] = useState(false);
  const used = new Set(tagBook.films.filter((film) => film.shelf === shelf).flatMap((film) => film.tagIds));
  const order = ["內容", "女優", "片商"];
  const types = [...tagBook.types].sort((a, b) => {
    const ai = order.indexOf(a.name);
    const bi = order.indexOf(b.name);
    return (ai < 0 ? order.length : ai) - (bi < 0 ? order.length : bi);
  });
  return (
    <div data-tag-browser="" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {SHELVES.map((name) => (
          <button key={name} type="button" className={`h-9 rounded-full border px-3 text-sm ${shelf === name ? "glass-select text-brass" : "border-line"}`} aria-pressed={shelf === name} onClick={() => onShelf?.(name)}>
            {name}
          </button>
        ))}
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
          {types.map((type) => (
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
              <span className="text-sm">{type.name}</span>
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
      {types.map((type) => {
        const tags = tagBook.tags.filter((tag) => tag.typeId === type.id && used.has(tag.id));
        if (!tags.length) return null;
        return (
          <div key={type.id} className="space-y-2">
            <span
              className="text-sm"
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onOpenType(type);
              }}
            >
              {type.name}
            </span>
            <div className="flex flex-wrap items-center gap-2 pl-3">
              {tags.map((tag) => (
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
          </div>
        );
      })}
    </div>
  );
}
