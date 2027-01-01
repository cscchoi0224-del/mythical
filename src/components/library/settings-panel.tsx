import { useCallback, useEffect, useState } from "react";
import { Database, EyeOff, FolderOpen, HardDrive, LogOut, RefreshCw, Shield, Smartphone, Sparkles, Trash2 } from "lucide-react";
import { AiSubtitleSetting } from "@/components/library/AiSubtitleSheet";
import { AiAssistantLink } from "@/components/library/ai-assistant-link";
import { MobileAccessPanel } from "@/components/library/mobile-access-panel";
import { PictureSettings } from "@/components/library/PictureSettings";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { ACCENT_OPTIONS } from "@/lib/appearance";
import { chooseDownloadPlace, clearDownloadDir, clearDownloadPath, readDownloadDir, readDownloadPath } from "@/lib/download-manager";
import { formatBytes, quotaLabel } from "@/lib/files";
import { clearCovers, clearPlayProgress, clearWatchHistory, countPlayProgress, countWatchHistory } from "@/lib/library/prefs";
import { clearListCache, listCacheStats } from "@/lib/list-cache";
import { isMobileGateway, logoutMobileSession, syncDesktopVaultToMobile } from "@/lib/mobile-client";
import { pikpakAbout, pikpakList } from "@/lib/pikpak/fns";
import { setManualPrivacyBlur } from "@/lib/privacy";
import {
  useShelf,
  type ClickMode,
  type HomeLane,
  type RailMode,
  type SortKey,
  type StartView,
  type ThemeName,
  type TyndallMode,
} from "@/lib/shelf";
import { clearThumbCache, thumbCacheStats } from "@/lib/thumb-cache";

type QuotaInfo = { used: number; limit: number; unlimited: boolean };
type CloudFolder = { id: string; name: string; kind?: string };

function SwitchRow({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <span className="block font-medium text-ivory">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs text-mist">{hint}</span> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${on ? "glass-select" : "border-line bg-line/45"}`}
      >
        <span className={`switch-thumb block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/15 ${on ? "translate-x-5" : "translate-x-0"}`} />
      </button>
    </div>
  );
}

