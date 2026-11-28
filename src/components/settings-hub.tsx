import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Settings } from "@/components/library";
import { desktopBridge, desktopShellUpdate } from "@/lib/desktop";
import { useMist } from "@/lib/mist/store";
import { useShelf } from "@/lib/shelf";
import { cn } from "@/lib/utils";

const WINDOWS_PAGE = "https://github.com/cscchoi0224-del/mythical/releases/download/v2.0/Mythical-Windows-2.0.zip";

type Tab = "phoenix" | "chimera" | "browser" | "app";

const TABS: { id: Tab; label: string }[] = [
  { id: "phoenix", label: "Phoenix Setting" },
  { id: "chimera", label: "Chimera Setting" },
  { id: "browser", label: "瀏覽器設定" },
  { id: "app", label: "應用程式設定" },
];

export function SettingsHub() {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(false);
  const [tab, setTab] = useState<Tab>("browser");

  useEffect(() => {
    const page = window as Window & { __mythicalOpenSettings?: (next?: string) => void };
    page.__mythicalOpenSettings = (next?: string) => {
      if (next === "phoenix" || next === "chimera" || next === "browser" || next === "app") setTab(next);
      setOpen(true);
    };
    const requested = new URLSearchParams(window.location.search).get("settings");
    if (requested) page.__mythicalOpenSettings(requested);
    return () => {
      delete page.__mythicalOpenSettings;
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
  return createPortal(
    <div className="fixed inset-0 z-[200] flex bg-[#110e0b] text-[#f6f1e8]" style={{ opacity: on ? 1 : 0, transition: "opacity 200ms ease" }}>
      <style>{"@keyframes mythical-settings-in{from{opacity:0}to{opacity:1}}"}</style>
      <aside className="flex w-52 shrink-0 flex-col gap-1 border-r border-[#3c342c] bg-[#1c1814] p-3">
        <p className="px-2 pb-2 text-xs text-[#b7ab9d]">設定</p>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn("h-10 rounded-lg px-3 text-left text-sm", tab === item.id ? "bg-[#d4a15a] font-semibold text-[#110e0b]" : "text-[#f6f1e8] hover:bg-[#26201b]")}
          >
            {item.label}
          </button>
        ))}
        <button type="button" onClick={shut} className="mt-auto h-10 rounded-lg px-3 text-left text-sm text-[#b7ab9d] hover:bg-[#26201b]">
          關閉
        </button>
      </aside>
      <div key={tab} className="min-w-0 flex-1 overflow-y-auto p-6" style={{ animation: "mythical-settings-in 200ms ease" }}>
        {tab === "phoenix" ? <Settings quota={null} startOpen onLogout={shut} /> : null}
        {tab === "chimera" ? <ChimeraSetting onLogout={shut} /> : null}
        {tab === "browser" ? <BrowserSetting /> : null}
        {tab === "app" ? <AppSetting /> : null}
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
        <button type="button" onClick={() => paint("light")} className={cn("h-11 rounded-lg", theme === "light" ? "bg-[#d4a15a] font-semibold text-[#110e0b]" : "bg-[#26201b] text-[#f6f1e8]")}>淺色</button>
        <button type="button" onClick={() => paint("dark")} className={cn("h-11 rounded-lg", theme === "dark" ? "bg-[#d4a15a] font-semibold text-[#110e0b]" : "bg-[#26201b] text-[#f6f1e8]")}>深色</button>
      </div>
      <Switch label="緊湊列表" on={compact} onToggle={() => setCompact(!compact)} />
      <Switch label="訊息預覽" on={showPreview} onToggle={() => setShowPreview(!showPreview)} />
      <div className="flex items-center justify-between gap-3 border-b border-[#3c342c] py-3">
        <span>對話框</span>
        <span className="flex rounded-full bg-[#26201b] p-1">
          {(["sm", "md", "lg"] as const).map((size) => (
            <button key={size} type="button" onClick={() => setFrame(size)} className={cn("h-8 rounded-full px-3 text-xs", frame === size ? "bg-[#d4a15a] font-semibold text-[#110e0b]" : "text-[#b7ab9d]")}>
              {size === "sm" ? "小" : size === "lg" ? "大" : "中"}
            </button>
          ))}
        </span>
      </div>
      <button type="button" onClick={() => leave(false)} className="h-11 rounded-lg border border-[#3c342c] px-4">
        登出，下次不用重填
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
      <span className={cn("h-6 w-11 rounded-full p-0.5", on ? "bg-[#d4a15a]" : "bg-[#26201b]")}>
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
  useEffect(() => setHomeUrl(window.location.href), []);
  return (
    <div className="mx-auto max-w-lg space-y-4 text-sm">
      <label className="block text-[#b7ab9d]">
        網址
        <input value={homeUrl} onChange={(event) => setHomeUrl(event.target.value)} placeholder="https://" className="mt-1 h-11 w-full rounded-lg border border-[#3c342c] bg-[#110e0b] px-3 text-[#f6f1e8]" />
      </label>
      {note ? <p className="text-[#f6f1e8]">{note}</p> : null}
      <div className="flex flex-wrap gap-2">
        <a className="inline-flex h-11 items-center rounded-lg bg-[#d4a15a] px-4 font-semibold text-[#110e0b]" href={WINDOWS_PAGE} download="Mythical-Windows-2.0.zip">下載 Windows 版</a>
        <button
          type="button"
          className="h-11 rounded-lg border border-[#3c342c] px-4"
          onClick={() => {
            setNote("正在下載更新…");
            void desktopShellUpdate().then((result) => setNote(result.message));
          }}
        >
          自動更新
        </button>
        <button
          type="button"
          className="h-11 rounded-lg border border-[#3c342c] px-4"
          onClick={() => {
            const next = homeUrl.trim();
            if (!/^https?:\/\//i.test(next)) {
              setNote("請貼上 http 或 https 網址。");
              return;
            }
            const setHome = desktopBridge()?.setHome;
            if (!setHome) {
              setNote("更換網址只在 Windows 版裡生效。");
              return;
            }
            void setHome(next).then((result) => setNote(result?.ok ? "已更換網址。" : result?.message || "沒有更換。"));
          }}
        >
          更換網址
        </button>
      </div>
    </div>
  );
}
