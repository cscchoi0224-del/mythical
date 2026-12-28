export type AiMode = "off" | "detect" | "translate";

export type AiLanguage = { code: string; name: string };

export type AiCue = {
  startMs: number;
  endMs: number;
  text: string;
  language: string;
};

export type AiServerEvent =
  | { type: "cue"; cue: AiCue }
  | { type: "quota"; exceeded: boolean; limit: number; usage: number; nextResetTime: string }
  | { type: "error"; code: string; description: string; recoverable: boolean }
  | { type: "stop"; reason: string; quotaExceeded: boolean };

export const AI_PREF_KEY = "phoenix-ai-subs";
export const AUDIO_SAMPLE_RATE = 16000;
export const AUDIO_FRAME_MS = 100;
export const AI_LEAD_MS = 10000;
export const DEFAULT_TARGET = "zh-TW";

const PIKPAK_HOSTS = [
  "mypikpak.com",
  "mypikpak.net",
  "mypikpak.me",
  "pikpak.me",
  "pikpakdrive.com",
  "pikpak.cloud",
  "xbase.cloud",
];

const LABELS: Record<string, string> = {
  "zh-TW": "繁體中文",
  "zh-HK": "繁體中文（香港）",
  "zh-Hant": "繁體中文",
  "zh-CN": "簡體中文",
  "zh-Hans": "簡體中文",
  zh: "中文",
  "en-US": "English (United States)",
  "en-GB": "English (United Kingdom)",
  en: "English",
  "ja-JP": "日本語",
  ja: "日本語",
  "ko-KR": "韓文",
  ko: "韓文",
  "es-ES": "西班牙文",
  es: "西班牙文",
  "fr-FR": "法文",
  fr: "法文",
  "de-DE": "德文",
  de: "德文",
  "th-TH": "泰文",
  th: "泰文",
  "vi-VN": "越南文",
  vi: "越南文",
  "id-ID": "印尼文",
  id: "印尼文",
  "pt-BR": "葡萄牙文（巴西）",
  pt: "葡萄牙文",
  ru: "俄文",
  "ru-RU": "俄文",
};

export const FALLBACK_LANGUAGES: AiLanguage[] = [
  { code: "zh-TW", name: "繁體中文" },
  { code: "zh-CN", name: "簡體中文" },
  { code: "en-US", name: "English (United States)" },
  { code: "ja-JP", name: "日本語" },
  { code: "ko-KR", name: "韓文" },
  { code: "es-ES", name: "西班牙文" },
  { code: "fr-FR", name: "法文" },
  { code: "de-DE", name: "德文" },
  { code: "th-TH", name: "泰文" },
  { code: "vi-VN", name: "越南文" },
];

export function languageLabel(code: string, name = "") {
  const clean = String(code || "").trim();
  if (name && name !== clean) return name;
  if (LABELS[clean]) return LABELS[clean];
  const base = clean.split("-")[0] || "";
  if (LABELS[base]) return LABELS[base];
  return clean || "未知語言";
}

export function readAiPref(): { mode: AiMode; target: string } {
  const fallback = { mode: "off" as AiMode, target: DEFAULT_TARGET };
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = JSON.parse(localStorage.getItem(AI_PREF_KEY) || "");
    const mode = raw?.mode === "detect" || raw?.mode === "translate" || raw?.mode === "off" ? raw.mode : "off";
    const target = typeof raw?.target === "string" && raw.target.length <= 32 ? raw.target : DEFAULT_TARGET;
    return { mode, target };
  } catch {
    return fallback;
  }
}

export function writeAiPref(pref: { mode: AiMode; target: string }) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(AI_PREF_KEY, JSON.stringify({ mode: pref.mode, target: pref.target || DEFAULT_TARGET }));
  if (typeof window !== "undefined") window.dispatchEvent(new Event(AI_PREF_KEY));
}

export function canonicalGcid(value: string) {
  const gcid = String(value || "").trim().toUpperCase();
  return /^[A-F0-9]{40}$/.test(gcid) ? gcid : "";
}

export function isPikpakHost(host: string) {
  const clean = String(host || "").trim().toLowerCase();
  if (!clean) return false;
  return PIKPAK_HOSTS.some((domain) => clean === domain || clean.endsWith(`.${domain}`));
}

export function isPikpakMediaUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || url.username || url.password) return "";
  return isPikpakHost(url.hostname) ? url.toString() : "";
}

export function normalizeNodeUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    return "";
  }
  if (url.username || url.password) return "";
  const scheme = url.protocol.replace(":", "");
  if (scheme !== "ws" && scheme !== "wss" && scheme !== "http" && scheme !== "https") return "";
  let host = url.hostname.toLowerCase();
  if (host.includes("subsrelay")) {
    if (host.endsWith(".pikpakdrive.com")) host = `${host.slice(0, -".pikpakdrive.com".length)}.mypikpak.com`;
    else if (host.endsWith(".pikpak.me")) host = `${host.slice(0, -".pikpak.me".length)}.mypikpak.com`;
  }
  if (!isPikpakHost(host)) return "";
  const port = url.port ? `:${url.port}` : "";
  const path = url.pathname && url.pathname !== "/" ? url.pathname : "";
  return `wss://${host}${port}${path}${url.search}`;
}

