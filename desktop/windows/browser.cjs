const { app, BrowserView, session, shell, ipcMain } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { installAdblock, COSMETIC } = require("./adblock.cjs");

const PARTITION = "persist:mythical-browser";

function startPage() {
  return pathToFileURL(path.join(__dirname, "start.html")).href;
}

function readEdgeFavorites() {
  const root = path.join(process.env.LOCALAPPDATA || "", "Microsoft", "Edge", "User Data");
  let profile = "Default";
  try {
    const state = JSON.parse(fs.readFileSync(path.join(root, "Local State"), "utf8"));
    const last = state?.profile?.last_used;
    if (typeof last === "string" && fs.existsSync(path.join(root, last, "Bookmarks"))) profile = last;
  } catch {
    /* Edge 沒裝，或最愛還沒寫入 */
  }
  try {
    const data = JSON.parse(fs.readFileSync(path.join(root, profile, "Bookmarks"), "utf8"));
    const roots = data?.roots || {};
    const bar = Array.isArray(roots.bookmark_bar?.children) ? roots.bookmark_bar.children.map(slim).filter(Boolean) : [];
    const extra = [
      ["其他收藏夾", roots.other],
      ["其他裝置", roots.synced],
    ];
    for (const [name, node] of extra) {
      const children = Array.isArray(node?.children) ? node.children.map(slim).filter(Boolean) : [];
      if (children.length) bar.push({ type: "folder", name, children });
    }
    return bar;
  } catch {
    return [];
  }
}

function slim(item) {
  if (!item || typeof item !== "object") return null;
  const name = String(item.name || item.url || "未命名");
  if (typeof item.url === "string" && item.url) return { type: "url", name, url: item.url };
  if (Array.isArray(item.children) || item.type === "folder") {
    const children = Array.isArray(item.children) ? item.children.map(slim).filter(Boolean) : [];
    return { type: "folder", name, children };
  }
  return null;
}

const WATCH = `(() => {
  if (window.__mythicalWatch) return;
  window.__mythicalWatch = true;
  const mark = (event) => {
    const node = event.target;
    const video = node && node.closest ? node.closest("video") : null;
    if (!video) return;
    document.querySelectorAll("video.mythical-picked").forEach((item) => item.classList.remove("mythical-picked"));
    video.classList.add("mythical-picked");
  };
  document.addEventListener("click", mark, true);
  document.addEventListener("play", mark, true);
})()`;

const PROBE = `(() => {
  const usable = (value) => /^https?:\\/\\//i.test(String(value || "")) ? String(value) : "";
  const fromVideo = (video) => {
    if (!video) return "";
    const source = video.querySelector("source[src]");
    return usable(video.currentSrc) || usable(video.src) || usable(source && source.src);
  };
  const videos = [...document.querySelectorAll("video")];
  const picked = document.querySelector("video.mythical-picked");
  let url = fromVideo(picked);
  if (!url) url = fromVideo(videos.find((video) => !video.paused && video.readyState > 0));
  if (!url) {
    const largest = videos.slice().sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0];
    url = fromVideo(largest);
  }
  if (!url) {
    const names = performance.getEntriesByType("resource").map((item) => item.name);
    url = names.filter((name) => /^https?:\\/\\//i.test(name) && (/video\\.twimg\\.com|pbs\\.twimg\\.com\\/tweet_video/i.test(name) || /\\.(mp4|mkv|webm|mov|m4v|m3u8)(\\?|$)/i.test(name))).pop() || "";
  }
  if (!url && /\\.(mp4|mkv|webm|mov|m4v|avi|flv|m3u8)(\\?|$)/i.test(location.href)) url = location.href;
  return { url };
})()`;

function waitForSaver(contents) {
  return waitForName(contents, "__mythicalSave");
}

function waitForName(contents, name) {
  return new Promise((resolve) => {
    let tries = 0;
    const tick = () => {
      contents.executeJavaScript(`typeof window[${JSON.stringify(name)}] === "function"`).then((ready) => {
        if (ready) resolve(true);
        else if (tries++ > 40) resolve(false);
        else setTimeout(tick, 250);
      }).catch(() => resolve(false));
    };
    tick();
  });
}

