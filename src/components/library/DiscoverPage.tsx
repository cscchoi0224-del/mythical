import { useMemo, useState } from "react";
import { discoverLookup } from "@/lib/discover/fns";
import type { LookupResult, } from "@/lib/discover/lookup";
import type { WorkCard } from "@/lib/discover/chain";
import { withAppPrefix } from "@/lib/prefix";

const WANT_KEY = "mythical-discover-want";
const EDIT_KEY = "mythical-discover-edits";

type SearchCard = { code: string; title: string; cover: string; href: string };

function readWant(): string[] {
  try { return JSON.parse(localStorage.getItem(WANT_KEY) || "[]") as string[]; } catch { return []; }
}

function readEdits(): Record<string, Partial<WorkCard>> {
  try { return JSON.parse(localStorage.getItem(EDIT_KEY) || "{}") as Record<string, Partial<WorkCard>>; } catch { return {}; }
}

function thumb(url: string) {
  if (!url) return "";
  return withAppPrefix(`/api/thumb?u=${encodeURIComponent(url)}`);
}

function applyEdits(work: WorkCard, edits: Record<string, Partial<WorkCard>>) {
  const patch = edits[work.code];
  if (!patch) return work;
  return { ...work, ...patch, code: work.code };
}

const KIND_LABEL: Record<string, string> = {
  censored: "有碼",
  amateur: "素人",
  uncensored: "無碼",
  fc2: "FC2",
  korean: "韓國",
  search: "搜尋",
};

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
  const [picked, setPicked] = useState<WorkCard | null>(null);
  const [want, setWant] = useState<string[]>(() => (typeof localStorage === "undefined" ? [] : readWant()));
  const [edits, setEdits] = useState<Record<string, Partial<WorkCard>>>(() => (typeof localStorage === "undefined" ? {} : readEdits()));
  const owned = useMemo(() => ownedNames.map((name) => name.toUpperCase()), [ownedNames]);

  function ownedOf(code: string) {
    const key = code.toUpperCase();
    return owned.some((name) => name.includes(key));
  }

  async function run(text: string, refresh = false) {
    const queryText = text.trim();
    if (!queryText) return;
    setBusy(true);
    setNote("");
    setPicked(null);
    try {
      const next = await discoverLookup({ data: { query: queryText, refresh } });
      setResult(next);
      setNote(next.message);
      if (next.work) setPicked(applyEdits(next.work, edits));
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

  function lockTitle(work: WorkCard) {
    const title = window.prompt("鎖定標題。之後重查不會蓋過這段。", work.title);
    if (title == null) return;
    const next = { ...edits, [work.code]: { ...edits[work.code], title } };
    localStorage.setItem(EDIT_KEY, JSON.stringify(next));
    setEdits(next);
    setPicked({ ...work, title });
  }

  const work = picked;
  const status = work ? ownedOf(work.code) ? "已入庫" : want.includes(work.code) ? "想要" : "未追蹤" : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 py-4 sm:px-4">
      <div>
        <p className="text-xs tracking-widest text-brass">探索</p>
        <h2 className="font-display text-2xl text-ivory">庫外作品</h2>
        <p className="mt-1 text-sm text-mist">先判斷番號類型，再沿來源鏈查詢。單一來源失敗不會清掉其他來源。</p>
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
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm outline-none"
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
      {result?.mode === "search" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {result.results.map((card: SearchCard) => (
            <button key={card.code} type="button" className="rounded-card border border-line bg-panel p-3 text-left" onClick={() => { setQuery(card.code); void run(card.code); }}>
              <p className="text-sm text-brass">{card.code}</p>
              <p className="truncate text-sm text-ivory">{card.title}</p>
            </button>
          ))}
        </div>
      ) : null}
      {work ? (
        <article className="grid gap-4 rounded-card border border-line bg-panel p-4 md:grid-cols-[220px_1fr]">
          <div className="overflow-hidden rounded-xl bg-ink">
            {work.cover ? <img src={thumb(work.cover)} alt="" className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-sm text-mist">沒有封面</div>}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-brass">{work.code}</p>
              <span className="rounded-full border border-line px-2 py-0.5 text-xs text-ivory">{status}</span>
              {work.verified ? <span className="text-xs text-mist">已印證</span> : <span className="text-xs text-mist">尚未交叉印證</span>}
            </div>
            <h3 className="mt-1 font-display text-xl text-ivory">{work.title || "沒有標題"}</h3>
            <p className="mt-2 text-sm text-mist">{[work.actresses.join("、") || "女優未填", work.studio || "片商未填", work.date || "日期未填"].join(" · ")}</p>
            {work.tags.length ? <p className="mt-2 text-sm text-ivory">{work.tags.join(" / ")}</p> : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm" onClick={() => toggleWant(work.code)}>{want.includes(work.code) ? "移出想要" : "加入想要"}</button>
              {ownedOf(work.code) ? <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm" onClick={() => onOpenLibrary(work.code)}>查看本地版本</button> : null}
              <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm" onClick={() => void run(work.code, true)}>刮削補全</button>
              <button type="button" className="h-10 rounded-lg border border-line px-3 text-sm" onClick={() => lockTitle(work)}>鎖定標題</button>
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
          {work.preview ? <p className="text-sm text-mist md:col-span-2">預覽：{work.preview}</p> : null}
          {work.comments.length ? (
            <div className="md:col-span-2 space-y-2">
              {work.comments.map((comment) => <p key={comment.author + comment.text} className="text-sm text-ivory">{comment.author}：{comment.text}</p>)}
            </div>
          ) : null}
          {work.links.length ? (
            <div className="flex flex-wrap gap-2 md:col-span-2">
              {work.links.map((link) => <a key={link.href} href={link.href} target="_blank" rel="noreferrer" className="text-sm text-brass">{link.label}</a>)}
            </div>
          ) : null}
        </article>
      ) : null}
    </div>
  );
}
