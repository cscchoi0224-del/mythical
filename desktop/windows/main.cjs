const { app, BrowserWindow, ipcMain, shell, dialog } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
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
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=4096");
app.commandLine.appendSwitch("disable-http-cache");

function homeFile() {
  return path.join(app.getPath("userData"), "home.txt");
}

function readHome() {
  try {
    const url = fs.readFileSync(homeFile(), "utf8").trim();
    if (/^https?:\/\//i.test(url)) return url;
  } catch { /* first launch */ }
  return "";
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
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
  let browser;
  try {
    browser = installBrowser(win, readHome);
  } catch (error) {
    const message = String(error && error.stack || error);
    void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<pre style="color:#f6f1e8;background:#14120e;padding:24px;white-space:pre-wrap">${message.replace(/[<>&]/g, (ch) => ({ "<": "<", ">": ">", "&": "&" }[ch]))}</pre>`)}`);
    return win;
  }
  const fromShell = (event) => event.sender.id === win.webContents.id;
  const fromPage = new Set(["settingsClose", "search", "searchGet"]);
  const fromDock = (event, name) => browser.isDock?.(event.sender) && (name === "chrome" || name === "cancelDock");
  for (const [name, handler] of Object.entries(browser.handlers)) {
    ipcMain.handle(`browser:${name}`, (event, ...args) => {
      if (!fromShell(event) && !fromPage.has(name) && !fromDock(event, name)) return { ok: false };
      return handler(event, ...args);
    });
  }
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  ipcMain.on("browser:dock-report", (_event, cards) => browser.relayDock(cards));
  void win.loadFile(path.join(__dirname, "browser.html")).then(() => browser.openStart());
  return win;
}

app.whenReady().then(() => {
  createWindow();
});

app.on("window-all-closed", () => {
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
  if (result.ok) setTimeout(() => app.quit(), 500);
  return result;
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

