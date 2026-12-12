const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PAGE_SIZE = 18;
const TTL = 5 * 60 * 1000;

const SKIP_GENRE = /^(?:ハイビジョン|4K|8K|HD|サンプル動画|特典付き|セット商品|デジモ|独占配信)$/;

const GENRE_ZH: Record<string, string> = {
  "中出し": "中出",
  "巨乳": "巨乳",
  "人妻": "人妻",
  "熟女": "熟女",
  "美少女": "美少女",
  "痴女": "痴女",
  "素人": "素人",
  "企画": "企劃",
  "キス・接吻": "接吻",
  "スレンダー": "苗條",
  "主観": "主觀視角",
  "美乳": "美乳",
  "不倫": "出軌",
  "寝取り・寝取られ・NTR": "NTR",
  "潮吹き": "潮吹",
  "フェラ": "口交",
  "女子校生": "女學生",
  "制服": "制服",
  "単体作品": "單體",
  "ベスト・総集編": "合集",
  "デビュー作品": "出道",
  "顔射": "顏射",
  "パイズリ": "乳交",
  "騎乗位": "騎乘",
  "淫乱・ハード系": "淫亂",
  "ギャル": "辣妹",
  "お姉さん": "大姊",
  "美尻": "美尻",
  "貧乳・微乳": "貧乳",
  "爆乳": "爆乳",
  "近親相姦": "近親",
  "オナニー": "自慰",
  "盗撮・のぞき": "偷拍",
  "マッサージ": "按摩",
  "辱め": "凌辱",
  "お姉さん系": "大姊",
  "OL": "OL",
  "痴漢": "痴漢",
  "野外・露出": "露出",
  "監禁": "監禁",
  "縛り・緊縛": "緊縛",
  "SM": "SM",
  "アナル": "後庭",
  "乱交": "亂交",
  "3P・4P": "多人",
  "ローション・オイル": "油",
  "汗だく": "出汗",
  "即ハメ": "即插",
  "ポルチオ": "子宮口",
  "女優ベスト・総集編": "女優合集",
  "ドラマ": "劇情",
  "ドキュメンタリー": "紀錄片",
  "アクメ・オーガズム": "高潮",
  "連続アクメ": "連續高潮",
  "絶頂": "絕頂",
  "独占配信": "獨家",
  "配信専用": "網路限定",
  "ハイビジョン": "高畫質",
  "サンプル動画": "預告",
  "特典付き": "特典",
  "セット商品": "套裝",
  "デジモ": "數位馬賽克",
  "4時間以上作品": "四小時以上",
  "イメージビデオ": "寫真",
  "水着": "泳裝",
  "ランジェリー": "內衣",
  "パンスト": "絲襪",
  "コスプレ": "角色扮演",
  "ごっくん": "吞精",
  "イラマチオ": "深喉",
  "手コキ": "手交",
  "足コキ": "足交",
  "クンニ": "舔陰",
  "バック": "後入",
  "正常位": "正常位",
  "駅弁": "抱舉",
  "放尿・お漏らし": "失禁",
  "パイパン": "無毛",
  "美脚": "美腿",
  "清楚": "清純",
  "淫語": "淫語",
  "鬼畜": "鬼畜",
  "レイプ": "強暴",
  "輪姦": "輪姦",
  "調教": "調教",
  "処女": "處女",
  "初体験": "初體驗",
  "女子大生": "女大生",
  "女教師": "女教師",
  "看護婦・ナース": "護士",
  "メイド": "女僕",
  "和服・浴衣": "和服",
  "レズビアン": "女同",
  "レズ": "女同",
  "ハメ撮り": "自拍",
  "ナンパ": "搭訕",
  "電車": "電車",
  "温泉": "溫泉",
  "局部アップ": "特寫",
  "フルハイビジョン": "高清",
  "フルハイビジョン(FHD)": "高清",
  "ハイビジョン(HD)": "高畫質",
  "MGSだけのおまけ映像付き": "附贈影像",
  "おまけ映像付き": "附贈影像",
  "アイドル・芸能人": "偶像藝人",
  "お掃除フェラ": "清理口交",
  "清掃フェラ": "清理口交",
  "オイルプレイ": "精油",
  "ローション": "潤滑液",
  "着物・浴衣": "和服",
  "口内発射": "口內射精",
  "口内射精": "口內射精",
  "紧缚": "緊縛",
  "緊縛": "緊縛",
  "メガネ": "眼鏡",
  "眼鏡": "眼鏡",
  "玩具責め": "玩具調教",
  "おもちゃ責め": "玩具調教",
  "淫語責め": "淫語調教",
  "部活・マネージャー": "社團經理",
  "キャバ嬢・風俗嬢": "酒店妹",
  "風俗嬢": "風俗妹",
  "お風呂": "洗澡",
  "入浴": "洗澡",
  "姉・妹": "姊妹",
  "姉妹": "姊妹",
  "恋愛": "戀愛",
  "恋爱": "戀愛",
  "ラブストーリー": "戀愛",
  "エステ": "美容",
  "エステ・マッサージ": "美容按摩",
  "マッサージ・リフレ": "按摩",
  "リフレ": "按摩",
  "ファン感謝・訪問": "粉絲感謝",
  "オナサポ": "助慰",
  "デカチン・巨根": "巨根",
  "巨根": "巨根",
  "巨乳フェチ": "巨乳癖",
  "おもちゃ": "玩具",
  "オモチャ": "玩具",
  "セクシー": "性感",
  "長身": "高挑",
  "着衣": "穿着",
  "着衣セックス": "穿着",
  "纪录片": "紀錄片",
  "ドキュメント": "紀錄片",
  "护士": "護士",
  "ナース": "護士",
  "内衣": "內衣",
  "4小時以上作品": "四小時以上",
  "HowTo": "教學",
  "ハウツー": "教學",
  "筆おろし": "開苞",
  "筆下ろし": "開苞",
  "各種職業": "各行各業",
  "單體作品": "單體",
  "デート": "約會",
  "風俗": "風俗店",
  "女上位": "女上",
  "拘束": "束縛",
  "後ろから": "後入",
};

