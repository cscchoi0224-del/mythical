import type { SourceHit, SourceRole } from "./chain";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function miss(id: string, label: string, role: SourceRole, reason: string): SourceHit {
  return { id, label, role, ok: false, reason };
}

function meta(html: string, key: string) {
  const match = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, "i"))
    ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, "i"));
  return match?.[1]?.replace(/&/g, "&").trim() ?? "";
}

async function getText(url: string, extra?: Record<string, string>) {
  const response = await fetch(url, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/json",
      "accept-language": "zh-TW,zh;q=0.9,ja;q=0.8,en;q=0.7",
      ...extra,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
  const text = (await response.text()).slice(0, 2_000_000);
  return { status: response.status, text, url: response.url || url };
}

function unique(values: string[]) {
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))];
}

function decode(value: string) {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&/g, "&")
    .replace(/"/g, "\"")
    .replace(/&#39;|'/g, "'")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function compactCode(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function panel(html: string, label: string) {
  return html.split("panel-block").slice(1).find((part) => part.includes(`<strong>${label}`)) ?? "";
}

function jstDate(value: string) {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(time);
}

function commentsFrom(value: unknown) {
  const rows = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as { data?: unknown[] }).data)
      ? (value as { data: unknown[] }).data
      : [];
  return rows.slice(0, 6).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const user = row.user && typeof row.user === "object" ? row.user as Record<string, unknown> : {};
    const text = decode(String(row.body ?? row.content ?? row.comment ?? row.text ?? ""));
    if (!text || /^https?:\/\/\S+$/i.test(text)) return [];
    const author = decode(String(row.name ?? user.name ?? row.author ?? "評論")) || "評論";
    return [{ author, text: text.slice(0, 280) }];
  });
}

export async function readR18(code: string): Promise<SourceHit> {
  const slug = code.replace("-", "").toLowerCase();
  const urls = [
    `https://r18.dev/videos/vod/movies/detail/-/dvd_id/${code}/json`,
    `https://r18.dev/videos/vod/movies/detail/-/combine_id/${slug}/json`,
  ];
  for (const url of urls) {
    try {
      const page = await getText(url);
      if (page.status !== 200 || page.text.startsWith("<")) continue;
      const data = JSON.parse(page.text) as { title?: string; actresses?: { name?: string }[]; label?: { name?: string }; release_date?: string; jacket_full_url?: string; gallery_full_first?: { image_full?: string }[] };
      return {
        id: "r18",
        label: "r18.dev",
        role: "official",
        ok: Boolean(data.title),
        reason: data.title ? "已讀到" : "沒有標題",
        title: data.title || "",
        actresses: (data.actresses ?? []).map((item) => item.name || "").filter(Boolean),
        studio: data.label?.name || "",
        date: (data.release_date || "").slice(0, 10),
        cover: data.jacket_full_url || "",
        samples: (data.gallery_full_first ?? []).map((item) => item.image_full || "").filter(Boolean),
        links: [{ label: "r18.dev", href: url }],
      };
    } catch {
      /* 下一個位址 */
    }
  }
  return miss("r18", "r18.dev", "official", "這次沒連上。");
}

