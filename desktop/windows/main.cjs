const { app, BrowserWindow, ipcMain, screen, shell, dialog } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { play, appendPlay, setVolume, playEmbedded, stopDock, onDockEnded, dockStatus, dockKey, dockSeek, warm, shutdown } = require("./mpv.cjs");
const { downloadFile, listDirectory, makeDirectory } = require("./download.cjs");
const rustBridge = require("./rust-bridge.cjs");
const { gcidFile } = require("./gcid.cjs");
const { startUpdate, pullLatest, checkLatest } = require("./update.cjs");
const embedHost = require("./embed-host.cjs");
const { thumbs, frameOf } = require("./thumb.cjs");
const { previewFrames } = require("./preview.cjs");
const { installBrowser } = require("./browser.cjs");
const { classifyHome, isLoopback, readStatus, writeStatus, readVersions } = require("./link.cjs");
const { startLocalService, stopLocalService } = require("./local-server.cjs");
const { startMediaProxy, stopMediaProxy, mediaFallback, localPlayUrl, registerThumbDir, thumbFileUrl } = require("./media-proxy.cjs");
const { readOnline, readMore, resolveOne } = require("./online.cjs");
const { readDiscoverPage, readLtx } = require("./discover.cjs");
const { openGrokTunnel, stopGrokTunnel } = require("./tunnel.cjs");
const {
  initMobileGateway,
  setMobileAccess,
  getMobileStatus,
  issueMobilePairTicket,
  revokeMobileSessions,
  syncMobileVault,
  allowMobileFirewall,
  reconnectMobileTunnel,
  stopMobileGateway,
} = require("./mobile-gateway.cjs");

app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("enable-accelerated-video-decode");
app.commandLine.appendSwitch("enable-accelerated-video-encode");
app.commandLine.appendSwitch("use-angle", "d3d11");
app.commandLine.appendSwitch("enable-features", "D3D11VideoDecoder,PlatformHEVCDecoderSupport");
app.commandLine.appendSwitch("disable-features", "ExtensionManifestV2Unsupported,ExtensionManifestV2Disabled");
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=4096");

function homeFile() {
  return path.join(app.getPath("userData"), "home.txt");
}

function windowFile() {
  return path.join(app.getPath("userData"), "window.json");
}

function readWindowSize() {
  try {
    const data = JSON.parse(fs.readFileSync(windowFile(), "utf8"));
    const width = Math.round(Number(data.width));
    const height = Math.round(Number(data.height));
    if (width >= 960 && height >= 640 && width <= 8000 && height <= 8000) {
      return { width, height, maximized: data.maximized === true };
    }
  } catch { /* first launch */ }
  return { width: 1440, height: 900, maximized: false };
}

function rememberWindow(win) {
  const save = () => {
    if (win.isDestroyed()) return;
    const bounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
    const payload = JSON.stringify({
      width: Math.max(960, Math.round(bounds.width)),
      height: Math.max(640, Math.round(bounds.height)),
      maximized: win.isMaximized(),
    });
    try {
      fs.mkdirSync(path.dirname(windowFile()), { recursive: true });
      fs.writeFileSync(windowFile(), payload);
    } catch { /* keep the last size */ }
  };
  win.on("close", save);
}