function searchFile() {
  return path.join(app.getPath("userData"), "search.txt");
}

function readSearch() {
  try {
    const saved = fs.readFileSync(searchFile(), "utf8").trim();
    if (saved === "google" || saved === "bing") return saved;
  } catch { /* first launch */ }
  return "bing";
}

function pixels(url) {
  const size = String(url).match(/(\d{2,4})x(\d{2,4})/);
  return size ? Number(size[1]) * Number(size[2]) : 0;
}

function videoKey(url) {
  const id = String(url).match(/\/(?:ext_tw_video|amplify_video|tweet_video)\/([^/?]+)/i);
  return id ? id[1] : String(url).split("?")[0];
}

function isSavableMedia(url) {
  if (!/^https?:\/\/(?:video(?:-s)?\.twimg\.com|pbs\.twimg\.com)\//i.test(url)) return false;
  if (/\.m4s(\?|$)/i.test(url)) return false;
  if (/\.(mp4|m3u8)(\?|$)/i.test(url)) return true;
  return /\/(?:ext_tw_video|amplify_video|tweet_video)\//i.test(url);
}

const mediaSeen = new Map();

function noteMedia(details) {
  const url = String(details.url || "");
  if (!isSavableMedia(url)) return;
  const id = details.webContentsId;
  if (!id) return;
  const list = mediaSeen.get(id) || [];
  list.push({ url, at: Date.now() });
  mediaSeen.set(id, list.slice(-40));
}

function bestMedia(id) {
  const pool = (mediaSeen.get(id) || []).filter((item) => Date.now() - item.at < 30 * 60 * 1000);
  if (!pool.length) return "";
  const groups = new Map();
  for (const item of pool) {
    const key = videoKey(item.url);
    const group = groups.get(key) || [];
    group.push(item);
    groups.set(key, group);
  }
  let bestGroup = [];
  let newest = 0;
  for (const group of groups.values()) {
    const at = Math.max(...group.map((item) => item.at));
    if (at < newest) continue;
    newest = at;
    bestGroup = group;
  }
  const mp4s = bestGroup.filter((item) => /\.mp4(\?|$)/i.test(item.url));
  const ranked = (mp4s.length ? mp4s : bestGroup).slice().sort((a, b) => pixels(b.url) - pixels(a.url) || b.at - a.at);
  return ranked[0] ? ranked[0].url : "";
}

function tweetId(pageUrl) {
  const page = String(pageUrl || "");
  if (!/(^https?:\/\/)?([^/]+\.)?(x|twitter)\.com\//i.test(page)) return "";
  const match = page.match(/\/status(?:es)?\/(\d{5,})/);
  return match ? match[1] : "";
}

function collectMp4(node, out, depth) {
  if (!node || typeof node !== "object" || depth > 8) return;
  const list = node.video_info?.variants || (Array.isArray(node.variants) ? node.variants : null);
  if (Array.isArray(list)) {
    for (const variant of list) {
      const type = String(variant?.content_type || variant?.type || "");
      const url = String(variant?.url || "");
      if (/video\/mp4/i.test(type) && /^https?:\/\//i.test(url)) out.push({ url, bitrate: Number(variant.bitrate) || 0 });
    }
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === "object") collectMp4(value, out, depth + 1);
  }
}

async function tweetMp4(pageUrl) {
  const id = tweetId(pageUrl);
  if (!id) return "";
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const endpoint = `https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${encodeURIComponent(token)}`;
  try {
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" },
    });
    if (!response.ok) return "";
    const found = [];
    collectMp4(await response.json(), found, 0);
    found.sort((a, b) => b.bitrate - a.bitrate || pixels(b.url) - pixels(a.url));
    return found[0]?.url || "";
  } catch {
    return "";
  }
}

