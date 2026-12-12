export type KiteLink = {
  quality: "4K" | "1080P" | "LTX";
  name: string;
  magnet: string;
  size: string;
};

export type KiteResult = {
  ok: boolean;
  code: string;
  message: string;
  items: KiteLink[];
};

const ORIGIN = "https://magnet.kiteyuan.info";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

let device = "";
let token = "";
let tokenUntil = 0;

function deviceId() {
  if (device) return device;
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  device = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return device;
}

async function kitePost(path: string, body: Record<string, unknown>, captcha = "") {
  const payload = captcha ? { ...body, captcha_token: captcha } : body;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
    origin: ORIGIN,
    referer: `${ORIGIN}/`,
    "user-agent": UA,
  };
  if (captcha) headers["x-captcha-token"] = captcha;
  const response = await fetch(`${ORIGIN}/api/v1${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json().catch(() => null) as { error?: string; captcha_token?: string; expires_in?: number; results?: KiteRow[] } | null;
  if (!response.ok) throw new Error(data?.error || `紙鶴回應 ${response.status}。`);
  return data;
}

async function captcha() {
  if (token && Date.now() < tokenUntil - 30000) return token;
  const data = await kitePost("/captcha/init", {
    action: "init",
    client_id: "DEEPSEARCH100-WEB",
    device_id: deviceId(),
    meta: {
      package_name: "magnet.kiteyuan.info",
      timestamp: String(Date.now()),
      client_version: "1.0.0",
    },
  });
  token = String(data?.captcha_token || "");
  tokenUntil = Date.now() + Math.max(60, Number(data?.expires_in) || 300) * 1000;
  if (!token) throw new Error("紙鶴沒有給驗證。");
  return token;
}

type KiteRow = {
  name?: string;
  magnet_url?: string;
  link?: string;
  size?: string;
  search_count?: number;
};

function compact(value: string) {
  return value.replace(/[\u200b\s._-]/g, "").toUpperCase();
}

function qualityOf(name: string): KiteLink["quality"] | "" {
  if (/(?:^|[^a-z0-9])ltx(?:[^a-z0-9]|$)/i.test(name)) return "LTX";
  if (/4\s*k|2160\s*p|uhd/i.test(name)) return "4K";
  if (/1080\s*p?/i.test(name)) return "1080P";
  return "";
}

function take(rows: KiteRow[], code: string, quality: KiteLink["quality"]) {
  const key = compact(code);
  const seen = new Set<string>();
  return rows
    .map((row) => {
      const name = String(row.name || "").replace(/\u200b/g, "").trim();
      const magnet = String(row.magnet_url || row.link || "");
      const hash = magnet.match(/btih:([a-z0-9]+)/i)?.[1]?.toLowerCase() || "";
      return { name, magnet, hash, size: String(row.size || ""), count: Number(row.search_count) || 0 };
    })
    .filter((row) => row.hash && row.magnet.startsWith("magnet:?") && compact(row.name).includes(key) && qualityOf(row.name) === quality && !seen.has(row.hash) && seen.add(row.hash))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((row) => ({ quality, name: row.name, magnet: row.magnet, size: row.size }));
}

function sizeLabel(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 10 || index === 0 ? Math.round(value) : value.toFixed(1)} ${units[index]}`;
}