export function resolveTargetLanguage(requested: string, supported?: AiLanguage[]) {
  const clean = String(requested || "").trim();
  if (!clean) return "";
  if (!Array.isArray(supported) || !supported.length) return clean;
  const list = supported
    .map((item) => String(item?.code || "").trim())
    .filter(Boolean);
  if (!list.length) return clean;
  const findExact = (candidate: string) => {
    const low = candidate.toLowerCase();
    return list.find((code) => code.toLowerCase() === low) || "";
  };
  const exact = findExact(clean);
  if (exact) return exact;
  const low = clean.toLowerCase();
  if (low === "zh-tw" || low === "zh-hk" || low === "zh-hant") {
    for (const alias of ["zh-TW", "zh-Hant", "zh-HK", "zh", "zh-CN", "zh-Hans"]) {
      const hit = findExact(alias);
      if (hit) return hit;
    }
  } else if (low === "zh-cn" || low === "zh-hans" || low === "zh") {
    for (const alias of ["zh", "zh-CN", "zh-Hans"]) {
      const hit = findExact(alias);
      if (hit) return hit;
    }
  }
  const base = low.split("-")[0] || "";
  if (base) {
    const exactBase = findExact(base);
    if (exactBase) return exactBase;
    const prefixHit = list.find((code) => code.toLowerCase().split("-")[0] === base);
    if (prefixHit) return prefixHit;
  }
  return clean;
}

export function humanizeSubsrelayError(input: {
  code?: string;
  description?: string;
  status?: number;
  message?: string;
  inSession?: boolean;
}) {
  const code = String(input.code || "").trim();
  const low = code.toLowerCase();
  const desc = String(input.description || "").trim();
  const status = Number(input.status) || 0;
  if (low === "vip_required") return "AI 字幕需要 PikPak 會員。";
  if (low === "quota_exceeded") {
    return input.inSession ? "AI 字幕額度已用完。" : "AI 字幕正在其他裝置使用，同一帳號同時只能開一處。";
  }
  if (low === "unauthenticated" || low === "unauthorized" || status === 401) {
    return "登入已過期，請重新登入 PikPak。";
  }
  if (low === "invalid_request") return "這部影片不支援 AI 字幕。";
  if (low === "bad_start") {
    return desc ? `AI 字幕拒絕啟動（${desc.slice(0, 120)}）。` : "AI 字幕拒絕啟動這部影片或語言。";
  }
  if (low === "soniox_unavailable") return "PikPak 語音辨識暫時忙碌，正在重試。";
  if (status) {
    const detail = [code, desc].filter(Boolean).join("：").slice(0, 120);
    return detail ? `PikPak AI 字幕拒絕連線（HTTP ${status}，${detail}）。` : `PikPak AI 字幕拒絕連線（HTTP ${status}）。`;
  }
  if (desc) return desc.slice(0, 160);
  if (input.message) return String(input.message).slice(0, 160);
  if (code) return `PikPak AI 字幕暫時不可用（${code}）。`;
  return "沒有連上 PikPak AI 字幕。";
}

export function feedDecision(input: { playbackMs: number; originMs: number; sentMs: number }) {
  const cursor = input.originMs + input.sentMs;
  const ahead = cursor - input.playbackMs;
  if (input.sentMs > 400 && (input.playbackMs + 2000 < input.originMs || input.playbackMs > cursor + 2000)) return "seek" as const;
  if (ahead >= AI_LEAD_MS) return "hold" as const;
  return "run" as const;
}

export function buildStartMessage(input: { gcid: string; mediaId: string; fileId: string; targetLanguage: string }) {
  return JSON.stringify({
    type: "start",
    gcid: canonicalGcid(input.gcid),
    media_id: input.mediaId || input.fileId,
    file_id: input.fileId,
    target_language: input.targetLanguage || "",
    audio_format: "pcm_s16le",
    sample_rate: AUDIO_SAMPLE_RATE,
    num_channels: 1,
  });
}

export function encodeAudioFrame(positionMs: number, pcm: Uint8Array) {
  const header = new TextEncoder().encode(`{"position_ms":${Math.max(0, Math.round(positionMs))}}`);
  const frame = new Uint8Array(2 + header.length + pcm.length);
  frame[0] = (header.length >> 8) & 0xff;
  frame[1] = header.length & 0xff;
  frame.set(header, 2);
  frame.set(pcm, 2 + header.length);
  return frame;
}

function numOf(value: unknown) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function strOf(value: unknown) {
  return typeof value === "string" ? value : "";
}