async function resolveMedia(raw, pageUrl) {
  const fromTweet = await tweetMp4(pageUrl);
  if (fromTweet) return fromTweet;
  const url = String(raw || "");
  if (!/^https?:\/\//i.test(url)) return "";
  if (/twimg\.com/i.test(url)) return /\.mp4(\?|$)/i.test(url) ? url : "";
  return url;
}

const grabbed = new Map();

async function downloadMp4(url) {
  const headers = {
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    accept: "*/*",
  };
  let response = await fetch(url, { headers: { ...headers, referer: "https://x.com/" }, signal: AbortSignal.timeout(120000) });
  if (response.status === 403) response = await fetch(url, { headers, signal: AbortSignal.timeout(120000) });
  if (!response.ok) return null;
  const type = response.headers.get("content-type") || "";
  if (/text\/html|xml/i.test(type)) return null;
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length < 12 || buf.length > 800 * 1024 * 1024 || buf.subarray(4, 8).toString() !== "ftyp") return null;
  const dir = path.join(os.tmpdir(), "mythical-x");
  fs.mkdirSync(dir, { recursive: true });
  const id = `${Date.now().toString(36)}${Math.random().toString(16).slice(2, 8)}`;
  const dest = path.join(dir, `${id}.mp4`);
  fs.writeFileSync(dest, buf);
  grabbed.set(id, { path: dest, name: `${id}.mp4`, size: buf.length });
  return { id, name: `${id}.mp4`, size: buf.length };
}

function readGrab(id, offset, length) {
  const item = grabbed.get(String(id || ""));
  if (!item) return null;
  const start = Math.max(0, Number(offset) || 0);
  const count = Math.min(1024 * 1024, Math.max(0, Number(length) || 0));
  if (!count || start >= item.size) return { bytes: Buffer.alloc(0), size: item.size, name: item.name };
  const fd = fs.openSync(item.path, "r");
  try {
    const bytes = Buffer.alloc(Math.min(count, item.size - start));
    fs.readSync(fd, bytes, 0, bytes.length, start);
    return { bytes, size: item.size, name: item.name };
  } finally {
    fs.closeSync(fd);
  }
}

function dropGrab(id) {
  const item = grabbed.get(String(id || ""));
  if (!item) return { ok: true };
  grabbed.delete(String(id));
  fs.rmSync(item.path, { force: true });
  return { ok: true };
}

