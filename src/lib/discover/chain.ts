export type SourceRole = "official" | "index";

export type SourceStep = {
  id: string;
  label: string;
  role: SourceRole;
  enabled: boolean;
};

export type SourceHit = {
  id: string;
  label: string;
  role: SourceRole;
  ok: boolean;
  reason: string;
  title?: string;
  actresses?: string[];
  studio?: string;
  seller?: string;
  date?: string;
  tags?: string[];
  cover?: string;
  samples?: string[];
  preview?: string;
  summary?: string;
  comments?: { author: string; text: string }[];
  links?: { label: string; href: string }[];
};

export type WorkCard = {
  code: string;
  title: string;
  actresses: string[];
  studio: string;
  date: string;
  tags: string[];
  cover: string;
  samples: string[];
  preview: string;
  summary: string;
  comments: { author: string; text: string }[];
  links: { label: string; href: string }[];
  verified: boolean;
  note: string;
};

const INDEXES = new Set(["avbase", "javbus", "javdb"]);

export const CHAINS: Record<string, SourceStep[]> = {
  censored: [
    { id: "official", label: "片商官網", role: "official", enabled: false },
    { id: "r18", label: "r18.dev", role: "official", enabled: true },
    { id: "dmm", label: "DMM / FANZA", role: "official", enabled: true },
    { id: "avbase", label: "AVBase", role: "index", enabled: true },
    { id: "javbus", label: "JavBus", role: "index", enabled: true },
    { id: "javdb", label: "JavDB", role: "index", enabled: true },
    { id: "javdatabase", label: "JavDatabase", role: "index", enabled: true },
  ],
  amateur: [
    { id: "mgstage", label: "MGStage", role: "official", enabled: false },
    { id: "amateur-wiki", label: "素人系総合 Wiki", role: "official", enabled: false },
    { id: "av-neme", label: "av_neme", role: "official", enabled: false },
    { id: "avbase", label: "AVBase", role: "index", enabled: true },
    { id: "javbus", label: "JavBus", role: "index", enabled: true },
    { id: "javdb", label: "JavDB", role: "index", enabled: true },
    { id: "r18", label: "r18.dev", role: "official", enabled: true },
    { id: "javdatabase", label: "JavDatabase", role: "index", enabled: true },
  ],
  uncensored: [
    { id: "1pondo", label: "一本道", role: "official", enabled: false },
    { id: "avbase", label: "AVBase", role: "index", enabled: true },
    { id: "javbus", label: "JavBus", role: "index", enabled: true },
    { id: "javdb", label: "JavDB", role: "index", enabled: true },
    { id: "avsox", label: "AVSOX", role: "index", enabled: false },
  ],
  fc2: [
    { id: "javdb", label: "JavDB", role: "index", enabled: true },
    { id: "fc2", label: "FC2 商品頁", role: "official", enabled: true },
    { id: "fc2cmadb", label: "FC2CMADB", role: "official", enabled: true },
    { id: "fc2ppvdb", label: "FC2PPV-DB", role: "official", enabled: true },
    { id: "javten", label: "JAVten", role: "official", enabled: true },
    { id: "javarchive", label: "JavArchive", role: "official", enabled: true },
  ],
};

export function chainFor(kind: string, onePondo: boolean) {
  const steps = (CHAINS[kind] ?? []).map((step) => ({ ...step }));
  if (kind === "uncensored") {
    const official = steps.find((step) => step.id === "1pondo");
    if (official) official.enabled = onePondo;
  }
  return steps;
}

function cleanList(values: string[] | undefined) {
  return [...new Set((values ?? []).map((item) => item.trim()).filter(Boolean))];
}

function pickCover(indexes: SourceHit[]) {
  const covers = indexes.map((hit) => hit.cover ?? "").filter(Boolean);
  return agree(covers) || (covers.length >= 2 ? covers[0] : "");
}

function finish(kind: string, work: WorkCard, hits: SourceHit[]) {
  if (kind === "fc2") work.studio = "";
  const seen = new Set(work.links.map((link) => link.href));
  for (const hit of hits) {
    if (!hit.ok) continue;
    if (!work.samples.length && hit.samples?.length) work.samples = hit.samples.slice(0, 12);
    if (!work.preview && hit.preview) work.preview = hit.preview;
    if (!work.summary && hit.summary) work.summary = hit.summary;
    if (!work.comments.length && hit.comments?.length) work.comments = hit.comments.slice(0, 6);
    if (!work.tags.length && hit.tags?.length) work.tags = cleanList(hit.tags);
    for (const link of hit.links ?? []) {
      if (!link.href || seen.has(link.href)) continue;
      seen.add(link.href);
      work.links.push(link);
    }
  }
  work.actresses = cleanList(work.actresses);
  work.tags = cleanList(work.tags);
  return work;
}