export function parseServerMessage(text: string): AiServerEvent | null {
  let obj: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const type = strOf(obj.type);
  if (type === "tokens") {
    const tokens = Array.isArray(obj.tokens) ? obj.tokens : [];
    let textOut = "";
    let minStart = Number.POSITIVE_INFINITY;
    let maxEnd = 0;
    let language = "";
    for (const item of tokens) {
      if (!item || typeof item !== "object") continue;
      const token = item as Record<string, unknown>;
      textOut += strOf(token.text);
      if (token.start_ms != null && token.start_ms !== "") {
        const start = numOf(token.start_ms);
        if (start >= 0 && start < minStart) minStart = start;
      }
      if (token.end_ms != null && token.end_ms !== "") {
        const end = numOf(token.end_ms);
        if (end > maxEnd) maxEnd = end;
      }
      if (!language) language = strOf(token.language);
    }
    const combined = textOut.trim();
    if (!combined) return null;
    const startMs = Number.isFinite(minStart) ? minStart : 0;
    return {
      type: "cue",
      cue: { startMs, endMs: Math.max(maxEnd, startMs), text: combined, language },
    };
  }
  if (type === "quota") {
    const quota = obj.quota && typeof obj.quota === "object" ? (obj.quota as Record<string, unknown>) : null;
    if (!quota) return null;
    return {
      type: "quota",
      exceeded: quota.exceeded === true,
      limit: numOf(quota.limit),
      usage: numOf(quota.usage),
      nextResetTime: strOf(quota.next_reset_time),
    };
  }
  if (type === "stop") {
    const reason = strOf(obj.reason);
    return { type: "stop", reason, quotaExceeded: reason === "quota_exceeded" };
  }
  if (type === "error") {
    const code = strOf(obj.error);
    return {
      type: "error",
      code,
      description: strOf(obj.error_description),
      recoverable: code === "soniox_unavailable" || code === "bad_audio_frame" || code === "bad_message",
    };
  }
  return null;
}

export function srtStamp(ms: number) {
  const total = Math.max(0, Math.round(ms));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(millis, 3)}`;
}

export function cuesToSrt(cues: AiCue[]) {
  return cues
    .filter((cue) => cue.text.trim())
    .map((cue, index) => `${index + 1}\n${srtStamp(cue.startMs)} --> ${srtStamp(Math.max(cue.endMs, cue.startMs + 400))}\n${cue.text.trim()}\n`)
    .join("\n");
}

export function mergeCue(cues: AiCue[], rawNext: AiCue) {
  const text = String(rawNext.text || "").trim();
  if (!text) return;
  const startMs = Math.max(0, Math.round(rawNext.startMs || 0));
  const endMs = Math.max(Math.round(rawNext.endMs || 0), startMs + 400);
  const next: AiCue = { startMs, endMs, text, language: rawNext.language || "" };

  let index = 0;
  while (index < cues.length && cues[index].startMs < next.startMs) index += 1;

  for (let i = Math.max(0, index - 1); i <= Math.min(cues.length - 1, index); i += 1) {
    const existing = cues[i];
    if (!existing) continue;
    if (Math.abs(existing.startMs - next.startMs) <= 80) {
      if (existing.text === next.text) {
        existing.endMs = Math.max(existing.endMs, next.endMs);
        if (!existing.language && next.language) existing.language = next.language;
        return;
      }
      if (next.text.startsWith(existing.text) || existing.text.startsWith(next.text)) {
        existing.text = next.text.length >= existing.text.length ? next.text : existing.text;
        existing.endMs = Math.max(existing.endMs, next.endMs);
        if (!existing.language && next.language) existing.language = next.language;
        return;
      }
    }
  }

  if (index > 0 && cues[index - 1].endMs > next.startMs) {
    cues[index - 1].endMs = next.startMs;
  }
  if (index < cues.length && next.endMs > cues[index].startMs) {
    next.endMs = cues[index].startMs;
  }
  cues.splice(index, 0, next);
}

export function cutCues(cues: AiCue[], positionMs: number) {
  const cutoff = Math.max(0, Math.round(positionMs) - 500);
  for (let i = cues.length - 1; i >= 0; i -= 1) {
    if (cues[i].startMs >= cutoff) cues.splice(i, 1);
  }
}

export function cueAt(cues: AiCue[], positionMs: number) {
  if (!cues.length) return "";
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].startMs <= positionMs + 150) lo = mid + 1;
    else hi = mid;
  }
  const hit = lo > 0 ? cues[lo - 1] : null;
  if (!hit) return "";
  const next = lo < cues.length ? cues[lo] : null;
  const maxEnd = next ? Math.min(hit.endMs + 400, next.startMs) : hit.endMs + 700;
  return positionMs >= hit.startMs - 150 && positionMs <= maxEnd ? hit.text : "";
}

