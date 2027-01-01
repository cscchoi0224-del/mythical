import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { Download, Upload, X } from "lucide-react";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { ACCENT_OPTIONS } from "@/lib/appearance";
import { APP_BUILD, APP_VERSION, desktopBridge, desktopUpdate } from "@/lib/desktop";
import { useMist } from "@/lib/mist/store";
import { useRealm } from "@/lib/realm";
import { exportSettingsSnapshot, importSettingsSnapshot } from "@/lib/settings-io";
import { useShelf } from "@/lib/shelf";
import { cn } from "@/lib/utils";

const PhoenixSettings = lazy(() => import("@/components/library/settings-panel").then((mod) => ({ default: mod.Settings })));
const WINDOWS_PAGE = `https://github.com/cscchoi0224-del/mythical/releases/download/v${APP_VERSION}/Mythical-Windows-${APP_VERSION}.zip`;

export type SettingsTab = "phoenix" | "chimera" | "browser" | "app";

export function parseSettingsTab(value: string | null | undefined): SettingsTab | null {
  return value === "phoenix" || value === "chimera" || value === "browser" || value === "app" ? value : null;
}

function defaultRealmTab(): SettingsTab {
  return useRealm.getState().realm === "chimera" ? "chimera" : "phoenix";
}

const TABS: { id: SettingsTab; label: string; shortLabel: string }[] = [
  { id: "phoenix", label: "Phoenix Setting", shortLabel: "Phoenix" },
  { id: "chimera", label: "Chimera Setting", shortLabel: "Chimera" },
  { id: "browser", label: "瀏覽器設定", shortLabel: "瀏覽器" },
  { id: "app", label: "應用程式設定", shortLabel: "應用程式" },
];

