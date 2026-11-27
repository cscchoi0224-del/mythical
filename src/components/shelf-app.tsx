import { useEffect, useRef, useState } from "react";
import { Gate } from "@/components/gate";
import { Library } from "@/components/library";
import { desktopBridge } from "@/lib/desktop";
import { gcidOf } from "@/lib/gcid";
import { pikpakBeginUpload, pikpakLogin } from "@/lib/pikpak/fns";
import { putOss } from "@/lib/oss-upload";
import { useMagnetQueue } from "@/lib/magnet-queue";
import { preferredFolder, readLogin, useShelf } from "@/lib/shelf";
import type { Creds } from "@/lib/pikpak/types";

function makeDeviceId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function restoreSession() {
  const saved = readLogin();
  if (!saved) return false;
  const existing = useShelf.getState().deviceId;
  const deviceId = existing.length === 32 ? existing : makeDeviceId();
  if (deviceId !== existing) useShelf.getState().setDeviceId(deviceId);
  try {
    const result = (await Promise.race([
      pikpakLogin({ data: { username: saved.username, password: saved.password, deviceId } }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 8000)),
    ])) as { ok: boolean; username?: string; creds?: Creds };
    if (!result.ok || !result.creds || !result.username) return false;
    useShelf.getState().setSession(result.username, result.creds);
    return true;
  } catch {
    return false;
  }
}

export function ShelfApp() {
  const creds = useShelf((s) => s.creds);
  const theme = useShelf((s) => s.theme);
  const tried = useRef(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme ?? "dark";
  }, [theme]);

  useEffect(() => {
    const finish = () => setHydrated(true);
    if (useShelf.persist.hasHydrated()) finish();
    const unsub = useShelf.persist.onFinishHydration(finish);
    useShelf.persist.rehydrate();
    const timer = window.setTimeout(finish, 1200);
    return () => {
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!hydrated || creds || tried.current || !readLogin()) return;
    tried.current = true;
    void restoreSession();
  }, [creds, hydrated]);

  useEffect(() => {
    const page = window as Window & {
      __mythicalSave?: (url: string) => Promise<{ ok: boolean; message: string }>;
      __mythicalSaveFile?: (file: { id: string; name: string; size: number }) => Promise<{ ok: boolean; message: string }>;
    };
    page.__mythicalSave = async (url: string) => {
      if (!useShelf.getState().creds) return { ok: false, message: "請先在 Phoenix 登入 PikPak" };
      useMagnetQueue.getState().push(url);
      return { ok: true, message: "正在保存…" };
    };
    page.__mythicalSaveFile = async (file) => {
      const bridge = desktopBridge();
      if (!bridge?.grabChunk || !file?.id || !file.size) return { ok: false, message: "影片沒有讀到。" };
      if (!useShelf.getState().creds) return { ok: false, message: "請先在 Phoenix 登入 PikPak" };
      const parts: BlobPart[] = [];
      const step = 1024 * 1024;
      for (let offset = 0; offset < file.size; offset += step) {
        const chunk = await bridge.grabChunk(file.id, offset, Math.min(step, file.size - offset));
        const bytes = chunk?.bytes;
        if (!bytes?.byteLength) return { ok: false, message: "影片沒有讀完。" };
        parts.push(bytes.slice());
      }
      const body = new File(parts, file.name?.endsWith(".mp4") ? file.name : "x.mp4", { type: "video/mp4" });
      const gcid = (await gcidOf(body)).toUpperCase();
      const started = await pikpakBeginUpload({
        data: { creds: useShelf.getState().creds, parentId: preferredFolder(""), name: body.name, size: body.size, gcid },
      });
      if (started.creds) useShelf.getState().setCreds(started.creds);
      if (!started.ok) return { ok: false, message: started.message || "沒有上傳。" };
      if (!started.instant) {
        if (!started.oss) return { ok: false, message: "PikPak 沒有給出上傳位址。" };
        await putOss(body, started.oss);
      }
      await bridge.grabDrop?.(file.id);
      return { ok: true, message: "已保存可播放的影片。" };
    };
    return () => {
      delete page.__mythicalSave;
      delete page.__mythicalSaveFile;
    };
  }, []);

  if (!hydrated) return <div className="h-dvh bg-ink" />;
  if (!creds) return <Gate />;
  return <Library />;
}