function readHome() {
  try {
    const url = fs.readFileSync(homeFile(), "utf8").trim();
    if (/^https?:\/\//i.test(url)) return url;
  } catch { /* first launch */ }
  return "";
}

let shellWindow = null;
let embedTarget = null;
let embedCss = null;
let embedTick = 0;

function hwndOf(win) {
  if (!win || win.isDestroyed()) return "0";
  const buf = win.getNativeWindowHandle();
  if (buf.length >= 8) return buf.readBigUInt64LE(0).toString();
  return String(buf.readUInt32LE(0));
}

function viewOrigin(win, contents) {
  if (!contents || contents === win.webContents) return { x: 0, y: 0 };
  const views = typeof win.getBrowserViews === "function" ? win.getBrowserViews() : [];
  const found = views.find((view) => view.webContents === contents);
  if (!found) return { x: 0, y: 0 };
  const box = found.getBounds();
  return { x: box.x || 0, y: box.y || 0 };
}

function embedPixels(contents, rect) {
  const win = BrowserWindow.fromWebContents(contents) || shellWindow;
  if (!win || win.isDestroyed() || !rect) return null;
  const width = Number(rect.width);
  const height = Number(rect.height);
  if (!(width >= 80) || !(height >= 45)) return null;
  const origin = viewOrigin(win, contents);
  const content = win.getContentBounds();
  const scale = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
  const factor = embedHostDpi ? scale : 1;
  return {
    x: Math.round((content.x + origin.x + Number(rect.x || 0)) * factor),
    y: Math.round((content.y + origin.y + Number(rect.y || 0)) * factor),
    w: Math.max(80, Math.round(width * factor)),
    h: Math.max(45, Math.round(height * factor)),
    r: Math.max(8, Math.round(16 * factor)),
  };
}

let embedHostDpi = false;

async function moveEmbed() {
  if (!embedTarget || embedTarget.isDestroyed() || !embedCss || !shellWindow || shellWindow.isDestroyed() || shellWindow.isMinimized()) {
    embedHost.hide();
    return;
  }
  const host = await embedHost.start(hwndOf(shellWindow));
  if (!host?.hwnd) return;
  embedHostDpi = Boolean(host.dpiAware);
  const pixels = embedPixels(embedTarget, embedCss);
  if (!pixels) return;
  const stamp = `${pixels.x}:${pixels.y}:${pixels.w}:${pixels.h}`;
  if (stamp === embedTick) return;
  embedTick = stamp;
  embedHost.place(pixels);
}

function rememberEmbed(contents, rect) {
  if (!contents || contents.isDestroyed() || !rect) return;
  embedTarget = contents;
  embedCss = { x: Number(rect.x) || 0, y: Number(rect.y) || 0, width: Number(rect.width) || 0, height: Number(rect.height) || 0 };
}

function watchShell(win) {
  const refresh = () => { void moveEmbed(); };
  win.on("move", refresh);
  win.on("resize", refresh);
  win.on("maximize", refresh);
  win.on("unmaximize", refresh);
  win.on("restore", refresh);
  win.on("minimize", () => embedHost.hide());
}

function broadcastEmbedEnd() {
  embedHost.hide();
  embedTarget = null;
  embedCss = null;
  embedTick = 0;
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue;
    try { win.webContents.send("pianxia:embed-end"); } catch { /* already gone */ }
    for (const view of (typeof win.getBrowserViews === "function" ? win.getBrowserViews() : [])) {
      try { view.webContents.send("pianxia:embed-end"); } catch { /* already gone */ }
    }
  }
}

onDockEnded(broadcastEmbedEnd);

function createWindow() {
  const saved = readWindowSize();
  const win = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    minWidth: 960,
    minHeight: 640,
    show: !saved.maximized,
    backgroundColor: "#110e0b",
    autoHideMenuBar: true,
    title: "Mythical",
    icon: path.join(__dirname, "mythical.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  rememberWindow(win);
  shellWindow = win;
  watchShell(win);
  win.on("closed", () => {
    for (const other of BrowserWindow.getAllWindows()) {
      if (other.isDestroyed()) continue;
      try { other.destroy(); } catch { /* already gone */ }
    }
  });
  if (saved.maximized) {
    win.maximize();
    win.show();
  }
  let browser;
  try {
    browser = installBrowser(win, readHome);
    notifyHome = (info) => browser.applyHome?.(info);
  } catch (error) {
    const message = String(error && error.stack || error);
    void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<pre style="color:#f6f1e8;background:#14120e;padding:24px;white-space:pre-wrap">${message.replace(/[<>&]/g, (ch) => ({ "<": "<", ">": ">", "&": "&" }[ch]))}</pre>`)}`);
    return win;
  }
  const fromShell = (event) => event.sender.id === win.webContents.id || browser.isExtensions?.(event.sender);
  const fromPage = new Set(["settings", "settingsClose", "search", "searchGet"]);
  const fromDock = (event, name) => browser.isDock?.(event.sender) && (name === "chrome" || name === "cancelDock" || name === "saveMagnet" || name === "dismissMagnet");
  for (const [name, handler] of Object.entries(browser.handlers)) {
    ipcMain.handle(`browser:${name}`, (event, ...args) => {
      if (!fromShell(event) && !fromPage.has(name) && !fromDock(event, name)) {
        if (name === "activeTab" && browser.isExtensionPage?.(event.sender)) return handler(event, ...args);
        return { ok: false };
      }
      return handler(event, ...args);
    });
  }
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  ipcMain.on("browser:dock-report", (_event, cards) => browser.relayDock(cards));
  void win.loadFile(path.join(__dirname, "browser.html")).then(async () => {
    await Promise.race([browser.whenExtensions?.(), new Promise((resolve) => setTimeout(resolve, 4000))]);
    browser.openStart();
  });
  return win;
}