function agree(values: string[]) {
  const counts = new Map<string, { text: string; count: number }>();
  for (const value of values) {
    const key = value.trim().toLowerCase();
    if (!key) continue;
    const hit = counts.get(key);
    if (hit) hit.count += 1;
    else counts.set(key, { text: value.trim(), count: 1 });
  }
  return [...counts.values()].find((item) => item.count >= 2)?.text ?? "";
}

function emptyWork(code: string): WorkCard {
  return {
    code,
    title: "",
    actresses: [],
    studio: "",
    date: "",
    tags: [],
    cover: "",
    samples: [],
    preview: "",
    summary: "",
    comments: [],
    links: [],
    verified: false,
    note: "",
  };
}

function applyOfficial(work: WorkCard, hit: SourceHit) {
  if (!work.title && hit.title) work.title = hit.title;
  if (!work.actresses.length && hit.actresses?.length) work.actresses = cleanList(hit.actresses);
  if (!work.studio && hit.studio) work.studio = hit.studio;
  if (!work.date && hit.date) work.date = hit.date;
  if (!work.tags.length && hit.tags?.length) work.tags = cleanList(hit.tags);
  if (!work.cover && hit.cover) work.cover = hit.cover;
  if (!work.summary && hit.summary) work.summary = hit.summary;
  if (!work.samples.length && hit.samples?.length) work.samples = hit.samples;
  if (!work.preview && hit.preview) work.preview = hit.preview;
  if (!work.comments.length && hit.comments?.length) work.comments = hit.comments;
  work.links.push(...(hit.links ?? []));
}

function coreReady(work: WorkCard) {
  return Boolean(work.title && work.actresses.length && work.studio && work.date);
}

/** 官方齊了就停。索引至少兩家一致才採用，封面要兩張來源互相印證。 */
export function mergeHits(kind: string, code: string, hits: SourceHit[]): WorkCard {
  const work = emptyWork(code);
  const indexes: SourceHit[] = [];
  for (const hit of hits) {
    if (!hit.ok) continue;
    if (hit.role === "official") {
      applyOfficial(work, hit);
      const amateurNeedsName = kind === "amateur" && !work.actresses.length;
      const fc2NeedsMore = kind === "fc2" && (!work.title || !work.cover);
      if (coreReady(work) && !amateurNeedsName && !fc2NeedsMore) {
        work.verified = true;
        work.note = "官方關鍵欄位已齊，後面的來源不再追。";
        return finish(kind, work, hits);
      }
      continue;
    }
    if (hit.role === "index" && (INDEXES.has(hit.id) || hit.id === "javdatabase")) indexes.push(hit);
  }
  const titles = indexes.map((hit) => hit.title ?? "");
  const dates = indexes.map((hit) => hit.date ?? "");
  const studios = indexes.map((hit) => hit.studio ?? "");
  const casts = indexes.map((hit) => cleanList(hit.actresses).join(" / "));
  const agreedTitle = agree(titles);
  const agreedDate = agree(dates);
  const agreedStudio = agree(studios);
  const agreedCast = agree(casts);
  if (agreedTitle) work.title = work.title || agreedTitle;
  if (agreedDate) work.date = work.date || agreedDate;
  if (agreedStudio && kind !== "fc2") work.studio = work.studio || agreedStudio;
  if (agreedCast) work.actresses = work.actresses.length ? work.actresses : agreedCast.split(" / ");
  const agreedCover = pickCover(indexes);
  if (agreedCover) work.cover = work.cover || agreedCover;
  const onlyGaps = Boolean(work.title && work.actresses.length && work.studio && work.date) && (!work.tags.length || !work.cover);
  if (onlyGaps) {
    const first = indexes.find((hit) => (hit.tags?.length || hit.cover));
    if (first) {
      if (!work.tags.length) work.tags = cleanList(first.tags);
      if (!work.cover) work.cover = first.cover || "";
    }
    work.verified = true;
    work.note = "只缺標籤或封面，採用第一家補上的結果。";
    return finish(kind, work, hits);
  }
  const paired = [agreedTitle, agreedDate, agreedStudio, agreedCast].filter(Boolean).length >= 2;
  if (paired) {
    work.verified = true;
    work.note = "綜合索引至少兩家一致。";
  } else if (indexes[0]) {
    const first = indexes[0];
    if (!work.title) work.title = first.title || "";
    if (!work.actresses.length) work.actresses = cleanList(first.actresses);
    if (!work.studio && kind !== "fc2") work.studio = first.studio || "";
    if (!work.date) work.date = first.date || "";
    if (!work.tags.length) work.tags = cleanList(first.tags);
    if (!work.cover) work.cover = first.cover || "";
    work.samples = first.samples ?? [];
    work.links.push(...(first.links ?? []));
    work.verified = false;
    work.note = "目前只有一家索引有資料，尚未交叉印證。";
  }
  return finish(kind, work, hits);
}
