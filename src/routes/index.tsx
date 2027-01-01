import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { applyAppearanceToDom, isReducedMotion } from "@/lib/appearance";
import { desktopBridge } from "@/lib/desktop";
import { useMagnetQueue } from "@/lib/magnet-queue";
import { useMist } from "@/lib/mist/store";
import { bootstrapMobileGateway, syncDesktopVaultToMobile } from "@/lib/mobile-client";
import { withAppPrefix } from "@/lib/prefix";
import { clearPrivacyBlur, getPrivacySnapshot, setAutoPrivacyBlur, subscribePrivacy, togglePrivacyBlur } from "@/lib/privacy";
import { useRealm } from "@/lib/realm";
import { installSideRouter } from "@/lib/side-buttons";
import { useShelf } from "@/lib/shelf";

const loadShelfApp = () => import("@/components/shelf-app");
const loadMistRoot = () => import("@/components/mist/MistApp");
const loadSettingsHub = () => import("@/components/settings-hub");
const loadMagnetDock = () => import("@/components/magnet-dock");

const ShelfApp = lazy(() => loadShelfApp().then((mod) => ({ default: mod.ShelfApp })));
const MistRoot = lazy(() => loadMistRoot().then((mod) => ({ default: mod.MistRoot })));
const SettingsHub = lazy(() => loadSettingsHub().then((mod) => ({ default: mod.SettingsHub })));
const MagnetDock = lazy(() => loadMagnetDock().then((mod) => ({ default: mod.MagnetDock })));

type SettingsTab = "phoenix" | "chimera" | "browser" | "app";

function parseSettingsTab(value: string | null | undefined): SettingsTab | null {
  return value === "phoenix" || value === "chimera" || value === "browser" || value === "app" ? value : null;
}

function defaultRealmTab(): SettingsTab {
  return useRealm.getState().realm === "chimera" ? "chimera" : "phoenix";
}

if (typeof window !== "undefined") {
  const params = new URLSearchParams(window.location.search);
  const settings = parseSettingsTab(params.get("settings"));
  if (settings) {
    void loadSettingsHub();
  } else {
    const requested = params.get("realm");
    const target = requested === "chimera" || requested === "phoenix" ? requested : useRealm.getState().realm;
    if (target === "chimera") {
      void loadMistRoot();
    } else {
      void loadShelfApp();
      if (!useShelf.persist.hasHydrated()) void useShelf.persist.rehydrate();
    }
  }
}

export const Route = createFileRoute("/")({ component: MythicalApp });

function settingsMode(href: string): SettingsTab | null {
  try {
    return parseSettingsTab(new URL(href, "http://mythical.local").searchParams.get("settings"));
  } catch {
    return null;
  }
}

function hasPendingCards(raw: unknown) {
  if (!Array.isArray(raw)) return false;
  return raw.some((item) => {
    const card = item as { url?: string; leaving?: boolean; phase?: string } | null;
    return Boolean(card?.url && !card.leaving && card.phase !== "PHASE_TYPE_COMPLETE");
  });
}

function hasStoredMagnetCards() {
  try {
    const raw = localStorage.getItem("mythical-offline-cards");
    if (!raw || raw === "[]") return false;
    return hasPendingCards(JSON.parse(raw));
  } catch {
    return false;
  }
}

function MagnetDockHost() {
  const hasItem = useMagnetQueue((state) => Boolean(state.item));
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (hasItem) setLoaded(true);
  }, [hasItem]);

  useEffect(() => {
    const page = window as Window & {
      __mythicalAskMagnet?: (url: string) => void;
      pianxia?: { loadQueue?: () => Promise<{ ok?: boolean; cards?: unknown[] }> };
    };
    const hostAsk = (url: string) => {
      const clean = String(url || "").trim();
      if (!/^magnet:\?/i.test(clean) && !/^ed2k:\/\//i.test(clean)) return;
      useMagnetQueue.getState().pushAsk(clean);
    };
    if (!page.__mythicalAskMagnet) page.__mythicalAskMagnet = hostAsk;

    let alive = true;
    if (hasStoredMagnetCards()) {
      setLoaded(true);
    } else if (page.pianxia?.loadQueue) {
      void page.pianxia.loadQueue().then((result) => {
        if (alive && hasPendingCards(result?.cards)) setLoaded(true);
      }).catch(() => undefined);
    }
    return () => {
      alive = false;
      if (page.__mythicalAskMagnet === hostAsk) delete page.__mythicalAskMagnet;
    };
  }, []);

  if (!loaded) return null;
  return (
    <Suspense fallback={null}>
      <MagnetDock />
    </Suspense>
  );
}