function modeFile() {
  return path.join(app.getPath("userData"), "home-mode.txt");
}

function linkFile() {
  return path.join(app.getPath("userData"), "link.json");
}

function queueFile() {
  return path.join(app.getPath("userData"), "magnet-queue.json");
}

function readMode(savedHome) {
  try {
    const mode = fs.readFileSync(modeFile(), "utf8").trim();
    if (mode === "local" || mode === "remote") return mode;
  } catch { /* first launch or an older shell */ }
  if (savedHome && !isLoopback(savedHome)) return "remote";
  return "local";
}

function writeMode(mode) {
  fs.mkdirSync(path.dirname(modeFile()), { recursive: true });
  fs.writeFileSync(modeFile(), mode);
}

let notifyHome = () => {};

function publishLink(patch) {
  const prev = readStatus(linkFile());
  writeStatus(linkFile(), { ...prev, ...patch, at: Date.now() });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const wins = BrowserWindow.getAllWindows().filter((item) => !item.isDestroyed());
    const visible = wins.find((item) => item.isVisible() || item.isMinimized());
    if (visible) {
      if (visible.isMinimized()) visible.restore();
      visible.show();
      visible.focus();
      return;
    }
    if (!app.isReady() || !wins.length) return;
    shutDown();
    app.relaunch();
    app.exit(0);
  });

  app.whenReady().then(async () => {
    const userData = app.getPath("userData");
    const versions = readVersions(__dirname);
    const saved = readHome();
    const mode = readMode(saved);
    const [local, media] = await Promise.all([
      startLocalService({ root: __dirname, userData }),
      startMediaProxy(),
    ]);
    let home = saved;
    if (local.ok && mode !== "remote") {
      home = local.url;
      fs.mkdirSync(path.dirname(homeFile()), { recursive: true });
      fs.writeFileSync(homeFile(), home);
      writeMode("local");
    }
    const usingRemote = mode === "remote" && Boolean(home);
    publishLink({
      ok: Boolean(local.ok || usingRemote),
      mode: usingRemote ? "remote" : local.ok ? "local" : "off",
      url: local.url || "",
      home,
      error: local.ok || usingRemote ? "" : local.error,
      localError: local.ok ? "" : local.error,
      warning: versions.warning,
      shell: versions.shell,
      web: versions.web,
      build: versions.build,
      expectedWeb: versions.expectedWeb,
      match: versions.match,
      media: Boolean(media.ok),
    });
    createWindow();
    if (local.ok) {
      void initMobileGateway(userData).catch(() => undefined);
    }
    setTimeout(() => {
      if (quitting) return;
      void (async () => {
        let stopped = false;
        try {
          const check = await checkLatest({ local: versions });
          if (!check.hasUpdate || quitting) return;
          const pulled = await pullLatest({
            appDir: __dirname,
            exe: app.getPath("exe"),
            local: versions,
            remote: check.remote,
            beforeApply: async () => {
              if (quitting) throw new Error("已取消更新。");
              if (stopped) return;
              stopped = true;
              stopMobileGateway();
              await stopLocalService();
              stopMediaProxy();
            },
          });
          if (pulled.ok) {
            if (!pulled.defer) app.relaunch();
            app.exit(0);
            return;
          }
          if (pulled.message) {
            versions.warning = [versions.warning, pulled.message].filter(Boolean).join(" ");
            publishLink({ warning: versions.warning });
          }
          if (stopped && !quitting) {
            const [reLocal, reMedia] = await Promise.all([
              startLocalService({ root: __dirname, userData, force: true }),
              startMediaProxy(),
            ]);
            publishLink({
              ok: Boolean(reLocal.ok || usingRemote),
              mode: usingRemote ? "remote" : reLocal.ok ? "local" : "off",
              url: reLocal.url || "",
              error: reLocal.ok || usingRemote ? "" : reLocal.error,
              localError: reLocal.ok ? "" : reLocal.error,
              media: Boolean(reMedia.ok),
            });
          }
        } catch { /* background update check must never disrupt the active window */ }
      })();
    }, 2500);
    setTimeout(() => {
      if (!quitting) void warm(readWarmPrefs());
    }, 1800);
  });
}