function installBrowser(win, readHome) {
  const tabs = new Map();
  let seq = 0;
  let activeId = 0;
  let chromeHeight = 126;
  let dockHeight = 0;
  let started = false;
  let engine = readSearch();
  const sess = session.fromPartition(PARTITION);
  sess.on("will-download", (_event, item) => {
    const name = item.getFilename() || "download";
    item.setSavePath(path.join(app.getPath("downloads"), name));
  });
  const adblock = installAdblock(sess, app.getPath("userData"), (url) => isAppUrl(url));
  sess.webRequest.onCompleted({ urls: ["*://*.twimg.com/*"] }, noteMedia);
  ipcMain.removeHandler("pianxia:grab-chunk");
  ipcMain.removeHandler("pianxia:grab-drop");
  ipcMain.handle("pianxia:grab-chunk", (_event, id, offset, length) => readGrab(id, offset, length));
  ipcMain.handle("pianxia:grab-drop", (_event, id) => dropGrab(id));

  function appUrl(realm) {
    const home = readHome();
    if (!home) return "";
    try {
      const url = new URL(home);
      url.searchParams.set("realm", realm);
      return url.href;
    } catch {
      return "";
    }
  }

  function isAppUrl(value) {
    const home = readHome();
    if (!home) return false;
    try {
      return new URL(value).origin === new URL(home).origin;
    } catch {
      return false;
    }
  }

  function send(channel, payload) {
    if (win.isDestroyed()) return;
    win.webContents.send(channel, payload);
  }

  function snapshot() {
    return {
      activeId,
      home: readHome(),
      adblock: adblock.enabled(),
      favorites: readEdgeFavorites(),
      tabs: [...tabs.values()].map((tab) => ({
        id: tab.id,
        kind: tab.kind,
        title: tab.title,
        url: tab.view.webContents.getURL(),
        icon: tab.icon,
        loading: tab.view.webContents.isLoading(),
      })),
    };
  }

  function push() {
    send("browser:state", snapshot());
  }

  let settingsView = null;

  function contentBounds() {
    const [width, height] = win.getContentSize();
    const top = Math.max(88, Math.min(220, chromeHeight));
    const bottom = Math.max(0, Math.min(420, dockHeight));
    return { x: 0, y: top, width: Math.max(0, width), height: Math.max(0, height - top - bottom) };
  }

  function layout() {
    if (win.isDestroyed()) return;
    const bounds = contentBounds();
    const tab = tabs.get(activeId);
    if (tab) tab.view.setBounds(bounds);
    if (settingsView && !settingsView.webContents.isDestroyed() && win.getBrowserViews().includes(settingsView)) {
      settingsView.setBounds(bounds);
    }
  }

  function hideSettings() {
    if (!settingsView || settingsView.webContents.isDestroyed()) return;
    try { win.removeBrowserView(settingsView); } catch { /* already detached */ }
  }

  let sideAt = 0;
  function sideNavigate(dir) {
    const now = Date.now();
    if (now - sideAt < 350) return;
    sideAt = now;
    if (settingsView && !settingsView.webContents.isDestroyed() && win.getBrowserViews().includes(settingsView)) {
      if (dir < 0) {
        hideSettings();
        layout();
      }
      return;
    }
    const tab = tabs.get(activeId);
    if (!tab) return;
    if (tab.kind === "phoenix" || tab.kind === "chimera") {
      const button = dir < 0 ? 3 : 4;
      void tab.view.webContents.executeJavaScript(`window.__mythicalSide && window.__mythicalSide(${button})`).catch(() => undefined);
      return;
    }
    const contents = tab.view.webContents;
    if (dir < 0 && contents.canGoBack()) contents.goBack();
    else if (dir > 0 && contents.canGoForward()) contents.goForward();
  }

  function watchSide(contents) {
    contents.on("before-mouse-event", (event, mouse) => {
      const button = mouse && mouse.button;
      const dir = button === "back" || button === 3 ? -1 : button === "forward" || button === 4 ? 1 : 0;
      if (!dir) return;
      const type = String(mouse.type || "");
      if (type && type !== "mouseDown" && type !== "mousedown") return;
      event.preventDefault();
      sideNavigate(dir);
    });
  }

  win.on("app-command", (event, cmd) => {
    if (cmd !== "browser-backward" && cmd !== "browser-forward") return;
    event.preventDefault();
    sideNavigate(cmd === "browser-backward" ? -1 : 1);
  });

  function selectTab(id) {
    const tab = tabs.get(id);
    if (!tab) return;
    for (const other of tabs.values()) {
      if (win.getBrowserViews().includes(other.view)) win.removeBrowserView(other.view);
    }
    win.addBrowserView(tab.view);
    activeId = id;
    hideSettings();
    layout();
    push();
  }

  function wire(tab) {
    const contents = tab.view.webContents;
    watchSide(contents);
    const touch = () => push();
    contents.on("page-title-updated", (_event, title) => {
      tab.title = title || tab.title;
      touch();
    });
    contents.on("page-favicon-updated", (_event, icons) => {
      tab.icon = icons?.[0] || "";
      touch();
    });
    contents.on("did-start-loading", touch);
    contents.on("did-stop-loading", touch);
    contents.on("did-navigate", touch);
    contents.on("did-navigate-in-page", touch);
    contents.on("dom-ready", () => {
      if (tab.kind === "phoenix" || tab.kind === "chimera") return;
      contents.executeJavaScript(`window.__mythicalAdblock = ${adblock.enabled() ? "true" : "false"}; ${COSMETIC}`).catch(() => undefined);
      contents.executeJavaScript(WATCH).catch(() => undefined);
    });
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) createTab(url, "web");
      else if (/^[a-z][a-z0-9+.-]*:/i.test(url)) void shell.openExternal(url);
      return { action: "deny" };
    });
  }

  function createTab(url, kind, focus = true) {
    const id = ++seq;
    const view = new BrowserView({
      webPreferences: {
        preload: isAppUrl(url) ? path.join(__dirname, "preload.cjs") : undefined,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        partition: PARTITION,
        backgroundThrottling: false,
      },
    });
    const tab = { id, view, kind, title: kind === "phoenix" ? "Phoenix" : kind === "chimera" ? "Chimera" : "新分頁", icon: "" };
    tabs.set(id, tab);
    wire(tab);
    void view.webContents.loadURL(url);
    if (focus) selectTab(id);
    else push();
    return id;
  }

  function openApp(realm) {
    const url = appUrl(realm);
    if (!url) return { ok: false, message: "還沒有 Mythical 網址。先貼上網址，再按設為 Mythical 網址。" };
    const existing = [...tabs.values()].find((tab) => tab.kind === realm);
    if (existing) {
      selectTab(existing.id);
      if (existing.view.webContents.getURL() !== url) void existing.view.webContents.loadURL(url);
      return { ok: true };
    }
    createTab(url, realm);
    return { ok: true };
  }

  function closeTab(id) {
    const tab = tabs.get(id);
    if (!tab) return;
    try { win.removeBrowserView(tab.view); } catch { /* already detached */ }
    mediaSeen.delete(tab.view.webContents.id);
    tab.view.webContents.destroy();
    tabs.delete(id);
    if (activeId !== id) {
      push();
      return;
    }
    const rest = [...tabs.keys()];
    if (rest.length) selectTab(rest[rest.length - 1]);
    else createTab(startPage(), "start");
  }

  function current() {
    return tabs.get(activeId);
  }

  function normalize(input) {
    const text = String(input || "").trim();
    if (!text) return "";
    if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return text;
    if (/^[\w.-]+\.[a-z]{2,}([/:?#]|$)/i.test(text)) return `https://${text}`;
    const q = encodeURIComponent(text);
    return engine === "google" ? `https://www.google.com/search?q=${q}` : `https://www.bing.com/search?q=${q}`;
  }

  win.on("resize", layout);
  win.on("focus", push);

  return {
    openStart() {
      if (started) return;
      started = true;
      createTab(startPage(), "start");
    },
    handlers: {
      state: () => snapshot(),
      chrome(_event, height, dock) {
        const next = Number(height);
        const lower = Number(dock);
        if (Number.isFinite(next)) chromeHeight = next;
        if (Number.isFinite(lower)) dockHeight = lower;
        layout();
        return { ok: true };
      },
      new(_event, input) {
        const url = normalize(input) || startPage();
        createTab(url, url === startPage() ? "start" : "web");
        return { ok: true };
      },
      app(_event, realm) {
        if (realm !== "phoenix" && realm !== "chimera") return { ok: false, message: "沒有這個分頁。" };
        return openApp(realm);
      },
      select(_event, id) {
        selectTab(Number(id));
        return { ok: true };
      },
      close(_event, id) {
        closeTab(Number(id));
        return { ok: true };
      },
      navigate(_event, input) {
        const url = normalize(input);
        const tab = current();
        if (!url || !tab) return { ok: false };
        void tab.view.webContents.loadURL(url);
        return { ok: true };
      },
      open(_event, input) {
        const url = normalize(input);
        if (!url) return { ok: false };
        const tab = current();
        if (!tab || tab.kind === "phoenix" || tab.kind === "chimera") createTab(url, "web");
        else void tab.view.webContents.loadURL(url);
        return { ok: true };
      },
      back() {
        const tab = current();
        if (tab?.view.webContents.canGoBack()) tab.view.webContents.goBack();
        return { ok: true };
      },
      forward() {
        const tab = current();
        if (tab?.view.webContents.canGoForward()) tab.view.webContents.goForward();
        return { ok: true };
      },
      reload() {
        current()?.view.webContents.reload();
        return { ok: true };
      },
      async save() {
        const tab = current();
        if (!tab || tab.kind === "phoenix" || tab.kind === "chimera") return { ok: false, message: "請先在瀏覽器分頁點選要保存的影片。" };
        const captured = bestMedia(tab.view.webContents.id);
        let raw = captured;
        if (!raw) {
          try {
            const found = await tab.view.webContents.executeJavaScript(PROBE);
            raw = found?.url || "";
          } catch {
            return { ok: false, message: "讀不到這個分頁的影片。" };
          }
        }
        const media = await resolveMedia(raw, tab.view.webContents.getURL());
        if (!media) return { ok: false, message: "沒有找到可播放的影片檔。先讓影片播一下再保存。" };
        const local = /twimg\.com/i.test(media) ? await downloadMp4(media) : null;
        if (/twimg\.com/i.test(media) && !local) return { ok: false, message: "X 沒有給出可播放的影片。" };
        const url = appUrl("phoenix");
        if (!url) return { ok: false, message: "還沒有 Mythical 網址。" };
        let phoenix = [...tabs.values()].find((item) => item.kind === "phoenix");
        if (!phoenix) {
          createTab(url, "phoenix", false);
          phoenix = [...tabs.values()].find((item) => item.kind === "phoenix");
        }
        if (!phoenix) return { ok: false, message: "Phoenix 沒有打開。" };
        const ready = await waitForName(phoenix.view.webContents, local ? "__mythicalSaveFile" : "__mythicalSave");
        if (!ready) return { ok: false, message: "請先打開 Phoenix 並登入 PikPak。" };
        try {
          const script = local
            ? `window.__mythicalSaveFile(${JSON.stringify(local)})`
            : `window.__mythicalSave(${JSON.stringify(media)})`;
          return await phoenix.view.webContents.executeJavaScript(script);
        } catch (error) {
          return { ok: false, message: error instanceof Error ? error.message : "沒有保存。" };
        }
      },
      cancelDock(_event, id) {
        const phoenix = [...tabs.values()].find((item) => item.kind === "phoenix");
        if (!phoenix) return { ok: false };
        const cardId = Number(id);
        if (!Number.isFinite(cardId)) return { ok: false };
        void phoenix.view.webContents.executeJavaScript(`window.__mythicalCancel && window.__mythicalCancel(${cardId})`).catch(() => undefined);
        return { ok: true };
      },
      async settings() {
        const home = appUrl("phoenix");
        if (!home) return { ok: false, message: "還沒有 Mythical 網址。" };
        const target = new URL(home);
        target.searchParams.set("settings", "browser");
        if (!settingsView || settingsView.webContents.isDestroyed()) {
          settingsView = new BrowserView({
            webPreferences: {
              preload: path.join(__dirname, "preload.cjs"),
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              partition: PARTITION,
              backgroundThrottling: false,
            },
          });
          settingsView.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
          watchSide(settingsView.webContents);
          await settingsView.webContents.loadURL(target.href);
        }
        if (!win.getBrowserViews().includes(settingsView)) win.addBrowserView(settingsView);
        layout();
        const ready = await waitForName(settingsView.webContents, "__mythicalOpenSettings");
        if (!ready) return { ok: false, message: "設定沒有打開。" };
        try {
          await settingsView.webContents.executeJavaScript('window.__mythicalOpenSettings("browser")');
          return { ok: true };
        } catch (error) {
          return { ok: false, message: error instanceof Error ? error.message : "設定沒有打開。" };
        }
      },
      settingsClose() {
        hideSettings();
        layout();
        return { ok: true };
      },
      search(_event, name) {
        engine = name === "google" ? "google" : "bing";
        try {
          fs.mkdirSync(path.dirname(searchFile()), { recursive: true });
          fs.writeFileSync(searchFile(), engine);
        } catch { /* keep it for this launch */ }
        return { ok: true, engine };
      },
      searchGet() {
        return { engine };
      },
      adblock(_event, enabled) {
        const on = adblock.setEnabled(enabled !== false);
        const tab = current();
        if (tab && tab.kind !== "phoenix" && tab.kind !== "chimera") {
          void tab.view.webContents.executeJavaScript(`window.__mythicalAdblock = ${on ? "true" : "false"}; ${COSMETIC}`).catch(() => undefined);
        }
        push();
        return { ok: true, enabled: on };
      },
    },
  };
}

module.exports = { installBrowser };
