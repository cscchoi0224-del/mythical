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
export const DEFAULT_TARGET = "zh-TW";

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
  "pt-BR": "葡萄牙文（巴西）",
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
}

export function canonicalGcid(value: string) {
  const gcid = String(value || "").trim().toUpperCase();
  return /^[A-F0-9]{40}$/.test(gcid) ? gcid : "";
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
  if (host.endsWith(".pikpakdrive.com")) host = `${host.slice(0, -".pikpakdrive.com".length)}.mypikpak.com`;
  else if (host.endsWith(".pikpak.me")) host = `${host.slice(0, -".pikpak.me".length)}.mypikpak.com`;
  const allowed =
    host === "subsrelay.mypikpak.com" ||
    host.endsWith(".subsrelay.mypikpak.com") ||
    host === "subsrelay.mypikpak.net" ||
    host.endsWith(".subsrelay.mypikpak.net");
  if (!allowed) return "";
  const path = url.pathname && url.pathname !== "/" ? url.pathname : "";
  return `wss://${host}${path}${url.search}`;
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
      const start = numOf(token.start_ms);
      const end = numOf(token.end_ms);
      if (start > 0 && start < minStart) minStart = start;
      if (end > maxEnd) maxEnd = end;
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
    return { type: "error", code, description: strOf(obj.error_description), recoverable: code === "soniox_unavailable" };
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

export function mergeCue(cues: AiCue[], next: AiCue) {
  const last = cues[cues.length - 1];
  if (!last) {
    cues.push(next);
    return;
  }
  const overlap = next.startMs <= last.endMs + 80 && next.startMs >= last.startMs - 200;
  if (!overlap) {
    cues.push(next);
    return;
  }
  if (next.text.startsWith(last.text) || last.text.startsWith(next.text) || next.text.length >= last.text.length) {
    last.text = next.text.length >= last.text.length ? next.text : last.text;
    last.endMs = Math.max(last.endMs, next.endMs);
    if (!last.language && next.language) last.language = next.language;
    return;
  }
  cues.push(next);
}
