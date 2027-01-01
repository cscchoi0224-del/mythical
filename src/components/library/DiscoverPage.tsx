import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Captions, Search, SlidersHorizontal, Star } from "lucide-react";
import { discoverCatalog, discoverLookup, discoverMagnets } from "@/lib/discover/fns";
import type { KiteLink } from "@/lib/discover/kite";
import { genreLabel, type CatalogChip, type CatalogPage, type CatalogRelease } from "@/lib/discover/catalog";
import type { LookupResult } from "@/lib/discover/lookup";
import { mergeHits, type SourceHit, type WorkCard } from "@/lib/discover/chain";
import { browserUrl, parseBrowser } from "@/lib/discover/sources";
import { FilmThumb, LocalPlaceholder } from "@/components/library/thumbs";
import { AiSubtitlePopover } from "@/components/library/AiSubtitleSheet";
import { useClosablePresence } from "@/hooks/useAnimatedPresence";
import { classifyCode, codeInName } from "@/lib/discover/kind";
import { filmKey, readTagBook, SHELVES } from "@/lib/tags";
import { rankDiscover } from "@/lib/recommend";
import { readRating, readStars, writeRating, writeStars } from "@/lib/library/prefs";
import { desktopBridge } from "@/lib/desktop";
import { MediaVideo } from "@/components/media-video";
import { withAppPrefix } from "@/lib/prefix";
import { useMagnetQueue } from "@/lib/magnet-queue";
import { attachLiveAi } from "@/lib/pikpak/ai-live";
import { AI_PREF_KEY, cueAt, cutCues, mergeCue, type AiCue, type AiLanguage } from "@/lib/pikpak/ai-subtitle";
import { useShelf } from "@/lib/shelf";

const WANT_KEY = "mythical-discover-want";

const RELEASES: { id: CatalogRelease; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "latest", label: "已發行" },
  { id: "preorder", label: "預購" },
];

function readJson<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || "") as T; } catch { return fallback; }
}

function thumb(url: string) {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  return withAppPrefix(`/api/thumb?u=${encodeURIComponent(url)}`);
}

function sourceHref(id: string, code: string, href = "") {
  if (href.startsWith("http")) return href;
  const known = browserUrl(id, code);
  if (known) return known;
  if (id === "javdatabase") return `https://www.javdatabase.com/movies/${code.toLowerCase().replace(/[^a-z0-9]+/g, "-")}/`;
  if (id === "dmm") return `https://video.dmm.co.jp/av/list/?key=${encodeURIComponent(code)}`;
  if (id === "r18") return `https://r18.dev/videos/vod/movies/detail/-/combine=${encodeURIComponent(code)}/`;
  if (id === "fc2") {
    const digits = code.match(/(\d{5,8})/)?.[1];
    return digits ? `https://adult.contents.fc2.com/article/${digits}/` : "";
  }
  return "";
}

function openSource(href: string) {
  if (!href) return;
  const open = desktopBridge()?.browserOpen;
  if (open) void open(href);
  else window.open(href, "_blank", "noopener,noreferrer");
}

const KIND_LABEL: Record<string, string> = {
  censored: "有碼",
  amateur: "素人",
  uncensored: "無碼",
  fc2: "FC2",
  korean: "韓國",
  search: "搜尋",
};

async function withBrowser(next: LookupResult): Promise<LookupResult> {
  const open = desktopBridge()?.discoverPage;
  if (!open) return next;
  const pending = next.hits.filter((hit) => !hit.ok && hit.reason.includes("本機瀏覽器"));
  if (!pending.length) return next;
  const hits: SourceHit[] = next.hits.map((hit) => ({ ...hit }));
  for (const hit of pending) {
    const url = browserUrl(hit.id, next.classified.code);
    const index = hits.findIndex((item) => item.id === hit.id);
    if (!url || index < 0) continue;
    try {
      const page = await open({ url, code: next.classified.code });
      const parsed = page?.ok && page.html ? parseBrowser(hit.id, next.classified.code, page.html, page.url || url) : null;
      hits[index] = parsed ?? { ...hits[index], reason: page?.reason || "本機瀏覽器沒讀到。" };
    } catch (error) {
      hits[index] = { ...hits[index], reason: error instanceof Error ? error.message : "本機瀏覽器沒讀到。" };
    }
  }
  const work = mergeHits(next.classified.kind, next.classified.code, hits);
  const ok = Boolean(work.title || work.cover);
  return { ...next, hits, work: ok ? work : null, ok, message: ok ? work.note || next.classified.reason : "這條來源鏈沒有拿到可用資料。" };
}

function withSelected(list: CatalogChip[], selected: CatalogChip | null) {
  if (!selected) return list;
  if (list.some((item) => item.id === selected.id)) return list;
  return [selected, ...list];
}

type CatalogItem = CatalogPage["items"][number];

function revealDiscoverThumb(el: HTMLImageElement | null) {
  if (!el) return;
  if (el.complete && el.naturalWidth > 0) el.classList.add("is-ready");
  else el.classList.remove("is-ready");
}

const DiscoverCard = memo(function DiscoverCard({
  item,
  mark,
  onPick,
}: {
  item: CatalogItem;
  mark: string;
  onPick: (item: CatalogItem) => void;
}) {
  return (
    <button
      type="button"
      data-discover-card=""
      className="discover-card min-w-0 text-left"
      onClick={() => onPick(item)}
    >
      <span className="discover-card-frame">
        <span className="card-media-zoom block">
          {item.cover ? (
            <img
              ref={revealDiscoverThumb}
              src={thumb(item.cover)}
              alt=""
              width={480}
              height={270}
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              draggable={false}
              referrerPolicy="no-referrer"
              className="thumb-img aspect-video h-full w-full object-cover"
              onLoad={(event) => {
                const img = event.currentTarget;
                if (typeof img.decode === "function") {
                  void img.decode().catch(() => undefined).finally(() => img.classList.add("is-ready"));
                } else {
                  img.classList.add("is-ready");
                }
              }}
            />
          ) : (
            <span className="grid aspect-video place-items-center text-xs text-mist">沒有封面</span>
          )}
        </span>
        {mark ? <span className="absolute left-1.5 top-1.5 z-10 rounded-full border border-white/15 bg-black/75 px-2 py-0.5 text-[10px] text-white">{mark}</span> : null}
        <span className="card-sheen" aria-hidden="true" />
        <span className="card-specular" aria-hidden="true" />
      </span>
      <span className="mt-1.5 block truncate text-xs text-brass">{item.code || item.actresses[0] || "DMM"}</span>
      <span className="block truncate text-sm text-ivory">{item.title || "沒有標題"}</span>
      <span className="block truncate text-[11px] text-mist">{[item.maker, item.date].filter(Boolean).join(" · ")}</span>
    </button>
  );
});