function PrivacyBlurHost() {
  const blurOnBlur = useShelf((s) => s.privacyBlurOnBlur);
  const bossKey = useShelf((s) => s.privacyBossKey);
  const [snap, setSnap] = useState(() => getPrivacySnapshot());

  useEffect(() => subscribePrivacy(() => setSnap(getPrivacySnapshot())), []);

  useEffect(() => {
    if (!blurOnBlur) {
      setAutoPrivacyBlur(false);
      return;
    }
    const onBlur = () => setAutoPrivacyBlur(true);
    const onFocus = () => setAutoPrivacyBlur(false);
    const onVis = () => setAutoPrivacyBlur(document.hidden);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
      setAutoPrivacyBlur(false);
    };
  }, [blurOnBlur]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (bossKey && event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "b") {
        event.preventDefault();
        togglePrivacyBlur();
        return;
      }
      if (event.key === "Escape" && getPrivacySnapshot().manual) {
        clearPrivacyBlur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bossKey]);

  if (!snap.active) return null;
  return (
    <button
      type="button"
      onClick={() => clearPrivacyBlur()}
      className="fixed top-3 left-1/2 z-[260] -translate-x-1/2 rounded-full border border-brass/60 bg-ink/90 px-4 py-1.5 text-xs font-medium text-ivory shadow-lg backdrop-blur-md"
    >
      隱私遮蔽中 · 點擊{bossKey ? "或按 Alt+B " : ""}解除
    </button>
  );
}

function SettingsHost({ shell, initial }: { shell: boolean; initial: SettingsTab | null }) {
  const [loaded, setLoaded] = useState(shell);
  const [req, setReq] = useState<{ open: boolean; tab: SettingsTab | null }>({ open: shell, tab: initial });

  useEffect(() => {
    if (shell) return;
    const page = window as Window & {
      __mythicalOpenSettings?: (next?: string) => void;
      __mythicalCloseSettings?: () => void;
    };
    const hostOpen = (next?: string) => {
      const tab = parseSettingsTab(next) ?? defaultRealmTab();
      setReq({ open: true, tab });
      setLoaded(true);
    };
    const hostClose = () => {
      setReq((cur) => ({ ...cur, open: false }));
    };
    if (!page.__mythicalOpenSettings) page.__mythicalOpenSettings = hostOpen;
    if (!page.__mythicalCloseSettings) page.__mythicalCloseSettings = hostClose;
    const requested = parseSettingsTab(new URLSearchParams(window.location.search).get("settings"));
    if (requested) hostOpen(requested);
    return () => {
      if (page.__mythicalOpenSettings === hostOpen) delete page.__mythicalOpenSettings;
      if (page.__mythicalCloseSettings === hostClose) delete page.__mythicalCloseSettings;
    };
  }, [shell]);

  if (!loaded) return null;
  return (
    <Suspense fallback={null}>
      <SettingsHub shell={shell} initial={req.tab ?? initial} defaultOpen={req.open} />
    </Suspense>
  );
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
    if (isReducedMotion()) {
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
  const accent = useShelf((s) => s.accent);
  const tyndallMode = useShelf((s) => s.tyndallMode);
  const cardGlow = useShelf((s) => s.cardGlow);
  const cardHover = useShelf((s) => s.cardHover);
  const reduceMotion = useShelf((s) => s.reduceMotion);
  const shelfCreds = useShelf((s) => s.creds);
  const shelfUser = useShelf((s) => s.username);

  useEffect(() => {
    if (desktopBridge()) {
      void syncDesktopVaultToMobile();
      return;
    }
    void bootstrapMobileGateway();
  }, [shelfCreds, shelfUser]);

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
    applyAppearanceToDom({ theme: next, accent, tyndallMode, cardGlow, cardHover, reduceMotion });
    if (useMist.getState().theme !== next) useMist.getState().setTheme(next);
  }, [theme, accent, tyndallMode, cardGlow, cardHover, reduceMotion]);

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
    <div className="relative h-dvh overflow-hidden bg-ink">
      {settingsShell ? null : (
        <>
          <Suspense fallback={<div className="absolute inset-0 bg-ink" />}>
            <div className={`realm-stage absolute inset-0 ${leaving ? "is-off" : ""}`}>
            <div key={shown} className={`realm-enter absolute inset-0 ${shown === "chimera" ? "realm-chimera" : ""}`}>
            {shown === "phoenix" ? <ShelfApp /> : <MistRoot />}
            </div>
            </div>
          </Suspense>
          <MagnetDockHost />
        </>
      )}
      <SettingsHost shell={settingsShell} initial={mode} />
      <PrivacyBlurHost />
    </div>
  );
}