function SaveFolderSetting() {
  const saveFolder = useShelf((s) => s.saveFolder);
  const setSaveFolder = useShelf((s) => s.setSaveFolder);
  const [open, setOpen] = useState(false);
  const [crumbs, setCrumbs] = useState<{ id: string; name: string }[]>([{ id: "", name: "雲端" }]);
  const [folders, setFolders] = useState<CloudFolder[]>([]);
  const [error, setError] = useState("");
  const at = crumbs[crumbs.length - 1] ?? { id: "", name: "雲端" };

  async function openAt(next: { id: string; name: string }[]) {
    setCrumbs(next);
    setOpen(true);
    setError("");
    const creds = useShelf.getState().creds;
    if (!creds) {
      setFolders([]);
      setError("請先登入。");
      return;
    }
    const result = await pikpakList({
      data: {
        creds,
        parentId: next[next.length - 1]?.id ?? "",
        scope: "folder",
        onlyFolders: true,
        limit: 100,
        pages: 1,
        order: "name asc",
      },
    });
    if (result?.creds) useShelf.getState().setCreds(result.creds);
    if (!result?.ok) {
      setFolders([]);
      setError(result?.message || "讀不到資料夾。");
      return;
    }
    setFolders(((result.files || []) as CloudFolder[]).filter((file) => file.kind === "drive#folder"));
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-line/65 bg-ink/45 p-3">
      <div className="flex items-center gap-2.5">
        <FolderOpen className="size-4 shrink-0 text-brass" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-mist">預設保存資料夾</p>
          <p className="truncate text-sm font-medium text-ivory">{saveFolder?.name || "雲端根目錄（未指定）"}</p>
        </div>
        <button
          type="button"
          className="h-8 shrink-0 rounded-lg border border-line bg-panel px-3 text-xs font-medium text-ivory"
          onClick={() => void openAt(crumbs)}
        >
          {saveFolder ? "更改" : "選擇"}
        </button>
        {saveFolder ? (
          <button
            type="button"
            className="h-8 shrink-0 rounded-lg border border-line px-2.5 text-xs text-mist hover:text-ivory"
            onClick={() => setSaveFolder(null)}
          >
            清除
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="rounded-lg border border-line/80 bg-panel p-2.5">
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-mist">
            {crumbs.map((crumb, index) => (
              <button
                key={crumb.id || "root"}
                type="button"
                className="underline decoration-line underline-offset-2 hover:text-ivory"
                onClick={() => void openAt(crumbs.slice(0, index + 1))}
              >
                {crumb.name}
              </button>
            ))}
            <button
              type="button"
              className="ml-auto text-xs text-mist hover:text-ivory"
              onClick={() => setOpen(false)}
            >
              收起
            </button>
          </div>
          {error ? <p className="mb-2 text-xs text-danger">{error}</p> : null}
          <div className="max-h-44 space-y-1 overflow-y-auto">
            {folders.length ? (
              folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  className="flex h-9 w-full items-center rounded-md px-2.5 text-left text-xs text-ivory hover:bg-panel-2"
                  onClick={() => void openAt([...crumbs, { id: folder.id, name: folder.name }])}
                >
                  {folder.name}
                </button>
              ))
            ) : (
              <p className="px-2 py-2 text-xs text-mist">沒有子資料夾。</p>
            )}
          </div>
          <button
            type="button"
            className="mt-2.5 h-9 w-full rounded-lg glass-select text-xs font-semibold text-brass"
            onClick={() => {
              setSaveFolder(at.id ? { id: at.id, name: at.name } : null);
              setOpen(false);
            }}
          >
            {at.id ? `設為「${at.name}」` : "改回雲端根目錄"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function Settings({
  quota = null,
  onLogout,
}: {
  quota?: QuotaInfo | null;
  startOpen?: boolean;
  onLogout?: () => void;
}) {
  const creds = useShelf((s) => s.creds);
  const username = useShelf((s) => s.username);
  const theme = useShelf((s) => s.theme);
  const setTheme = useShelf((s) => s.setTheme);
  const accent = useShelf((s) => s.accent);
  const setAccent = useShelf((s) => s.setAccent);
  const tyndallMode = useShelf((s) => s.tyndallMode);
  const setTyndallMode = useShelf((s) => s.setTyndallMode);
  const cardGlow = useShelf((s) => s.cardGlow);
  const setCardGlow = useShelf((s) => s.setCardGlow);
  const cardHover = useShelf((s) => s.cardHover);
  const setCardHover = useShelf((s) => s.setCardHover);
  const smoothScroll = useShelf((s) => s.smoothScroll);
  const setSmoothScroll = useShelf((s) => s.setSmoothScroll);
  const reduceMotion = useShelf((s) => s.reduceMotion);
  const setReduceMotion = useShelf((s) => s.setReduceMotion);
  const startView = useShelf((s) => s.startView);
  const setStartView = useShelf((s) => s.setStartView);
  const startHomeLane = useShelf((s) => s.startHomeLane);
  const setStartHomeLane = useShelf((s) => s.setStartHomeLane);
  const railMode = useShelf((s) => s.railMode);
  const setRailMode = useShelf((s) => s.setRailMode);
  const showCardDuration = useShelf((s) => s.showCardDuration);
  const setShowCardDuration = useShelf((s) => s.setShowCardDuration);
  const showCardSize = useShelf((s) => s.showCardSize);
  const setShowCardSize = useShelf((s) => s.setShowCardSize);
  const showCardTag = useShelf((s) => s.showCardTag);
  const setShowCardTag = useShelf((s) => s.setShowCardTag);
  const showCardStar = useShelf((s) => s.showCardStar);
  const setShowCardStar = useShelf((s) => s.setShowCardStar);
  const clickMode = useShelf((s) => s.clickMode);
  const setClickMode = useShelf((s) => s.setClickMode);
  const hoverPrefetch = useShelf((s) => s.hoverPrefetch);
  const setHoverPrefetch = useShelf((s) => s.setHoverPrefetch);
  const privacyBlurOnBlur = useShelf((s) => s.privacyBlurOnBlur);
  const setPrivacyBlurOnBlur = useShelf((s) => s.setPrivacyBlurOnBlur);
  const privacyBossKey = useShelf((s) => s.privacyBossKey);
  const setPrivacyBossKey = useShelf((s) => s.setPrivacyBossKey);
  const learnRecommend = useShelf((s) => s.learnRecommend);
  const setLearnRecommend = useShelf((s) => s.setLearnRecommend);
  const rememberProgress = useShelf((s) => s.rememberProgress);
  const setRememberProgress = useShelf((s) => s.setRememberProgress);
  const defaultSort = useShelf((s) => s.defaultSort);
  const setDefaultSort = useShelf((s) => s.setDefaultSort);
  const openHdr = useShelf((s) => s.openHdr);
  const fullscreen = useShelf((s) => s.fullscreen);
  const closeOnEnd = useShelf((s) => s.closeOnEnd);
  const autoplay = useShelf((s) => s.autoplay);
  const interpolate = useShelf((s) => s.interpolate);
  const renderer = useShelf((s) => s.renderer);
  const gpuApi = useShelf((s) => s.gpuApi);
  const logout = useShelf((s) => s.logout);

  const [downloadDir, setDownloadDir] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fetchedQuota, setFetchedQuota] = useState<QuotaInfo | null>(null);
  const [progressCount, setProgressCount] = useState(0);
  const [watchCount, setWatchCount] = useState(0);
  const [cacheInfo, setCacheInfo] = useState({ thumbCount: 0, thumbBytes: 0, thumbMemory: 0, cloudLists: 0, localLists: 0, loading: true });
  const [cacheNote, setCacheNote] = useState("");
  const [cacheBusy, setCacheBusy] = useState(false);

  const themeSlider = useSlidingIndicator(theme);
  const tyndallSlider = useSlidingIndicator(tyndallMode);
  const railSlider = useSlidingIndicator(railMode);
  const clickSlider = useSlidingIndicator(clickMode);
  const mobileClient = isMobileGateway();

  const liveQuota = quota ?? fetchedQuota;

  const refreshCacheStats = useCallback(async () => {
    setCacheInfo((prev) => ({ ...prev, loading: true }));
    try {
      const [thumbs, lists] = await Promise.all([thumbCacheStats(), listCacheStats()]);
      setCacheInfo({
        thumbCount: thumbs.count,
        thumbBytes: thumbs.bytes,
        thumbMemory: thumbs.memoryCount,
        cloudLists: lists.cloudCount,
        localLists: lists.localCount,
        loading: false,
      });
    } catch {
      setCacheInfo((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    const syncCounts = () => {
      setProgressCount(countPlayProgress());
      setWatchCount(countWatchHistory());
    };
    syncCounts();
    window.addEventListener("mythical-progress", syncCounts);
    window.addEventListener("mythical-watch", syncCounts);
    return () => {
      window.removeEventListener("mythical-progress", syncCounts);
      window.removeEventListener("mythical-watch", syncCounts);
    };
  }, []);

  useEffect(() => {
    void refreshCacheStats();
  }, [refreshCacheStats]);

  useEffect(() => {
    const named = readDownloadPath()?.name || "";
    void readDownloadDir().then((handle) => setDownloadDir(named || handle?.name || ""));
  }, []);

  useEffect(() => {
    if (quota || !creds) {
      setFetchedQuota(null);
      return;
    }
    let alive = true;
    void pikpakAbout({ data: creds })
      .then((about) => {
        if (!alive) return;
        if (about?.creds) useShelf.getState().setCreds(about.creds);
        if (about?.ok && about.quota) setFetchedQuota(about.quota);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [quota, creds]);

  const initialChar = (username || "P").trim().slice(0, 1).toUpperCase();
  const quotaPct =
    liveQuota && !liveQuota.unlimited && liveQuota.limit > 0
      ? Math.min(100, Math.max(0, Math.round((liveQuota.used / liveQuota.limit) * 100)))
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 pb-10 text-sm">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-ivory">Phoenix 設定</h1>
      </header>

      <section className="surface-highlight space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-panel-2 font-display text-lg font-semibold text-brass">
              {initialChar}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate font-semibold text-ivory">{username || "未登入 PikPak"}</p>
              {creds ? <p className="text-xs text-mist">{quotaLabel(liveQuota)}</p> : null}
              {quotaPct !== null ? (
                <div className="progress-track h-1.5 w-full max-w-xs">
                  <div className="progress-fill bg-brass" style={{ transform: `scaleX(${quotaPct / 100})` }} />
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {mobileClient ? (
              <button
                type="button"
                onClick={() => void logoutMobileSession()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-3.5 text-xs font-semibold text-brass hover:text-danger"
              >
                <Smartphone className="size-3.5" />
                登出此手機裝置
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen((value) => {
                    const next = !value;
                    if (next) setAssistantOpen(false);
                    return next;
                  });
                }}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold ${mobileOpen ? "glass-select text-brass" : "border border-line bg-ink/60 text-ivory"}`}
              >
                <Smartphone className="size-3.5 text-brass" />
                手機存取
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setAssistantOpen((value) => {
                  const next = !value;
                  if (next) setMobileOpen(false);
                  return next;
                });
              }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold ${assistantOpen ? "glass-select text-brass" : "border border-line bg-ink/60 text-ivory"}`}
            >
              <Sparkles className="size-3.5 text-brass" />
              AI 助理
            </button>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-3.5 text-xs font-medium text-ivory hover:text-danger"
              onClick={() => {
                logout();
                onLogout?.();
              }}
            >
              <LogOut className="size-3.5" />
              登出
            </button>
          </div>
        </div>

        {mobileOpen ? <MobileAccessPanel open={mobileOpen} /> : null}
        {assistantOpen ? <AiAssistantLink open={assistantOpen} onOpenChange={setAssistantOpen} hideTrigger /> : null}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7">
          <PictureSettings />
        </div>

        <section className="surface-highlight flex flex-col justify-between rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5 lg:col-span-5">
          <div>
            <h2 className="mb-2 text-base font-semibold text-ivory">播放與引擎</h2>

            <div className="divide-y divide-line/50">
              <SwitchRow
                label="補幀（SVP）"
                on={Boolean(interpolate)}
                onChange={(value) => useShelf.getState().setInterpolate(value)}
              />
              <SwitchRow
                label="播放時開啟 Windows HDR"
                on={openHdr}
                onChange={(value) => useShelf.getState().setOpenHdr(value)}
              />
              <SwitchRow
                label="預設全螢幕"
                on={fullscreen}
                onChange={(value) => useShelf.getState().setFullscreen(value)}
              />
              <SwitchRow
                label="打開後自動開始播放"
                on={autoplay !== false}
                onChange={(value) => useShelf.getState().setAutoplay(value)}
              />
              <SwitchRow
                label="播完關閉"
                on={closeOnEnd}
                onChange={(value) => useShelf.getState().setCloseOnEnd(value)}
              />
              <SwitchRow
                label="記憶上次播放進度"
                hint="支援內建播放器與電腦端 MPV 自動續播"
                on={rememberProgress !== false}
                onChange={(value) => setRememberProgress(value)}
              />
              <AiSubtitleSetting />
            </div>

            {progressCount > 0 ? (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-line/55 bg-ink/40 px-3 py-2 text-xs">
                <span className="text-mist">已記錄 {progressCount} 部網頁播放進度</span>
                <button
                  type="button"
                  onClick={() => clearPlayProgress()}
                  className="rounded-lg border border-line bg-panel px-2.5 py-1 text-xs text-mist hover:text-danger"
                >
                  清除進度
                </button>
              </div>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line/60 pt-4">
            <label className="block space-y-1.5 text-xs text-mist">
              <span className="block font-medium">渲染器</span>
              <select
                value={renderer}
                onChange={(event) => useShelf.getState().setRenderer(event.target.value as "gpu-next" | "gpu")}
                className="h-10 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
              >
                <option value="gpu-next">gpu-next</option>
                <option value="gpu">gpu</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-xs text-mist">
              <span className="block font-medium">GPU API</span>
              <select
                value={gpuApi || "d3d11"}
                onChange={(event) => useShelf.getState().setGpuApi(event.target.value as "d3d11" | "vulkan" | "opengl")}
                className="h-10 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
              >
                <option value="d3d11">D3D11</option>
                <option value="vulkan">Vulkan</option>
                <option value="opengl">OpenGL</option>
              </select>
            </label>
          </div>
        </section>
      </div>

      {/* 外觀與動效個性化 */}
      <section className="surface-highlight space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5">
        <h2 className="text-base font-semibold text-ivory">外觀與動效</h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div className="space-y-1.5 text-xs text-mist">
              <span className="block font-medium">外觀主題</span>
              <div
                ref={themeSlider.containerRef}
                role="tablist"
                aria-label="外觀主題"
                className="sliding-track grid h-10 grid-cols-2 gap-1 rounded-xl border border-line/80 bg-ink/70 p-1"
                style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.5rem" }}
              >
                <span className={themeSlider.indicatorClassName} style={themeSlider.indicatorStyle} aria-hidden="true" />
                {(
                  [
                    ["dark", "黑夜"],
                    ["light", "白天"],
                  ] as [ThemeName, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    ref={themeSlider.registerItem(id)}
                    type="button"
                    role="tab"
                    aria-selected={theme === id}
                    onClick={() => setTheme(id)}
                    className={`sliding-tab rounded-lg text-xs ${theme === id ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-mist">
              <span className="block font-medium">強調色主題</span>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="強調色主題">
                {ACCENT_OPTIONS.map((item) => {
                  const active = (accent || "brass") === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setAccent(item.id)}
                      className={`flex h-9 items-center justify-center gap-2 rounded-xl border px-2.5 text-xs font-medium ${
                        active ? "glass-select font-semibold text-brass" : "border-line/75 bg-ink/55 text-mist hover:text-ivory"
                      }`}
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

            <div className="space-y-1.5 text-xs text-mist">
              <span className="block font-medium">丁達爾光影背景</span>
              <div
                ref={tyndallSlider.containerRef}
                role="tablist"
                aria-label="丁達爾光影背景"
                className="sliding-track grid h-10 grid-cols-3 gap-1 rounded-xl border border-line/80 bg-ink/70 p-1"
                style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.5rem" }}
              >
                <span className={tyndallSlider.indicatorClassName} style={tyndallSlider.indicatorStyle} aria-hidden="true" />
                {(
                  [
                    ["drift", "動態漂移"],
                    ["static", "靜態光影"],
                    ["off", "關閉純色"],
                  ] as [TyndallMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    ref={tyndallSlider.registerItem(id)}
                    type="button"
                    role="tab"
                    aria-selected={tyndallMode === id}
                    onClick={() => setTyndallMode(id)}
                    className={`sliding-tab rounded-lg text-xs ${tyndallMode === id ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="divide-y divide-line/50 rounded-xl border border-line/60 bg-ink/35 px-3.5 py-1">
            <SwitchRow
              label="卡片滑鼠微光"
              hint="滑鼠移過卡片時的邊緣光暈與反光"
              on={cardGlow !== false}
              onChange={(value) => setCardGlow(value)}
            />
            <SwitchRow
              label="卡片懸停浮起與封面放大"
              hint="滑鼠懸停時的浮起景深與微推進效果"
              on={cardHover !== false}
              onChange={(value) => setCardHover(value)}
            />
            <SwitchRow
              label="平滑滾動"
              hint="關閉後改用系統原生滾輪與觸控板手感"
              on={smoothScroll !== false}
              onChange={(value) => setSmoothScroll(value)}
            />
            <SwitchRow
              label="低動效／極速模式"
              hint="立即完成過場與側欄切換，減少動畫開銷"
              on={Boolean(reduceMotion)}
              onChange={(value) => setReduceMotion(value)}
            />
          </div>
        </div>
      </section>

      {/* 片庫瀏覽與資料夾 */}
      <section className="surface-highlight space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5">
        <h2 className="text-base font-semibold text-ivory">片庫瀏覽與資料夾</h2>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5 text-xs text-mist">
                <span className="block font-medium">啟動預設頁面</span>
                <select
                  value={startView || "home"}
                  onChange={(event) => setStartView(event.target.value as StartView)}
                  className="h-10 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
                >
                  <option value="home">主頁</option>
                  <option value="local">本地</option>
                  <option value="folder">雲端</option>
                  <option value="tags">標籤</option>
                  <option value="star">收藏</option>
                  <option value="pins">常用</option>
                </select>
              </label>

              <label className="block space-y-1.5 text-xs text-mist">
                <span className="block font-medium">主頁預設分頁</span>
                <select
                  value={startHomeLane || "rec"}
                  onChange={(event) => setStartHomeLane(event.target.value as HomeLane)}
                  className="h-10 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
                >
                  <option value="rec">推介</option>
                  <option value="all">全部</option>
                  <option value="cloud">雲端</option>
                  <option value="local">本地</option>
                  <option value="discover">探索</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5 text-xs text-mist">
              <span className="block font-medium">側欄預設狀態</span>
              <div
                ref={railSlider.containerRef}
                role="tablist"
                aria-label="側欄預設狀態"
                className="sliding-track grid h-10 grid-cols-3 gap-1 rounded-xl border border-line/80 bg-ink/70 p-1"
                style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.5rem" }}
              >
                <span className={railSlider.indicatorClassName} style={railSlider.indicatorStyle} aria-hidden="true" />
                {(
                  [
                    ["remember", "記住上次"],
                    ["open", "預設展開"],
                    ["collapsed", "預設收合"],
                  ] as [RailMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    ref={railSlider.registerItem(id)}
                    type="button"
                    role="tab"
                    aria-selected={(railMode || "remember") === id}
                    onClick={() => setRailMode(id)}
                    className={`sliding-tab rounded-lg text-xs ${(railMode || "remember") === id ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 text-xs text-mist">
              <span className="block font-medium">卡片點擊行為</span>
              <div
                ref={clickSlider.containerRef}
                role="tablist"
                aria-label="卡片點擊行為"
                className="sliding-track grid h-10 grid-cols-2 gap-1 rounded-xl border border-line/80 bg-ink/70 p-1"
                style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.5rem" }}
              >
                <span className={clickSlider.indicatorClassName} style={clickSlider.indicatorStyle} aria-hidden="true" />
                {(
                  [
                    ["play", "單擊播放"],
                    ["select", "單擊選取・雙擊播放"],
                  ] as [ClickMode, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    ref={clickSlider.registerItem(id)}
                    type="button"
                    role="tab"
                    aria-selected={(clickMode || "play") === id}
                    onClick={() => setClickMode(id)}
                    className={`sliding-tab rounded-lg text-xs ${(clickMode || "play") === id ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1.5 text-xs text-mist">
              <span className="block font-medium">預設排序</span>
              <select
                value={defaultSort}
                onChange={(event) => setDefaultSort(event.target.value as SortKey)}
                className="h-10 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
              >
                <option value="new">最近更新</option>
                <option value="name">名稱</option>
                <option value="size">檔案大小</option>
                <option value="score">評分</option>
              </select>
            </label>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-line/60 bg-ink/35 px-3.5 py-1.5">
              <p className="pt-1.5 pb-1 text-xs font-medium text-mist">卡片資訊顯示與預載</p>
              <div className="divide-y divide-line/50">
                <SwitchRow
                  label="顯示時長徽章"
                  on={showCardDuration !== false}
                  onChange={(value) => setShowCardDuration(value)}
                />
                <SwitchRow
                  label="顯示檔案大小與來源"
                  on={showCardSize !== false}
                  onChange={(value) => setShowCardSize(value)}
                />
                <SwitchRow
                  label="顯示標籤文字"
                  on={showCardTag !== false}
                  onChange={(value) => setShowCardTag(value)}
                />
                <SwitchRow
                  label="顯示收藏星號"
                  on={showCardStar !== false}
                  onChange={(value) => setShowCardStar(value)}
                />
                <SwitchRow
                  label="滑鼠懸停預載播放連結"
                  hint="移到影片上時預先解析直鏈以加速起播"
                  on={hoverPrefetch !== false}
                  onChange={(value) => setHoverPrefetch(value)}
                />
              </div>
            </div>

            <SaveFolderSetting />

            <div className="surface-highlight flex items-center gap-2.5 rounded-xl border border-line/65 bg-ink/45 p-3">
              <HardDrive className="size-4 shrink-0 text-brass" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-mist">本地資料夾</p>
                <p className="truncate text-sm font-medium text-ivory">{downloadDir || "尚未選擇"}</p>
              </div>
              <button
                type="button"
                className="h-8 shrink-0 rounded-lg border border-line bg-panel px-3 text-xs font-medium text-ivory"
                onClick={() => {
                  void chooseDownloadPlace()
                    .then((picked) => {
                      if (picked?.name) setDownloadDir(picked.name);
                      void syncDesktopVaultToMobile();
                    })
                    .catch((error) => {
                      if (error instanceof DOMException && error.name === "AbortError") return;
                    });
                }}
              >
                {downloadDir ? "更改" : "選擇"}
              </button>
              {downloadDir ? (
                <button
                  type="button"
                  className="h-8 shrink-0 rounded-lg border border-line px-2.5 text-xs text-mist hover:text-ivory"
                  onClick={() => {
                    clearDownloadPath();
                    void clearDownloadDir().then(() => {
                      setDownloadDir("");
                      void syncDesktopVaultToMobile();
                    });
                  }}
                >
                  清除
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* 隱私保護與快取管理 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="surface-highlight flex flex-col justify-between space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5 lg:col-span-6">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Shield className="size-4 text-brass" />
              <h2 className="text-base font-semibold text-ivory">隱私與推介</h2>
            </div>

            <div className="divide-y divide-line/50">
              <SwitchRow
                label="視窗失焦自動模糊"
                hint="切換視窗或離開分頁時自動模糊封面與標題"
                on={Boolean(privacyBlurOnBlur)}
                onChange={(value) => setPrivacyBlurOnBlur(value)}
              />
              <SwitchRow
                label="快速遮蔽快捷鍵（Alt + B）"
                hint="按下 Alt + B 立即模糊畫面並暫停播放中的影片"
                on={privacyBossKey !== false}
                onChange={(value) => setPrivacyBossKey(value)}
              />
              <SwitchRow
                label="推介學習（關閉即無痕瀏覽）"
                hint="關閉時暫停記錄觀看偏好與搜尋歷史，不影響推介權重"
                on={learnRecommend !== false}
                onChange={(value) => setLearnRecommend(value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
            <button
              type="button"
              onClick={() => setManualPrivacyBlur(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-3.5 text-xs font-medium text-ivory"
            >
              <EyeOff className="size-3.5 text-brass" />
              立即遮蔽畫面
            </button>
            <button
              type="button"
              disabled={watchCount === 0}
              onClick={() => clearWatchHistory()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-3.5 text-xs font-medium text-mist hover:text-danger disabled:opacity-40"
            >
              <Trash2 className="size-3.5" />
              清除觀看學習紀錄{watchCount > 0 ? `（${watchCount}）` : ""}
            </button>
          </div>
        </section>

        <section className="surface-highlight flex flex-col justify-between space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5 lg:col-span-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="size-4 text-brass" />
                <h2 className="text-base font-semibold text-ivory">快取與索引管理</h2>
              </div>
              <button
                type="button"
                disabled={cacheInfo.loading}
                onClick={() => void refreshCacheStats()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-ink/55 px-2.5 text-xs text-mist hover:text-ivory disabled:opacity-40"
              >
                <RefreshCw className={`size-3.5 ${cacheInfo.loading ? "animate-spin" : ""}`} />
                重新整理
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-line/60 bg-ink/45 p-3">
                <p className="text-xs text-mist">縮圖快取</p>
                <p className="mt-1 text-sm font-semibold text-ivory tabular-nums">
                  {cacheInfo.loading ? "計算中…" : `${cacheInfo.thumbCount.toLocaleString()} 張`}
                </p>
                <p className="mt-0.5 text-xs text-mist tabular-nums">
                  {cacheInfo.loading ? "—" : `${cacheInfo.thumbBytes > 0 ? formatBytes(cacheInfo.thumbBytes) : "0 B"} · 記憶體 ${cacheInfo.thumbMemory}`}
                </p>
              </div>
              <div className="rounded-xl border border-line/60 bg-ink/45 p-3">
                <p className="text-xs text-mist">列表索引快取</p>
                <p className="mt-1 text-sm font-semibold text-ivory tabular-nums">
                  {cacheInfo.loading ? "計算中…" : `${(cacheInfo.cloudLists + cacheInfo.localLists).toLocaleString()} 份`}
                </p>
                <p className="mt-0.5 text-xs text-mist tabular-nums">
                  {cacheInfo.loading ? "—" : `雲端 ${cacheInfo.cloudLists} · 本地 ${cacheInfo.localLists}`}
                </p>
              </div>
            </div>

            {cacheNote ? <p className="text-xs text-brass">{cacheNote}</p> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
            <button
              type="button"
              disabled={cacheBusy}
              onClick={() => {
                setCacheBusy(true);
                setCacheNote("正在清除縮圖快取…");
                clearCovers();
                void clearThumbCache()
                  .then(() => refreshCacheStats())
                  .then(() => setCacheNote("已清除所有本地縮圖快取。"))
                  .finally(() => setCacheBusy(false));
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-3.5 text-xs font-medium text-ivory hover:text-danger disabled:opacity-40"
            >
              <Trash2 className="size-3.5" />
              清除縮圖快取
            </button>
            <button
              type="button"
              disabled={cacheBusy}
              onClick={() => {
                setCacheBusy(true);
                setCacheNote("正在清除列表快取並重建索引…");
                void clearListCache()
                  .then(() => refreshCacheStats())
                  .then(() => setCacheNote("已清除列表快取，片庫將重新同步最新索引。"))
                  .finally(() => setCacheBusy(false));
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-ink/60 px-3.5 text-xs font-medium text-ivory disabled:opacity-40"
            >
              <RefreshCw className="size-3.5 text-brass" />
              清除列表並重建索引
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

