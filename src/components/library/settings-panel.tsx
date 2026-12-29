import { useEffect, useState } from "react";
import { FolderOpen, HardDrive, KeyRound, LogOut } from "lucide-react";
import { AiSubtitleSetting } from "@/components/library/AiSubtitleSheet";
import { GrokLink } from "@/components/library/grok-link";
import { PictureSettings } from "@/components/library/PictureSettings";
import { chooseDownloadPlace, clearDownloadDir, clearDownloadPath, readDownloadDir, readDownloadPath } from "@/lib/download-manager";
import { quotaLabel } from "@/lib/files";
import { pikpakAbout, pikpakList } from "@/lib/pikpak/fns";
import { useShelf, type SortKey, type ThemeName } from "@/lib/shelf";

type QuotaInfo = { used: number; limit: number; unlimited: boolean };
type CloudFolder = { id: string; name: string; kind?: string };

function SwitchRow({
  label,
  hint,
  hintTone = "mist",
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  hintTone?: "mist" | "brass";
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <span className="block font-medium text-ivory">{label}</span>
        {hint ? (
          <span className={`mt-0.5 block text-xs leading-snug ${hintTone === "brass" ? "text-brass" : "text-mist"}`}>
            {hint}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => onChange(!on)}
        className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${on ? "glass-select" : "border-line bg-line/45"}`}
      >
        <span className={`block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/15 transition-transform duration-200 ${on ? "translate-x-5" : "translate-x-0"}`} />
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
  const defaultSort = useShelf((s) => s.defaultSort);
  const setDefaultSort = useShelf((s) => s.setDefaultSort);
  const openHdr = useShelf((s) => s.openHdr);
  const pictureEnabled = useShelf((s) => s.pictureEnabled !== false);
  const nvidiaHdr = useShelf((s) => s.nvidiaHdr);
  const fullscreen = useShelf((s) => s.fullscreen);
  const closeOnEnd = useShelf((s) => s.closeOnEnd);
  const autoplay = useShelf((s) => s.autoplay);
  const interpolate = useShelf((s) => s.interpolate);
  const renderer = useShelf((s) => s.renderer);
  const gpuApi = useShelf((s) => s.gpuApi);
  const logout = useShelf((s) => s.logout);

  const [downloadDir, setDownloadDir] = useState("");
  const [grokOpen, setGrokOpen] = useState(false);
  const [fetchedQuota, setFetchedQuota] = useState<QuotaInfo | null>(null);

  const liveQuota = quota ?? fetchedQuota;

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
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ivory">Phoenix 設定</h1>
          <p className="mt-1 text-xs text-mist">管理雲端帳戶、畫質增強、SVP 補幀與片庫偏好</p>
        </div>
      </header>

      <section className="space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-panel-2 font-display text-lg font-semibold text-brass">
              {initialChar}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-semibold text-ivory">{username || "未登入 PikPak"}</p>
                {username ? (
                  <span className="rounded-md bg-panel-2 px-2 py-0.5 text-[11px] text-mist">雲端片庫</span>
                ) : null}
              </div>
              <p className="text-xs text-mist">
                {creds ? quotaLabel(liveQuota) : "登入後顯示雲端空間與資料夾設定"}
              </p>
              {quotaPct !== null ? (
                <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-panel-2">
                  <div className="h-full rounded-full bg-brass transition-all duration-300" style={{ width: `${quotaPct}%` }} />
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setGrokOpen((value) => !value)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold ${grokOpen ? "glass-select text-brass" : "border border-line bg-ink/60 text-ivory"}`}
            >
              <KeyRound className="size-3.5 text-brass" />
              連接 Grok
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

        {grokOpen ? <GrokLink open={grokOpen} onOpenChange={setGrokOpen} hideTrigger /> : null}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7">
          <PictureSettings />
        </div>

        <section className="flex flex-col justify-between rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5 lg:col-span-5">
          <div>
            <div className="mb-2">
              <h2 className="text-base font-semibold text-ivory">播放與引擎</h2>
              <p className="mt-0.5 text-xs text-mist">MPV 播放器行為、SVP 補幀與渲染介面</p>
            </div>

            <div className="divide-y divide-line/50">
              <SwitchRow
                label="補幀（SVP）"
                hint="透過 SVP 4 進行即時動態補幀"
                on={Boolean(interpolate)}
                onChange={(value) => useShelf.getState().setInterpolate(value)}
              />
              <SwitchRow
                label="播放時開啟 Windows HDR"
                hint={
                  pictureEnabled && nvidiaHdr
                    ? "NVIDIA HDR 已開啟，播放時會自動連動開啟 Windows HDR。"
                    : "播放影片時自動啟用系統 HDR 輸出"
                }
                hintTone={pictureEnabled && nvidiaHdr ? "brass" : "mist"}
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
              <AiSubtitleSetting />
            </div>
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

      <section className="space-y-4 rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5">
        <div>
          <h2 className="text-base font-semibold text-ivory">片庫與資料夾</h2>
          <p className="mt-0.5 text-xs text-mist">外觀主題、預設排序與雲端／本地保存位置</p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 text-xs text-mist">
              <span className="block font-medium">外觀主題</span>
              <div className="grid h-10 grid-cols-2 gap-1 rounded-xl border border-line/80 bg-ink/70 p-1">
                {(
                  [
                    ["dark", "黑夜"],
                    ["light", "白天"],
                  ] as [ThemeName, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTheme(id)}
                    className={`rounded-lg text-xs transition-colors ${theme === id ? "glass-select font-semibold text-brass" : "text-mist hover:text-ivory"}`}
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
            <SaveFolderSetting />

            <div className="flex items-center gap-2.5 rounded-xl border border-line/65 bg-ink/45 p-3">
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
                    void clearDownloadDir().then(() => setDownloadDir(""));
                  }}
                >
                  清除
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
