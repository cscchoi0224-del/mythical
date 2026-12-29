import { lazy, Suspense, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { APP_BUILD, APP_VERSION, desktopBridge, desktopUpdate } from "@/lib/desktop";
import { useMist } from "@/lib/mist/store";
import { useShelf } from "@/lib/shelf";
import { cn } from "@/lib/utils";

const PhoenixSettings = lazy(() => import("@/components/library/settings-panel").then((mod) => ({ default: mod.Settings })));
const WINDOWS_PAGE = `https://github.com/cscchoi0224-del/mythical/releases/download/v${APP_VERSION}/Mythical-Windows-${APP_VERSION}.zip`;

type Tab = "phoenix" | "chimera" | "browser" | "app";

const TABS: { id: Tab; label: string }[] = [
  { id: "phoenix", label: "Phoenix Setting" },
  { id: "chimera", label: "Chimera Setting" },
  { id: "browser", label: "瀏覽器設定" },
  { id: "app", label: "應用程式設定" },
];

export function SettingsHub({ shell = false, initial = null, defaultOpen = shell }: { shell?: boolean; initial?: "browser" | "app" | null; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [on, setOn] = useState(shell);
  const [tab, setTab] = useState<Tab>(initial === "app" ? "app" : "browser");
  const [ready, setReady] = useState(() => Boolean(useShelf.persist?.hasHydrated() && useMist.persist?.hasHydrated()));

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
      if (next === "phoenix" || next === "chimera") {
        closeOverlay();
        return;
      }
      if (next === "browser" || next === "app") setTab(next);
      setOpen(true);
    };
    page.__mythicalOpenSettings = openOverlay;
    page.__mythicalCloseSettings = closeOverlay;
    const requested = new URLSearchParams(window.location.search).get("settings");
    if (requested === "browser" || requested === "app") openOverlay(requested);
    return () => {
      if (page.__mythicalOpenSettings === openOverlay) delete page.__mythicalOpenSettings;
      if (page.__mythicalCloseSettings === closeOverlay) delete page.__mythicalCloseSettings;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setOn(false);
      return;
    }
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, [open]);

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

  if (!open || typeof document === "undefined") return null;
  const tabIndex = Math.max(0, TABS.findIndex((item) => item.id === tab));
  return createPortal(
    <div className="settings-shell fixed inset-0 z-[200] flex bg-ink text-ivory" style={{ opacity: on ? 1 : 0, transition: "opacity 200ms ease" }}>
      <style>{"@keyframes mythical-settings-in{from{opacity:0}to{opacity:1}}"}</style>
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
                onClick={() => setTab(item.id)}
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
      <div key={tab} className="min-w-0 flex-1 overflow-y-auto p-6" style={{ animation: "mythical-settings-in 200ms ease" }}>
        {!ready ? <p className="text-sm text-[#b7ab9d]">正在讀取本機設定…</p> : null}
        {ready && tab === "phoenix" ? (
          <Suspense fallback={<p className="text-sm text-[#b7ab9d]">正在讀取本機設定…</p>}>
            <PhoenixSettings quota={null} startOpen onLogout={shut} />
          </Suspense>
        ) : null}
        {ready && tab === "chimera" ? <ChimeraSetting onLogout={shut} /> : null}
        {ready && tab === "browser" ? <BrowserSetting /> : null}
        {ready && tab === "app" ? <AppSetting /> : null}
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
  const setTheme = useMist((s) => s.setTheme);
  const setCompact = useMist((s) => s.setCompact);
  const setShowPreview = useMist((s) => s.setShowPreview);
  const setFrame = useMist((s) => s.setFrame);
  const paint = (next: "light" | "dark") => {
    setTheme(next);
    useShelf.getState().setTheme(next);
  };
  const leave = (forget: boolean) => {
    window.dispatchEvent(new CustomEvent("mythical-chimera-logout", { detail: { forget } }));
    onLogout();
  };
  return (
    <div className="mx-auto max-w-lg space-y-4 text-sm">
      <p className="text-xs text-[#b7ab9d]">外觀</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => paint("light")} className={cn("h-11 rounded-lg", theme === "light" ? "glass-select font-semibold text-[#d4a15a]" : "bg-[#26201b] text-[#f6f1e8]")}>淺色</button>
        <button type="button" onClick={() => paint("dark")} className={cn("h-11 rounded-lg", theme === "dark" ? "glass-select font-semibold text-[#d4a15a]" : "bg-[#26201b] text-[#f6f1e8]")}>深色</button>
      </div>
      <Switch label="緊湊列表" on={compact} onToggle={() => setCompact(!compact)} />
      <Switch label="訊息預覽" on={showPreview} onToggle={() => setShowPreview(!showPreview)} />
      <div className="flex items-center justify-between gap-3 border-b border-[#3c342c] py-3">
        <span>對話框</span>
        <span className="flex rounded-full bg-[#26201b] p-1">
          {(["sm", "md", "lg"] as const).map((size) => (
            <button key={size} type="button" onClick={() => setFrame(size)} className={cn("h-8 rounded-full px-3 text-xs", frame === size ? "glass-select font-semibold text-[#d4a15a]" : "text-[#b7ab9d]")}>
              {size === "sm" ? "小" : size === "lg" ? "大" : "中"}
            </button>
          ))}
        </span>
      </div>
      <button type="button" onClick={() => leave(false)} className="h-11 rounded-lg border border-[#3c342c] px-4">
        登出
      </button>
      <button type="button" onClick={() => leave(true)} className="h-11 rounded-lg border border-[#3c342c] px-4">
        登出並清除金鑰
      </button>
    </div>
  );
}

