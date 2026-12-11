import { useMemo, useState } from "react";
import { discoverLookup } from "@/lib/discover/fns";
import type { LookupResult } from "@/lib/discover/lookup";
import { mergeHits, type SourceHit, type WorkCard } from "@/lib/discover/chain";
import { browserUrl, parseBrowser } from "@/lib/discover/sources";
import { desktopBridge } from "@/lib/desktop";
import { withAppPrefix } from "@/lib/prefix";

const WANT_KEY = "mythical-discover-want";
const EDIT_KEY = "mythical-discover-edits";
const SHELF_KEY = "mythical-discover-shelf";

type ShelfCard = WorkCard & { kind: string };

function readJson<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || "") as T; } catch { return fallback; }
}

function thumb(url: string) {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  return withAppPrefix(`/api/thumb?u=${encodeURIComponent(url)}`);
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

export function DiscoverPage({
  ownedNames,
  onOpenLibrary,
}: {
  ownedNames: string[];
  onOpenLibrary: (code: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [pickedCode, setPickedCode] = useState("");
  const [want, setWant] = useState<string[]>(() => (typeof localStorage === "undefined" ? [] : readJson(WANT_KEY, [])));
  const [edits, setEdits] = useState<Record<string, Partial<WorkCard>>>(() => (typeof localStorage === "undefined" ? {} : readJson(EDIT_KEY, {})));
  const [shelf, setShelf] = useState<ShelfCard[]>(() => (typeof localStorage === "undefined" ? [] : readJson(SHELF_KEY, [])));
  const [kind, setKind] = useState("all");
  const [year, setYear] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [actress, setActress] = useState("");
  const [studio, setStudio] = useState("");
  const [tag, setTag] = useState("");
  const owned = useMemo(() => ownedNames.map((name) => name.toUpperCase()), [ownedNames]);

  function ownedOf(code: string) {
    const key = code.toUpperCase();
    return owned.some((name) => name.includes(key));
  }

  function statusOf(code: string) {
    if (ownedOf(code)) return "已入庫";
    if (want.includes(code)) return "想要";
    return "未追蹤";
  }

  function remember(card: ShelfCard) {
    setShelf((current) => {
      const next = [card, ...current.filter((item) => item.code !== card.code)].slice(0, 60);
      localStorage.setItem(SHELF_KEY, JSON.stringify(next));
      return next;
    });
  }

  async function run(text: string, refresh = false) {
    const queryText = text.trim();
    if (!queryText) return;
    setBusy(true);
    setNote(refresh ? "重新走來源鏈。" : "");
    try {
      const loaded = await discoverLookup({ data: { query: queryText, refresh } });
      const next = loaded.mode === "code" ? await withBrowser(loaded) : loaded;
      setResult(next);
      setNote(next.message);
      if (next.work) {
        remember({ ...next.work, kind: next.classified.kind });
        setPickedCode(next.work.code);
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : "查詢失敗。");
    } finally {
      setBusy(false);
    }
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

  const years = [...new Set(shelf.map((item) => item.date.slice(0, 4)).filter((item) => /20\d{2}/.test(item)))].sort().reverse();
  const visible = shelf.filter((item) => {
    if (kind !== "all" && item.kind !== kind) return false;
    if (year !== "all" && !item.date.startsWith(year)) return false;
    if (statusFilter !== "all" && statusOf(item.code) !== statusFilter) return false;
    if (actress && !item.actresses.some((name) => name.toLowerCase().includes(actress.trim().toLowerCase()))) return false;
    if (studio && !item.studio.toLowerCase().includes(studio.trim().toLowerCase())) return false;
    if (tag && !item.tags.some((name) => name.toLowerCase().includes(tag.trim().toLowerCase()))) return false;
    return true;
  });
  const raw = shelf.find((item) => item.code === pickedCode) ?? null;
  const work = raw ? applyEdits(raw, edits) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4 sm:px-4">
      <div>
        <p className="text-xs tracking-widest text-brass">探索</p>
        <h2 className="font-display text-2xl text-ivory">庫外作品</h2>
        <p className="mt-1 text-sm text-mist">先判斷番號類型，再沿來源鏈查詢。一家失敗不會清掉其他家。手動改過的欄位會鎖住。</p>
      </div>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(query);
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="番號、女優、片商或標籤"
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none"
        />
        <button type="submit" disabled={busy} className="h-11 rounded-lg border border-brass bg-[#3a2e22] px-4 text-sm font-semibold text-brass disabled:opacity-50">
          {busy ? "查詢中" : "查詢"}
        </button>
      </form>
      {result ? (
        <p className="text-sm text-mist">
          {KIND_LABEL[result.classified.kind] ?? result.classified.kind}
          {result.classified.code ? ` · ${result.classified.code}` : ""}
          {` · ${result.classified.reason}`}
        </p>
      ) : null}
      {note ? <p className="text-sm text-ivory">{note}</p> : null}
      {result?.hits.length ? (
        <div className="flex flex-wrap gap-2">
          {result.hits.map((hit) => (
            <span key={hit.id} className={`rounded-full border px-2 py-1 text-xs ${hit.ok ? "border-brass text-brass" : "border-line text-mist"}`} title={hit.reason}>
              {hit.label} · {hit.ok ? "有資料" : hit.reason}
            </span>
          ))}
        </div>
      ) : null}
      {result?.mode === "search" && result.results.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {result.results.map((card) => (
            <button key={card.href + card.code} type="button" className="flex gap-3 rounded-card border border-line bg-panel p-3 text-left" onClick={() => { setQuery(card.code); void run(card.code); }}>
              {card.cover ? <img src={thumb(card.cover)} alt="" className="h-16 w-28 rounded-lg object-cover" /> : null}
              <span className="min-w-0">
                <span className="block text-sm text-brass">{card.code}</span>
                <span className="block truncate text-sm text-ivory">{card.title}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-3">
        <select value={kind} onChange={(event) => setKind(event.target.value)} className="h-11 rounded-lg border border-line bg-ink px-3 text-sm text-ivory" aria-label="類型">
          <option value="all">全部類型</option>
          <option value="censored">有碼</option>
          <option value="amateur">素人</option>
          <option value="uncensored">無碼</option>
          <option value="fc2">FC2</option>
        </select>
        <select value={year} onChange={(event) => setYear(event.target.value)} className="h-11 rounded-lg border border-line bg-ink px-3 text-sm text-ivory" aria-label="發行年份">
          <option value="all">全部年份</option>
          {years.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-11 rounded-lg border border-line bg-ink px-3 text-sm text-ivory" aria-label="狀態">
          <option value="all">全部狀態</option>
          <option value="已入庫">已入庫</option>
          <option value="想要">想要</option>
          <option value="未追蹤">未追蹤</option>
        </select>
        <input value={actress} onChange={(event) => setActress(event.target.value)} placeholder="女優" className="h-11 rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none" />
        <input value={studio} onChange={(event) => setStudio(event.target.value)} placeholder="片商" className="h-11 rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none" />
        <input value={tag} onChange={(event) => setTag(event.target.value)} placeholder="標籤" className="h-11 rounded-lg border border-line bg-ink px-3 text-sm text-ivory outline-none" />
      </div>
      {visible.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((card) => {
            const shown = applyEdits(card, edits);
            const active = card.code === pickedCode;
            return (
              <button key={card.code} type="button" className={`flex gap-3 rounded-card border bg-panel p-3 text-left ${active ? "border-brass" : "border-line"}`} onClick={() => setPickedCode(card.code)}>
                {shown.cover ? <img src={thumb(shown.cover)} alt="" className="h-20 w-32 shrink-0 rounded-lg object-cover" /> : <span className="grid h-20 w-32 shrink-0 place-items-center rounded-lg bg-ink text-xs text-mist">沒有封面</span>}
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-brass">{shown.code}</span>
                    <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ivory">{statusOf(shown.code)}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm text-ivory">{shown.title || "沒有標題"}</span>
                  <span className="mt-1 block truncate text-xs text-mist">{[shown.actresses.join("、") || "女優未填", shown.studio || "片商未填", shown.date || "日期未填"].join(" · ")}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-mist">還沒有對得上的探索紀錄。查一個番號後會留在這裡，方便按類型、女優、片商、標籤和年份篩。</p>
      )}
      {work && raw ? (
        <article className="grid gap-4 rounded-card border border-line bg-panel p-4 md:grid-cols-[220px_1fr]">
          <div className="overflow-hidden rounded-xl bg-ink">
            {work.cover ? <img src={thumb(work.cover)} alt="" className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-sm text-mist">沒有封面</div>}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-brass">{work.code}</p>
              <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ivory">{statusOf(work.code)}</span>
              <span className="text-xs text-mist">{KIND_LABEL[raw.kind] ?? raw.kind}</span>
              {work.verified ? <span className="text-xs text-mist">已印證</span> : <span className="text-xs text-mist">尚未交叉印證</span>}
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
          {work.links.length ? (
            <div className="flex flex-wrap gap-3 md:col-span-2">
              {work.links.map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer" className="text-sm text-brass">{link.label}</a>)}
            </div>
          ) : null}
        </article>
      ) : null}
    </div>
  );
}