function warmPrefsFile() {
  return path.join(app.getPath("userData"), "mpv-warm-prefs.json");
}

function readWarmPrefs() {
  try {
    const raw = JSON.parse(fs.readFileSync(warmPrefsFile(), "utf8"));
    return raw && typeof raw === "object" ? raw : undefined;
  } catch {
    return undefined;
  }
}

let lastSavedWarmSig = "";

function writeWarmPrefs(body) {
  if (!body || typeof body !== "object") return;
  const clean = {
    pictureRev: body.pictureRev ?? 2,
    pictureEnabled: body.pictureEnabled,
    nvidiaSr: body.nvidiaSr,
    superResolution: body.superResolution,
    nvidiaHdr: body.nvidiaHdr,
    hdr: body.hdr,
    openHdr: body.openHdr,
    dlss5: body.dlss5,
    dlaa: body.dlaa,
    dlssNeural: body.dlssNeural,
    dlssScale: body.dlssScale,
    dlssPasses: body.dlssPasses,
    dlssStrength: body.dlssStrength,
    dlssNetwork: body.dlssNetwork,
    dlssMask: body.dlssMask,
    fullscreen: body.fullscreen,
    sharpen: body.sharpen,
    sharpenLevel: body.sharpenLevel,
    denoise: body.denoise,
    denoiseLevel: body.denoiseLevel,
    deband: body.deband,
    closeOnEnd: body.closeOnEnd,
    autoplay: body.autoplay,
    interpolate: body.interpolate,
    renderer: body.renderer,
    gpuApi: body.gpuApi,
    scale: body.scale,
    shader: body.shader,
    theme: body.theme,
  };
  const text = JSON.stringify(clean);
  if (text === lastSavedWarmSig) return;
  lastSavedWarmSig = text;
  try {
    const file = warmPrefsFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text, "utf8");
  } catch { /* non-fatal */ }
}

let quitting = false;

function shutDown() {
  if (quitting) return;
  quitting = true;
  try { stopMobileGateway(); } catch { /* 手機通道沒開 */ }
  try { stopGrokTunnel(); } catch { /* 通道沒開 */ }
  try { stopLocalService(); } catch { /* 本機服務已停 */ }
  try { stopMediaProxy(); } catch { /* 媒體代理已停 */ }
  try { void shutdown({ exit: true }); } catch { /* 播放器已停 */ }
}

app.on("before-quit", () => {
  shutDown();
});

app.on("window-all-closed", () => {
  shutDown();
  app.quit();
});

ipcMain.handle("pianxia:grok-tunnel", () => openGrokTunnel(app.getPath("userData")));
ipcMain.handle("pianxia:mobile-status", () => getMobileStatus(app.getPath("userData")));
ipcMain.handle("pianxia:mobile-set", (_event, patch) => setMobileAccess(app.getPath("userData"), patch || {}));
ipcMain.handle("pianxia:mobile-pair-ticket", () => issueMobilePairTicket(app.getPath("userData")));
ipcMain.handle("pianxia:mobile-revoke", (_event, body) => revokeMobileSessions(app.getPath("userData"), body || {}));
ipcMain.handle("pianxia:mobile-sync-push", (_event, patch) => syncMobileVault(app.getPath("userData"), patch || {}));
ipcMain.handle("pianxia:mobile-firewall", () => allowMobileFirewall(app.getPath("userData")));
ipcMain.handle("pianxia:mobile-tunnel-reconnect", () => reconnectMobileTunnel(app.getPath("userData")));