export type CatalogRelease = "all" | "latest" | "preorder";

export type CatalogQuery = {
  query: string;
  page: number;
  actressId: string;
  makerId: string;
  genreId: string;
  release: CatalogRelease;
};

export type CatalogChip = { id: string; name: string; count: number; image: string };

export type CatalogItem = {
  id: string;
  code: string;
  title: string;
  cover: string;
  date: string;
  releaseStatus: string;
  actresses: string[];
  maker: string;
};

export type CatalogPage = {
  ok: boolean;
  message: string;
  total: number;
  page: number;
  pageSize: number;
  hasNext: boolean;
  items: CatalogItem[];
  actresses: CatalogChip[];
  makers: CatalogChip[];
  genres: CatalogChip[];
};

type FacetItem = { id?: string; name?: string; count?: number };
type ListRow = {
  id?: string;
  title?: string;
  deliveryStartAt?: string;
  releaseStatus?: string;
  packageImage?: { mediumUrl?: string; largeUrl?: string };
  actresses?: { id?: string; name?: string }[];
  maker?: { id?: string; name?: string };
};

const memory = new Map<string, { at: number; payload: CatalogPage }>();

function empty(message: string, page: number): CatalogPage {
  return { ok: false, message, total: 0, page, pageSize: PAGE_SIZE, hasNext: false, items: [], actresses: [], makers: [], genres: [] };
}