function Switch({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="flex w-full items-center justify-between gap-3 border-b border-[#3c342c] py-3 text-left">
      <span>{label}</span>
      <span className={cn("h-6 w-11 rounded-full border p-0.5", on ? "glass-select" : "border-transparent bg-[#26201b]")}>
        <span className={cn("block size-5 rounded-full bg-[#f6f1e8]", on && "translate-x-5")} />
      </span>
    </button>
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
    <div className="mx-auto max-w-lg space-y-4 text-sm">
      <label className="block text-[#b7ab9d]">
        搜尋引擎
        <select
          value={engine}
          onChange={(event) => {
            const next = event.target.value === "google" ? "google" : "bing";
            setEngine(next);
            void desktopBridge()?.setSearch?.(next);
          }}
          className="mt-1 h-11 w-full rounded-lg border border-[#3c342c] bg-[#110e0b] px-3 text-[#f6f1e8]"
        >
          <option value="bing">Bing</option>
          <option value="google">Google</option>
        </select>
      </label>
    </div>
  );
}

function AppSetting() {
  const [homeUrl, setHomeUrl] = useState("");
  const [note, setNote] = useState("");
  const [versionInfo, setVersionInfo] = useState({ shell: "", web: APP_VERSION, build: APP_BUILD });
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
  const versionLabel = versionInfo.shell && versionInfo.web && versionInfo.shell !== versionInfo.web
    ? `v${versionInfo.web}（殼 v${versionInfo.shell}）${versionInfo.build ? ` · build ${versionInfo.build}` : ""}`
    : `v${versionInfo.web || versionInfo.shell}${versionInfo.build ? ` · build ${versionInfo.build}` : ""}`;
  return (
    <div className="mx-auto max-w-lg space-y-4 text-sm">
      <label className="block text-[#b7ab9d]">
        網址
        <input value={homeUrl} onChange={(event) => setHomeUrl(event.target.value)} placeholder="https://" className="mt-1 h-11 w-full rounded-lg border border-[#3c342c] bg-[#110e0b] px-3 text-[#f6f1e8]" />
      </label>
      {note ? <p className="text-[#f6f1e8]">{note}</p> : null}
      <div className="flex flex-wrap gap-2">
        <a className="inline-flex h-11 items-center rounded-lg glass-select px-4 font-semibold text-[#d4a15a]" href={WINDOWS_PAGE} download={`Mythical-Windows-${APP_VERSION}.zip`}>下載 Windows 版</a>
        <button
          type="button"
          className="h-11 rounded-lg border border-[#3c342c] px-4"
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
          className="h-11 rounded-lg border border-[#3c342c] px-4"
          onClick={() => {
            setNote("正在更新…");
            void desktopUpdate().then((result) => setNote(result.message));
          }}
        >
          更新
        </button>
        <button
          type="button"
          className="h-11 rounded-lg border border-[#3c342c] px-4"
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
      <p className="fixed right-6 bottom-5 z-10 select-text font-mono text-xs tracking-wide text-[#b7ab9d]/75">
        Mythical {versionLabel}
      </p>
    </div>
  );
}