ipcMain.handle("pianxia:home", (_event, url) => {
  const judged = classifyHome(url);
  if (!judged.ok) return judged;
  fs.mkdirSync(path.dirname(homeFile()), { recursive: true });
  fs.writeFileSync(homeFile(), judged.url);
  writeMode(judged.mode);
  publishLink({ ok: true, mode: judged.mode, home: judged.url, error: "" });
  notifyHome(judged);
  return { ok: true, mode: judged.mode, url: judged.url };
});

ipcMain.handle("pianxia:link", () => readStatus(linkFile()));

ipcMain.handle("pianxia:use-local", async () => {
  const local = await startLocalService({ root: __dirname, userData: app.getPath("userData") });
  if (!local.ok) {
    publishLink({ ok: false, mode: "off", error: local.error });
    return { ok: false, message: local.error || "本機服務沒有起來。" };
  }
  fs.mkdirSync(path.dirname(homeFile()), { recursive: true });
  fs.writeFileSync(homeFile(), local.url);
  writeMode("local");
  publishLink({ ok: true, mode: "local", url: local.url, home: local.url, error: "" });
  notifyHome({ ok: true, mode: "local", url: local.url });
  return { ok: true, url: local.url, message: "已改回本機。" };
});

ipcMain.handle("pianxia:media-fallback", (_event, raw) => mediaFallback(raw));
ipcMain.handle("pianxia:local-play", (_event, filePath) => localPlayUrl(filePath));

ipcMain.handle("pianxia:queue-save", (_event, cards) => {
  const list = Array.isArray(cards) ? cards.slice(0, 8) : [];
  fs.mkdirSync(path.dirname(queueFile()), { recursive: true });
  fs.writeFileSync(queueFile(), JSON.stringify(list));
  return { ok: true };
});

ipcMain.handle("pianxia:queue-load", () => {
  try {
    const list = JSON.parse(fs.readFileSync(queueFile(), "utf8"));
    return { ok: true, cards: Array.isArray(list) ? list : [] };
  } catch {
    return { ok: true, cards: [] };
  }
});

ipcMain.handle("pianxia:update", async (event, body) => {
  const kind = body?.kind === "all" ? "all" : body?.kind === "web" ? "web" : "shell";
  let stopped = false;
  const beforeApply = async () => {
    if (stopped) return;
    stopped = true;
    stopMobileGateway();
    await stopLocalService();
    stopMediaProxy();
  };
  let result;
  if (kind === "all") {
    const versions = readVersions(__dirname);
    const check = await checkLatest({ local: versions });
    if (check.hasUpdate) {
      result = await pullLatest({
        appDir: __dirname,
        exe: app.getPath("exe"),
        local: versions,
        remote: check.remote,
        beforeApply,
      });
    } else {
      result = { ok: false, message: "已經是最新。" };
    }
  } else {
    result = await startUpdate({
      url: body?.url,
      pageUrl: event.sender.getURL(),
      appDir: __dirname,
      exe: app.getPath("exe"),
      kind,
      beforeApply,
    });
  }
  if (!result.ok) {
    if (stopped) {
      const userData = app.getPath("userData");
      const [local, media] = await Promise.all([
        startLocalService({ root: __dirname, userData, force: true }),
        startMediaProxy(),
      ]);
      publishLink({
        ok: Boolean(local.ok),
        mode: local.ok ? "local" : "off",
        url: local.url || "",
        error: local.ok ? "" : local.error,
        localError: local.ok ? "" : local.error,
        media: Boolean(media.ok),
      });
    }
    return result;
  }
  if (!result.defer) app.relaunch();
  app.exit(0);
  return result;
});

ipcMain.handle("pianxia:play", (_event, body) => {
  if (body && typeof body === "object" && body.pictureRev) writeWarmPrefs(body);
  return play(body || {});
});
ipcMain.handle("pianxia:play-more", (_event, body) => appendPlay(body || {}));
ipcMain.handle("pianxia:warm", (_event, body) => {
  if (body && typeof body === "object") writeWarmPrefs(body);
  void warm(body || readWarmPrefs());
  return { ok: true };
});
ipcMain.handle("pianxia:volume", (_event, value) => setVolume(value));

