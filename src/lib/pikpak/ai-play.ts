import type { Creds } from "@/lib/pikpak/types";
import { canonicalGcid, readAiPref } from "@/lib/pikpak/ai-subtitle";
import { pikpakAiNode } from "@/lib/pikpak/fns";

export async function loadAiPlay(input: { creds?: Creds | null; fileId: string; gcid?: string; mediaId?: string; url: string }) {
  const pref = readAiPref();
  if (pref.mode === "off" || !input.creds || !input.url) return null;
  const gcid = canonicalGcid(input.gcid || "");
  if (!gcid) return null;
  const node = await pikpakAiNode({ data: { creds: input.creds, gcid } });
  if (!node?.ok || !node.url) return null;
  const token = node.creds?.accessToken || input.creds.accessToken;
  return {
    mode: pref.mode,
    nodeUrl: node.url as string,
    accessToken: token,
    gcid,
    fileId: input.fileId,
    mediaId: input.mediaId || input.fileId,
    url: input.url,
    targetLanguage: pref.mode === "translate" ? pref.target : "",
    sourceLanguage: (node.sourceLanguage as string) || "",
  };
}