async function readJson(url: string) {
  const response = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

async function apibay(code: string): Promise<KiteRow[]> {
  const rows = await readJson(`https://apibay.org/q.php?q=${encodeURIComponent(code)}`) as { name?: string; info_hash?: string; size?: string; seeders?: string }[];
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const hash = String(row.info_hash || "");
    if (!hash || /^0+$/.test(hash)) return [];
    const name = String(row.name || code);
    return [{
      name,
      magnet_url: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}`,
      size: sizeLabel(Number(row.size) || 0),
      search_count: Number(row.seeders) || 0,
    }];
  });
}

function decodeXml(value: string) {
  const amp = "&" + "amp;";
  const lt = "&" + "lt;";
  const gt = "&" + "gt;";
  const quot = "&" + "quot;";
  return value.split(amp).join("&").split(lt).join("<").split(gt).join(">").split(quot).join("\"").trim();
}

async function sukebei(code: string): Promise<KiteRow[]> {
  const response = await fetch(`https://sukebei.nyaa.si/?page=rss&q=${encodeURIComponent(code)}&c=2_0&f=0`, {
    headers: { "user-agent": UA, accept: "application/rss+xml,text/xml" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(String(response.status));
  const xml = await response.text();
  return xml.split("<item>").slice(1).flatMap((item) => {
    const title = decodeXml(item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] || "");
    const hash = item.match(/<nyaa:infoHash>([^<]+)<\/nyaa:infoHash>/i)?.[1] || "";
    if (!hash) return [];
    return [{
      name: title,
      magnet_url: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(title || code)}`,
      size: item.match(/<nyaa:size>([^<]+)<\/nyaa:size>/i)?.[1] || "",
      search_count: Number(item.match(/<nyaa:seeders>([^<]+)<\/nyaa:seeders>/i)?.[1] || 0),
    }];
  });
}

async function knaben(code: string): Promise<KiteRow[]> {
  const data = await readJson(`https://api.knaben.org/v2/search?q=${encodeURIComponent(code)}&o=seeders&d=desc&s=30&xxx`) as { hits?: { title?: string; hash?: string; magnetUrl?: string; bytes?: number; seeders?: number }[] };
  return (data.hits ?? []).flatMap((hit) => {
    const name = String(hit.title || code);
    const hash = String(hit.hash || "");
    if (!hash) return [];
    return [{
      name,
      magnet_url: hit.magnetUrl || `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}`,
      size: sizeLabel(Number(hit.bytes) || 0),
      search_count: Number(hit.seeders) || 0,
    }];
  });
}

async function torrentFunk(code: string): Promise<KiteRow[]> {
  const data = await readJson(`https://www.torrentfunk.com/api/search.json?q=${encodeURIComponent(code)}&limit=30`) as { results?: { name?: string; magnet?: string; size?: string; seeds?: number }[] };
  return (data.results ?? []).flatMap((hit) => {
    const name = String(hit.name || code);
    const magnet = String(hit.magnet || "");
    if (!magnet.startsWith("magnet:?")) return [];
    return [{ name, magnet_url: magnet, size: String(hit.size || ""), search_count: Number(hit.seeds) || 0 }];
  });
}

async function torrentsCsv(code: string): Promise<KiteRow[]> {
  const data = await readJson(`https://torrents-csv.com/service/search?q=${encodeURIComponent(code)}&size=30`) as { torrents?: { name?: string; infohash?: string; size_bytes?: number; seeders?: number }[] };
  return (data.torrents ?? []).flatMap((hit) => {
    const name = String(hit.name || code);
    const hash = String(hit.infohash || "");
    if (!hash) return [];
    return [{
      name,
      magnet_url: `magnet:?xt=urn:btih:${hash}&dn=${encodeURIComponent(name)}`,
      size: sizeLabel(Number(hit.size_bytes) || 0),
      search_count: Number(hit.seeders) || 0,
    }];
  });
}

function picked(rows: KiteRow[], code: string) {
  return [...take(rows, code, "4K"), ...take(rows, code, "1080P"), ...take(rows, code, "LTX")];
}

const memory = new Map<string, { at: number; payload: KiteResult }>();

export async function kiteMagnets(code: string): Promise<KiteResult> {
  const key = code.trim().toUpperCase();
  const cached = memory.get(key);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.payload;
  let items: KiteLink[] = [];
  try {
    const pass = await captcha();
    const [four, full, ltx] = await Promise.all([
      kitePost("/magnet/search/local", { query: `${key} 4K`, page: 1, sort_key: "default" }, pass),
      kitePost("/magnet/search/local", { query: `${key} 1080P`, page: 1, sort_key: "default" }, pass),
      kitePost("/magnet/search/local", { query: `${key} LTX`, page: 1, sort_key: "default" }, pass),
    ]);
    items = [...take(four?.results ?? [], key, "4K"), ...take(full?.results ?? [], key, "1080P"), ...take(ltx?.results ?? [], key, "LTX")];
  } catch {
    token = "";
  }
  if (!items.length) {
    for (const load of [apibay, sukebei, knaben, torrentFunk, torrentsCsv]) {
      try {
        items = picked(await load(key), key);
        if (items.length) break;
      } catch { /* 換下一個 */ }
    }
  }
  const payload: KiteResult = { ok: true, code: key, message: "", items };
  memory.set(key, { at: Date.now(), payload });
  return payload;
}