ipcMain.handle("pianxia:play-embed", async (event, body) => {
  rememberEmbed(event.sender, body?.rect);
  await moveEmbed();
  const host = await embedHost.start(hwndOf(shellWindow));
  if (!host?.hwnd) return { ok: false, message: "播放區域沒有準備好。" };
  const rest = { ...(body || {}) };
  delete rest.rect;
  const result = await playEmbedded(rest, host.hwnd);
  if (!result?.ok) {
    embedHost.hide();
    embedTarget = null;
  }
  return result;
});

ipcMain.handle("pianxia:embed-rect", async (event, rect) => {
  rememberEmbed(event.sender, rect);
  await moveEmbed();
  return { ok: true };
});

ipcMain.handle("pianxia:embed-close", async () => {
  embedTarget = null;
  embedCss = null;
  embedTick = 0;
  embedHost.hide();
  await stopDock();
  return { ok: true };
});

ipcMain.handle("pianxia:embed-status", () => dockStatus());
ipcMain.handle("pianxia:embed-key", (_event, key) => dockKey(key));
ipcMain.handle("pianxia:embed-seek", (_event, seconds) => dockSeek(seconds));

function saveUrl(url, dest) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        resolve(saveUrl(new URL(res.headers.location, url).href, dest));
        return;
      }
      if (status !== 200) {
        res.resume();
        reject(new Error(`影片位址回應 ${status}`));
        return;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const out = fs.createWriteStream(dest);
      res.pipe(out);
      out.on("finish", () => resolve(dest));
      out.on("error", reject);
    });
    req.on("error", reject);
  });
}

ipcMain.handle("pianxia:play-file", async (_event, body) => {
  const url = String(body?.url || "");
  if (!/^https?:\/\//i.test(url)) return { ok: false, message: "沒有影片位址。" };
  const dest = path.join(os.tmpdir(), "phoenix-tg", `${Date.now()}.mp4`);
  try {
    await saveUrl(url, dest);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "沒有下載到本機。" };
  }
  return play({ ...(readWarmPrefs() || {}), urls: [dest], titles: [body?.title || "Telegram"], fullscreen: false });
});

const localPlays = new Map();

function localBytes(bytes) {
  if (typeof bytes === "string") return Buffer.from(bytes, "base64");
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof ArrayBuffer) return Buffer.from(bytes);
  if (ArrayBuffer.isView(bytes)) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes && bytes.type === "Buffer" && Array.isArray(bytes.data)) return Buffer.from(bytes.data);
  if (Array.isArray(bytes)) return Buffer.from(bytes);
  return null;
}

ipcMain.handle("pianxia:play-local-start", async (_event, body) => {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const dir = path.join(os.tmpdir(), "phoenix-tg");
  await fs.promises.mkdir(dir, { recursive: true });
  const raw = String(body?.name || "telegram.mp4");
  const safe = raw.replace(/[^\w.\- ()\u4e00-\u9fff]/g, "_").slice(-80) || "telegram.mp4";
  const dest = path.join(dir, `${id}-${safe}`);
  const handle = await fs.promises.open(dest, "w");
  localPlays.set(id, { dest, handle, title: String(body?.title || "Telegram"), bytes: 0 });
  return { ok: true, id };
});

ipcMain.handle("pianxia:play-local-chunk", async (_event, body) => {
  const job = localPlays.get(String(body?.id || ""));
  if (!job) return { ok: false, message: "播放工作不在了。" };
  const chunk = localBytes(body?.bytes);
  if (!chunk) return { ok: false, message: "影片片段不對。" };
  await job.handle.write(chunk);
  job.bytes += chunk.length;
  return { ok: true };
});

ipcMain.handle("pianxia:play-local-finish", async (_event, body) => {
  const id = String(body?.id || "");
  const job = localPlays.get(id);
  if (!job) return { ok: false, message: "播放工作不在了。" };
  localPlays.delete(id);
  await job.handle.close();
  if (!job.bytes) {
    await fs.promises.rm(job.dest, { force: true }).catch(() => undefined);
    return { ok: false, message: "影片是空的。" };
  }
  const saved = readWarmPrefs() || {};
  return play({
    ...saved,
    ...body,
    urls: [job.dest],
    titles: [job.title],
    fresh: body?.fresh === true,
    id: undefined,
  });
});

