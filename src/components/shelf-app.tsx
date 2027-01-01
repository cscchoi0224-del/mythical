import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Library } from "@/components/library";
import { applyAppearanceToDom } from "@/lib/appearance";
import { pikpakLogin } from "@/lib/pikpak/fns";
import { useMagnetQueue } from "@/lib/magnet-queue";
import { readLogin, useShelf } from "@/lib/shelf";
import type { Creds } from "@/lib/pikpak/types";

const Gate = lazy(() => import("@/components/gate").then((mod) => ({ default: mod.Gate })));
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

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
  const accent = useShelf((s) => s.accent);
  const tyndallMode = useShelf((s) => s.tyndallMode);
  const cardGlow = useShelf((s) => s.cardGlow);
  const cardHover = useShelf((s) => s.cardHover);
  const reduceMotion = useShelf((s) => s.reduceMotion);
  const tried = useRef(false);
  const [hydrated, setHydrated] = useState(false);

  useIsomorphicLayoutEffect(() => {
    applyAppearanceToDom({ theme, accent, tyndallMode, cardGlow, cardHover, reduceMotion });
  }, [theme, accent, tyndallMode, cardGlow, cardHover, reduceMotion]);

  useIsomorphicLayoutEffect(() => {
    const finish = () => setHydrated(true);
    if (useShelf.persist.hasHydrated()) {
      finish();
      return;
    }
    const unsub = useShelf.persist.onFinishHydration(finish);
    void useShelf.persist.rehydrate();
    if (useShelf.persist.hasHydrated()) {
      finish();
      return () => unsub();
    }
    const timer = window.setTimeout(finish, 200);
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
      if (!useShelf.getState().creds) return { ok: false, message: "請先在 Phoenix 登入 PikPak" };
      useMagnetQueue.getState().push(url);
      return { ok: true, message: "正在保存…" };
    };
    return () => {
      delete page.__mythicalSave;
    };
  }, []);

  if (!hydrated) return <div className="h-dvh bg-ink" />;
  if (!creds) {
    return (
      <Suspense fallback={<div className="h-dvh bg-ink" />}>
        <Gate />
      </Suspense>
    );
  }
  return <Library />;
}