export function parseJavBus(html: string, pageUrl: string, code = ""): SourceHit | null {
  if (/driver-verify|Age Verification/i.test(html.slice(0, 1500)) && !html.includes("bigImage")) return null;
  const wanted = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (wanted) {
    const titleTag = decode(html.match(/<title>([^<]+)/i)?.[1] ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const id = decode(html.match(/識別碼:<\/span>\s*<span[^>]*>([^<]+)/)?.[1] ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (id !== wanted && !titleTag.includes(wanted)) return null;
  }
  const title = decode(html.match(/<h3>([^<]+)<\/h3>/i)?.[1] ?? "");
  if (!title) return null;
  const date = decode(html.match(/發行日期:<\/span>\s*([^<]+)/)?.[1] ?? "");
  const studio = decode(html.match(/製作商:[\s\S]{0,200}?<a[^>]*>([^<]+)/)?.[1] ?? "");
  const actresses = unique([...html.matchAll(/class="star-name[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)/g)].map((item) => decode(item[1] ?? "")));
  const genreBlock = html.split(/類別:|类别:/)[1]?.split(/<\/p>/i)[0] ?? "";
  const tags = unique([...genreBlock.matchAll(/\/genre\/[^"]+"[^>]*>([^<]+)/g)].map((item) => decode(item[1] ?? ""))).filter(Boolean);
  const cover = html.match(/class="bigImage"[^>]*href="([^"]+)"/)?.[1] ?? "";
  return { id: "javbus", label: "JavBus", role: "index", ok: true, reason: "已讀到", title, date, studio, actresses, tags, cover, links: [{ label: "JavBus", href: pageUrl }] };
}

export async function readJavBus(code: string): Promise<SourceHit> {
  try {
    const page = await getText(`https://www.javbus.com/${encodeURIComponent(code)}`);
    if (/driver-verify|Age Verification/i.test(page.text) && !page.text.includes("bigImage")) return miss("javbus", "JavBus", "index", "需要本機瀏覽器。");
    if (page.status >= 400) return miss("javbus", "JavBus", "index", `回應 ${page.status}。`);
    const hit = parseJavBus(page.text, page.url, code);
    if (!hit) return miss("javbus", "JavBus", "index", "頁面上沒有這部。");
    return hit;
  } catch (error) {
    return miss("javbus", "JavBus", "index", error instanceof Error ? error.message : "沒連上。");
  }
}

export function parseJavDb(html: string, pageUrl: string, code: string): SourceHit | null {
  const fromTitle = decode(html.match(/<title>([^<]+)/)?.[1] ?? "").replace(/\s*\|\s*JavDB[\s\S]*$/i, "").replace(new RegExp(`^${code}\\s*`, "i"), "").trim();
  const title = fromTitle || decode(html.match(/<strong class="current-title">([^<]+)/)?.[1] ?? "");
  if (!title || !html.toUpperCase().includes(code.toUpperCase())) return null;
  const cast = panel(html, "演員") || panel(html, "演员");
  const females = unique([...cast.matchAll(/actor-female"[^>]*>([^<]+)/g)].map((item) => decode(item[1] ?? "")));
  const actresses = females.length ? females : unique([...cast.matchAll(/\/actors\/[^"]+"[^>]*>([^<]+)/g)].map((item) => decode(item[1] ?? ""))).filter((name) => !/^(有碼|無碼|歐美|動漫|推薦)$/.test(name));
  const tags = unique([...(panel(html, "類別") || panel(html, "类别")).matchAll(/\/tags\?[^"]+"[^>]*>([^<]+)/g)].map((item) => decode(item[1] ?? ""))).filter((name) => !/^(類別|类别|有碼|無碼|歐美|動漫|FC2)$/.test(name));
  const date = (panel(html, "日期").match(/20\d{2}-\d{2}-\d{2}/) ?? [])[0] ?? "";
  const studio = decode((panel(html, "片商").match(/<a[^>]*>([^<]+)/) ?? [])[1] ?? "");
  const cover = html.match(/https:\/\/c\d+\.jdbstatic\.com\/covers\/[^"'\s]+/)?.[0] ?? "";
  const samples = unique([...html.matchAll(/https:\/\/c\d+\.jdbstatic\.com\/samples\/[^"'\s]+_l_\d+\.jpg/g)].map((item) => item[0] ?? ""));
  return { id: "javdb", label: "JavDB", role: "index", ok: true, reason: "已讀到", title, actresses, studio, date, tags, cover, samples, links: [{ label: "JavDB", href: pageUrl }] };
}

export async function readJavDb(code: string): Promise<SourceHit> {
  try {
    const page = await getText(`https://javdb.com/search?q=${encodeURIComponent(code)}&f=all`);
    if (page.status === 403 || /Just a moment|cf-browser-verification/i.test(page.text.slice(0, 1200))) return miss("javdb", "JavDB", "index", "需要本機瀏覽器。");
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const block = page.text.match(new RegExp(`href="(/v/[^"]+)"[\\s\\S]{0,900}?${escaped}`, "i"));
    const detail = block ? await getText(`https://javdb.com${block[1]}`) : page;
    if (detail.status === 403 || /Just a moment|cf-browser-verification/i.test(detail.text.slice(0, 800))) return miss("javdb", "JavDB", "index", "需要本機瀏覽器。");
    const hit = parseJavDb(detail.text, detail.url, code);
    if (!hit) return miss("javdb", "JavDB", "index", block ? "詳情沒有標題。" : "搜尋沒有對上這部。");
    return hit;
  } catch (error) {
    return miss("javdb", "JavDB", "index", error instanceof Error ? error.message : "沒連上。");
  }
}

export async function readJavDatabase(code: string): Promise<SourceHit> {
  try {
    const page = await getText(`https://www.javdatabase.com/movies/${code.toLowerCase()}/`);
    if (page.status >= 400 || /not found/i.test(page.text.slice(0, 1200))) return miss("javdatabase", "JavDatabase", "index", "沒有這部。");
    const titles = [...page.text.matchAll(/property=["']og:title["'][^>]*content=["']([^"']+)["']/gi)].map((item) => item[1] ?? "");
    const title = (titles.sort((left, right) => right.length - left.length)[0] || "").replace(/\s+-\s+JAV Database.*/i, "").trim();
    const cover = meta(page.text, "og:image");
    const studio = page.text.match(/\/studios\/[^"]+"[^>]*rel="tag">([^<]+)/)?.[1]?.trim() ?? "";
    const actresses = unique([...page.text.matchAll(/\/idols\/[^"]+">([^<]+)/g)].map((item) => item[1] ?? ""));
    const tags = unique([...page.text.matchAll(/\/genres\/[^"]+"[^>]*rel="tag">([^<]+)/g)].map((item) => item[1] ?? ""));
    const body = page.text.replace(/<meta\b[^>]*>/gi, "").replace(/<script[\s\S]*?<\/script>/gi, "");
    const date = body.match(/20\d{2}-\d{2}-\d{2}/)?.[0] ?? "";
    if (!title) return miss("javdatabase", "JavDatabase", "index", "頁面上沒有標題。");
    return {
      id: "javdatabase",
      label: "JavDatabase",
      role: "index",
      ok: true,
      reason: "已讀到。這是鏈外暫代，要等第二家索引才算印證。",
      title,
      cover,
      studio,
      actresses,
      tags,
      date,
      links: [{ label: "JavDatabase", href: page.url }],
    };
  } catch (error) {
    return miss("javdatabase", "JavDatabase", "index", error instanceof Error ? error.message : "沒連上。");
  }
}

export async function readFc2(code: string): Promise<SourceHit> {
  const id = code.match(/(\d{5,8})/)?.[1] ?? "";
  if (!id) return miss("fc2", "FC2 商品頁", "official", "沒有商品編號。");
  try {
    const page = await getText(`https://adult.contents.fc2.com/article/${id}/`);
    const title = meta(page.text, "og:title") || page.text.match(/<title>([^<]+)/)?.[1]?.trim() || "";
    if (!title || /見つかりません|not found|找不到|不存在|お探しの/i.test(`${title} ${page.text.slice(0, 1500)}`)) return miss("fc2", "FC2 商品頁", "official", "商品頁沒有這部。");
    const seller = page.text.match(/販売者[\s\S]{0,120}?>([^<]{2,40})</)?.[1]?.trim() ?? "";
    return {
      id: "fc2",
      label: "FC2 商品頁",
      role: "official",
      ok: true,
      reason: "已讀到。賣家不當成片商。",
      title: title.replace(/\s*\|.*$/, "").trim(),
      cover: meta(page.text, "og:image"),
      seller,
      links: [{ label: "FC2", href: page.url }],
    };
  } catch (error) {
    return miss("fc2", "FC2 商品頁", "official", error instanceof Error ? error.message : "沒連上。");
  }
}

const DMM_DETAIL = `query PeachContent($id: ID!) {
  ppvContent(id: $id) {
    id title description makerContentId makerReleasedAt
    maker { name } label { name }
    actresses { name } genres { name }
    packageImage { largeUrl }
    sampleImages { imageUrl }
  }
}`;

const DMM_SEARCH = `query PeachSearch($limit: Int!, $sort: ContentSearchPPVSort!, $queryWord: String) {
  legacySearchPPV(limit: $limit, sort: $sort, queryWord: $queryWord) {
    result { contents { id } }
  }
}`;

async function dmmQuery(query: string, variables: Record<string, unknown>) {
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
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`DMM 回應 ${response.status}。`);
  return response.json() as Promise<{ data?: { ppvContent?: DmmItem | null; legacySearchPPV?: { result?: { contents?: { id?: string }[] } } } }>;
}

type DmmItem = {
  title?: string;
  description?: string;
  makerContentId?: string;
  makerReleasedAt?: string;
  maker?: { name?: string };
  label?: { name?: string };
  actresses?: { name?: string }[];
  genres?: { name?: string }[];
  packageImage?: { largeUrl?: string };
  sampleImages?: { imageUrl?: string }[];
};

function dmmHit(item: DmmItem, code: string, cid: string): SourceHit | null {
  const makerCode = String(item.makerContentId || "");
  if (makerCode && compactCode(makerCode) !== compactCode(code)) return null;
  const title = decode(item.title || "");
  if (!title) return null;
  return {
    id: "dmm",
    label: "DMM / FANZA",
    role: "official",
    ok: true,
    reason: "已讀到",
    title,
    actresses: (item.actresses ?? []).map((row) => row.name || "").filter(Boolean),
    studio: item.label?.name || item.maker?.name || "",
    date: jstDate(item.makerReleasedAt || ""),
    tags: (item.genres ?? []).map((row) => row.name || "").filter(Boolean),
    cover: item.packageImage?.largeUrl || "",
    samples: (item.sampleImages ?? []).map((row) => row.imageUrl || "").filter(Boolean).slice(0, 12),
    summary: decode(item.description || "").slice(0, 360),
    links: [{ label: "DMM", href: `https://video.dmm.co.jp/av/content/?id=${encodeURIComponent(cid)}` }],
  };
}

export async function readDmm(code: string): Promise<SourceHit> {
  const labeled = code.match(/^([A-Z]{2,12})-(\d{2,6})$/i);
  if (!labeled) return miss("dmm", "DMM / FANZA", "official", "這個番號對不上 DMM 商品號。");
  try {
    const guess = `${labeled[1].toLowerCase()}${labeled[2].padStart(5, "0")}`;
    const cids = [guess];
    const first = await dmmQuery(DMM_DETAIL, { id: guess });
    const direct = first.data?.ppvContent ? dmmHit(first.data.ppvContent, code, guess) : null;
    if (direct) return direct;
    const found = await dmmQuery(DMM_SEARCH, { limit: 8, sort: "RELEASE_DATE", queryWord: `${labeled[1]} ${labeled[2]}` });
    for (const row of found.data?.legacySearchPPV?.result?.contents ?? []) {
      if (row.id && !cids.includes(row.id)) cids.push(row.id);
    }
    for (const cid of cids.slice(1, 6)) {
      const next = await dmmQuery(DMM_DETAIL, { id: cid });
      const hit = next.data?.ppvContent ? dmmHit(next.data.ppvContent, code, cid) : null;
      if (hit) return hit;
    }
    return miss("dmm", "DMM / FANZA", "official", "沒有對上的商品。");
  } catch (error) {
    return miss("dmm", "DMM / FANZA", "official", error instanceof Error ? error.message : "沒連上。");
  }
}

type AvWork = {
  work_id?: string;
  title?: string;
  min_date?: string;
  actors?: { name?: string }[];
  tags?: unknown[];
  products?: {
    product_id?: string;
    image_url?: string;
    thumbnail_url?: string;
    date?: string;
    maker?: { name?: string };
    label?: { name?: string };
    sample_image_urls?: unknown[];
    sample_movie_url?: string;
    iteminfo?: { description?: string };
  }[];
};

export function parseAvbase(html: string, pageUrl: string, code: string): SourceHit | null {
  const raw = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return null;
  const works = (JSON.parse(raw) as { props?: { pageProps?: { works?: AvWork[] } } }).props?.pageProps?.works ?? [];
  const work = works.find((item) => String(item.work_id || "").toUpperCase() === code.toUpperCase());
  if (!work?.title) return null;
  const wanted = compactCode(code);
  const product = (work.products ?? []).find((item) => compactCode(item.product_id || "").includes(wanted.replace(/(\d+)$/, (digits) => digits.padStart(5, "0")))) || work.products?.[0];
  const tags = (work.tags ?? []).map((tag) => typeof tag === "string" ? tag : String((tag as { name?: string })?.name || "")).filter(Boolean);
  const samples = (product?.sample_image_urls ?? []).map((item) => typeof item === "string" ? item : String((item as { url?: string; image_url?: string })?.url || (item as { image_url?: string })?.image_url || "")).filter((item) => item.startsWith("http"));
  return {
    id: "avbase",
    label: "AVBase",
    role: "index",
    ok: true,
    reason: "已讀到",
    title: decode(work.title || ""),
    actresses: (work.actors ?? []).map((actor) => actor.name || "").filter(Boolean),
    studio: product?.label?.name || product?.maker?.name || "",
    date: jstDate(String(product?.date || work.min_date || "")),
    tags,
    cover: product?.image_url || product?.thumbnail_url || "",
    samples: samples.slice(0, 12),
    preview: typeof product?.sample_movie_url === "string" ? product.sample_movie_url : "",
    summary: decode(product?.iteminfo?.description || "").slice(0, 360),
    links: [{ label: "AVBase", href: pageUrl }],
  };
}

export async function readAvbase(code: string): Promise<SourceHit> {
  try {
    const url = `https://www.avbase.net/works?q=${encodeURIComponent(code)}`;
    let page = await getText(url, { "accept-language": "ja,en;q=0.8" });
    if (page.status === 403) page = await getText(url, { "accept-language": "ja" });
    if (page.status === 403) return miss("avbase", "AVBase", "index", "需要本機瀏覽器。");
    if (page.status >= 400) return miss("avbase", "AVBase", "index", `回應 ${page.status}。`);
    return parseAvbase(page.text, page.url, code) ?? miss("avbase", "AVBase", "index", "沒有這部。");
  } catch (error) {
    return miss("avbase", "AVBase", "index", error instanceof Error ? error.message : "沒連上。");
  }
}

export async function readFc2Cmadb(code: string): Promise<SourceHit> {
  const id = code.match(/(\d{5,8})/)?.[1] ?? "";
  if (!id) return miss("fc2cmadb", "FC2CMADB", "official", "沒有商品編號。");
  try {
    const page = await getText(`https://fc2cmadb.com/articles/${id}`);
    if (page.status === 404) return miss("fc2cmadb", "FC2CMADB", "official", "沒有這部。");
    if (page.status >= 400) return miss("fc2cmadb", "FC2CMADB", "official", `回應 ${page.status}。`);
    const raw = page.text.match(/<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    if (!raw) return miss("fc2cmadb", "FC2CMADB", "official", "沒有讀到商品資料。");
    const data = JSON.parse(raw) as { props?: { article?: Record<string, unknown>; comments?: unknown } };
    const article = data.props?.article;
    if (!article || String(article.video_id || "") !== id || !article.title) return miss("fc2cmadb", "FC2CMADB", "official", "沒有這部。");
    const tags = Array.isArray(article.tags) ? article.tags.map((tag) => decode(String((tag as { name?: string })?.name || ""))).filter(Boolean) : [];
    const writer = article.writer && typeof article.writer === "object" ? article.writer as { name?: string } : {};
    return {
      id: "fc2cmadb",
      label: "FC2CMADB",
      role: "official",
      ok: true,
      reason: "已讀到。賣家不當成片商。",
      title: decode(String(article.title)),
      date: String(article.release_date || "").slice(0, 10),
      cover: String(article.image_url || ""),
      tags,
      seller: writer.name || "",
      comments: commentsFrom(data.props?.comments ?? article.comments),
      links: [{ label: "FC2CMADB", href: page.url }],
    };
  } catch (error) {
    return miss("fc2cmadb", "FC2CMADB", "official", error instanceof Error ? error.message : "沒連上。");
  }
}

function looseOfficial(id: string, label: string, html: string, pageUrl: string): SourceHit | null {
  if (/Just a moment|cf-browser-verification|age-verify|driver-verify/i.test(html.slice(0, 800))) return null;
  const title = decode(html.match(/<h1[^>]*>([^<]+)/)?.[1] || meta(html, "og:title"));
  if (!title || /not found|見つかりません|找不到|不存在|404/i.test(title)) return null;
  return {
    id,
    label,
    role: "official",
    ok: true,
    reason: "本機瀏覽器讀到。賣家不當成片商。",
    title: title.replace(/\s*\|.*$/, "").trim(),
    cover: meta(html, "og:image"),
    date: html.match(/20\d{2}-\d{2}-\d{2}/)?.[0] || "",
    links: [{ label, href: pageUrl }],
  };
}

export async function readJavten(code: string): Promise<SourceHit> {
  const id = code.match(/(\d{5,8})/)?.[1] ?? "";
  if (!id) return miss("javten", "JAVten", "official", "沒有商品編號。");
  try {
    const page = await getText(`https://javten.com/search?kw=${encodeURIComponent(id)}`);
    if (page.status === 403 || /Just a moment|cloudflare/i.test(page.text.slice(0, 800))) return miss("javten", "JAVten", "official", "需要本機瀏覽器。");
    const found = page.text.match(/https?:\/\/javten\.com\/(?:[a-z]{2}\/)?video\/\d+\/id\d+\/[^"'\s]+/i)?.[0];
    if (!found) return miss("javten", "JAVten", "official", page.status >= 400 ? "需要本機瀏覽器。" : "搜尋沒有這部。");
    const detail = await getText(found.replace(/^http:/, "https:"));
    const hit = looseOfficial("javten", "JAVten", detail.text, detail.url);
    return hit ?? miss("javten", "JAVten", "official", "需要本機瀏覽器。");
  } catch {
    return miss("javten", "JAVten", "official", "需要本機瀏覽器。");
  }
}

export async function readFc2PpvDb(code: string): Promise<SourceHit> {
  const id = code.match(/(\d{5,8})/)?.[1] ?? "";
  if (!id) return miss("fc2ppvdb", "FC2PPV-DB", "official", "沒有商品編號。");
  try {
    const page = await getText(`https://fc2ppv-db.com/ja/videos/${id}`);
    if (page.status === 403 || /age-verify|Just a moment|cloudflare/i.test(`${page.url} ${page.text.slice(0, 600)}`)) {
      return miss("fc2ppvdb", "FC2PPV-DB", "official", "需要本機瀏覽器。");
    }
    const hit = looseOfficial("fc2ppvdb", "FC2PPV-DB", page.text, page.url);
    return hit ?? miss("fc2ppvdb", "FC2PPV-DB", "official", "沒有這部。");
  } catch {
    return miss("fc2ppvdb", "FC2PPV-DB", "official", "需要本機瀏覽器。");
  }
}

export async function readJavArchive(code: string): Promise<SourceHit> {
  try {
    const page = await getText(`https://javarchive.com/search?q=${encodeURIComponent(code)}`);
    const wanted = code.toUpperCase();
    const link = [...page.text.matchAll(/href="([^"]+)"/g)].map((item) => item[1] ?? "").find((href) => {
      try { return decodeURIComponent(href).toUpperCase().includes(wanted); } catch { return href.toUpperCase().includes(wanted); }
    });
    if (!link || /\/search\?/.test(link)) return miss("javarchive", "JavArchive", "official", "搜尋沒有這部。");
    const href = link.startsWith("http") ? link : `https://javarchive.com${link.startsWith("/") ? "" : "/"}${link}`;
    const detail = await getText(href);
    const hit = looseOfficial("javarchive", "JavArchive", detail.text, detail.url);
    if (!hit) return miss("javarchive", "JavArchive", "official", "沒有標題。");
    hit.reason = "已讀到";
    return hit;
  } catch (error) {
    return miss("javarchive", "JavArchive", "official", error instanceof Error ? error.message : "沒連上。");
  }
}

export function parseBrowser(id: string, code: string, html: string, pageUrl: string): SourceHit | null {
  if (id === "javbus") return parseJavBus(html, pageUrl, code);
  if (id === "javdb") return parseJavDb(html, pageUrl, code);
  if (id === "avbase") return parseAvbase(html, pageUrl, code);
  if (id === "javten") return looseOfficial("javten", "JAVten", html, pageUrl);
  if (id === "fc2ppvdb") return looseOfficial("fc2ppvdb", "FC2PPV-DB", html, pageUrl);
  if (id === "javarchive") return looseOfficial("javarchive", "JavArchive", html, pageUrl);
  return null;
}

export function browserUrl(id: string, code: string) {
  const fc2 = code.match(/(\d{5,8})/)?.[1] || "";
  if (id === "javbus") return `https://www.javbus.com/${encodeURIComponent(code)}`;
  if (id === "javdb") return `https://javdb.com/search?q=${encodeURIComponent(code)}&f=all`;
  if (id === "avbase") return `https://www.avbase.net/works?q=${encodeURIComponent(code)}`;
  if (id === "javten" && fc2) return `https://javten.com/search?kw=${encodeURIComponent(fc2)}`;
  if (id === "fc2ppvdb" && fc2) return `https://fc2ppv-db.com/ja/videos/${encodeURIComponent(fc2)}`;
  if (id === "javarchive") return `https://javarchive.com/search?q=${encodeURIComponent(code)}`;
  return "";
}

export async function searchJavDatabase(query: string) {
  const page = await getText(`https://www.javdatabase.com/?s=${encodeURIComponent(query)}`);
  const seen = new Set<string>();
  const cards: { code: string; title: string; cover: string; href: string }[] = [];
  for (const match of page.text.matchAll(/href="https:\/\/www\.javdatabase\.com\/movies\/([a-z0-9-]+)\/"[^>]*>([^<]*)</gi)) {
    const code = (match[1] ?? "").toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    cards.push({ code, title: (match[2] ?? "").trim() || code, cover: "", href: `https://www.javdatabase.com/movies/${match[1]}/` });
    if (cards.length >= 24) break;
  }
  return cards;
}

export async function searchJavDb(query: string) {
  const page = await getText(`https://javdb.com/search?q=${encodeURIComponent(query)}&f=all`);
  const cards: { code: string; title: string; cover: string; href: string }[] = [];
  const seen = new Set<string>();
  const pattern = /<a href="(\/v\/[^"]+)" class="box" title="([^"]*)"[\s\S]*?<img[^>]+src="([^"]+)"[\s\S]*?<strong>([^<]+)<\/strong>/g;
  for (const match of page.text.matchAll(pattern)) {
    const code = decode(match[4] ?? "").toUpperCase();
    if (!/^[A-Z0-9-]{4,}$/.test(code) || seen.has(code)) continue;
    seen.add(code);
    const cover = match[3] ?? "";
    cards.push({ code, title: decode(match[2] ?? "") || code, cover: cover.startsWith("http") ? cover : "", href: `https://javdb.com${match[1]}` });
    if (cards.length >= 24) break;
  }
  return cards;
}

export async function searchAvbase(query: string) {
  const page = await getText(`https://www.avbase.net/works?q=${encodeURIComponent(query)}`);
  const raw = page.text.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return [];
  const works = (JSON.parse(raw) as { props?: { pageProps?: { works?: AvWork[] } } }).props?.pageProps?.works ?? [];
  return works.slice(0, 24).flatMap((work) => {
    const code = String(work.work_id || "").toUpperCase();
    if (!code) return [];
    const product = work.products?.[0];
    return [{ code, title: decode(work.title || "") || code, cover: product?.image_url || product?.thumbnail_url || "", href: `https://www.avbase.net/works?q=${encodeURIComponent(code)}` }];
  });
}

const READERS: Record<string, (code: string) => Promise<SourceHit>> = {
  r18: readR18,
  dmm: readDmm,
  avbase: readAvbase,
  javbus: readJavBus,
  javdb: readJavDb,
  javdatabase: readJavDatabase,
  fc2: readFc2,
  fc2cmadb: readFc2Cmadb,
  fc2ppvdb: readFc2PpvDb,
  javten: readJavten,
  javarchive: readJavArchive,
};

export function readerFor(id: string) {
  return READERS[id];
}
