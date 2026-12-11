export type KiteLink = {
  quality: "4K" | "1080P";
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

const memory = new Map<string, { at: number; payload: KiteResult }>();

export async function kiteMagnets(code: string): Promise<KiteResult> {
  const key = code.trim().toUpperCase();
  const cached = memory.get(key);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.payload;
  try {
    const pass = await captcha();
    const [four, full] = await Promise.all([
      kitePost("/magnet/search/local", { query: `${key} 4K`, page: 1, sort_key: "default" }, pass),
      kitePost("/magnet/search/local", { query: `${key} 1080P`, page: 1, sort_key: "default" }, pass),
    ]);
    const items = [
      ...take(four?.results ?? [], key, "4K"),
      ...take(full?.results ?? [], key, "1080P"),
    ];
    const payload: KiteResult = {
      ok: true,
      code: key,
      message: items.length ? "" : "紙鶴沒有這部的 4K 或 1080P。",
      items,
    };
    memory.set(key, { at: Date.now(), payload });
    return payload;
  } catch (error) {
    token = "";
    return { ok: false, code: key, message: error instanceof Error ? error.message : "紙鶴沒連上。", items: [] };
  }
}