const directJobs = new Map();

ipcMain.handle("pianxia:thumbs", async (event, body) => {
  const cache = path.join(app.getPath("userData"), "thumbs");
  registerThumbDir("thumbs", cache);
  await startMediaProxy().catch(() => undefined);
  const urlFor = (name) => thumbFileUrl("thumbs", name);
  const native = rustBridge.call("thumbs", {
    directory: body?.directory,
    files: body?.files,
    cache,
  }, (msg) => {
    if (msg.event !== "thumb" || event.sender.isDestroyed()) return;
    event.sender.send("pianxia:thumb", { path: msg.path, thumbnail: msg.thumbnail });
  });
  if (native) {
    try {
      const result = await native;
      if (result?.ok && Array.isArray(result.items)) return { ok: true, items: result.items };
    } catch { /* the Node extractor still runs */ }
  }
  const items = await thumbs(cache, body?.directory, body?.files, (item) => {
    if (event.sender.isDestroyed()) return;
    event.sender.send("pianxia:thumb", item);
  }, () => event.sender.isDestroyed(), urlFor);
  return { ok: !event.sender.isDestroyed(), items: event.sender.isDestroyed() ? [] : items };
});

const frameWait = [];
let frameActive = 0;
function takeFrame() {
  if (frameActive < 2) {
    frameActive += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => frameWait.push(resolve));
}
function releaseFrame() {
  const next = frameWait.shift();
  if (next) next();
  else frameActive -= 1;
}
ipcMain.handle("pianxia:frame", async (_event, body) => {
  const id = String(body?.id || "");
  const url = String(body?.url || "");
  if (!id || !/^https:\/\//.test(url)) return { ok: false };
  const cache = path.join(app.getPath("userData"), "thumbs");
  registerThumbDir("thumbs", cache);
  await startMediaProxy().catch(() => undefined);
  const urlFor = (name) => thumbFileUrl("thumbs", name);
  const native = rustBridge.call("frame", { id, url, cache });
  if (native) {
    try {
      const result = await native;
      if (result?.ok && result.thumbnail) return { ok: true, thumbnail: result.thumbnail };
    } catch { /* keep the FFmpeg limit below */ }
  }
  await takeFrame();
  try {
    const thumbnail = await frameOf(cache, id, url, urlFor);
    return { ok: Boolean(thumbnail), thumbnail };
  } finally {
    releaseFrame();
  }
});

ipcMain.handle("pianxia:preview", async (_event, body) => {
  const cache = path.join(app.getPath("userData"), "previews");
  registerThumbDir("previews", cache);
  await startMediaProxy().catch(() => undefined);
  const urlFor = (name) => thumbFileUrl("previews", name);
  const frames = await previewFrames(cache, { path: body?.path, size: body?.size, modifiedTime: body?.modifiedTime }, urlFor);
  return { ok: frames.length > 0, frames };
});

ipcMain.handle("pianxia:pick-folder", async () => {
  const picked = await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
  const folder = picked.filePaths?.[0];
  if (picked.canceled || !folder) return { ok: false };
  return { ok: true, path: folder, name: path.basename(folder) };
});

ipcMain.handle("pianxia:list-dir", async (_event, body) => {
  const native = rustBridge.call("list", {
    directory: body?.directory,
    relative: body?.relative || "",
    limit: body?.limit,
    offset: body?.offset,
    sort: body?.sort,
  });
  if (native) {
    try {
      const result = await native;
      if (result?.ok && Array.isArray(result.items)) return { items: result.items, total: Number(result.total) || result.items.length, done: result.done !== false };
    } catch { /* paged Node scan remains */ }
  }
  return listDirectory(body?.directory, body?.relative, body || {});
});
ipcMain.handle("pianxia:online", (event) => readOnline(event.sender).then((files) => ({ ok: files.length > 0, files })).catch(() => ({ ok: false, files: [] })));
ipcMain.handle("pianxia:online-more", (event) => readMore(event.sender).then((files) => ({ ok: files.length > 0, files })).catch(() => ({ ok: false, files: [] })));
ipcMain.handle("pianxia:online-resolve", (_event, href) => {
  const page = String(href || "");
  if (!/^https:\/\/([^/]+\.)?(missav\.[a-z0-9]+|jable\.tv)\//i.test(page)) return { ok: false, stream: "", cover: "" };
  return resolveOne(page);
});
ipcMain.handle("pianxia:discover-page", (_event, body) => readDiscoverPage(body?.url, body?.code));
ipcMain.handle("pianxia:ltx", (_event, code) => readLtx(code));
ipcMain.handle("pianxia:image", (_event, body) => {
  const file = path.resolve(String(body?.path || ""));
  if (!file || !fs.existsSync(file)) return { ok: false, message: "找不到圖片。" };
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size <= 0 || stat.size > 25 * 1024 * 1024) return { ok: false, message: "圖片太大。" };
  const ext = path.extname(file).slice(1).toLowerCase();
  const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "gif" ? "image/gif" : ext === "bmp" ? "image/bmp" : ext === "avif" ? "image/avif" : "image/jpeg";
  return { ok: true, url: `data:${type};base64,${fs.readFileSync(file).toString("base64")}` };
});

ipcMain.handle("pianxia:mkdir", (_event, body) => {
  try {
    return makeDirectory(body?.directory, body?.relative);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "沒有建立資料夾。" };
  }
});