const DiscoverSearchBar = memo(function DiscoverSearchBar({
  sync,
  filtering,
  hasReset,
  onSubmit,
  onOpenFilters,
  onReset,
}: {
  sync: { text: string; open?: boolean; nonce: number };
  filtering: boolean;
  hasReset: boolean;
  onSubmit: (value: string) => void;
  onOpenFilters: () => void;
  onReset: () => void;
}) {
  const [text, setText] = useState(sync.text);
  const [seekOpen, setSeekOpen] = useState(Boolean(sync.open));

  useEffect(() => {
    if (!sync.nonce) return;
    setText(sync.text);
    if (sync.open !== undefined) setSeekOpen(sync.open);
  }, [sync]);

  return (
    <form
      className="discover-tools flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(text);
      }}
    >
      <button
        type="button"
        className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ivory"
        aria-label="查找"
        title="查找"
        onClick={() => setSeekOpen((open) => !open)}
      >
        <Search className="size-4" />
      </button>
      {seekOpen ? (
        <div className="search-shell min-w-0 flex-1 rounded-full">
          <input
            autoFocus
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="女優、片商、標籤或番號"
            className="search-input h-11 w-full rounded-full border border-line bg-ink px-4 text-sm text-ivory outline-none"
          />
        </div>
      ) : null}
      <button
        type="button"
        className={`grid size-11 shrink-0 place-items-center rounded-full border ${filtering ? "glass-select" : "border-line text-ivory"}`}
        aria-label="篩選"
        title="篩選"
        onClick={onOpenFilters}
      >
        <SlidersHorizontal className="size-4" />
      </button>
      {seekOpen ? (
        <button type="submit" className="glass-select h-11 shrink-0 rounded-full px-4 text-sm font-semibold">
          查找
        </button>
      ) : null}
      {hasReset ? (
        <button type="button" className="h-11 shrink-0 rounded-full border border-line px-4 text-sm text-ivory" onClick={onReset}>返回</button>
      ) : null}
    </form>
  );
});

