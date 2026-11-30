const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { play, warm, shutdown } = require("./mpv.cjs");
const { downloadFile, listDirectory, makeDirectory } = require("./download.cjs");
const { startUpdate } = require("./update.cjs");
const { thumbs } = require("./thumb.cjs");
const { installBrowser } = require("./browser.cjs");

app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");
app.commandLine.appendSwitch("enable-accelerated-video-decode");
app.commandLine.appendSwitch("enable-accelerated-video-encode");
app.commandLine.appendSwitch("disable-gpu-driver-bug-workarounds");
app.commandLine.appendSwitch("use-angle", "d3d11");
app.commandLine.appendSwitch("enable-features", "D3D11VideoDecoder,PlatformHEVCDecoderSupport,CanvasOopRasterization");
app.commandLine.appendSwitch("disable-features", "ExtensionManifestV2Unsupported,ExtensionManifestV2Disabled");
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=4096");
app.commandLine.appendSwitch("disable-http-cache");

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

function createWindow() {
  const saved = readWindowSize();
  const win = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    minWidth: 960,
    minHeight: 640,
    show: !saved.maximized,
    backgroundColor: "#14120e",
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
  if (saved.maximized) {
    win.maximize();
    win.show();
  }
  let browser;
  try {
    browser = installBrowser(win, readHome);
  } catch (error) {
    const message = String(error && error.stack || error);
    void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<pre style="color:#f6f1e8;background:#14120e;padding:24px;white-space:pre-wrap">${message.replace(/[<>&]/g, (ch) => ({ "<": "<", ">": ">", "&": "&" }[ch]))}</pre>`)}`);
    return win;
  }
  const fromShell = (event) => event.sender.id === win.webContents.id || browser.isExtensions?.(event.sender);
  const fromPage = new Set(["settingsClose", "search", "searchGet"]);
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

app.whenReady().then(() => {
  void warm();
  createWindow();
});

app.on("before-quit", () => {
  void shutdown();
});

app.on("window-all-closed", () => {
  void shutdown();
  app.quit();
});

ipcMain.handle("pianxia:home", (event, url) => {
  const next = String(url || "").trim();
  if (!/^https?:\/\//i.test(next)) return { ok: false, message: "請貼上 http 或 https 網址。" };
  fs.mkdirSync(path.dirname(homeFile()), { recursive: true });
  fs.writeFileSync(homeFile(), next);
  return { ok: true };
});

ipcMain.handle("pianxia:update", async (event, body) => {
  const result = await startUpdate({
    url: body?.url,
    pageUrl: event.sender.getURL(),
    appDir: __dirname,
    exe: app.getPath("exe"),
  });
  if (result.ok) {
    app.relaunch();
    app.exit(0);
  }
  return result;
});

ipcMain.handle("pianxia:play", (_event, body) => play(body || {}));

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
  return play({ urls: [dest], titles: [body?.title || "Telegram"], fresh: true, fullscreen: false });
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

ipcMain.handle("pianxia:play-local-start", (_event, body) => {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const dir = path.join(os.tmpdir(), "phoenix-tg");
  fs.mkdirSync(dir, { recursive: true });
  const raw = String(body?.name || "telegram.mp4");
  const safe = raw.replace(/[^\w.\- ()\u4e00-\u9fff]/g, "_").slice(-80) || "telegram.mp4";
  const dest = path.join(dir, `${id}-${safe}`);
  const fd = fs.openSync(dest, "w");
  localPlays.set(id, { dest, fd, title: String(body?.title || "Telegram"), bytes: 0 });
  return { ok: true, id };
});

ipcMain.handle("pianxia:play-local-chunk", (_event, body) => {
  const job = localPlays.get(String(body?.id || ""));
  if (!job) return { ok: false, message: "播放工作不在了。" };
  const chunk = localBytes(body?.bytes);
  if (!chunk) return { ok: false, message: "影片片段不對。" };
  fs.writeSync(job.fd, chunk);
  job.bytes += chunk.length;
  return { ok: true };
});

ipcMain.handle("pianxia:play-local-finish", (_event, body) => {
  const id = String(body?.id || "");
  const job = localPlays.get(id);
  if (!job) return { ok: false, message: "播放工作不在了。" };
  localPlays.delete(id);
  fs.closeSync(job.fd);
  if (!job.bytes) {
    fs.rmSync(job.dest, { force: true });
    return { ok: false, message: "影片是空的。" };
  }
  return play({
    ...body,
    urls: [job.dest],
    titles: [job.title],
    fresh: true,
    id: undefined,
  });
});

const directJobs = new Map();
let thumbGen = 0;

ipcMain.handle("pianxia:thumbs", async (event, body) => {
  const token = ++thumbGen;
  const cache = path.join(app.getPath("userData"), "thumbs");
  const items = await thumbs(cache, body?.directory, body?.files, (item) => {
    if (token !== thumbGen) return;
    event.sender.send("pianxia:thumb", item);
  }, () => token !== thumbGen);
  return { ok: token === thumbGen, items: token === thumbGen ? items : [] };
});

ipcMain.handle("pianxia:pick-folder", async () => {
  const picked = await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
  const folder = picked.filePaths?.[0];
  if (picked.canceled || !folder) return { ok: false };
  return { ok: true, path: folder, name: path.basename(folder) };
});

ipcMain.handle("pianxia:list-dir", (_event, body) => listDirectory(body?.directory, body?.relative));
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

ipcMain.handle("pianxia:download-cancel", (_event, id) => {
  directJobs.get(String(id || ""))?.abort();
  return { ok: true };
});

ipcMain.handle("pianxia:download", async (event, body) => {
  const id = String(body?.id || "");
  const signal = new AbortController();
  directJobs.set(id, signal);
  try {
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