function jstDate(iso: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function chips(items: FacetItem[] | undefined, limit: number, images: Map<string, string>) {
  return (items ?? [])
    .filter((item) => item.id && item.name)
    .slice(0, limit)
    .map((item) => ({
      id: String(item.id),
      name: String(item.name),
      count: Number(item.count) || 0,
      image: images.get(String(item.id)) || "",
    }));
}

async function dmm(query: string, variables: Record<string, unknown>) {
  const response = await fetch("https://api.video.dmm.co.jp/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      origin: "https://video.dmm.co.jp",
      referer: "https://video.dmm.co.jp/",
      "user-agent": UA,
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`DMM 回應 ${response.status}。`);
  return response.json() as Promise<{ errors?: { message?: string }[]; data?: Record<string, unknown> }>;
}

const LIST = `query Catalog($limit: Int!, $offset: Int!, $queryWord: String, $filter: ContentSearchPPVFilterInput) {
  legacySearchPPV(limit: $limit, offset: $offset, sort: DELIVERY_START_DATE, floor: AV, queryWord: $queryWord, filter: $filter) {
    result {
      pageInfo { totalCount hasNext }
      contents {
        id title deliveryStartAt releaseStatus
        packageImage { mediumUrl largeUrl }
        actresses { id name }
        maker { id name }
      }
      facet { ... on PPVContentSearchFacet {
        genre { items { id name count } }
        actress { items { id name count } }
        maker { items { id name count } }
      } }
    }
  }
}`;

function filterOf(input: CatalogQuery) {
  const filter: Record<string, unknown> = {};
  if (input.actressId) filter.actressIds = { ids: [{ id: input.actressId }], op: "AND" };
  if (input.makerId) filter.makerIds = { ids: [{ id: input.makerId }], op: "AND" };
  if (input.genreId) filter.genreIds = { ids: [{ id: input.genreId }], op: "AND" };
  if (input.release === "latest") filter.legacyReleaseStatus = "LATEST_RELEASE";
  if (input.release === "preorder") filter.legacyReleaseStatus = "PRE_ORDER";
  return Object.keys(filter).length ? filter : null;
}

async function decorate(rows: ListRow[], actresses: FacetItem[], makers: FacetItem[]) {
  const codes = rows.map((row) => String(row.id || "")).filter(Boolean).slice(0, PAGE_SIZE);
  const actressIds = actresses.map((item) => String(item.id || "")).filter(Boolean).slice(0, 14);
  const makerIds = makers.map((item) => String(item.id || "")).filter(Boolean).slice(0, 10);
  const fields: string[] = [];
  const variables: Record<string, string> = {};
  codes.forEach((id, index) => {
    variables[`c${index}`] = id;
    fields.push(`c${index}: ppvContent(id: $c${index}) { makerContentId }`);
  });
  actressIds.forEach((id, index) => {
    variables[`a${index}`] = id;
    fields.push(`a${index}: actress(id: $a${index}) { imageUrl }`);
  });
  makerIds.forEach((id, index) => {
    variables[`m${index}`] = id;
    fields.push(`m${index}: maker(id: $m${index}) { imageUrl }`);
  });
  const codeOf = new Map<string, string>();
  const images = new Map<string, string>();
  if (!fields.length) return { codeOf, images };
  const decls = Object.keys(variables).map((key) => `$${key}: ID!`).join(", ");
  const data = await dmm(`query Extra(${decls}) { ${fields.join("\n")} }`, variables);
  const payload = data.data ?? {};
  codes.forEach((id, index) => {
    const code = String((payload[`c${index}`] as { makerContentId?: string } | null)?.makerContentId || "").trim();
    if (code) codeOf.set(id, code.toUpperCase());
  });
  actressIds.forEach((id, index) => {
    const image = String((payload[`a${index}`] as { imageUrl?: string } | null)?.imageUrl || "");
    if (image.startsWith("http")) images.set(id, image);
  });
  makerIds.forEach((id, index) => {
    const image = String((payload[`m${index}`] as { imageUrl?: string } | null)?.imageUrl || "");
    if (image.startsWith("http")) images.set(id, image);
  });
  return { codeOf, images };
}

export function genreLabel(name: string) {
  const raw = String(name || "").trim();
  if (!raw) return "";
  if (GENRE_ZH[raw]) return GENRE_ZH[raw];
  const bare = raw.replace(/[（(][^)）]*[)）]/g, "").trim();
  return GENRE_ZH[bare] || raw;
}

