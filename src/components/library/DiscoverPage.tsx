import { useEffect, useMemo, useRef, useState } from "react";
import { discoverCatalog, discoverLookup, discoverMagnets } from "@/lib/discover/fns";
import type { KiteLink } from "@/lib/discover/kite";
import type { CatalogChip, CatalogPage, CatalogRelease } from "@/lib/discover/catalog";
import type { LookupResult } from "@/lib/discover/lookup";
import { mergeHits, type SourceHit, type WorkCard } from "@/lib/discover/chain";
import { browserUrl, parseBrowser } from "@/lib/discover/sources";
import { classifyCode } from "@/lib/discover/kind";
import { desktopBridge } from "@/lib/desktop";
import { withAppPrefix } from "@/lib/prefix";
import { useMagnetQueue } from "@/lib/magnet-queue";

const WANT_KEY = "mythical-discover-want";
const EDIT_KEY = "mythical-discover-edits";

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

function applyEdits(work: WorkCard, edits: Record<string, Partial<WorkCard>>) {
  const patch = edits[work.code];
  if (!patch) return work;
  return { ...work, ...patch, code: work.code };
}

function splitList(value: string) {
  return [...new Set(value.split(/[/、,，]/).map((item) => item.trim()).filter(Boolean))];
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

export function DiscoverPage({
  ownedNames,
  onOpenLibrary,
}: {
  ownedNames: string[];
  onOpenLibrary: (code: string) => void;
}) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [release, setRelease] = useState<CatalogRelease>("all");
  const [actress, setActress] = useState<CatalogChip | null>(null);
  const [maker, setMaker] = useState<CatalogChip | null>(null);
  const [genre, setGenre] = useState<CatalogChip | null>(null);
  const [catalog, setCatalog] = useState<CatalogPage | null>(null);
  const [busy, setBusy] = useState(true);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [magnets, setMagnets] = useState<KiteLink[] | null>(null);
  const [magnetCode, setMagnetCode] = useState("");
  const [magnetNote, setMagnetNote] = useState("");
  const magnetGen = useRef(0);
  const pushMagnet = useMagnetQueue((state) => state.push);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [want, setWant] = useState<string[]>(() => (typeof localStorage === "undefined" ? [] : readJson(WANT_KEY, [])));
  const [edits, setEdits] = useState<Record<string, Partial<WorkCard>>>(() => (typeof localStorage === "undefined" ? {} : readJson(EDIT_KEY, {})));
  const owned = useMemo(() => ownedNames.map((name) => name.toUpperCase()), [ownedNames]);

  function ownedOf(code: string) {
    const key = code.toUpperCase();
    if (!key) return false;
    return owned.some((name) => name.includes(key));
  }

  function statusOf(code: string) {
    if (ownedOf(code)) return "已入庫";
    if (want.includes(code)) return "想要";
    return "";
  }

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

  async function run(queryText: string, refresh = false) {
    const textValue = queryText.trim();
    if (!textValue) return;
    const classified = classifyCode(textValue);
    if (classified.kind !== "search" && classified.query) loadMagnets(classified.code);
    setLookupBusy(true);
    setNote(refresh ? "重新走來源鏈。" : "");
    try {
      const loaded = await discoverLookup({ data: { query: textValue, refresh } });
      const next = loaded.mode === "code" ? await withBrowser(loaded) : loaded;
      setResult(next);
      setNote(next.ok ? "" : next.message);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "查詢失敗。");
    } finally {
      setLookupBusy(false);
    }
  }

  function loadMagnets(code: string) {
    const gen = magnetGen.current + 1;
    magnetGen.current = gen;
    setMagnets(null);
    setMagnetCode(code);
    setMagnetNote("");
    void discoverMagnets({ data: { code } }).then((page) => {
      if (magnetGen.current !== gen) return;
      setMagnets(page.items);
      setMagnetNote(page.items.length ? "" : page.message);
    }).catch((error: unknown) => {
      if (magnetGen.current !== gen) return;
      setMagnets([]);
      setMagnetNote(error instanceof Error ? error.message : "紙鶴沒連上。");
    });
  }

  function toggleWant(code: string) {
    setWant((current) => {
      const next = current.includes(code) ? current.filter((item) => item !== code) : [...current, code];
      localStorage.setItem(WANT_KEY, JSON.stringify(next));
      return next;
    });
  }

  function lockField(code: string, field: keyof WorkCard, value: WorkCard[keyof WorkCard], original: WorkCard[keyof WorkCard]) {
    const same = JSON.stringify(value) === JSON.stringify(original);
    const next = { ...edits };
    const patch = { ...next[code] };
    if (same) delete patch[field];
    else patch[field] = value as never;
    if (Object.keys(patch).length) next[code] = patch;
    else delete next[code];
    localStorage.setItem(EDIT_KEY, JSON.stringify(next));
    setEdits(next);
  }

  function pick<T extends CatalogChip>(current: T | null, item: T, set: (value: T | null) => void) {
    set(current?.id === item.id ? null : item);
    setPage(1);
  }

  const raw = result?.work ?? null;
  const work = raw ? applyEdits(raw, edits) : null;
  const releaseIndex = Math.max(0, RELEASES.findIndex((item) => item.id === release));
  const actresses = withSelected(catalog?.actresses ?? [], actress);
  const makers = withSelected(catalog?.makers ?? [], maker);
  const genres = withSelected(catalog?.genres ?? [], genre);
  const totalLabel = (catalog?.total ?? 0).toLocaleString("zh-Hant");

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4 sm:px-4">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = text.trim();
          setQuery(next);
          setPage(1);
          const classified = classifyCode(next);
          if (classified.kind !== "search" && classified.query) void run(classified.code);
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="女優、片商、標籤或番號"
          className="h-11 min-w-0 flex-1 rounded-full border border-line bg-ink px-4 text-sm text-ivory outline-none"
        />
        <button type="submit" className="h-11 rounded-full border border-brass bg-[#3a2e22] px-4 text-sm font-semibold text-brass">
          查找
        </button>
      </form>
      <div className="home-lanes" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: "min(100%, 16rem)" }}>
        <span className="home-lane-glider" style={{ width: "calc((100% - 0.4rem) / 3)", ["--lane" as string]: releaseIndex }} />
        {RELEASES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`home-lane ${release === item.id ? "is-on" : ""}`}
            aria-pressed={release === item.id}
            title={item.id === "latest" ? "最新作" : item.id === "preorder" ? "尚未配信" : "不限發行狀態"}
            onClick={() => { setRelease(item.id); setPage(1); }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {actresses.length ? (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {actresses.map((item) => {
            const on = actress?.id === item.id;
            return (
              <button key={item.id} type="button" className="flex w-16 shrink-0 flex-col items-center gap-1" aria-pressed={on} onClick={() => pick(actress, item, setActress)}>
                <span className={`grid h-12 w-12 place-items-center overflow-hidden rounded-full border bg-ink text-sm text-ivory ${on ? "border-brass" : "border-line"}`}>
                  {item.image ? <img src={thumb(item.image)} alt="" className="h-full w-full object-cover" /> : item.name.slice(0, 1)}
                </span>
                <span className={`w-full truncate text-center text-[11px] ${on ? "text-brass" : "text-mist"}`}>{item.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      {makers.length ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {makers.map((item) => {
            const on = maker?.id === item.id;
            return (
              <button key={item.id} type="button" className={`flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-xs ${on ? "border-brass text-brass" : "border-line text-ivory"}`} aria-pressed={on} onClick={() => pick(maker, item, setMaker)}>
                {item.image ? <img src={thumb(item.image)} alt="" className="h-5 w-5 rounded-full bg-ink object-contain" /> : null}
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
              <button key={item.id} type="button" className={`h-8 rounded-full border px-3 text-xs ${on ? "border-brass text-brass" : "border-line text-ivory"}`} aria-pressed={on} onClick={() => pick(genre, item, setGenre)}>
                {item.name}{item.count ? ` ${item.count}` : ""}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 text-sm text-mist">
        <span>本頁 {catalog?.items.length ?? 0} 部 · DMM 共 {totalLabel} 部</span>
        {busy ? <span>讀取中</span> : null}
        {note ? <span className="text-ivory">{note}</span> : null}
      </div>
      {catalog?.items.length ? (
        <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 ${busy ? "opacity-70" : ""}`}>
          {catalog.items.map((item) => {
            const mark = item.releaseStatus === "PRE_ORDER" ? "預購" : statusOf(item.code);
            return (
              <button
                key={item.id}
                type="button"
                className="min-w-0 text-left"
                onClick={() => { if (item.code) void run(item.code); else setNote("這部沒有番號，沒辦法走來源鏈。"); }}
              >
                <span className="relative block overflow-hidden rounded-xl border border-line bg-ink">
                  {item.cover ? <img src={thumb(item.cover)} alt="" className="aspect-video w-full object-cover" /> : <span className="grid aspect-video place-items-center text-xs text-mist">沒有封面</span>}
                  {mark ? <span className="absolute left-1.5 top-1.5 rounded-full border border-line bg-ink/80 px-2 py-0.5 text-[10px] text-ivory">{mark}</span> : null}
                </span>
                <span className="mt-1 block truncate text-xs text-brass">{item.code || item.actresses[0] || "DMM"}</span>
                <span className="block truncate text-sm text-ivory">{item.title || "沒有標題"}</span>
                <span className="block truncate text-[11px] text-mist">{[item.maker, item.date].filter(Boolean).join(" · ")}</span>
              </button>
            );
          })}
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
      {result?.hits.length ? (
        <div className="flex flex-wrap gap-2">
          {result.hits.map((hit) => {
            const href = sourceHref(hit.id, result.classified.code, hit.links?.[0]?.href || "");
            return (
              <button key={hit.id} type="button" disabled={!href} className={`h-8 rounded-full border px-3 text-xs disabled:opacity-70 ${hit.ok ? "border-brass text-brass" : "border-line text-mist"}`} onClick={() => openSource(href)}>
                {hit.label}
              </button>
            );
          })}
        </div>
      ) : null}
      {work && raw && result ? (
        <article className="grid gap-4 rounded-card border border-line bg-panel p-4 md:grid-cols-[220px_1fr]">
          <div className="overflow-hidden rounded-xl bg-ink">
            {work.cover ? <img src={thumb(work.cover)} alt="" className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-sm text-mist">沒有封面</div>}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-brass">{work.code}</p>
              <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ivory">{statusOf(work.code) || "未追蹤"}</span>
              <span className="text-xs text-mist">{KIND_LABEL[result.classified.kind] ?? result.classified.kind}</span>
              {work.verified ? <span className="text-xs text-mist">已印證</span> : <span className="text-xs text-mist">尚未交叉印證</span>}
              {lookupBusy ? <span className="text-xs text-mist">查詢中</span> : null}
            </div>
            <label className="mt-3 block text-xs text-mist">
              標題
              <input
                value={work.title}
                onChange={(event) => lockField(work.code, "title", event.target.value, raw.title)}
                className="mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none"
              />
            </label>
            <label className="mt-2 block text-xs text-mist">
              女優
              <input
                defaultValue={work.actresses.join("、")}
                key={`${work.code}:actresses:${raw.actresses.join("、")}:${work.actresses.join("、")}`}
                onBlur={(event) => lockField(work.code, "actresses", splitList(event.target.value), raw.actresses)}
                className="mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none"
              />
            </label>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="block text-xs text-mist">
                片商
                <input
                  value={work.studio}
                  onChange={(event) => lockField(work.code, "studio", event.target.value, raw.studio)}
                  className="mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none"
                />
              </label>
              <label className="block text-xs text-mist">
                發行日
                <input
                  value={work.date}
                  onChange={(event) => lockField(work.code, "date", event.target.value, raw.date)}
                  className="mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none"
                />
              </label>
            </div>
            <label className="mt-2 block text-xs text-mist">
              標籤
              <input
                defaultValue={work.tags.join(" / ")}
                key={`${work.code}:tags:${raw.tags.join("/")}:${work.tags.join("/")}`}
                onBlur={(event) => lockField(work.code, "tags", splitList(event.target.value), raw.tags)}
                className="mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none"
              />
            </label>
            {magnetCode === work.code ? (
              <KiteList
                items={magnets}
                note={magnetNote}
                onCopy={(magnet) => void navigator.clipboard.writeText(magnet).then(() => setMagnetNote("已複製磁力。")).catch(() => setMagnetNote("沒有複製。"))}
                onSave={pushMagnet}
              />
            ) : null}
            {work.summary ? <p className="mt-3 text-sm leading-6 text-ivory">{work.summary}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm text-ivory" onClick={() => toggleWant(work.code)}>{want.includes(work.code) ? "移出想要" : "加入想要"}</button>
              {ownedOf(work.code) ? <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm text-ivory" onClick={() => onOpenLibrary(work.code)}>查看本地版本</button> : null}
              <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm text-ivory" onClick={() => void run(work.code, true)}>刮削補全</button>
            </div>
          </div>
          {work.samples.length ? (
            <div className="md:col-span-2">
              <p className="mb-2 text-xs tracking-widest text-brass">樣張</p>
              <div className="flex gap-2 overflow-x-auto">
                {work.samples.slice(0, 8).map((src) => <img key={src} src={thumb(src)} alt="" className="h-24 rounded-lg object-cover" />)}
              </div>
            </div>
          ) : null}
          {work.preview ? <p className="break-all text-sm text-mist md:col-span-2">預覽：{work.preview}</p> : null}
          {work.comments.length ? (
            <div className="md:col-span-2 space-y-2">
              <p className="text-xs tracking-widest text-brass">評論</p>
              {work.comments.map((comment) => <p key={comment.author + comment.text} className="text-sm text-ivory">{comment.author}：{comment.text}</p>)}
            </div>
          ) : null}
        </article>
      ) : null}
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
  const groups = (["4K", "1080P"] as const).map((quality) => ({
    quality,
    rows: (items ?? []).filter((item) => item.quality === quality),
  }));
  return (
    <div className="mt-3">
      <p className="text-xs tracking-widest text-brass">紙鶴</p>
      {items === null ? <p className="mt-2 text-sm text-mist">正在搜 4K 和 1080P。</p> : null}
      {items ? groups.map((group) => (
        <div key={group.quality} className="mt-2">
          <p className="text-xs text-ivory">{group.quality}</p>
          {group.rows.length ? group.rows.map((row) => (
            <div key={row.magnet} className="mt-1">
              <p className="truncate text-xs text-mist" title={row.name}>{row.name}{row.size ? ` · ${row.size}` : ""}</p>
              <div className="mt-1 flex gap-2">
                <input readOnly value={row.magnet} onFocus={(event) => event.currentTarget.select()} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-ink px-2 font-mono text-xs text-ivory outline-none" />
                <button type="button" className="h-9 shrink-0 rounded-lg border border-line px-3 text-xs text-ivory" onClick={() => onCopy(row.magnet)}>複製</button>
                <button type="button" className="h-9 shrink-0 rounded-lg border border-line px-3 text-xs text-ivory" onClick={() => onSave(row.magnet)}>存入</button>
              </div>
            </div>
          )) : <p className="mt-1 text-xs text-mist">沒有</p>}
        </div>
      )) : null}
      {note ? <p className="mt-2 text-xs text-mist">{note}</p> : null}
    </div>
  );
}