const DiscoverFilterModal = memo(function DiscoverFilterModal({
  catalog,
  release,
  actress,
  maker,
  genre,
  onRelease,
  onPickActress,
  onPickMaker,
  onPickGenre,
  onClose,
}: {
  catalog: CatalogPage | null;
  release: CatalogRelease;
  actress: CatalogChip | null;
  maker: CatalogChip | null;
  genre: CatalogChip | null;
  onRelease: (value: CatalogRelease) => void;
  onPickActress: (item: CatalogChip) => void;
  onPickMaker: (item: CatalogChip) => void;
  onPickGenre: (item: CatalogChip) => void;
  onClose: () => void;
}) {
  const { visible, requestClose } = useClosablePresence(onClose, 180);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const releaseIndex = Math.max(0, RELEASES.findIndex((item) => item.id === release));
  const actresses = useMemo(() => withSelected(catalog?.actresses ?? [], actress), [catalog?.actresses, actress]);
  const makers = useMemo(() => withSelected(catalog?.makers ?? [], maker), [catalog?.makers, maker]);
  const genres = useMemo(() => withSelected(catalog?.genres ?? [], genre), [catalog?.genres, genre]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className={`modal-backdrop fixed inset-0 z-[80] grid place-items-center overflow-hidden bg-ink/80 p-3 ${visible ? "is-on" : ""}`} role="dialog" aria-modal="true" aria-label="篩選" onMouseDown={requestClose}>
      <div className={`modal-panel surface-highlight max-h-full w-full max-w-[min(72rem,calc(100vw-1.5rem))] overflow-x-hidden overflow-y-auto rounded-card border border-line bg-panel ${visible ? "is-on" : ""}`} onMouseDown={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-end border-b border-line bg-panel px-4 py-3">
          <button type="button" className="grid size-9 place-items-center rounded-lg text-lg text-ivory" aria-label="關閉" onClick={requestClose}>×</button>
        </div>
        <div className="grid gap-4 p-4">
          <div
            className="home-lanes shrink-0"
            data-lane={releaseIndex}
            style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: "min(100%, 16rem)" }}
            onMouseLeave={(event) => { event.currentTarget.style.removeProperty("--lane"); }}
          >
            <span className="home-lane-glider" style={{ width: "calc((100% - 0.4rem) / 3)" }} />
            {RELEASES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`home-lane ${release === item.id ? "is-on" : ""}`}
                aria-pressed={release === item.id}
                onMouseEnter={(event) => { event.currentTarget.parentElement?.style.setProperty("--lane", String(idx)); }}
                onClick={() => onRelease(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {actresses.length ? (
            <div className="flex flex-wrap gap-3">
              {actresses.map((item) => {
                const on = actress?.id === item.id;
                return (
                  <button key={item.id} type="button" className="flex w-16 shrink-0 flex-col items-center gap-1" aria-pressed={on} onClick={() => onPickActress(item)}>
                    <span className={`grid h-12 w-12 place-items-center overflow-hidden rounded-full border bg-ink text-sm text-ivory ${on ? "border-brass" : "border-line"}`}>
                      {item.image ? <img src={thumb(item.image)} alt="" width={48} height={48} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : item.name.slice(0, 1)}
                    </span>
                    <span className={`w-full truncate text-center text-[11px] ${on ? "text-brass" : "text-mist"}`}>{item.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          {makers.length ? (
            <div className="flex flex-wrap gap-2">
              {makers.map((item) => {
                const on = maker?.id === item.id;
                return (
                  <button key={item.id} type="button" className={`flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-xs ${on ? "glass-select" : "border-line text-ivory"}`} aria-pressed={on} onClick={() => onPickMaker(item)}>
                    {item.image ? <img src={thumb(item.image)} alt="" width={20} height={20} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-5 w-5 rounded-full bg-ink object-contain" /> : null}
                    <span className="max-w-40 truncate">{item.name}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
          {genres.length ? (
            <div className="flex flex-wrap gap-2">
              {genres.map((item) => {
                const on = genre?.id === item.id;
                return (
                  <button key={item.id} type="button" className={`h-8 rounded-full border px-3 text-xs ${on ? "glass-select" : "border-line text-ivory"}`} aria-pressed={on} onClick={() => onPickGenre(item)}>
                    {item.name}{item.count ? ` ${item.count}` : ""}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
});

export const DiscoverPage = memo(function DiscoverPage({
  ownedNames,
  onOpenLibrary,
}: {
  ownedNames: string[];
  onOpenLibrary: (code: string) => void;
}) {
  const [searchSync, setSearchSync] = useState<{ text: string; open?: boolean; nonce: number }>({ text: "", open: false, nonce: 0 });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [release, setRelease] = useState<CatalogRelease>("all");
  const [actress, setActress] = useState<CatalogChip | null>(null);
  const [maker, setMaker] = useState<CatalogChip | null>(null);
  const [genre, setGenre] = useState<CatalogChip | null>(null);
  const [catalog, setCatalog] = useState<CatalogPage | null>(null);
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState("");
  const [sheet, setSheet] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheetCode, setSheetCode] = useState("");
  const [want] = useState<string[]>(() => (typeof localStorage === "undefined" ? [] : readJson(WANT_KEY, [])));
  const [byTaste, setByTaste] = useState(true);
  const ownedIndex = useMemo(() => {
    const codes = new Set<string>();
    const names: string[] = [];
    for (const raw of ownedNames) {
      const upper = String(raw || "").toUpperCase();
      if (!upper) continue;
      names.push(upper);
      const extracted = codeInName(upper);
      if (extracted) {
        codes.add(extracted);
        codes.add(extracted.replace(/-/g, ""));
      }
    }
    return { codes, names };
  }, [ownedNames]);
  const wantSet = useMemo(() => new Set(want), [want]);
  const shown = useMemo(() => {
    const items = catalog?.items || [];
    if (!byTaste || !items.length) return items;
    return rankDiscover(items, readTagBook());
  }, [byTaste, catalog]);

  function ownedOf(code: string) {
    const key = String(code || "").toUpperCase();
    if (!key) return false;
    if (ownedIndex.codes.has(key) || ownedIndex.codes.has(key.replace(/-/g, ""))) return true;
    return ownedIndex.names.some((name) => name.includes(key));
  }

  function statusOf(code: string) {
    if (ownedOf(code)) return "已入庫";
    if (wantSet.has(code)) return "想要";
    return "";
  }

  const statusMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of shown) {
      if (item.releaseStatus === "PRE_ORDER") {
        map.set(item.id, "預購");
        continue;
      }
      const key = String(item.code || "").toUpperCase();
      if (key) {
        const hit = ownedIndex.codes.has(key)
          || ownedIndex.codes.has(key.replace(/-/g, ""))
          || ownedIndex.names.some((name) => name.includes(key));
        if (hit) {
          map.set(item.id, "已入庫");
          continue;
        }
      }
      if (wantSet.has(item.code)) map.set(item.id, "想要");
    }
    return map;
  }, [shown, ownedIndex, wantSet]);

  useEffect(() => {
    let cancel = false;
    setBusy(true);
    discoverCatalog({
      data: {
        query,
        page,
        actressId: actress?.id || "",
        makerId: maker?.id || "",
        genreId: genre?.id || "",
        release,
      },
    }).then((next) => {
      if (cancel) return;
      setCatalog(next);
      setNote(next.ok ? "" : next.message);
    }).catch((error: unknown) => {
      if (!cancel) setNote(error instanceof Error ? error.message : "目錄沒讀到。");
    }).finally(() => {
      if (!cancel) setBusy(false);
    });
    return () => { cancel = true; };
  }, [query, page, actress, maker, genre, release]);

  const run = useCallback((queryText: string) => {
    const textValue = queryText.trim();
    if (!textValue) return;
    const classified = classifyCode(textValue);
    setSheetCode(classified.code || textValue);
    setSheet(true);
    setNote("");
  }, []);

  const handlePickCard = useCallback((item: CatalogItem) => {
    if (item.code) run(item.code);
    else setNote("這部沒有番號，沒辦法走來源鏈。");
  }, [run]);

  const handleSubmitSearch = useCallback((raw: string) => {
    const next = raw.trim();
    setQuery(next);
    setPage(1);
    const classified = classifyCode(next);
    if (classified.kind !== "search" && classified.query) run(classified.code);
  }, [run]);

  const handleOpenFilters = useCallback(() => setFiltersOpen(true), []);
  const handleCloseFilters = useCallback(() => setFiltersOpen(false), []);
  const handleCloseSheet = useCallback(() => setSheet(false), []);

  const handleRelease = useCallback((next: CatalogRelease) => {
    setRelease(next);
    setPage(1);
  }, []);

  const handlePickActress = useCallback((item: CatalogChip) => {
    setActress((current) => (current?.id === item.id ? null : item));
    setPage(1);
  }, []);

  const handlePickMaker = useCallback((item: CatalogChip) => {
    setMaker((current) => (current?.id === item.id ? null : item));
    setPage(1);
  }, []);

  const handlePickGenre = useCallback((item: CatalogChip) => {
    setGenre((current) => (current?.id === item.id ? null : item));
    setPage(1);
  }, []);

  const searchName = useCallback((name: string) => {
    const next = name.trim();
    if (!next) return;
    setSheet(false);
    setFiltersOpen(false);
    setActress(null);
    setMaker(null);
    setGenre(null);
    setSearchSync((cur) => ({ text: next, open: true, nonce: cur.nonce + 1 }));
    setQuery(next);
    setPage(1);
  }, []);

  const resetExplore = useCallback(() => {
    setSearchSync((cur) => ({ text: "", nonce: cur.nonce + 1 }));
    setQuery("");
    setPage(1);
    setRelease("all");
    setActress(null);
    setMaker(null);
    setGenre(null);
    setSheet(false);
    setFiltersOpen(false);
  }, []);

  const handleSheetOpenLibrary = useCallback((code: string) => {
    setSheet(false);
    onOpenLibrary(code);
  }, [onOpenLibrary]);

  const filtering = Boolean(actress || maker || genre || release !== "all");
  const hasReset = Boolean(query || filtering);
  const totalLabel = (catalog?.total ?? 0).toLocaleString("zh-Hant");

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
  const handleDiscoverPointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" || scrollPauseRef.current.active) return;
    if (typeof document !== "undefined" && (document.documentElement.dataset.cardGlow === "off" || document.documentElement.dataset.motion === "reduced")) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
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
      const card = target ? target.closest<HTMLElement>("[data-discover-card]") : null;
      if (!card) {
        clearGlow();
        return;
      }
      if (state.card && state.card !== card) {
        state.card.classList.remove("is-glow");
      }
      state.card = card;
      const frame = card.querySelector<HTMLElement>(".discover-card-frame") ?? card;
      const rect = frame.getBoundingClientRect();
      card.style.setProperty("--mx", `${Math.round(state.x - rect.left)}px`);
      card.style.setProperty("--my", `${Math.round(state.y - rect.top)}px`);
      card.classList.add("is-glow");
    });
  }, [clearGlow]);
  const handleDiscoverScroll = useCallback((node: HTMLElement) => {
    node.classList.toggle("is-scrolled", node.scrollTop > 2);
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
  useEffect(() => () => {
    if (scrollPauseRef.current.timer) window.clearTimeout(scrollPauseRef.current.timer);
    clearGlow();
  }, [clearGlow]);

  return (
    <div className="discover-page">
      <DiscoverSearchBar
        sync={searchSync}
        filtering={filtering}
        hasReset={hasReset}
        onSubmit={handleSubmitSearch}
        onOpenFilters={handleOpenFilters}
        onReset={resetExplore}
      />
      <div
        className="discover-body flex flex-col gap-4 px-2 pt-1.5"
        onPointerMove={handleDiscoverPointerMove}
        onPointerLeave={clearGlow}
        onScroll={(event) => handleDiscoverScroll(event.currentTarget)}
      >
      <div className="flex flex-wrap items-center gap-3 text-sm text-mist">
        <span>本頁 {shown.length} 部 · DMM 共 {totalLabel} 部</span>
        <button type="button" className={`h-8 rounded-full border px-3 text-xs ${byTaste ? "glass-select" : "border-line text-ivory"}`} onClick={() => setByTaste((on) => !on)}>口味</button>
        {busy ? <span>讀取中</span> : null}
        {note ? <span className="text-ivory">{note}</span> : null}
      </div>
      {shown.length ? (
        <div className={`grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6 ${busy ? "opacity-70" : ""}`}>
          {shown.map((item) => (
            <DiscoverCard key={item.id} item={item} mark={statusMap.get(item.id) || ""} onPick={handlePickCard} />
          ))}
        </div>
      ) : busy ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 12 }, (_, index) => <div key={index} className="aspect-video rounded-xl border border-line bg-ink" />)}
        </div>
      ) : (
        <p className="text-sm text-mist">這組條件底下沒有作品。</p>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={page <= 1 || busy} className="h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40" onClick={() => setPage((current) => Math.max(1, current - 1))}>上一頁</button>
        <button type="button" disabled={!catalog?.hasNext || busy} className="h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40" onClick={() => setPage((current) => current + 1)}>下一頁</button>
      </div>
      </div>
      {filtersOpen ? (
        <DiscoverFilterModal
          catalog={catalog}
          release={release}
          actress={actress}
          maker={maker}
          genre={genre}
          onRelease={handleRelease}
          onPickActress={handlePickActress}
          onPickMaker={handlePickMaker}
          onPickGenre={handlePickGenre}
          onClose={handleCloseFilters}
        />
      ) : null}
      {sheet ? (
        <WorkLookupSheet
          query={sheetCode}
          owned={ownedOf(sheetCode)}
          status={statusOf(sheetCode) || "未追蹤"}
          onClose={handleCloseSheet}
          onSearch={searchName}
          onOpenLibrary={handleSheetOpenLibrary}
        />
      ) : null}
    </div>
  );
});

type SheetFile = {
  id?: string;
  name?: string;
  size?: number;
  modifiedTime?: string;
  local?: boolean;
  localPath?: string;
  place?: string;
  extension?: string;
  thumbnailLink?: string;
};

type SheetTag = { id: string; name: string; type?: string };

export function WorkLookupSheet({
  query,
  file,
  poster = "",
  onThumb,
  onClose,
  onSearch,
  owned = false,
  status = "",
  starred,
  onStar,
  tags = [],
  onAddTag,
  onPickTag,
  onShelf,
  shelf = "",
  onAvTags,
  onOpenLibrary,
  playerRef = null,
  playerSrc = "",
}: {
  query: string;
  file?: SheetFile | null;
  poster?: string;
  onThumb?: () => void;
  onClose: () => void;
  onSearch?: (name: string) => void;
  owned?: boolean;
  status?: string;
  starred?: boolean;
  onStar?: () => void;
  tags?: SheetTag[];
  onAddTag?: () => void;
  onPickTag?: (tag: { id?: string; name: string; type?: string }) => void;
  onShelf?: (name: string) => void;
  shelf?: string;
  onAvTags?: (work: { tags?: string[]; actresses?: string[]; studio?: string }) => void;
  onOpenLibrary?: (code: string) => void;
  playerRef?: { current: HTMLDivElement | null } | null;
  playerSrc?: string;
}) {
  const [code, setCode] = useState(query);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [note, setNote] = useState("");
  const [magnets, setMagnets] = useState<KiteLink[] | null>(null);
  const [magnetNote, setMagnetNote] = useState("");
  const magnetGen = useRef(0);
  const pushMagnet = useMagnetQueue((state) => state.push);
  const askMagnet = useMagnetQueue((state) => state.pushAsk);
  const stamped = useRef("");

  useEffect(() => {
    setCode(query);
  }, [query]);

  useEffect(() => {
    let cancel = false;
    const classified = classifyCode(code);
    if (!code.trim()) {
      setBusy(false);
      setResult(null);
      setNote("");
      setMagnets([]);
      return;
    }
    setBusy(true);
    setResult(null);
    setNote("");
    if (classified.kind !== "search" && classified.query) {
      const gen = magnetGen.current + 1;
      magnetGen.current = gen;
      setMagnets(null);
      setMagnetNote("");
      void discoverMagnets({ data: { code: classified.code } }).then(async (page) => {
        if (cancel || magnetGen.current !== gen) return;
        let items = page.items;
        const ltx = await desktopBridge()?.ltxLinks?.(classified.code).catch(() => null);
        if (cancel || magnetGen.current !== gen) return;
        if (ltx?.items?.length) {
          const seen = new Set(items.map((item) => item.magnet));
          for (const row of ltx.items) {
            if (!row.magnet || seen.has(row.magnet)) continue;
            seen.add(row.magnet);
            items = items.concat({ quality: "LTX", name: row.name || classified.code, magnet: row.magnet, size: row.size || "" });
          }
        }
        setMagnets(items);
        setMagnetNote(items.length ? "" : page.message);
      }).catch(() => {
        if (cancel || magnetGen.current !== gen) return;
        setMagnets([]);
        setMagnetNote("紙鶴沒連上。");
      });
    } else {
      setMagnets([]);
      setMagnetNote("");
    }
    void (async () => {
      try {
        const loaded = await discoverLookup({ data: { query: code } });
        const next = loaded.mode === "code" ? await withBrowser(loaded) : loaded;
        if (cancel) return;
        setResult(next);
        setNote(next.ok ? "" : next.message);
      } catch (error) {
        if (!cancel) setNote(error instanceof Error ? error.message : "查詢失敗。");
      } finally {
        if (!cancel) setBusy(false);
      }
    })();
    return () => { cancel = true; };
  }, [code]);

  const work = result?.work ?? null;
  const detected = Boolean(codeInName(String(file?.name || ""))) || Boolean(work?.code);
  useEffect(() => {
    if (!file || !onShelf || !work?.verified || shelf || !codeInName(String(file.name || ""))) return;
    onShelf("AV");
  }, [work, file, onShelf, shelf]);
  useEffect(() => {
    if (!file || !work?.verified || !onAvTags || !codeInName(String(file.name || ""))) return;
    try {
      const names = tagNames(work.tags);
      const cast = (work.actresses || []).join("|");
      const mark = `${filmKey(file)}:${names.join("|")}|${cast}|${work.studio || ""}`;
      if (stamped.current === mark) return;
      stamped.current = mark;
      onAvTags(work);
    } catch {
      /* 記標籤失敗不要拆掉詳情頁 */
    }
  }, [file, onAvTags, work]);
  const rateKey = file ? filmKey(file) : code ? `code:${code}` : "";
  const starKey = file?.id || (code ? `code:${code}` : "");
  const [score, setScore] = useState(0);
  const [kept, setKept] = useState(false);
  useEffect(() => {
    setScore(rateKey ? readRating(rateKey) : 0);
  }, [rateKey]);
  useEffect(() => {
    if (onStar) return;
    setKept(Boolean(starKey && readStars()[starKey]));
  }, [onStar, starKey]);
  function rate(next: number) {
    const value = next === score ? 0 : next;
    setScore(value);
    if (rateKey) writeRating(rateKey, value);
  }
  function keep() {
    if (onStar) {
      onStar();
      return;
    }
    const next = !kept;
    setKept(next);
    if (!starKey) return;
    const all = { ...readStars() };
    if (next) all[starKey] = true;
    else delete all[starKey];
    writeStars(all);
  }
  if (typeof document === "undefined") return null;
  return createPortal(
    <WorkSheet
      code={work?.code || code}
      work={work}
      file={file}
      poster={poster}
      hits={result?.hits ?? []}
      results={result?.results ?? []}
      kind={result ? (KIND_LABEL[result.classified.kind] ?? result.classified.kind) : ""}
      busy={busy}
      note={note}
      status={status || (owned ? "已入庫" : "")}
      magnets={magnets}
      magnetNote={magnetNote}
      owned={owned}
      starred={onStar ? Boolean(starred) : kept}
      score={score}
      tags={tags}
      onClose={onClose}
      onCopy={(magnet) => {
        askMagnet(magnet);
        void navigator.clipboard.writeText(magnet).then(() => setMagnetNote("已複製磁力。")).catch(() => setMagnetNote("沒有複製。"));
      }}
      onSave={pushMagnet}
      onSearch={(name) => { if (onSearch) onSearch(name); else setCode(name); }}
      onPick={setCode}
      onStar={keep}
      onRate={rate}
      onAddTag={onAddTag}
      onPickTag={onPickTag}
      onShelf={onShelf}
      shelf={shelf}
      detected={detected}
      onThumb={onThumb}
      onOpenLibrary={work && onOpenLibrary ? () => onOpenLibrary(work.code) : undefined}
      playerRef={playerRef}
      playerSrc={playerSrc}
    />,
    document.body,
  );
}

function tagNames(tags: string[]) {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const tag of tags) {
    const text = typeof tag === "string" ? tag : "";
    if (!text) continue;
    for (const part of text.split(/[/、,，]/)) {
      const name = genreLabel(part.trim());
      if (!name || seen.has(name)) continue;
      seen.add(name);
      names.push(name);
    }
  }
  return names;
}

function sizeText(bytes?: number) {
  const amount = Number(bytes) || 0;
  if (amount <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = amount;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const shown = value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1);
  return `${shown} ${units[index]}`;
}

function whenText(value?: string) {
  const text = String(value || "");
  if (!text) return "";
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function ShelfPicker({ detected, shelf, onShelf }: { detected: boolean; shelf: string; onShelf?: (name: string) => void }) {
  const choices = SHELVES.filter((name) => name !== "AV");
  return (
    <div>
      <p className="text-xs text-mist">類型</p>
      {detected ? <p className="mt-1 text-sm text-ivory">AV</p> : (
        <div className="mt-2 flex flex-wrap gap-2">
          {choices.map((name) => (
            <button key={name} type="button" className={`h-8 rounded-full border px-3 text-xs ${shelf === name ? "glass-select text-brass" : "border-line text-ivory"}`} aria-pressed={shelf === name} onClick={() => onShelf?.(name)}>{name}</button>
          ))}
        </div>
      )}
    </div>
  );
}

const PREVIEW_VIDEO = new Set(["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg", "mpeg", "3gp", "ogv", "m2v", "vob"]);

function PreviewStrip({ file }: { file?: SheetFile | null }) {
  const path = file?.local ? file.localPath || "" : "";
  const ext = path.split(".").pop()?.toLowerCase() || "";
  const video = PREVIEW_VIDEO.has(ext);
  const [frames, setFrames] = useState<string[]>([]);
  const [note, setNote] = useState("");
  useEffect(() => {
    const preview = desktopBridge()?.preview;
    if (!video || !preview) return;
    let stop = false;
    setFrames([]);
    setNote("正在抽出預覽…");
    preview({ path, size: file?.size, modifiedTime: file?.modifiedTime }).then((res) => {
      if (stop) return;
      const next = res?.frames || [];
      setFrames(next);
      setNote(next.length ? "" : "沒有抽出預覽。");
    }).catch(() => {
      if (!stop) setNote("沒有抽出預覽。");
    });
    return () => { stop = true; };
  }, [video, path, file?.size, file?.modifiedTime]);
  if (!video) return null;
  return (
    <div>
      <p className="text-xs text-mist">預覽</p>
      {note ? <p className="mt-1 text-xs text-mist">{note}</p> : null}
      {frames.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {frames.map((src, index) => <img key={index} src={src} alt="" className="h-16 w-24 rounded-lg object-cover" />)}
        </div>
      ) : null}
    </div>
  );
}

function FileBrief({ file, tags, onAddTag, onPickTag, poster, onThumb, detected, shelf, onShelf }: { file: SheetFile; tags: SheetTag[]; onAddTag?: () => void; onPickTag?: (tag: SheetTag) => void; poster: string; onThumb?: () => void; detected: boolean; shelf: string; onShelf?: (name: string) => void }) {
  const rows = [
    ["位置", file.local ? "本地" : (file.place || "雲端")],
    ["大小", sizeText(file.size)],
    ["修改", whenText(file.modifiedTime)],
    ["路徑", file.local ? file.localPath || "" : ""],
  ].filter((row) => row[1]);
  return (
    <div className="grid min-w-0 max-w-full gap-4">
      <div className="grid items-start gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl bg-ink">
          <div className="aspect-video">
            {file.local && !poster ? (
              <LocalPlaceholder onAsk={() => onThumb?.()} />
            ) : (
              <FilmThumb id={file.id || "file"} remote={poster} raw={file.thumbnailLink || ""} alt="" cloud={!file.local} fade={false} />
            )}
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-mist">標題</p>
          <p className="mt-1 select-text break-words text-sm leading-6 text-ivory">{file.name}</p>
          <ShelfPicker detected={detected} shelf={shelf} onShelf={onShelf} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <p className="text-xs text-mist">{label}</p>
                <p className="mt-1 select-text break-all text-sm text-ivory">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-3">
            <p className="text-xs text-mist">標籤</p>
            {tags.length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <button key={tag.id} type="button" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs text-ivory" onClick={() => onPickTag?.(tag)}>{tag.type ? `${tag.type} · ${tag.name}` : tag.name}</button>
                ))}
              </div>
            ) : <p className="mt-1 text-sm text-mist">還沒有標籤。</p>}
            {onAddTag ? <button type="button" className="mt-3 h-9 rounded-lg border border-line px-3 text-sm text-ivory" onClick={onAddTag}>添加標籤</button> : null}
          </div>
        </div>
      </div>
      <PreviewStrip file={file} />
    </div>
  );
}

function WorkSheet({
  code,
  work,
  file,
  poster = "",
  hits,
  results,
  kind,
  busy,
  note,
  status,
  magnets,
  magnetNote,
  owned,
  starred,
  score,
  tags,
  onClose,
  onCopy,
  onSave,
  onSearch,
  onPick,
  onStar,
  onRate,
  onAddTag,
  onPickTag,
  onShelf,
  shelf = "",
  detected = false,
  onThumb,
  onOpenLibrary,
  playerRef = null,
  playerSrc = "",
  playerAi = null,
}: {
  code: string;
  work: WorkCard | null;
  file?: SheetFile | null;
  poster?: string;
  hits: SourceHit[];
  results: { code: string; title: string; cover: string; href: string }[];
  kind: string;
  busy: boolean;
  note: string;
  status: string;
  magnets: KiteLink[] | null;
  magnetNote: string;
  owned: boolean;
  starred: boolean;
  score: number;
  tags: SheetTag[];
  onClose: () => void;
  onCopy: (magnet: string) => void;
  onSave: (magnet: string) => void;
  onSearch: (name: string) => void;
  onPick: (code: string) => void;
  onStar: () => void;
  onRate: (score: number) => void;
  onAddTag?: () => void;
  onPickTag?: (tag: { id?: string; name: string; type?: string }) => void;
  onShelf?: (name: string) => void;
  shelf?: string;
  detected?: boolean;
  onThumb?: () => void;
  onOpenLibrary?: () => void;
  playerRef?: { current: HTMLDivElement | null } | null;
  playerSrc?: string;
  playerAi?: { fileId?: string; gcid?: string; mediaId?: string; url?: string } | null;
}) {
  const genreTags = work ? tagNames(work.tags) : [];
  const creds = useShelf((state) => state.creds);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const cuesRef = useRef<AiCue[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLine, setAiLine] = useState("");
  const [aiCount, setAiCount] = useState(0);
  const [aiNote, setAiNote] = useState("");
  const [detectedLang, setDetectedLang] = useState("");
  const [languages, setLanguages] = useState<AiLanguage[]>([]);
  const [prefTick, setPrefTick] = useState(0);

  useEffect(() => {
    const bump = () => {
      cuesRef.current = [];
      setPrefTick((n) => n + 1);
      setAiCount(0);
      setAiLine("");
      setAiNote("");
      setDetectedLang("");
    };
    window.addEventListener(AI_PREF_KEY, bump);
    return () => window.removeEventListener(AI_PREF_KEY, bump);
  }, []);

  useEffect(() => {
    cuesRef.current = [];
    setAiCount(0);
    setAiLine("");
    setAiNote("");
    setDetectedLang("");
  }, [playerSrc]);

  useEffect(() => {
    if (!videoEl || !playerSrc || !playerAi?.gcid) return;
    const bag: AiCue[] = [];
    cuesRef.current = bag;
    const onSeeked = () => {
      cutCues(bag, (videoEl.currentTime || 0) * 1000);
      setAiLine(cueAt(bag, (videoEl.currentTime || 0) * 1000));
    };
    videoEl.addEventListener("seeked", onSeeked);
    const detach = attachLiveAi(
      videoEl,
      {
        creds,
        gcid: playerAi.gcid,
        fileId: playerAi.fileId,
        mediaId: playerAi.mediaId,
        url: playerAi.url || playerSrc,
      },
      {
        onCue(cue) {
          mergeCue(bag, cue);
          setAiCount(bag.length);
          setAiLine(cueAt(bag, (videoEl.currentTime || 0) * 1000));
          setAiNote("");
        },
        onDetected: setDetectedLang,
        onLanguages: setLanguages,
        onNote: setAiNote,
      },
    );
    return () => {
      videoEl.removeEventListener("seeked", onSeeked);
      detach();
    };
  }, [videoEl, creds, playerSrc, playerAi?.fileId, playerAi?.gcid, playerAi?.mediaId, playerAi?.url, prefTick]);

  useEffect(() => {
    if (!videoEl || !playerAi?.gcid) return;
    const tick = () => {
      setAiLine(cueAt(cuesRef.current, (videoEl.currentTime || 0) * 1000));
    };
    videoEl.addEventListener("timeupdate", tick);
    videoEl.addEventListener("seeked", tick);
    const timer = window.setInterval(tick, 150);
    return () => {
      window.clearInterval(timer);
      videoEl.removeEventListener("timeupdate", tick);
      videoEl.removeEventListener("seeked", tick);
    };
  }, [videoEl, playerAi?.gcid, playerSrc]);

  const { visible, requestClose } = useClosablePresence(onClose, 180);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  return (
    <div className={`modal-backdrop fixed inset-0 z-[80] grid place-items-center overflow-hidden bg-ink/80 p-3 ${visible ? "is-on" : ""}`} role="dialog" aria-modal="true" aria-label={code || "作品"} onMouseDown={requestClose}>
      <div className={`modal-panel surface-highlight max-h-full w-[min(64rem,calc(100vw-1.5rem))] min-w-0 max-w-full overflow-x-hidden overflow-y-auto rounded-card border border-line bg-panel ${visible ? "is-on" : ""}`} onMouseDown={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-panel px-4 py-3">
          <p className="min-w-0 truncate text-sm text-brass">{code || file?.name || "檔案"}</p>
          {status ? <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ivory">{status}</span> : null}
          {kind ? <span className="text-xs text-mist">{kind}</span> : null}
          {work?.verified ? <span className="text-xs text-mist">已印證</span> : null}
          {busy ? <span className="text-xs text-mist">查詢中</span> : null}
          <button type="button" className="ml-auto grid size-9 place-items-center rounded-lg text-lg text-ivory" aria-label="關閉" onClick={requestClose}>×</button>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <div className="flex items-center gap-1" role="group" aria-label="評分">
            {[1, 2, 3, 4, 5].map((mark) => (
              <button key={mark} type="button" className="grid size-8 place-items-center" aria-label={`${mark} 星`} aria-pressed={score >= mark} onClick={() => onRate(mark)}>
                <Star className={`size-4 ${score >= mark ? "fill-brass text-brass" : "text-mist"}`} strokeWidth={1.75} />
              </button>
            ))}
          </div>
          <button type="button" className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs ${starred ? "border-brass text-brass" : "border-line text-ivory"}`} aria-pressed={starred} onClick={onStar}>
            <Star className={`size-3.5 ${starred ? "fill-brass text-brass" : ""}`} strokeWidth={1.75} />
            {starred ? "已收藏" : "收藏"}
          </button>
        </div>
        <div className="w-full min-w-0 max-w-full overflow-x-hidden p-4">
          {playerRef ? (
            <div className="relative mb-4 overflow-hidden rounded-2xl bg-black">
              <div ref={playerRef} className="relative aspect-video w-full bg-black">
                {playerSrc ? (
                  <MediaVideo
                    url={playerSrc}
                    blob={playerSrc.startsWith("blob:") || playerSrc.startsWith("http://127.0.0.1")}
                    autoPlay
                    className="h-full w-full bg-black"
                    onVideo={setVideoEl}
                  />
                ) : null}
                {aiLine ? (
                  <p className="pointer-events-none absolute inset-x-4 bottom-12 z-10 text-center text-base font-medium text-white" style={{ textShadow: "0 1px 3px #000, 0 0 10px #000" }}>
                    {aiLine}
                  </p>
                ) : null}
              </div>
              {playerSrc && playerAi?.gcid ? (
                <>
                  <button
                    type="button"
                    className="absolute right-2 top-2 z-10 flex h-10 items-center gap-1 rounded-lg bg-black/70 px-3 text-sm text-white"
                    onClick={() => setAiOpen((open) => !open)}
                  >
                    <Captions className="size-4" />
                    字幕
                  </button>
                  <AiSubtitlePopover open={aiOpen} note={aiNote} count={aiCount} detected={detectedLang} languages={languages} onClose={() => setAiOpen(false)} />
                  {aiNote && !aiOpen ? <p className="absolute left-3 top-2 z-10 max-w-[70%] rounded bg-black/70 px-2 py-1 text-xs text-ivory">{aiNote}</p> : null}
                </>
              ) : null}
            </div>
          ) : null}
          {file && !work && !busy ? (
            <FileBrief file={file} tags={tags} onAddTag={onAddTag} onPickTag={onPickTag} poster={poster} onThumb={onThumb} detected={detected} shelf={shelf} onShelf={onShelf} />
          ) : !work ? (
            <div>
              <p className="text-sm text-mist">{busy ? "查詢中" : note || "沒有資料"}</p>
              {results.length ? (
                <div className="mt-3 grid gap-2">
                  {results.map((item) => (
                    <button key={item.code + item.href} type="button" className="flex min-w-0 items-center gap-3 rounded-xl border border-line p-2 text-left" onClick={() => onPick(item.code)}>
                      {item.cover ? <img src={thumb(item.cover)} alt="" className="h-16 w-12 shrink-0 rounded object-cover" /> : null}
                      <span className="min-w-0">
                        <span className="block text-xs text-brass">{item.code}</span>
                        <span className="block truncate text-sm text-ivory">{item.title}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="grid min-w-0 max-w-full gap-4">
              <div className="grid items-start gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
                <div className="overflow-hidden rounded-xl bg-ink">
                  {work.cover ? <img src={thumb(work.cover)} alt="" className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-xs text-mist">沒有封面</div>}
                </div>
                <div className="min-w-0">
                  <p className="text-xs text-mist">標題</p>
                  <p className="mt-1 select-text break-words text-sm leading-6 text-ivory">{work.title}</p>
                  <ShelfPicker detected shelf={shelf} onShelf={onShelf} />
                  <p className="mt-3 text-xs text-mist">番號</p>
                  <p className="mt-1 select-text text-sm text-ivory">{work.code}</p>
                  <p className="mt-3 text-xs text-mist">女優</p>
                  {work.actresses.length ? (
                    <div className="mt-1 flex flex-wrap gap-2">
                      {work.actresses.map((name) => (
                        <button key={name} type="button" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs text-ivory" onClick={() => onPickTag ? onPickTag({ name, type: "女優" }) : onSearch(name)}>{name}</button>
                      ))}
                    </div>
                  ) : null}
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-mist">片商</p>
                      {work.studio ? (
                        <div className="mt-1 flex flex-wrap gap-2">
                          {String(work.studio || "").split(/[/、,，]/).map((part) => part.trim()).filter(Boolean).map((name) => (
                            <button key={name} type="button" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs text-ivory" onClick={() => onPickTag ? onPickTag({ name, type: "片商" }) : onSearch(name)}>{name}</button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-mist">發行日</p>
                      <p className="mt-1 select-text text-sm text-ivory">{work.date}</p>
                    </div>
                  </div>
                  {genreTags.length || tags.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {genreTags.map((name) => (
                        <button key={name} type="button" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs text-ivory" onClick={() => onPickTag ? onPickTag({ name, type: "內容" }) : onSearch(name)}>{name}</button>
                      ))}
                      {tags.filter((tag) => !genreTags.includes(tag.name)).map((tag) => (
                        <button key={tag.id} type="button" className="inline-flex h-8 items-center rounded-full border border-line px-3 text-xs text-ivory" onClick={() => onPickTag?.(tag)}>{tag.type ? `${tag.type} · ${tag.name}` : tag.name}</button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
              <KiteList items={magnets} note={magnetNote} onCopy={onCopy} onSave={onSave} />
              {work.summary ? <p className="min-w-0 break-words text-sm leading-6 text-ivory">{work.summary}</p> : null}
              {work.samples.length ? (
                <div className="flex flex-wrap gap-2">
                  {work.samples.slice(0, 10).map((src) => <img key={src} src={thumb(src)} alt="" className="h-16 w-24 rounded-lg object-cover" />)}
                </div>
              ) : <PreviewStrip file={file} />}
              {work.preview ? <p className="break-all text-xs text-mist">{work.preview}</p> : null}
              {work.comments.length ? (
                <div className="space-y-2">
                  {work.comments.map((comment) => <p key={comment.author + comment.text} className="text-sm text-ivory">{comment.author}：{comment.text}</p>)}
                </div>
              ) : null}
              {owned && onOpenLibrary ? <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm text-ivory" onClick={onOpenLibrary}>查看本地版本</button> : null}
              {hits.length ? (
                <div className="flex flex-wrap gap-2">
                  {hits.map((hit) => {
                    const href = sourceHref(hit.id, code, hit.links?.[0]?.href || "");
                    return (
                      <button key={hit.id} type="button" disabled={!href} className={`h-8 rounded-full border px-3 text-xs disabled:opacity-70 ${hit.ok ? "glass-select" : "border-line text-mist"}`} onClick={() => openSource(href)}>
                        {hit.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KiteList({
  items,
  note,
  onCopy,
  onSave,
}: {
  items: KiteLink[] | null;
  note: string;
  onCopy: (magnet: string) => void;
  onSave: (magnet: string) => void;
}) {
  const groups = (["4K", "1080P", "LTX"] as const).map((quality) => ({
    quality,
    rows: (items ?? []).filter((item) => item.quality === quality),
  }));
  return (
    <div className="min-w-0 max-w-full">
      {items === null ? <p className="text-sm text-mist">搜尋中</p> : null}
      {items ? groups.map((group) => (
        <div key={group.quality} className="mt-3 min-w-0 first:mt-0">
          <p className="text-xs text-ivory">{group.quality}</p>
          {group.rows.length ? group.rows.map((row) => (
            <div key={row.magnet} className="mt-1 w-full min-w-0 max-w-full">
              <p className="truncate text-xs text-mist" title={row.name}>{row.name}{row.size ? ` · ${row.size}` : ""}</p>
              <p className="mt-1 max-w-full select-text font-mono text-[11px] leading-5 text-ivory" style={{ wordBreak: "break-all", overflowWrap: "anywhere" }}>{row.magnet}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" className="h-9 shrink-0 rounded-lg border border-line px-4 text-xs text-ivory" onClick={() => onCopy(row.magnet)}>複製</button>
                <button type="button" className="h-9 shrink-0 rounded-lg border border-line px-4 text-xs text-ivory" onClick={() => onSave(row.magnet)}>存入</button>
              </div>
            </div>
          )) : <p className="mt-1 text-xs text-mist">沒有</p>}
        </div>
      )) : null}
      {note ? <p className="mt-2 text-xs text-mist">{note}</p> : null}
    </div>
  );
}

