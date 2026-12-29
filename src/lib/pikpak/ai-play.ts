import type { Creds } from "@/lib/pikpak/types";
import { desktopBridge } from "@/lib/desktop";
import { canonicalGcid, normalizeNodeUrl, readAiPref, type AiLanguage } from "@/lib/pikpak/ai-subtitle";
import { pikpakAiNode } from "@/lib/pikpak/fns";
import { useShelf } from "@/lib/shelf";

export async function loadAiPlay(input: { creds?: Creds | null; fileId: string; gcid?: string; mediaId?: string; url: string; deferNode?: boolean }) {
  const pref = readAiPref();
  const base = {
    mode: pref.mode,
    nodeUrl: "",
    accessToken: input.creds?.accessToken || "",
    gcid: "",
    fileId: input.fileId,
    mediaId: input.mediaId || input.fileId,
    url: input.url || "",
    targetLanguage: pref.target || "zh-TW",
    sourceLanguage: "",
    supportedLanguages: [] as AiLanguage[],
    error: "",
  };
  if (!input.creds) return { ...base, error: "還沒登入 PikPak。" };
  if (!input.url) return { ...base, error: "沒有影片直鏈。" };
  const gcid = canonicalGcid(input.gcid || "");
  if (!gcid) return { ...base, error: "這部影片沒有 GCID，不能開 AI 字幕。" };
  base.gcid = gcid;
  // Don't delay video launch waiting on /subsrelay/v1/node; desktop ai-subs.cjs resolves it asynchronously right after playback starts.
  if (pref.mode === "off") return base;
  if (input.deferNode !== false && desktopBridge()?.desktop) return base;
  try {
    const node = await pikpakAiNode({ data: { creds: input.creds, gcid } });
    if (node?.creds) {
      useShelf.getState().setCreds(node.creds);
      base.accessToken = node.creds.accessToken || base.accessToken;
    }
    if (!node?.ok || !node.url) {
      return { ...base, error: node?.message || "PikPak 沒有給 AI 字幕節點。" };
    }
    const normalized = normalizeNodeUrl(String(node.url));
    if (!normalized) {
      return { ...base, error: "AI 字幕節點位址不正確。" };
    }
    return {
      ...base,
      nodeUrl: normalized,
      sourceLanguage: String(node.sourceLanguage || ""),
      supportedLanguages: Array.isArray(node.languages) ? (node.languages as AiLanguage[]) : [],
    };
  } catch {
    return { ...base, error: "查詢 PikPak AI 字幕節點失敗。" };
  }
}
