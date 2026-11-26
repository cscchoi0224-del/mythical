import { gcidOf } from "@/lib/gcid";
import { parseShare } from "@/lib/files";
import { putOss } from "@/lib/oss-upload";
import { pikpakBeginUpload, pikpakOfflineSave, pikpakShareOpen, pikpakShareSave } from "@/lib/pikpak/fns";
import { preferredFolder, useShelf } from "@/lib/shelf";
import { originalFile, sendToPikPak } from "@/lib/mist/tg";

function magnetsOf(text: string) {
  return [...text.matchAll(/magnet:\?[^\s]+/g)].map((match) => match[0]);
}

function sharesOf(text: string) {
  return [...text.matchAll(/https?:\/\/(?:[\w.-]+\.)?mypikpak\.(?:com|net)\/s\/[^\s]+/g)].map((match) => match[0].replace(/[),，。]+$/u, ""));
}

function credsNow() {
  const creds = useShelf.getState().creds;
  if (!creds) throw new Error("請先在 Phoenix 登入 PikPak");
  return creds;
}

export async function deliverToPikPak(key: string, id: number, text: string) {
  const folder = preferredFolder("");
  if (!folder) {
    await sendToPikPak(key, id, text);
    return "已發送到 PikPak";
  }
  const creds = credsNow();
  const magnets = magnetsOf(text);
  const shares = sharesOf(text);
  const file = await originalFile(key, id);
  if (!magnets.length && !shares.length && !file) {
    await sendToPikPak(key, id, text);
    return "已發送到 PikPak";
  }
  for (const url of magnets) {
    const saved = await pikpakOfflineSave({ data: { creds: useShelf.getState().creds ?? creds, url, parentId: folder } });
    if (saved.creds) useShelf.getState().setCreds(saved.creds);
    if (!saved.ok) throw new Error(saved.message || "磁力沒有保存。");
  }
  for (const url of shares) {
    const parsed = parseShare(url);
    if (!parsed) continue;
    const opened = await pikpakShareOpen({ data: { creds: useShelf.getState().creds ?? creds, shareId: parsed.shareId, passCode: parsed.passCode } });
    if (opened.creds) useShelf.getState().setCreds(opened.creds);
    if (!opened.ok) throw new Error(opened.message || "沒有打開分享。");
    const ids = (opened.files ?? []).map((item: { id?: string }) => item.id).filter(Boolean).slice(0, 100);
    if (!ids.length) throw new Error("分享裡沒有可保存的檔案。");
    const saved = await pikpakShareSave({
      data: {
        creds: useShelf.getState().creds ?? creds,
        shareId: parsed.shareId,
        passCodeToken: opened.passCodeToken || "",
        fileIds: ids,
        parentId: folder,
      },
    });
    if (saved.creds) useShelf.getState().setCreds(saved.creds);
    if (!saved.ok) throw new Error(saved.message || "分享沒有保存。");
  }
  if (file) {
    const gcid = (await gcidOf(file)).toUpperCase();
    const started = await pikpakBeginUpload({
      data: { creds: useShelf.getState().creds ?? creds, parentId: folder, name: file.name, size: file.size, gcid },
    });
    if (started.creds) useShelf.getState().setCreds(started.creds);
    if (!started.ok) throw new Error(started.message || "沒有上傳。");
    if (!started.instant) {
      if (!started.oss) throw new Error("PikPak 沒有給出分片上傳位址。");
      await putOss(file, started.oss);
    }
  }
  return `已保存到 ${useShelf.getState().saveFolder?.name || "預設資料夾"}`;
}