const gcidJobs = new Map();

ipcMain.handle("pianxia:gcid-cancel", (_event, id) => {
  const key = String(id || "");
  rustBridge.cancel(key);
  gcidJobs.get(key)?.abort();
  return { ok: true };
});

ipcMain.handle("pianxia:gcid", async (event, body) => {
  const id = String(body?.id || "");
  const filePath = path.resolve(String(body?.path || ""));
  if (!filePath) return { ok: false, message: "沒有檔案路徑。" };
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return { ok: false, message: "找不到檔案。" };
  }
  if (!stat.isFile()) return { ok: false, message: "不是檔案。" };
  const signal = new AbortController();
  if (id) gcidJobs.set(id, signal);
  const report = (ratio) => {
    if (!event.sender.isDestroyed()) event.sender.send("pianxia:gcid-progress", { id, ratio });
  };
  try {
    const native = rustBridge.call("gcid", { id, path: filePath, size: stat.size }, (msg) => {
      if (msg.event === "progress") report(Number(msg.ratio) || 0);
    });
    if (native) {
      const result = await native;
      if (signal.signal.aborted) return { ok: false, message: "已取消" };
      const gcid = String(result.gcid || "").toLowerCase();
      if (!/^[a-f0-9]{40}$/.test(gcid)) return { ok: false, message: "GCID 不正確。" };
      return { ok: true, gcid };
    }
    const gcid = await gcidFile(filePath, { signal: signal.signal, onProgress: report });
    return { ok: true, gcid };
  } catch (error) {
    return { ok: false, message: error instanceof Error && error.message !== "canceled" ? error.message : "已取消" };
  } finally {
    if (id) gcidJobs.delete(id);
  }
});

ipcMain.handle("pianxia:download-cancel", (_event, id) => {
  const key = String(id || "");
  rustBridge.cancel(key);
  directJobs.get(key)?.abort();
  return { ok: true };
});

ipcMain.handle("pianxia:download", async (event, body) => {
  const id = String(body?.id || "");
  const signal = new AbortController();
  directJobs.set(id, signal);
  try {
    // Rust bridge speaks the same progress shape. Missing binary keeps download.cjs.
    const native = rustBridge.download(
      {
        id,
        url: body?.url,
        directory: body?.directory,
        name: body?.name,
        threads: Number(body?.threads) || 6,
      },
      (info) => event.sender.send("pianxia:download-progress", { id, ...info }),
    );
    if (native) {
      await native;
      if (signal.signal.aborted) return { ok: false, message: "已取消" };
      return { ok: true };
    }
    await downloadFile({
      url: body?.url,
      directory: body?.directory,
      name: body?.name,
      threads: Number(body?.threads) || 6,
      signal: signal.signal,
      onProgress: (info) => event.sender.send("pianxia:download-progress", { id, ...info }),
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error instanceof Error && error.message !== "canceled" ? error.message : "已取消" };
  } finally {
    directJobs.delete(id);
  }
});

