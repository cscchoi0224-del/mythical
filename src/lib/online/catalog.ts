export type OnlineCard = {
  title: string;
  href: string;
  cover: string;
  source: "missav" | "jable";
};

const PAGES: { source: OnlineCard["source"]; url: string }[] = [
  { source: "missav", url: "https://missav.ws/cn/new" },
  { source: "missav", url: "https://missav.ai/cn/new" },
  { source: "jable", url: "https://jable.tv/latest-updates/" },
  { source: "jable", url: "https://jable.tv/new/" },
];

function clean(value: string) {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function wanted(source: OnlineCard["source"], href: string) {
  try {
    const url = new URL(href);
    const last = url.pathname.split("/").filter(Boolean).pop() || "";
    if (source === "jable") return /(^|\.)jable\.tv$/i.test(url.hostname) && /^\/videos\/[^/]+\/?$/i.test(url.pathname);
    if (!/missav\./i.test(url.hostname)) return false;
    if (/^(new|search|actresses|actress|genres|makers|tags|login|vip|dm\d+)$/i.test(last)) return false;
    return /[a-z0-9]{2,12}-\d{2,6}/i.test(last);
  } catch {
    return false;
  }
}

export function parseCatalog(html: string, base: string, source: OnlineCard["source"]) {
  const out: OnlineCard[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    let href = "";
    try { href = new URL(match[1], base).href; } catch { continue; }
    if (!wanted(source, href) || seen.has(href)) continue;
    const block = match[2];
    const img = block.match(/(?:data-src|data-original|src)=["']([^"']+)["']/i);
    const alt = block.match(/alt=["']([^"']+)["']/i);
    const title = clean(alt?.[1] || block).slice(0, 180);
    if (title.length < 2 || /^https?:/i.test(title)) continue;
    let cover = "";
    try { cover = img?.[1] ? new URL(img[1], base).href : ""; } catch { cover = ""; }
    if (cover.startsWith("data:")) cover = "";
    seen.add(href);
    out.push({ title, href, cover, source });
    if (out.length >= 48) break;
  }
  return out;
}

export async function readOnlineCatalog() {
  const found: OnlineCard[] = [];
  const got = new Set<string>();
  for (const page of PAGES) {
    if (got.has(page.source)) continue;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      const response = await fetch(page.url, {
        signal: ctrl.signal,
        redirect: "follow",
        headers: {
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "accept-language": "zh-TW,zh;q=0.9,en;q=0.6",
          accept: "text/html",
        },
      });
      if (!response.ok) continue;
      const html = await response.text();
      const cards = parseCatalog(html, page.url, page.source);
      if (!cards.length) continue;
      got.add(page.source);
      found.push(...cards);
    } catch {
      /* 下一個位址 */
    } finally {
      clearTimeout(timer);
    }
  }
  return found;
}