export function SettingsHub({
  shell = false,
  initial = null,
  defaultOpen = shell,
}: {
  shell?: boolean;
  initial?: SettingsTab | null;
  defaultOpen?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(defaultOpen);
  const [on, setOn] = useState(shell);
  const [tab, setTab] = useState<SettingsTab>(() => initial ?? defaultRealmTab());
  const [ready, setReady] = useState(() => Boolean(useShelf.persist?.hasHydrated() && useMist.persist?.hasHydrated()));

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (initial) setTab(initial);
  }, [initial]);

  useEffect(() => {
    if (ready) return;
    let dead = false;
    void Promise.all([
      useShelf.persist?.rehydrate() ?? Promise.resolve(),
      useMist.persist?.rehydrate() ?? Promise.resolve(),
    ]).finally(() => {
      if (!dead) setReady(true);
    });
    return () => {
      dead = true;
    };
  }, [ready]);

  useEffect(() => {
    const page = window as Window & {
      __mythicalOpenSettings?: (next?: string) => void;
      __mythicalCloseSettings?: () => void;
    };
    const closeOverlay = () => {
      setOn(false);
      setOpen(false);
    };
    const openOverlay = (next?: string) => {
      const target = parseSettingsTab(next) ?? defaultRealmTab();
      setTab(target);
      setOpen(true);
      void Promise.all([
        useShelf.persist?.rehydrate() ?? Promise.resolve(),
        useMist.persist?.rehydrate() ?? Promise.resolve(),
      ]);
    };
    page.__mythicalOpenSettings = openOverlay;
    page.__mythicalCloseSettings = closeOverlay;
    const requested = parseSettingsTab(new URLSearchParams(window.location.search).get("settings"));
    if (requested) openOverlay(requested);
    return () => {
      if (page.__mythicalOpenSettings === openOverlay) delete page.__mythicalOpenSettings;
      if (page.__mythicalCloseSettings === closeOverlay) delete page.__mythicalCloseSettings;
    };
  }, []);

  useEffect(() => {
    if (!open || !mounted) {
      setOn(false);
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setOn(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [open, mounted]);

  const shut = () => {
    const dedicated = new URLSearchParams(window.location.search).has("settings");
    const close = desktopBridge()?.closeSettings;
    if (dedicated && close) {
      void close();
      return;
    }
    setOn(false);
    window.setTimeout(() => setOpen(false), 180);
    if (close) void close();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") shut();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<SettingsTab, HTMLElement | null>>({
    phoenix: null,
    chimera: null,
    browser: null,
    app: null,
  });
  const scrollLockRef = useRef<number>(0);
  const spyRafRef = useRef<number>(0);

  const scrollToSection = useCallback((target: SettingsTab, behavior: ScrollBehavior = "smooth") => {
    setTab(target);
    const el = sectionRefs.current[target];
    if (!el) return;
    scrollLockRef.current = Date.now() + (behavior === "smooth" ? 550 : 120);
    el.scrollIntoView({ behavior, block: "start" });
  }, []);

  useEffect(() => {
    if (!open || !mounted || !ready) return;
    const frame = window.requestAnimationFrame(() => {
      if (tab !== "phoenix") {
        sectionRefs.current[tab]?.scrollIntoView({ behavior: "auto", block: "start" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, mounted, ready]);

  useEffect(() => () => {
    if (spyRafRef.current) window.cancelAnimationFrame(spyRafRef.current);
  }, []);

  const handleSettingsScroll = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    container.parentElement?.classList.toggle("is-scrolled", container.scrollTop > 2);
    if (Date.now() < scrollLockRef.current) return;
    if (spyRafRef.current) return;
    spyRafRef.current = window.requestAnimationFrame(() => {
      spyRafRef.current = 0;
      const box = scrollRef.current;
      if (!box) return;
      const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 24;
      if (atBottom) {
        setTab("app");
        return;
      }
      const boxTop = box.getBoundingClientRect().top;
      const anchor = boxTop + Math.min(180, box.clientHeight * 0.28);
      let active: SettingsTab = "phoenix";
      for (const item of TABS) {
        const node = sectionRefs.current[item.id];
        if (!node) continue;
        if (node.getBoundingClientRect().top <= anchor) {
          active = item.id;
        }
      }
      setTab((prev) => (prev === active ? prev : active));
    });
  }, []);

  const mobileTabs = useSlidingIndicator(open && mounted ? tab : null, open ? "open" : "closed");

  if (!open || !mounted || typeof document === "undefined") return null;
  const tabIndex = Math.max(0, TABS.findIndex((item) => item.id === tab));
  return createPortal(
    <div
      className="settings-shell fixed inset-0 z-[200] flex flex-col bg-ink text-ivory md:flex-row"
      style={{
        opacity: on ? 1 : 0,
        transform: on ? "translate3d(0, 0, 0) scale(1)" : "translate3d(0, 6px, 0) scale(0.99)",
        transition: "opacity 180ms var(--ease-out-expo), transform 220ms var(--ease-out-expo)",
      }}
    >
      {/* Mobile top navigation bar */}
      <header className="surface-highlight flex shrink-0 items-center gap-2 border-b border-line/70 bg-panel/85 px-3 py-2.5 backdrop-blur-md md:hidden">
        <div
          ref={mobileTabs.containerRef}
          role="tablist"
          aria-label="設定"
          className="sliding-track flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-xl border border-line/70 bg-ink/55 p-1"
          style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.55rem" }}
        >
          <span className={mobileTabs.indicatorClassName} style={mobileTabs.indicatorStyle} aria-hidden="true" />
          {TABS.map((item) => (
            <button
              key={item.id}
              ref={mobileTabs.registerItem(item.id)}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => scrollToSection(item.id)}
              className={cn(
                "sliding-tab h-8 shrink-0 rounded-lg px-3 text-xs font-medium whitespace-nowrap",
                tab === item.id ? "font-semibold text-brass" : "text-mist hover:text-ivory",
              )}
            >
              {item.shortLabel}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={shut}
          aria-label="關閉設定"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-line text-mist hover:text-ivory"
        >
          <X className="size-4" />
        </button>
      </header>

      {/* Desktop left rail */}
      <div className="hidden h-full shrink-0 md:flex">
        <aside className="shelf-rail is-open h-full">
          <div className="shelf-rail-panel">
            <div className="shelf-rail-head">
              <p className="shelf-rail-label text-sm text-mist">設定</p>
            </div>
            <nav
              className="shelf-rail-nav"
              aria-label="設定"
              data-lane={tabIndex}
              onMouseLeave={(event) => {
                event.currentTarget.style.removeProperty("--lane");
                event.currentTarget.classList.remove("is-hover");
              }}
            >
              <span className="shelf-rail-glider" aria-hidden />
              {TABS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={(event) => {
                    const nav = event.currentTarget.parentElement;
                    if (nav) {
                      nav.style.setProperty("--lane", String(idx));
                      nav.classList.add("is-hover");
                    }
                  }}
                  onClick={() => scrollToSection(item.id)}
                  className={cn("shelf-rail-item", tab === item.id && "is-on")}
                >
                  <span className="shelf-rail-label">{item.label}</span>
                </button>
              ))}
            </nav>
            <button type="button" onClick={shut} className="shelf-rail-item mt-auto text-mist">
              <span className="shelf-rail-label">關閉</span>
            </button>
          </div>
        </aside>
      </div>

      <div className="lane-mask relative min-w-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleSettingsScroll}
          className="h-full overflow-y-auto scroll-smooth px-4 py-5 sm:px-6 sm:py-7 lg:px-10"
        >
          {!ready ? <p className="mx-auto max-w-5xl text-sm text-mist">正在讀取本機設定…</p> : (
            <div className="space-y-14 pb-28">
              <section
                ref={(el) => { sectionRefs.current.phoenix = el; }}
                data-settings-section="phoenix"
                className="scroll-mt-6"
              >
                <Suspense fallback={<p className="mx-auto max-w-5xl text-sm text-mist">正在讀取本機設定…</p>}>
                  <PhoenixSettings quota={null} startOpen onLogout={shut} />
                </Suspense>
              </section>

              <div className="mx-auto max-w-5xl border-t border-line/55" />

              <section
                ref={(el) => { sectionRefs.current.chimera = el; }}
                data-settings-section="chimera"
                className="scroll-mt-6"
              >
                <ChimeraSetting onLogout={shut} />
              </section>

              <div className="mx-auto max-w-5xl border-t border-line/55" />

              <section
                ref={(el) => { sectionRefs.current.browser = el; }}
                data-settings-section="browser"
                className="scroll-mt-6"
              >
                <BrowserSetting />
              </section>

              <div className="mx-auto max-w-5xl border-t border-line/55" />

              <section
                ref={(el) => { sectionRefs.current.app = el; }}
                data-settings-section="app"
                className="scroll-mt-6"
              >
                <AppSetting />
              </section>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ChimeraSetting({ onLogout }: { onLogout: () => void }) {
  const theme = useMist((s) => s.theme);
  const compact = useMist((s) => s.compact);
  const showPreview = useMist((s) => s.showPreview);
  const frame = useMist((s) => s.frame);
  const accent = useShelf((s) => s.accent);
  const setAccent = useShelf((s) => s.setAccent);
  const setTheme = useMist((s) => s.setTheme);
  const setCompact = useMist((s) => s.setCompact);
  const setShowPreview = useMist((s) => s.setShowPreview);
  const setFrame = useMist((s) => s.setFrame);
  const themeSlider = useSlidingIndicator(theme);
  const frameSlider = useSlidingIndicator(frame);
  const paint = (next: "light" | "dark") => {
    setTheme(next);
    useShelf.getState().setTheme(next);
  };
  const leave = (forget: boolean) => {
    window.dispatchEvent(new CustomEvent("mythical-chimera-logout", { detail: { forget } }));
    onLogout();
  };
  return (
    <div className="mx-auto max-w-xl space-y-5 text-sm">
      <header>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ivory">Chimera 設定</h1>
      </header>
      <section className="surface-highlight space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-5 backdrop-blur-md">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-mist">外觀</p>
          <div
            ref={themeSlider.containerRef}
            className="sliding-track grid grid-cols-2 gap-1 rounded-xl border border-line/80 bg-ink/60 p-1"
            style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.6rem" }}
          >
            <span className={themeSlider.indicatorClassName} style={themeSlider.indicatorStyle} aria-hidden="true" />
            <button
              ref={themeSlider.registerItem("light")}
              type="button"
              onClick={() => paint("light")}
              className={cn("sliding-tab h-9 rounded-lg text-xs", theme === "light" ? "font-semibold text-brass" : "text-mist hover:text-ivory")}
            >
              淺色
            </button>
            <button
              ref={themeSlider.registerItem("dark")}
              type="button"
              onClick={() => paint("dark")}
              className={cn("sliding-tab h-9 rounded-lg text-xs", theme === "dark" ? "font-semibold text-brass" : "text-mist hover:text-ivory")}
            >
              深色
            </button>
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-mist">強調色主題（與 Phoenix 同步）</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Chimera 強調色主題">
            {ACCENT_OPTIONS.map((item) => {
              const active = (accent || "brass") === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setAccent(item.id)}
                  className={cn(
                    "flex h-9 items-center justify-center gap-2 rounded-xl border px-2.5 text-xs font-medium",
                    active ? "glass-select font-semibold text-brass" : "border-line/75 bg-ink/55 text-mist hover:text-ivory",
                  )}
                >
                  <span
                    className="size-3 shrink-0 rounded-full ring-1 ring-white/30"
                    style={{ backgroundColor: theme === "light" ? item.lightSwatch : item.swatch }}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="divide-y divide-line/50">
          <Switch label="緊湊列表" on={compact} onToggle={() => setCompact(!compact)} />
          <Switch label="訊息預覽" on={showPreview} onToggle={() => setShowPreview(!showPreview)} />
          <div className="flex items-center justify-between gap-3 py-3">
            <span className="font-medium text-ivory">對話框</span>
            <div
              ref={frameSlider.containerRef}
              className="sliding-track flex rounded-full border border-line/70 bg-ink/60 p-1"
              style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "999px" }}
            >
              <span className={frameSlider.indicatorClassName} style={frameSlider.indicatorStyle} aria-hidden="true" />
              {(["sm", "md", "lg"] as const).map((size) => (
                <button
                  key={size}
                  ref={frameSlider.registerItem(size)}
                  type="button"
                  onClick={() => setFrame(size)}
                  className={cn("sliding-tab h-8 rounded-full px-3 text-xs", frame === size ? "font-semibold text-brass" : "text-mist hover:text-ivory")}
                >
                  {size === "sm" ? "小" : size === "lg" ? "大" : "中"}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line/60 pt-4">
          <button type="button" onClick={() => leave(false)} className="h-10 rounded-xl border border-line bg-ink/60 px-4 text-xs font-medium text-ivory">
            登出
          </button>
          <button type="button" onClick={() => leave(true)} className="h-10 rounded-xl border border-line bg-ink/60 px-4 text-xs font-medium text-ivory hover:text-danger">
            登出並清除金鑰
          </button>
        </div>
      </section>
    </div>
  );
}

function Switch({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <div className="flex w-full items-center justify-between gap-3 py-3">
      <span className="font-medium text-ivory">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className={cn("switch-track flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors", on ? "glass-select" : "border-line bg-line/45")}
      >
        <span className={cn("switch-thumb block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/15", on ? "translate-x-5" : "translate-x-0")} />
      </button>
    </div>
  );
}

function BrowserSetting() {
  const [engine, setEngine] = useState("bing");
  useEffect(() => {
    void desktopBridge()?.search?.().then((result) => {
      if (result?.engine) setEngine(result.engine);
    });
  }, []);
  return (
    <div className="mx-auto max-w-xl space-y-5 text-sm">
      <header>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ivory">瀏覽器設定</h1>
      </header>
      <section className="surface-highlight rounded-2xl border border-line/80 bg-panel/75 p-5 backdrop-blur-md">
        <label className="block space-y-1.5 text-xs text-mist">
          <span className="block font-medium">搜尋引擎</span>
          <select
            value={engine}
            onChange={(event) => {
              const next = event.target.value === "google" ? "google" : "bing";
              setEngine(next);
              void desktopBridge()?.setSearch?.(next);
            }}
            className="h-11 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
          >
            <option value="bing">Bing</option>
            <option value="google">Google</option>
          </select>
        </label>
      </section>
    </div>
  );
}

function AppSetting() {
  const [homeUrl, setHomeUrl] = useState("");
  const [note, setNote] = useState("");
  const [backupNote, setBackupNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [versionInfo, setVersionInfo] = useState({ shell: "", web: APP_VERSION, build: APP_BUILD });
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHomeUrl(window.location.href);
    let dead = false;
    void desktopBridge()?.link?.().then((info) => {
      if (dead || !info) return;
      const shell = String(info.shell || "");
      const web = String(info.web || APP_VERSION);
      const build = String(info.build || APP_BUILD);
      if (shell || web || build) setVersionInfo({ shell, web, build });
    }).catch(() => {});
    return () => {
      dead = true;
    };
  }, []);

  const handleExport = () => {
    try {
      const snapshot = exportSettingsSnapshot();
      const json = JSON.stringify(snapshot, null, 2);
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const link = document.createElement("a");
      link.href = url;
      link.download = `mythical-settings-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupNote({ ok: true, text: `已匯出設定檔（mythical-settings-${stamp}.json）。` });
    } catch {
      setBackupNote({ ok: false, text: "匯出設定失敗，請重試。" });
    }
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = importSettingsSnapshot(parsed);
      setBackupNote({ ok: result.ok, text: result.message });
    } catch {
      setBackupNote({ ok: false, text: "無法解析 JSON 設定檔，請確認檔案未損毀。" });
    }
  };

  const versionLabel = versionInfo.shell && versionInfo.web && versionInfo.shell !== versionInfo.web
    ? `v${versionInfo.web}（殼 v${versionInfo.shell}）${versionInfo.build ? ` · build ${versionInfo.build}` : ""}`
    : `v${versionInfo.web || versionInfo.shell}${versionInfo.build ? ` · build ${versionInfo.build}` : ""}`;
  return (
    <div className="mx-auto max-w-xl space-y-5 text-sm">
      <header>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ivory">應用程式設定</h1>
      </header>
      <section className="surface-highlight space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-5 backdrop-blur-md">
        <label className="block space-y-1.5 text-xs text-mist">
          <span className="block font-medium">網址</span>
          <input
            value={homeUrl}
            onChange={(event) => setHomeUrl(event.target.value)}
            placeholder="https://"
            className="h-11 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
          />
        </label>
        {note ? <p className="text-xs text-brass">{note}</p> : null}
        <div className="flex flex-wrap gap-2">
          <a className="inline-flex h-10 items-center rounded-xl glass-select px-4 text-xs font-semibold text-brass" href={WINDOWS_PAGE} download={`Mythical-Windows-${APP_VERSION}.zip`}>下載 Windows 版</a>
          <button
            type="button"
            className="h-10 rounded-xl border border-line bg-ink/60 px-4 text-xs font-medium text-ivory"
            onClick={() => {
              setNote("正在啟動本機服務…");
              const useLocal = desktopBridge()?.useLocal;
              if (!useLocal) {
                setNote("本機服務只在 Windows 版裡。");
                return;
              }
              void useLocal().then((result) => setNote(result?.ok ? "已改回本機。" : result?.message || "本機服務沒有起來。"));
            }}
          >
            使用本機
          </button>
          <button
            type="button"
            className="h-10 rounded-xl border border-line bg-ink/60 px-4 text-xs font-medium text-ivory"
            onClick={() => {
              setNote("正在更新…");
              void desktopUpdate().then((result) => setNote(result.message));
            }}
          >
            更新
          </button>
          <button
            type="button"
            className="h-10 rounded-xl border border-line bg-ink/60 px-4 text-xs font-medium text-ivory"
            onClick={() => {
              const next = homeUrl.trim();
              if (!/^https?:\/\//i.test(next)) {
                setNote("請貼上 http 或 https 網址。檔案路徑不行。");
                return;
              }
              const setHome = desktopBridge()?.setHome;
              if (!setHome) {
                setNote("更換網址只在 Windows 版裡生效。");
                return;
              }
              void setHome(next).then((result) => setNote(result?.ok ? (result.mode === "local" ? "已改用本機。" : "已改用遠端。") : result?.message || "沒有更換。"));
            }}
          >
            更換網址
          </button>
        </div>
      </section>

      <section className="surface-highlight space-y-3 rounded-2xl border border-line/80 bg-panel/75 p-5 backdrop-blur-md">
        <div>
          <h2 className="text-base font-semibold text-ivory">設定備份與還原</h2>
          <p className="mt-1 text-xs text-mist">
            匯出／還原 Phoenix 與 Chimera 所有偏好、畫質設定檔、常用釘選與排序記憶（不含登入帳號與金鑰）。
          </p>
        </div>
        {backupNote ? (
          <p className={cn("text-xs", backupNote.ok ? "text-brass" : "text-danger")}>{backupNote.text}</p>
        ) : null}
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => void handleImportFile(event)}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl glass-select px-4 text-xs font-semibold text-brass"
          >
            <Download className="size-3.5" />
            匯出設定（JSON）
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-4 text-xs font-medium text-ivory"
          >
            <Upload className="size-3.5" />
            匯入設定（JSON）
          </button>
        </div>
      </section>

      <p className="select-text text-right font-mono text-xs tracking-wide text-mist/75">
        Mythical {versionLabel}
      </p>
    </div>
  );
}
