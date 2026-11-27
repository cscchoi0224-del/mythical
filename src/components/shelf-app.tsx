import { useEffect, useRef, useState } from "react";
import { Gate } from "@/components/gate";
import { Library } from "@/components/library";
import { pikpakLogin, pikpakOfflineSave } from "@/lib/pikpak/fns";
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
    const page = window as Window & { __mythicalSave?: (url: string) => Promise<{ ok: boolean; message: string }> };
    page.__mythicalSave = async (url: string) => {
      const current = useShelf.getState().creds;
      if (!current) return { ok: false, message: "請先在 Phoenix 登入 PikPak" };
      const saved = await pikpakOfflineSave({ data: { creds: current, url, parentId: preferredFolder("") } });
      if (saved.creds) useShelf.getState().setCreds(saved.creds);
      if (!saved.ok) return { ok: false, message: saved.message || "沒有保存。" };
      const name = useShelf.getState().saveFolder?.name;
      return { ok: true, message: name ? `已保存到 ${name}` : "已保存到 PikPak" };
    };
    return () => {
      delete page.__mythicalSave;
    };
  }, []);

  if (!hydrated || !creds) return <Gate />;
  return <Library />;
}
