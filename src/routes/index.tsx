import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { LinkMode } from "@/components/link-mode";
import { MagnetDock } from "@/components/magnet-dock";
import { SettingsHub } from "@/components/settings-hub";
import { useMist } from "@/lib/mist/store";
import { withAppPrefix } from "@/lib/prefix";
import { useRealm } from "@/lib/realm";
import { installSideRouter } from "@/lib/side-buttons";
import { useShelf } from "@/lib/shelf";

const ShelfApp = lazy(() => import("@/components/shelf-app").then((mod) => ({ default: mod.ShelfApp })));
const MistRoot = lazy(() => import("@/components/mist/MistApp").then((mod) => ({ default: mod.MistRoot })));

export const Route = createFileRoute("/")({ component: MythicalApp });

function settingsMode(href: string) {
  try {
    const value = new URL(href, "http://mythical.local").searchParams.get("settings");
    return value === "browser" || value === "app" ? value : null;
  } catch {
    return null;
  }
}

function useRealmFade(realm: string) {
  const [shown, setShown] = useState(realm);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (realm === shown) {
      setLeaving(false);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(realm);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      setShown(realm);
      setLeaving(false);
    }, 120);
    return () => window.clearTimeout(timer.current);
  }, [realm, shown]);
  return { shown, leaving };
}

function MythicalApp() {
  installSideRouter();
  const href = useRouterState({ select: (state) => state.location.href });
  const mode = settingsMode(href);
  const [settingsShell] = useState(mode !== null);
  const realm = useRealm((s) => s.realm);
  const { shown, leaving } = useRealmFade(realm);
  const theme = useShelf((s) => s.theme);

  useEffect(() => {
    const onStore = (event: StorageEvent) => {
      if (event.key === "pianxia") void useShelf.persist.rehydrate();
      if (event.key === "mist-v1") void useMist.persist.rehydrate();
    };
    window.addEventListener("storage", onStore);
    return () => window.removeEventListener("storage", onStore);
  }, []);

  useEffect(() => {
    const next = theme ?? "dark";
    document.documentElement.dataset.theme = next;
    if (useMist.getState().theme !== next) useMist.getState().setTheme(next);
  }, [theme]);

  useEffect(() => {
    for (const file of ["/phoenix.png", "/chimera.png", "/mythical.png"]) {
      const img = new Image();
      img.decoding = "async";
      img.src = withAppPrefix(file);
    }
  }, []);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("realm");
    if (requested !== "phoenix" && requested !== "chimera") return;
    const apply = () => useRealm.getState().setRealm(requested);
    const persist = (useRealm as typeof useRealm & {
      persist?: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
    }).persist;
    if (!persist || persist.hasHydrated()) {
      apply();
      return;
    }
    return persist.onFinishHydration(apply);
  }, []);

  useEffect(() => {
    if (settingsShell) {
      document.title = "設定";
      return;
    }
    const phoenix = realm === "phoenix";
    document.title = phoenix ? "Phoenix" : "Chimera";
    const icon = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (icon) {
      icon.type = "image/png";
      icon.href = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.png");
    }
  }, [realm, settingsShell]);

  return (
    <div className="relative h-dvh overflow-hidden bg-[#110e0b]">
      {settingsShell ? null : (
        <>
          <Suspense fallback={<div className="absolute inset-0 bg-[#110e0b]" />}>
            <div className={`realm-stage absolute inset-0 ${leaving ? "is-off" : ""}`}>
            <div key={shown} className={`realm-enter absolute inset-0 ${shown === "chimera" ? "realm-chimera" : ""}`}>
            {shown === "phoenix" ? <ShelfApp /> : <MistRoot />}
            </div>
            </div>
          </Suspense>
          <MagnetDock />
        </>
      )}
      <SettingsHub shell={settingsShell} initial={mode} />
      <LinkMode />
    </div>
  );
}
