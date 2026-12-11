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

async function getText(url: string) {
  const response = await fetch(url, {
    headers: { "user-agent": UA, accept: "text/html,application/json" },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
  const text = (await response.text()).slice(0, 1_200_000);
  return { status: response.status, text, url: response.url || url };
}

function unique(values: string[]) {
  return [...new Set(values.map((item) => item.trim()).filter(Boolean))];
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

export async function readJavBus(code: string): Promise<SourceHit> {
  try {
    const page = await getText(`https://www.javbus.com/${encodeURIComponent(code)}`);
    if (/driver-verify|Age Verification/i.test(page.text)) return miss("javbus", "JavBus", "index", "需要瀏覽器通過年齡驗證。");
    if (page.status >= 400) return miss("javbus", "JavBus", "index", `回應 ${page.status}。`);
    const title = page.text.match(/<h3>([^<]+)<\/h3>/i)?.[1]?.trim() ?? "";
    const date = page.text.match(/發行日期:<\/span>\s*([^<]+)/)?.[1]?.trim() ?? "";
    const studio = page.text.match(/製作商:[\s\S]{0,160}?<a[^>]*>([^<]+)/)?.[1]?.trim() ?? "";
    const actresses = unique([...page.text.matchAll(/class="star-name[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)/g)].map((item) => item[1] ?? ""));
    const tags = unique([...page.text.matchAll(/\/genre\/[^"]+"[^>]*>([^<]+)/g)].map((item) => item[1] ?? ""));
    const cover = page.text.match(/class="bigImage"[^>]*href="([^"]+)"/)?.[1] ?? "";
    if (!title) return miss("javbus", "JavBus", "index", "頁面上沒有這部。");
    return { id: "javbus", label: "JavBus", role: "index", ok: true, reason: "已讀到", title, date, studio, actresses, tags, cover, links: [{ label: "JavBus", href: page.url }] };
  } catch (error) {
    return miss("javbus", "JavBus", "index", error instanceof Error ? error.message : "沒連上。");
  }
}

export async function readJavDb(code: string): Promise<SourceHit> {
  try {
    const page = await getText(`https://javdb.com/search?q=${encodeURIComponent(code)}&f=all`);
    if (page.status === 403 || /cloudflare|Just a moment/i.test(page.text.slice(0, 800))) return miss("javdb", "JavDB", "index", "被驗證頁擋住。");
    const block = page.text.match(new RegExp(`href="(/v/[^"]+)"[\\s\\S]{0,400}?${code}`, "i"));
    if (!block) return miss("javdb", "JavDB", "index", "搜尋沒有對上這部。");
    const detail = await getText(`https://javdb.com${block[1]}`);
    const title = detail.text.match(/<strong class="current-title">([^<]+)/)?.[1]?.trim() ?? meta(detail.text, "og:title");
    const cover = meta(detail.text, "og:image");
    const date = detail.text.match(/日期:<\/strong>\s*<span class="value">([^<]+)/)?.[1]?.trim() ?? "";
    const studio = detail.text.match(/片商:<\/strong>[\s\S]{0,180}?<a[^>]*>([^<]+)/)?.[1]?.trim() ?? "";
    const actresses = unique([...detail.text.matchAll(/\/actors\/[^"]+"[^>]*>([^<]+)/g)].map((item) => item[1] ?? ""));
    const tags = unique([...detail.text.matchAll(/\/tags\?c=\d+"[^>]*>([^<]+)/g)].map((item) => item[1] ?? ""));
    if (!title) return miss("javdb", "JavDB", "index", "詳情沒有標題。");
    return { id: "javdb", label: "JavDB", role: "index", ok: true, reason: "已讀到", title, cover, date, studio, actresses, tags, links: [{ label: "JavDB", href: detail.url }] };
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
    if (!title || /見つかりません|not found/i.test(title)) return miss("fc2", "FC2 商品頁", "official", "商品頁沒有這部。");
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

const READERS: Record<string, (code: string) => Promise<SourceHit>> = {
  r18: readR18,
  javbus: readJavBus,
  javdb: readJavDb,
  javdatabase: readJavDatabase,
  fc2: readFc2,
};

export function readerFor(id: string) {
  return READERS[id];
}