export function localizeTagBook<T extends { tags: { id: string; typeId: string; name: string }[]; films: { tagIds: string[] }[] }>(book: T): T {
  let changed = false;
  const tags = book.tags.map((tag) => ({ ...tag }));
  const drop = new Set<string>();
  const alias = new Map<string, string>();
  for (const tag of tags) {
    const next = genreLabel(tag.name);
    if (!next || next === tag.name) continue;
    changed = true;
    const kept = tags.find((item) => item.typeId === tag.typeId && item.name === next && item.id !== tag.id && !drop.has(item.id));
    if (kept) {
      drop.add(tag.id);
      alias.set(tag.id, kept.id);
    } else {
      tag.name = next;
    }
  }
  if (!changed) return book;
  const films = book.films.map((film) => ({
    ...film,
    tagIds: [...new Set(film.tagIds.map((id) => alias.get(id) || id))].filter((id) => !drop.has(id)),
  }));
  return { ...book, tags: tags.filter((tag) => !drop.has(tag.id)), films };
}

export async function catalog(input: CatalogQuery): Promise<CatalogPage> {
  const page = Math.max(1, Math.min(200, input.page || 1));
  const key = JSON.stringify({ ...input, page });
  const cached = memory.get(key);
  if (cached && Date.now() - cached.at < TTL) return cached.payload;
  try {
    const found = await dmm(LIST, {
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
      queryWord: input.query || null,
      filter: filterOf({ ...input, page }),
    });
    if (found.errors?.length && !found.data?.legacySearchPPV) {
      return empty(found.errors[0]?.message || "DMM 沒有回目錄。", page);
    }
    const result = (found.data?.legacySearchPPV as { result?: { pageInfo?: { totalCount?: number; hasNext?: boolean }; contents?: ListRow[]; facet?: { genre?: { items?: FacetItem[] }; actress?: { items?: FacetItem[] }; maker?: { items?: FacetItem[] } } } })?.result;
    const rows = result?.contents ?? [];
    const genreItems = (result?.facet?.genre?.items ?? [])
      .filter((item) => item.name && !SKIP_GENRE.test(item.name))
      .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0));
    const actressItems = result?.facet?.actress?.items ?? [];
    const makerItems = result?.facet?.maker?.items ?? [];
    let codeOf = new Map<string, string>();
    let images = new Map<string, string>();
    try {
      const extra = await decorate(rows, actressItems, makerItems);
      codeOf = extra.codeOf;
      images = extra.images;
    } catch {
      /* 封面目錄還在，番號和頭像可以下一輪再補。 */
    }
    const payload: CatalogPage = {
      ok: true,
      message: "",
      total: Number(result?.pageInfo?.totalCount) || 0,
      page,
      pageSize: PAGE_SIZE,
      hasNext: Boolean(result?.pageInfo?.hasNext),
      items: rows.map((row) => ({
        id: String(row.id || ""),
        code: codeOf.get(String(row.id || "")) || "",
        title: String(row.title || "").trim(),
        cover: row.packageImage?.largeUrl || row.packageImage?.mediumUrl || "",
        date: jstDate(String(row.deliveryStartAt || "")),
        releaseStatus: String(row.releaseStatus || ""),
        actresses: (row.actresses ?? []).map((item) => item.name || "").filter(Boolean),
        maker: row.maker?.name || "",
      })),
      actresses: chips(actressItems, 16, images),
      makers: chips(makerItems, 12, images),
      genres: chips(genreItems, 18, images).map((item) => ({ ...item, name: genreLabel(item.name) })),
    };
    memory.set(key, { at: Date.now(), payload });
    if (memory.size > 48) {
      const oldest = [...memory.entries()].sort((a, b) => a[1].at - b[1].at)[0]?.[0];
      if (oldest) memory.delete(oldest);
    }
    return payload;
  } catch (error) {
    return empty(error instanceof Error ? error.message : "沒連上 DMM。", page);
  }
}
