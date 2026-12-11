import { chainFor, mergeHits, type SourceHit, type WorkCard } from "./chain";
import { classifyCode, type Classified } from "./kind";
import { readerFor, searchAvbase, searchJavDatabase, searchJavDb } from "./sources";

export type LookupResult = {
  ok: boolean;
  mode: "code" | "search";
  classified: Classified;
  work: WorkCard | null;
  hits: SourceHit[];
  results: { code: string; title: string; cover: string; href: string }[];
  message: string;
};

const memory = new Map<string, { at: number; payload: LookupResult }>();
const TTL = 6 * 60 * 60 * 1000;

function skipped(step: { id: string; label: string; role: SourceHit["role"] }, reason: string): SourceHit {
  return { id: step.id, label: step.label, role: step.role, ok: false, reason };
}

function chainDone(kind: string, work: WorkCard) {
  if (!work.title || !work.actresses.length || !work.date) return false;
  if (kind === "fc2") return Boolean(work.cover);
  return Boolean(work.studio) && work.verified;
}

export async function lookup(raw: string, options?: { refresh?: boolean }): Promise<LookupResult> {
  const classified = classifyCode(raw);
  const key = `${classified.kind}:${classified.code}`.toLowerCase();
  const cached = memory.get(key);
  if (!options?.refresh && cached && Date.now() - cached.at < TTL) return cached.payload;
  if (!classified.query) {
    const payload: LookupResult = { ok: false, mode: "code", classified, work: null, hits: [], results: [], message: classified.reason };
    return payload;
  }
  if (classified.kind === "search") {
    try {
      const settled = await Promise.allSettled([
        searchJavDatabase(classified.code),
        searchJavDb(classified.code),
        searchAvbase(classified.code),
      ]);
      const seen = new Set<string>();
      const results = settled.flatMap((item) => item.status === "fulfilled" ? item.value : []).filter((card) => {
        const key = card.code.toUpperCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 24);
      const payload: LookupResult = {
        ok: results.length > 0,
        mode: "search",
        classified,
        work: null,
        hits: [],
        results,
        message: results.length ? `找到 ${results.length} 筆。點番號再走來源鏈。` : "沒有找到對得上的作品。",
      };
      if (results.length) memory.set(key, { at: Date.now(), payload });
      return payload;
    } catch (error) {
      return { ok: false, mode: "search", classified, work: null, hits: [], results: [], message: error instanceof Error ? error.message : "搜尋失敗。" };
    }
  }
  const steps = chainFor(classified.kind, classified.onePondo);
  const hits: SourceHit[] = [];
  let halt = false;
  for (const step of steps) {
    if (halt) {
      hits.push(skipped(step, "關鍵欄位已齊，不再追。"));
      continue;
    }
    if (!step.enabled) {
      hits.push(skipped(step, "尚未接入。"));
      continue;
    }
    const read = readerFor(step.id);
    if (!read) {
      hits.push(skipped(step, "尚未接入。"));
      continue;
    }
    try {
      hits.push(await read(classified.code));
    } catch (error) {
      hits.push(skipped(step, error instanceof Error ? error.message : "這個來源失敗。"));
    }
    if (chainDone(classified.kind, mergeHits(classified.kind, classified.code, hits))) halt = true;
  }
  const work = mergeHits(classified.kind, classified.code, hits);
  const ok = Boolean(work.title || work.cover);
  const payload: LookupResult = {
    ok,
    mode: "code",
    classified,
    work: ok ? work : null,
    hits,
    results: [],
    message: ok ? work.note || classified.reason : "這條來源鏈沒有拿到可用資料。",
  };
  if (ok) memory.set(key, { at: Date.now(), payload });
  return payload;
}
