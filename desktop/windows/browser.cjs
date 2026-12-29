const { app, BrowserView, BrowserWindow, Menu, clipboard, dialog, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { installBlock } = require("./block.cjs");
const { createExtensions } = require("./extensions.cjs");
const { isLoopback, readStatus } = require("./link.cjs");

const PARTITION = "persist:mythical-browser";

const PREHIDE = `Promise.resolve()`;

const FADE_IN = `void 0`;

const FADE_OUT = `Promise.resolve()`;

const FADE_CANCEL = `void 0`;

function saveLinks(text) {
  const raw = String(text || "").replace(/&/g, "&").replace(/&#124;/g, "|");
  const found = [
    ...(raw.match(/magnet:\?xt=urn:[a-z0-9]+:[a-z0-9]+[^\s"'<>]*/gi) || []),
    ...(raw.match(/ed2k:\/\/\|file\|[\s\S]+?\|\d+\|[a-f0-9]{32}(?:\|[^\s|]*)*/gi) || []),
  ];
  const out = [];
  for (const item of found) {
    const clean = item.replace(/[),.;\]]+$/g, "").trim();
    if (clean && !out.includes(clean)) out.push(clean);
  }
  return out.slice(0, 3);
}

function linkKind(url) {
  return /^ed2k:/i.test(url) ? "eD2K" : "磁力";
}

function magnetName(url) {
  if (/^ed2k:/i.test(url)) {
    const name = String(url).split("|")[2] || "";
    try { return decodeURIComponent(name) || "eD2K"; } catch { return name || "eD2K"; }
  }
  try {
    const name = new URL(url).searchParams.get("dn");
    if (name) return name;
  } catch { /* the link is still a magnet */ }
  const hash = String(url).match(/btih:([a-z0-9]+)/i)?.[1] || "";
  return hash ? `磁力 ${hash.slice(0, 8)}` : "磁力連結";
}

function startPage() {
  return pathToFileURL(path.join(__dirname, "start.html")).href;
}

const linkCache = { at: 0, mtime: -1, value: {} };

function linkStatus(force = false) {
  const now = Date.now();
  if (!force && now - linkCache.at < 2000 && linkCache.mtime >= 0) return linkCache.value;
  linkCache.at = now;
  const file = path.join(app.getPath("userData"), "link.json");
  try {
    const stat = fs.statSync(file);
    if (!force && stat.mtimeMs === linkCache.mtime) return linkCache.value;
    linkCache.mtime = stat.mtimeMs;
    linkCache.value = readStatus(file);
    return linkCache.value;
  } catch {
    linkCache.mtime = 0;
    linkCache.value = readStatus(file);
    return linkCache.value;
  }
}

const favCache = { at: 0, stateMtime: -1, bookMtime: -1, profile: "Default", list: [], rev: 0 };

function readEdgeFavoritesCached(force = false) {
  const now = Date.now();
  if (!force && favCache.rev > 0 && now - favCache.at < 3500) {
    return { list: favCache.list, rev: favCache.rev };
  }
  favCache.at = now;
  const root = path.join(process.env.LOCALAPPDATA || "", "Microsoft", "Edge", "User Data");
  const statePath = path.join(root, "Local State");
  let profile = favCache.profile || "Default";
  try {
    const stateStat = fs.statSync(statePath);
    if (stateStat.mtimeMs !== favCache.stateMtime) {
      favCache.stateMtime = stateStat.mtimeMs;
      const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
      const last = state?.profile?.last_used;
      if (typeof last === "string" && fs.existsSync(path.join(root, last, "Bookmarks"))) profile = last;
      favCache.profile = profile;
    }
  } catch {
    /* Edge 沒裝，或最愛還沒寫入 */
  }
  const bookPath = path.join(root, profile, "Bookmarks");
  try {
    const bookStat = fs.statSync(bookPath);
    if (favCache.rev > 0 && bookStat.mtimeMs === favCache.bookMtime) {
      return { list: favCache.list, rev: favCache.rev };
    }
    favCache.bookMtime = bookStat.mtimeMs;
    const data = JSON.parse(fs.readFileSync(bookPath, "utf8"));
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
    favCache.list = bar;
    favCache.rev += 1;
    return { list: favCache.list, rev: favCache.rev };
  } catch {
    if (favCache.rev === 0 || favCache.list.length > 0) {
      favCache.bookMtime = 0;
      favCache.list = [];
      favCache.rev += 1;
    }
    return { list: favCache.list, rev: favCache.rev };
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

const MENU_WATCH = `(() => {
  if (window.__mythMenuWatch) return;
  window.__mythMenuWatch = true;
  window.__mythContext = { prevented: false };
  window.addEventListener("pointerdown", (event) => {
    if (event.button === 2) window.__mythContext = { prevented: false };
  }, true);
  window.addEventListener("contextmenu", (event) => {
    window.__mythContext = { prevented: event.defaultPrevented };
  });
})()`;

const COPY_WATCH = `(() => {
  if (window.__mythCopyWatch) return;
  window.__mythCopyWatch = true;
  const report = (body) => {
    const text = String(body || "");
    if (!/ed2k:\\/\\/|magnet:\\?/i.test(text)) return;
    console.log("MYTH_SAVE " + text.slice(0, 4000));
  };
  document.addEventListener("copy", () => {
    const picked = String(window.getSelection ? window.getSelection() : "");
    setTimeout(() => {
      const read = navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.resolve("");
      Promise.resolve(read).then((text) => report(text || picked)).catch(() => report(picked));
    }, 40);
  }, true);
  try {
    const clip = navigator.clipboard;
    if (clip && clip.writeText) {
      const write = clip.writeText.bind(clip);
      clip.writeText = (text) => {
        report(text);
        return write(text);
      };
    }
  } catch (error) { /* the page locked the clipboard */ }
})()`;

const WATCH = `(() => {
  if (window.__mythicalWatch) return;
  window.__mythicalWatch = true;
  const seen = new Set();
  const report = (url) => {
    const value = String(url || "");
    if (!/^https?:/i.test(value) || seen.has(value)) return;
    if (!/twimg\\.com|phncdn\\.com/i.test(value)) return;
    seen.add(value);
    console.log("MYTH_MEDIA " + value.slice(0, 2000));
  };
  const mark = (event) => {
    const node = event.target;
    const video = node && node.closest ? node.closest("video") : null;
    if (!video) return;
    document.querySelectorAll("video.mythical-picked").forEach((item) => item.classList.remove("mythical-picked"));
    video.classList.add("mythical-picked");
    report(video.currentSrc || video.src);
  };
  document.addEventListener("click", mark, true);
  document.addEventListener("play", mark, true);
  if (window.__mythMediaWatch) return;
  window.__mythMediaWatch = true;
  try {
    const observer = new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => report(entry.name));
    });
    observer.observe({ type: "resource", buffered: true });
  } catch (error) { /* this page has no resource observer */ }
  document.querySelectorAll("video").forEach((video) => report(video.currentSrc || video.src));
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

const PAGE = `(async () => {
  const heightOf = (url, quality) => {
    const named = Number(quality);
    if (named) return named;
    const size = String(url).match(/(?:^|[\\\\/_])(\\d{3,4})[pP]/);
    return size ? Number(size[1]) : 0;
  };
  const direct = (url) => /^https?:\\/\\//i.test(String(url || "")) && /\\.mp4(\\?|$)/i.test(url);
  const found = [];
  const add = (url, quality) => {
    if (!direct(url)) return;
    found.push({ url: String(url), quality: heightOf(url, quality) });
  };
  const lists = [];
  const take = (value) => {
    if (!value) return;
    if (Array.isArray(value)) lists.push(value);
    else if (Array.isArray(value.mediaDefinitions)) lists.push(value.mediaDefinitions);
  };
  for (const key of Object.keys(window)) if (/^flashvars_\\d+$/.test(key)) take(window[key]);
  const source = [...document.scripts].map((node) => node.textContent || "").join("\\n");
  const key = 'mediaDefinitions"';
  let from = 0;
  while (from < source.length) {
    const at = source.indexOf(key, from);
    if (at < 0) break;
    const start = source.indexOf("[", at);
    if (start < 0 || start - at > 40) { from = at + key.length; continue; }
    let depth = 0;
    let text = false;
    let esc = false;
    for (let i = start; i < source.length && i < start + 300000; i++) {
      const ch = source[i];
      if (text) {
        if (esc) esc = false;
        else if (ch === "\\\\") esc = true;
        else if (ch === '"') text = false;
        continue;
      }
      if (ch === '"') text = true;
      else if (ch === "[") depth += 1;
      else if (ch === "]" && (depth -= 1) === 0) {
        try {
          const data = JSON.parse(source.slice(start, i + 1));
          if (Array.isArray(data)) lists.push(data);
        } catch { /* the next copy */ }
        from = i + 1;
        break;
      }
    }
    if (from <= at) break;
  }
  for (const link of document.querySelectorAll("a.downloadBtn[href]")) add(link.href, 0);
  const pending = [];
  for (const list of lists) {
    for (const item of list) {
      const video = String(item && (item.videoUrl || item.url) || "");
      if (!video || item.format === "hls" || /\\.m3u8(\\?|$)/i.test(video)) continue;
      if (direct(video)) add(video, item.quality);
      else if (/\\/video\\/get_media/i.test(video)) pending.push(video);
    }
  }
  for (const video of pending) {
    try {
      const response = await fetch(new URL(video, location.href).href, { credentials: "include", signal: AbortSignal.timeout(8000) });
      const data = await response.json();
      if (!Array.isArray(data)) continue;
      for (const item of data) add(item && item.videoUrl, item && item.quality);
    } catch { /* this quality list did not open */ }
  }
  found.sort((a, b) => b.quality - a.quality);
  return { url: found[0] ? found[0].url : "" };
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
  if (/\.m4s(\?|$)/i.test(url) || /\.m3u8(\?|$)/i.test(url)) return false;
  if (/phncdn\.com/i.test(url) && /\.mp4(\?|$)/i.test(url)) return true;
  if (!/^https?:\/\/(?:video(?:-s)?\.twimg\.com|pbs\.twimg\.com)\//i.test(url)) return false;
  if (/\.mp4(\?|$)/i.test(url)) return true;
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

function installBrowser(win, readHome) {
  Menu.setApplicationMenu(null);
  const tabs = new Map();
  let seq = 0;
  let activeId = 0;
  let chromeHeight = 126;
  let dockWanted = false;
  let dockCardHeight = 0;
  let settingsView = null;
  let dockView = null;
  let asks = [];
  let engine = readSearch();
  const sess = session.fromPartition(PARTITION);
  sess.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...(details.responseHeaders || {}) };
    const url = String(details.url || "");
    const type = String(details.resourceType || "");
    const setCache = (value) => {
      headers["cache-control"] = [value];
      delete headers["Cache-Control"];
    };
    if (type === "mainFrame" || type === "subFrame") setCache("no-cache");
    else if (/\/assets\//i.test(url)) setCache("public, max-age=31536000, immutable");
    callback({ responseHeaders: headers });
  });
  sess.on("will-download", (_event, item) => {
    const name = item.getFilename() || "download";
    item.setSavePath(path.join(app.getPath("downloads"), name));
  });
  const extensions = createExtensions(sess, app.getPath("userData"));
  let extWin = null;
  const extensionReloaded = new WeakSet();

  let cachedHome = "";
  let cachedOrigin = "";

  function refreshHome(explicit) {
    const next = typeof explicit === "string" ? explicit : readHome();
    if (next === cachedHome) return cachedHome;
    cachedHome = next || "";
    try {
      cachedOrigin = cachedHome ? new URL(cachedHome).origin : "";
    } catch {
      cachedOrigin = "";
    }
    return cachedHome;
  }
  refreshHome();

  function appUrl(realm) {
    const home = cachedHome || refreshHome();
    if (!home) return "";
    try {
      const url = new URL(home);
      url.searchParams.delete("settings");
      url.searchParams.set("realm", realm);
      return url.href;
    } catch {
      return "";
    }
  }

  function isAppUrl(value) {
    if (!cachedOrigin) return false;
    const raw = String(value || "");
    if (!raw.startsWith(cachedOrigin)) return false;
    const ch = raw.charCodeAt(cachedOrigin.length);
    return Number.isNaN(ch) || ch === 47 || ch === 63 || ch === 35;
  }

  const block = installBlock(sess, () => extensions.folders(), isAppUrl);
  let rulesReady = false;

  function send(channel, payload) {
    if (win.isDestroyed()) return;
    win.webContents.send(channel, payload);
  }

  let sentFavRev = -1;
  function snapshot(includeFavorites = true, forceRefresh = false) {
    const fav = readEdgeFavoritesCached(forceRefresh);
    const needFavs = includeFavorites || fav.rev !== sentFavRev;
    if (needFavs) sentFavRev = fav.rev;
    const out = {
      activeId,
      home: cachedHome,
      link: linkStatus(forceRefresh),
      favoritesRev: fav.rev,
      tabs: [...tabs.values()].map((tab) => ({
        id: tab.id,
        kind: tab.kind,
        title: tab.title,
        url: tab.view.webContents.getURL(),
        icon: tab.icon,
        loading: tab.view.webContents.isLoading(),
      })),
    };
    if (needFavs) out.favorites = fav.list;
    return out;
  }

  let pushTimer = 0;
  let pushForce = false;
  function push(forceRefresh = false) {
    if (forceRefresh) pushForce = true;
    if (pushTimer) return;
    pushTimer = setTimeout(() => {
      pushTimer = 0;
      const force = pushForce;
      pushForce = false;
      send("browser:state", snapshot(false, force));
    }, 16);
  }

  let started = false;
  let fadeToken = 0;
  let shellEpoch = 0;
  const fadeArmed = new WeakMap();

  function paint(view) {
    try { view.setBackgroundColor("#110e0b"); } catch { /* ignore */ }
  }

  function watchFade(contents, active) {
    const comeIn = () => {
      if (!fadeArmed.get(contents) || !active()) return;
      fadeArmed.delete(contents);
      void contents.executeJavaScript(FADE_IN).catch(() => undefined);
    };
    contents.on("dom-ready", comeIn);
    contents.on("did-finish-load", comeIn);
  }

  function topPage() {
    if (settingsView && !settingsView.webContents.isDestroyed() && win.getBrowserViews().includes(settingsView)) {
      return settingsView.webContents;
    }
    const tab = tabs.get(activeId);
    if (tab && win.getBrowserViews().includes(tab.view)) return tab.view.webContents;
    return null;
  }

  function switchPage(from, to, attach) {
    const token = ++fadeToken;
    const ready = Boolean(to && !to.isDestroyed() && !to.isLoading());
    const pre = ready
      ? new Promise((done) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(guard);
            done();
          };
          const guard = setTimeout(finish, 230);
          to.executeJavaScript(PREHIDE).then(finish, finish);
        })
      : Promise.resolve();
    return new Promise((resolve) => {
      let applied = false;
      let timer = null;
      const commit = () => {
        if (applied) return;
        if (token !== fadeToken) {
          resolve(false);
          return;
        }
        applied = true;
        if (timer) clearTimeout(timer);
        attach();
        if (to && !to.isDestroyed()) {
          if (to.isLoading()) fadeArmed.set(to, true);
          else void to.executeJavaScript(FADE_IN).catch(() => undefined);
        }
        resolve(true);
      };
      const once = () => {
        void pre.then(commit, commit);
      };
      if (!from || from.isDestroyed() || from === to) {
        once();
        return;
      }
      from.executeJavaScript(FADE_OUT).then(once, once);
      timer = setTimeout(once, 230);
    });
  }

  function contentBounds() {
    const [width, height] = win.getContentSize();
    const top = Math.round(Math.max(48, Math.min(220, chromeHeight)));
    return { x: 0, y: top, width: Math.max(0, Math.round(width)), height: Math.max(0, Math.round(height) - top) };
  }

  function placeDock() {
    if (!dockView || dockView.webContents.isDestroyed() || win.isDestroyed()) return;
    const show = dockWanted && dockCardHeight > 8;
    const listed = win.getBrowserViews().includes(dockView);
    if (!show) {
      if (listed) win.removeBrowserView(dockView);
      return;
    }
    const [width, height] = win.getContentSize();
    const dockW = 320;
    const dockH = dockCardHeight;
    dockView.setBounds({
      x: Math.max(0, width - dockW - 16),
      y: Math.max(0, height - dockH - 12),
      width: dockW,
      height: dockH,
    });
    if (!listed) win.addBrowserView(dockView);
    if (typeof win.setTopBrowserView === "function") win.setTopBrowserView(dockView);
  }

  const lastCssStamp = new WeakMap();
  let cssSyncTimer = 0;

  function syncCssVars() {
    if (win.isDestroyed() || win.webContents.isDestroyed()) return;
    const bounds = contentBounds();
    const top = bounds.y;
    const [width, height] = win.getContentSize();
    const w = Math.round(width);
    const h = Math.round(height);
    const chromeStamp = `${w}:${h}`;
    const pageStamp = `${top}:${w}:${h}`;
    const page = `document.documentElement.style.setProperty("--myth-chrome","${top}px");document.documentElement.style.setProperty("--win-w","${w}px");document.documentElement.style.setProperty("--win-h","${h}px")`;
    const chrome = `document.documentElement.style.setProperty("--win-w","${w}px");document.documentElement.style.setProperty("--win-h","${h}px")`;
    const run = (contents, stamp, code) => {
      if (!contents || contents.isDestroyed()) return;
      if (lastCssStamp.get(contents) === stamp) return;
      lastCssStamp.set(contents, stamp);
      void contents.executeJavaScript(code).catch(() => undefined);
    };
    run(win.webContents, chromeStamp, chrome);
    const attached = win.getBrowserViews();
    for (const tab of tabs.values()) {
      if (attached.includes(tab.view)) run(tab.view.webContents, pageStamp, page);
    }
    if (settingsView && attached.includes(settingsView)) run(settingsView.webContents, pageStamp, page);
  }

  function layout() {
    if (win.isDestroyed()) return;
    const bounds = contentBounds();
    const attached = win.getBrowserViews();
    for (const tab of tabs.values()) {
      if (attached.includes(tab.view)) tab.view.setBounds(bounds);
    }
    if (settingsView && !settingsView.webContents.isDestroyed() && attached.includes(settingsView)) {
      settingsView.setBounds(bounds);
    }
    placeDock();
    if (cssSyncTimer) clearTimeout(cssSyncTimer);
    cssSyncTimer = setTimeout(() => {
      cssSyncTimer = 0;
      syncCssVars();
    }, 40);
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
        const tab = tabs.get(activeId);
        void switchPage(settingsView.webContents, tab?.view.webContents, () => {
          hideSettings();
          layout();
        });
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
    const settingsOpen = Boolean(settingsView && !settingsView.webContents.isDestroyed() && win.getBrowserViews().includes(settingsView));
    if (id === activeId && !settingsOpen && win.getBrowserViews().includes(tab.view)) return;
    shellEpoch += 1;
    const previous = tabs.get(activeId);
    const from = previous && previous !== tab && win.getBrowserViews().includes(previous.view) ? previous.view.webContents : null;
    hideSettings();
    activeId = id;
    for (const other of tabs.values()) {
      if (other.view.webContents.isDestroyed()) continue;
      other.view.webContents.setBackgroundThrottling(other !== tab);
    }
    push();
    void switchPage(from, tab.view.webContents, () => {
      for (const other of tabs.values()) {
        if (other !== tab && win.getBrowserViews().includes(other.view)) win.removeBrowserView(other.view);
      }
      if (!win.getBrowserViews().includes(tab.view)) win.addBrowserView(tab.view);
      hideSettings();
      layout();
      push();
      if ((tab.kind === "phoenix" || tab.kind === "chimera") && asks.length) {
        const pending = asks.splice(0, asks.length);
        relayAsks();
        void waitForName(tab.view.webContents, "__mythicalAskMagnet").then((ok) => {
          if (!ok) {
            asks.push(...pending);
            const active = tabs.get(activeId);
            if (!active || (active.kind !== "phoenix" && active.kind !== "chimera")) dockWanted = true;
            relayAsks();
            layout();
            return;
          }
          for (const item of pending) {
            void tab.view.webContents.executeJavaScript(`window.__mythicalAskMagnet(${JSON.stringify(item.url)})`).catch(() => undefined);
          }
        });
      }
    });
  }

  function canTravel(contents, dir) {
    try {
      const history = contents.navigationHistory;
      if (history) return dir < 0 ? history.canGoBack() : history.canGoForward();
    } catch { /* older Electron */ }
    return dir < 0 ? contents.canGoBack() : contents.canGoForward();
  }

  function travel(contents, dir) {
    try {
      const history = contents.navigationHistory;
      if (history) {
        if (dir < 0) history.goBack();
        else history.goForward();
        return;
      }
    } catch { /* older Electron */ }
    if (dir < 0) contents.goBack();
    else contents.goForward();
  }

  async function savePage(contents) {
    const title = (contents.getTitle() || "page").replace(/[<>:"/\\|?*]/g, " ").trim().slice(0, 80) || "page";
    const result = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath("downloads"), `${title}.html`),
      filters: [{ name: "網頁", extensions: ["html"] }],
    });
    if (result.canceled || !result.filePath) return;
    try {
      await contents.savePage(result.filePath, "HTMLComplete");
    } catch (error) {
      dialog.showMessageBox(win, { type: "info", message: error instanceof Error ? error.message : "沒有儲存。", buttons: ["好"] });
    }
  }

  async function shoot(contents) {
    const image = await contents.capturePage();
    const result = await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath("downloads"), "截圖.png"),
      filters: [{ name: "PNG", extensions: ["png"] }],
    });
    if (result.canceled || !result.filePath) return;
    fs.writeFileSync(result.filePath, image.toPNG());
  }

  async function saveTarget(url) {
    const magnet = saveLinks(url)[0];
    if (magnet) {
      await offerMagnet(magnet);
      return;
    }
    const result = await saveInPhoenix(url);
    if (result && result.ok === false) {
      dialog.showMessageBox(win, { type: "info", message: result.message || "沒有保存。", buttons: ["好"] });
    }
  }

  function showPageMenu(view, params) {
    const contents = view.webContents;
    if (!contents || contents.isDestroyed()) return;
    const items = [];
    const gap = () => {
      if (items.length && items[items.length - 1].type !== "separator") items.push({ type: "separator" });
    };
    const edit = params.editFlags || {};
    const link = String(params.linkURL || "");
    const src = String(params.srcURL || "");
    const media = String(params.mediaType || "none");
    const selection = String(params.selectionText || "").replace(/\s+/g, " ").trim();
    const pageUrl = String(params.pageURL || contents.getURL() || "");
    const http = /^https?:/i.test(pageUrl);
    const httpLink = /^https?:/i.test(link);
    const suggestions = Array.isArray(params.dictionarySuggestions) ? params.dictionarySuggestions.slice(0, 5) : [];
    if (params.misspelledWord && suggestions.length) {
      for (const word of suggestions) items.push({ label: word, click: () => contents.replaceMisspelling(word) });
      gap();
    }
    if (params.isEditable) {
      items.push(
        { label: "復原", enabled: Boolean(edit.canUndo), click: () => contents.undo() },
        { label: "取消復原", enabled: Boolean(edit.canRedo), click: () => contents.redo() },
        { type: "separator" },
        { label: "剪下", enabled: Boolean(edit.canCut), click: () => contents.cut() },
        { label: "複製", enabled: Boolean(edit.canCopy), click: () => contents.copy() },
        { label: "貼上", enabled: Boolean(edit.canPaste), click: () => contents.paste() },
        { label: "刪除", enabled: Boolean(edit.canDelete), click: () => contents.delete() },
        { type: "separator" },
        { label: "全選", enabled: Boolean(edit.canSelectAll), click: () => contents.selectAll() },
      );
    } else {
      if (link) {
        items.push(
          { label: "在新分頁中開啟連結", enabled: httpLink || /^magnet:|^ed2k:/i.test(link), click: () => createTab(link, "web") },
          { label: "複製連結", click: () => clipboard.writeText(link) },
        );
        if (params.linkText) items.push({ label: "複製連結文字", click: () => clipboard.writeText(String(params.linkText)) });
      }
      if ((media === "image" || media === "video" || media === "audio") && src) {
        gap();
        const kind = media === "image" ? "圖片" : "影片";
        items.push(
          { label: `在新分頁中開啟${kind}`, click: () => createTab(src, "web") },
          { label: `複製${kind}網址`, click: () => clipboard.writeText(src) },
          { label: `另存${kind}`, click: () => contents.downloadURL(src) },
        );
        if (media === "image") items.push({ label: "複製圖片", click: () => contents.copyImageAt(params.x, params.y) });
      }
      if (selection) {
        gap();
        items.push(
          { label: "複製", click: () => contents.copy() },
          { label: `搜尋「${selection.slice(0, 18)}」`, click: () => {
            const q = encodeURIComponent(selection.slice(0, 200));
            const href = engine === "google" ? `https://www.google.com/search?q=${q}` : `https://www.bing.com/search?q=${q}`;
            createTab(href, "web");
          } },
        );
      }
      gap();
      items.push(
        { label: "上一頁", enabled: canTravel(contents, -1), click: () => travel(contents, -1) },
        { label: "下一頁", enabled: canTravel(contents, 1), click: () => travel(contents, 1) },
        { label: "重新整理", click: () => contents.reload() },
        { type: "separator" },
        { label: "另存新檔", enabled: http, click: () => void savePage(contents) },
        { label: "列印", click: () => contents.print() },
      );
      if (http) {
        gap();
        items.push({
          label: "翻譯成中文（繁體）",
          click: () => createTab(`https://translate.google.com/translate?sl=auto&tl=zh-TW&u=${encodeURIComponent(pageUrl)}`, "web"),
        });
      }
      items.push({ label: "擷取畫面", click: () => void shoot(contents) });
      const target = link || ((media === "video" || media === "audio" || media === "image") && src) || (http ? pageUrl : "");
      if (target) items.push({ label: "PikPak Browser Extension", click: () => void saveTarget(target) });
      gap();
      items.push(
        { label: "檢視頁面來源", enabled: http, click: () => createTab(`view-source:${pageUrl}`, "web") },
        { label: "檢查", click: () => contents.inspectElement(params.x, params.y) },
      );
    }
    if (!items.length) return;
    Menu.buildFromTemplate(items).popup({ window: win });
  }

  function showTextMenu(view, params) {
    const contents = view.webContents;
    if (!contents || contents.isDestroyed()) return;
    const items = [];
    const edit = params.editFlags || {};
    const selection = String(params.selectionText || "").replace(/\s+/g, " ").trim();
    const suggestions = Array.isArray(params.dictionarySuggestions) ? params.dictionarySuggestions.slice(0, 5) : [];
    if (params.misspelledWord && suggestions.length) {
      for (const word of suggestions) items.push({ label: word, click: () => contents.replaceMisspelling(word) });
      items.push({ type: "separator" });
    }
    if (params.isEditable) {
      items.push(
        { label: "復原", enabled: Boolean(edit.canUndo), click: () => contents.undo() },
        { label: "取消復原", enabled: Boolean(edit.canRedo), click: () => contents.redo() },
        { type: "separator" },
        { label: "剪下", enabled: Boolean(edit.canCut), click: () => contents.cut() },
        { label: "複製", enabled: Boolean(edit.canCopy), click: () => contents.copy() },
        { label: "貼上", enabled: Boolean(edit.canPaste), click: () => contents.paste() },
        { label: "刪除", enabled: Boolean(edit.canDelete), click: () => contents.delete() },
        { type: "separator" },
        { label: "全選", enabled: Boolean(edit.canSelectAll), click: () => contents.selectAll() },
      );
    } else if (selection) {
      items.push({ label: "複製", click: () => contents.copy() });
    }
    if (!items.length) return;
    Menu.buildFromTemplate(items).popup({ window: win });
  }

  function wire(tab) {
    const contents = tab.view.webContents;
    watchSide(contents);
    watchCopy(contents);
    watchZoom(contents);
    watchFade(contents, () => tab.id === activeId && !(settingsView && win.getBrowserViews().includes(settingsView)));
    const touch = () => push();
    contents.on("did-start-navigation", (_event, _url, isInPlace, isMainFrame) => {
      if (!isMainFrame || isInPlace) return;
      if (tab.kind === "phoenix" || tab.kind === "chimera") return;
      fadeArmed.set(contents, true);
      if (tab.id !== activeId) return;
      const before = contents.getURL();
      if (!before || before === "about:blank") return;
      void contents.executeJavaScript(FADE_OUT).catch(() => undefined);
      setTimeout(() => {
        if (contents.isDestroyed() || contents.getURL() !== before) return;
        fadeArmed.set(contents, true);
        void contents.executeJavaScript(FADE_CANCEL).catch(() => undefined);
      }, 240);
    });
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
    contents.on("did-navigate", () => {
      lastCssStamp.delete(contents);
      touch();
    });
    contents.on("did-navigate-in-page", touch);
    contents.on("dom-ready", () => {
      contents.insertCSS("input::selection,textarea::selection,[contenteditable]::selection{background-color:rgba(212,161,90,.45)!important;color:#1a1208!important}").catch(() => undefined);
      contents.executeJavaScript(MENU_WATCH).catch(() => undefined);
      if (tab.kind === "phoenix" || tab.kind === "chimera") {
        syncCssVars();
        return;
      }
      contents.executeJavaScript(WATCH).catch(() => undefined);
      contents.executeJavaScript(COPY_WATCH).catch(() => undefined);
    });
    contents.on("context-menu", (event, params) => {
      event.preventDefault();
      const app = tab.kind === "phoenix" || tab.kind === "chimera";
      const open = () => (app ? showTextMenu(tab.view, params) : showPageMenu(tab.view, params));
      contents.executeJavaScript("window.__mythContext && window.__mythContext.prevented ? 1 : 0").then((blocked) => {
        if (!blocked) open();
      }).catch(open);
    });
    contents.on("console-message", (event, _level, message) => {
      const text = String(message || event?.message || "");
      if (text.startsWith("MYTH_MEDIA ")) {
        noteMedia({ url: text.slice("MYTH_MEDIA ".length).trim(), webContentsId: contents.id });
        return;
      }
      if (!text.startsWith("MYTH_SAVE ")) return;
      for (const url of saveLinks(text.slice("MYTH_SAVE ".length))) void offerMagnet(url);
    });
    contents.on("will-navigate", (event, url) => {
      const link = saveLinks(url)[0];
      if (!link) return;
      event.preventDefault();
      void offerMagnet(link);
    });
    contents.setWindowOpenHandler(({ url }) => {
      const link = saveLinks(url)[0];
      if (link) {
        void offerMagnet(link);
        return { action: "deny" };
      }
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
        backgroundThrottling: true,
      },
    });
    paint(view);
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
    hideSettings();
    const existing = [...tabs.values()].find((tab) => tab.kind === realm);
    if (existing) {
      const current = existing.view.webContents.getURL();
      selectTab(existing.id);
      let dirty = current !== url;
      try {
        dirty = new URL(current).searchParams.has("settings") || new URL(current).href !== url;
      } catch { /* reload when the address cannot be compared */ }
      if (dirty) void existing.view.webContents.loadURL(url);
      else void existing.view.webContents.executeJavaScript("window.__mythicalCloseSettings && window.__mythicalCloseSettings()").catch(() => undefined);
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
  win.on("focus", () => push(true));

  dockView = new BrowserView({
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  dockView.setBackgroundColor("#00000000");
  void dockView.webContents.loadFile(path.join(__dirname, "browser.html"), { hash: "dock" });

  function relayAsks() {
    const payload = asks.map((item) => ({ url: item.url, name: magnetName(item.url), kind: linkKind(item.url), message: item.message || "" }));
    if (dockView && !dockView.webContents.isDestroyed()) dockView.webContents.send("browser:magnet-ask", payload);
  }

  function zoomCommand(input) {
    if (!input || input.type !== "keyDown" || input.alt || input.isComposing) return "";
    if (!(input.control || input.meta)) return "";
    const key = String(input.key || "");
    const code = String(input.code || "");
    if (!input.shift && (key === "0" || code === "Digit0" || code === "Numpad0")) return "reset";
    if (key === "=" || key === "+" || code === "Equal" || code === "NumpadAdd") return "in";
    if (!input.shift && (key === "-" || code === "Minus" || code === "NumpadSubtract")) return "out";
    return "";
  }

  function applyZoom(contents, command) {
    if (!contents || contents.isDestroyed() || !command) return;
    const clamp = (value) => Math.round(Math.min(3, Math.max(0.5, value)) * 100) / 100;
    if (command === "reset") contents.setZoomFactor(1);
    else if (command === "in") contents.setZoomFactor(clamp(contents.getZoomFactor() + 0.1));
    else contents.setZoomFactor(clamp(contents.getZoomFactor() - 0.1));
  }

  function pageContents() {
    if (settingsView && !settingsView.webContents.isDestroyed() && win.getBrowserViews().includes(settingsView)) return settingsView.webContents;
    const tab = tabs.get(activeId);
    return tab?.view.webContents || null;
  }

  function watchZoom(contents) {
    const clamp = (value) => Math.round(Math.min(3, Math.max(0.5, value)) * 100) / 100;
    contents.on("zoom-changed", (_event, direction) => {
      if (contents.isDestroyed()) return;
      const step = direction === "in" ? 0.1 : -0.1;
      contents.setZoomFactor(clamp(contents.getZoomFactor() + step));
    });
    contents.on("before-input-event", (event, input) => {
      const command = zoomCommand(input);
      if (!command) return;
      applyZoom(contents, command);
      event.preventDefault();
    });
  }

  function watchCopy(contents) {
    contents.on("before-input-event", (_event, input) => {
      if (!input || input.type !== "keyDown") return;
      const copy = (input.control || input.meta) && String(input.key || "").toLowerCase() === "c";
      if (copy) setTimeout(readClipboard, 80);
    });
  }

  let lastClip = "";
  let clipReady = false;
  function readClipboard() {
    if (win.isDestroyed()) return;
    if (!win.isFocused() && !win.getBrowserViews().some((view) => !view.webContents.isDestroyed() && view.webContents.isFocused())) return;
    try {
      const formats = clipboard.availableFormats();
      if (!formats.includes("text/plain")) return;
    } catch { return; }
    let text = "";
    try { text = clipboard.readText() || ""; } catch { return; }
    if (!clipReady) {
      lastClip = text;
      clipReady = true;
      return;
    }
    if (text === lastClip) return;
    lastClip = text;
    if (text.length > 16384) return;
    for (const url of saveLinks(text)) void offerMagnet(url);
  }

  async function offerMagnet(url) {
    const clean = saveLinks(url)[0];
    if (!clean) return;
    const tab = tabs.get(activeId);
    const onApp = tab && (tab.kind === "phoenix" || tab.kind === "chimera");
    if (onApp) {
      const ready = await waitForName(tab.view.webContents, "__mythicalAskMagnet");
      if (ready) {
        await tab.view.webContents.executeJavaScript(`window.__mythicalAskMagnet(${JSON.stringify(clean)})`).catch(() => undefined);
        return;
      }
    }
    if (asks.some((item) => item.url === clean)) return;
    asks.push({ url: clean, message: "" });
    const active = tabs.get(activeId);
    const browsing = !active || (active.kind !== "phoenix" && active.kind !== "chimera");
    if (browsing) {
      dockWanted = true;
      if (dockCardHeight < 80) dockCardHeight = 148;
    }
    relayAsks();
    layout();
  }

  async function saveInPhoenix(media) {
    const home = appUrl("phoenix");
    if (!home) return { ok: false, message: "還沒有 Mythical 網址。" };
    let phoenix = [...tabs.values()].find((item) => item.kind === "phoenix");
    if (!phoenix) {
      createTab(home, "phoenix", false);
      phoenix = [...tabs.values()].find((item) => item.kind === "phoenix");
    }
    if (!phoenix) return { ok: false, message: "Phoenix 沒有打開。" };
    const ready = await waitForSaver(phoenix.view.webContents);
    if (!ready) return { ok: false, message: "請先打開 Phoenix 並登入 PikPak。" };
    try {
      return await phoenix.view.webContents.executeJavaScript(`window.__mythicalSave(${JSON.stringify(media)})`);
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "沒有保存。" };
    }
  }

  watchCopy(win.webContents);
  win.webContents.on("context-menu", (event, params) => {
    event.preventDefault();
    showTextMenu({ webContents: win.webContents }, params);
  });
  win.webContents.on("before-input-event", (event, input) => {
    const command = zoomCommand(input);
    if (!command) return;
    const contents = pageContents();
    if (!contents || contents.isDestroyed() || contents.id === win.webContents.id) return;
    applyZoom(contents, command);
    event.preventDefault();
  });
  try { lastClip = clipboard.readText() || ""; clipReady = true; } catch { /* clipboard is locked */ }
  const clipTimer = setInterval(readClipboard, 1500);
  let clipAway = false;
  win.on("blur", () => { clipAway = true; });
  win.on("focus", () => {
    if (!clipAway) return;
    clipAway = false;
    try { lastClip = clipboard.readText() || ""; clipReady = true; } catch { /* ignore */ }
  });
  win.on("closed", () => clearInterval(clipTimer));
  dockView.webContents.on("dom-ready", relayAsks);

  function tellExtensions() {
    const list = extensions.list();
    const enabled = list.filter((item) => item.enabled);
    if (extWin && !extWin.isDestroyed()) extWin.webContents.send("browser:extensions", list);
    if (!win.isDestroyed()) {
      win.webContents.send("browser:extensions", {
        count: enabled.length,
        failed: list.filter((item) => item.error).length,
        icons: enabled.filter((item) => item.icon).slice(0, 8).map((item) => ({
          id: item.id,
          name: item.name,
          icon: item.icon,
          popup: Boolean(item.popup),
        })),
      });
    }
  }

  function openExtensions() {
    if (extWin && !extWin.isDestroyed()) {
      extWin.show();
      extWin.focus();
      tellExtensions();
      return;
    }
    extWin = new BrowserWindow({
      width: 420,
      height: 640,
      minWidth: 360,
      minHeight: 420,
      title: "插件",
      autoHideMenuBar: true,
      backgroundColor: "#1c1814",
      parent: win,
      webPreferences: {
        preload: path.join(__dirname, "preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    extWin.setMenuBarVisibility(false);
    extWin.on("closed", () => { extWin = null; });
    void extWin.loadFile(path.join(__dirname, "extensions.html"));
  }

  function currentTabInfo() {
    const tab = tabs.get(activeId);
    if (!tab || tab.view.webContents.isDestroyed()) return null;
    const contents = tab.view.webContents;
    return {
      id: contents.id,
      windowId: win.id,
      index: 0,
      active: true,
      highlighted: true,
      pinned: false,
      incognito: false,
      audible: false,
      status: contents.isLoading() ? "loading" : "complete",
      url: contents.getURL(),
      title: tab.title || contents.getTitle() || "",
      discarded: false,
      autoDiscardable: false,
    };
  }

  function openPopup(id) {
    const item = extensions.find(id);
    if (!item?.enabled || !item.popup) return { ok: false, message: "這個插件沒有彈出視窗。" };
    const popup = new BrowserWindow({
      width: 380,
      height: 560,
      title: item.name || "插件",
      autoHideMenuBar: true,
      backgroundColor: "#ffffff",
      webPreferences: {
        partition: PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    popup.setMenuBarVisibility(false);
    popup.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("chrome-extension://") || /^https?:/i.test(url)) {
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true },
          },
        };
      }
      return { action: "deny" };
    });
    const popupPath = String(item.popup || "").replace(/^\//, "");
    void popup.loadURL(`chrome-extension://${item.id}/${popupPath}`);
    return { ok: true };
  }

  function reloadForExtensions() {
    if (!rulesReady) return;
    tellExtensions();
    for (const tab of tabs.values()) {
      if (tab.kind === "phoenix" || tab.kind === "chimera") continue;
      const contents = tab.view.webContents;
      if (contents.isDestroyed() || extensionReloaded.has(contents)) continue;
      const url = contents.getURL();
      if (!/^https?:/i.test(url)) continue;
      extensionReloaded.add(contents);
      contents.reload();
    }
  }

  let extensionReloadTimer = null;
  sess.on("extension-ready", () => {
    clearTimeout(extensionReloadTimer);
    extensionReloadTimer = setTimeout(() => {
      if (!rulesReady) return;
      block.rebuild();
      reloadForExtensions();
    }, 300);
  });

  const armed = extensions.ready.then(() => {
    block.rebuild();
    rulesReady = true;
    reloadForExtensions();
  });

  return {
    openStart() {
      if (started) return;
      started = true;
      const home = refreshHome();
      const status = linkStatus(true);
      const deadLocal = Boolean(home) && isLoopback(home) && status.ok === false;
      if (home && !deadLocal) {
        const opened = openApp("phoenix");
        if (opened && opened.ok) return;
      }
      createTab(startPage(), "start");
    },
    applyHome(info) {
      const home = refreshHome(info?.url);
      let opened = false;
      for (const tab of tabs.values()) {
        if (tab.kind !== "phoenix" && tab.kind !== "chimera") continue;
        const next = appUrl(tab.kind);
        if (next) void tab.view.webContents.loadURL(next);
        opened = true;
      }
      if (!opened && home) openApp("phoenix");
      push(true);
    },
    isDock(sender) {
      return Boolean(dockView && sender && sender.id === dockView.webContents.id);
    },
    isExtensions(sender) {
      return Boolean(extWin && !extWin.isDestroyed() && sender && sender.id === extWin.webContents.id);
    },
    isExtensionPage(sender) {
      try { return String(sender.getURL() || "").startsWith("chrome-extension://"); } catch { return false; }
    },
    whenExtensions() {
      return armed;
    },
    relayDock(cards) {
      const list = Array.isArray(cards) ? cards.slice(0, 4) : [];
      if (!win.isDestroyed()) win.webContents.send("browser:dock", list);
      if (dockView && !dockView.webContents.isDestroyed()) dockView.webContents.send("browser:dock", list);
    },
    handlers: {
      state: () => snapshot(true, false),
      chrome(_event, height, dock) {
        const next = Number(height);
        const lower = Number(dock);
        if (next > 40) {
          chromeHeight = next;
          const tab = tabs.get(activeId);
          const onApp = tab && (tab.kind === "phoenix" || tab.kind === "chimera");
          dockWanted = !onApp && (lower === 1 || asks.length > 0);
        } else if (Number.isFinite(lower)) {
          const nextHeight = Math.max(0, Math.min(360, lower));
          if (Math.abs(nextHeight - dockCardHeight) < 2) return { ok: true };
          dockCardHeight = nextHeight;
        }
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
      reorder(_event, ids) {
        const order = (Array.isArray(ids) ? ids : []).map(Number).filter((id) => tabs.has(id));
        if (order.length !== tabs.size) return { ok: false };
        const kept = order.map((id) => [id, tabs.get(id)]);
        tabs.clear();
        for (const [id, tab] of kept) tabs.set(id, tab);
        push();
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
        const page = tab.view.webContents.getURL();
        const captured = bestMedia(tab.view.webContents.id);
        let fromPage = "";
        if (/pornhub\.com/i.test(page)) {
          try {
            const found = await tab.view.webContents.executeJavaScript(PAGE);
            fromPage = found?.url || "";
          } catch { /* the page did not list a file */ }
          if (!fromPage) return { ok: false, message: "沒有找到真正的 mp4。" };
        }
        let raw = fromPage || captured;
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
        return saveInPhoenix(media);
      },
      async saveMagnet(_event, raw) {
        const url = saveLinks(String(raw || ""))[0] || "";
        if (!url) return { ok: false, message: "這不是磁力或 eD2K。" };
        const result = await saveInPhoenix(url);
        if (result?.ok) asks = asks.filter((item) => item.url !== url);
        else {
          const item = asks.find((entry) => entry.url === url);
          if (item) item.message = result?.message || "沒有保存。";
        }
        const active = tabs.get(activeId);
        const browsing = !active || (active.kind !== "phoenix" && active.kind !== "chimera");
        dockWanted = browsing && (dockWanted || asks.length > 0);
        relayAsks();
        layout();
        return result;
      },
      dismissMagnet(_event, raw) {
        const url = String(raw || "");
        asks = asks.filter((item) => item.url !== url);
        relayAsks();
        layout();
        return { ok: true };
      },
      cancelDock(_event, id) {
        const phoenix = [...tabs.values()].find((item) => item.kind === "phoenix");
        if (!phoenix) return { ok: false };
        const cardId = Number(id);
        if (!Number.isFinite(cardId)) return { ok: false };
        void phoenix.view.webContents.executeJavaScript(`window.__mythicalCancel && window.__mythicalCancel(${cardId})`).catch(() => undefined);
        return { ok: true };
      },
      async settings(_event, requestedTab) {
        const home = appUrl("phoenix");
        if (!home) return { ok: false, message: "還沒有 Mythical 網址。" };
        const epoch = ++shellEpoch;
        const active = tabs.get(activeId);
        const inferred =
          active?.kind === "phoenix" ? "phoenix"
          : active?.kind === "chimera" ? "chimera"
          : "browser";
        const initialTab =
          requestedTab === "phoenix" || requestedTab === "chimera" || requestedTab === "browser" || requestedTab === "app"
            ? requestedTab
            : inferred;
        const target = new URL(home);
        target.searchParams.set("settings", initialTab);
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
          watchZoom(settingsView.webContents);
          watchFade(settingsView.webContents, () => settingsView && win.getBrowserViews().includes(settingsView));
          paint(settingsView);
          settingsView.webContents.on("did-finish-load", () => layout());
          void settingsView.webContents.loadURL(target.href);
        }
        if (epoch !== shellEpoch) return { ok: true };
        if (!win.getBrowserViews().includes(settingsView)) {
          const shown = await switchPage(topPage(), settingsView.webContents, () => {
            if (epoch !== shellEpoch) return;
            if (!win.getBrowserViews().includes(settingsView)) win.addBrowserView(settingsView);
            layout();
          });
          if (epoch !== shellEpoch) {
            hideSettings();
            return { ok: true };
          }
          if (!shown && !win.getBrowserViews().includes(settingsView)) {
            win.addBrowserView(settingsView);
            layout();
          }
        } else {
          layout();
        }
        const ready = await waitForName(settingsView.webContents, "__mythicalOpenSettings");
        if (epoch !== shellEpoch) return { ok: true };
        if (!ready) return { ok: false, message: "設定沒有打開。" };
        try {
          await settingsView.webContents.executeJavaScript(`window.__mythicalOpenSettings(${JSON.stringify(initialTab)})`);
          return { ok: true };
        } catch (error) {
          return { ok: false, message: error instanceof Error ? error.message : "設定沒有打開。" };
        }
      },
      settingsClose() {
        if (!settingsView || settingsView.webContents.isDestroyed() || !win.getBrowserViews().includes(settingsView)) {
          hideSettings();
          layout();
          return { ok: true };
        }
        const tab = tabs.get(activeId);
        return switchPage(settingsView.webContents, tab?.view.webContents, () => {
          hideSettings();
          layout();
        }).then(() => ({ ok: true }));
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
      extensions() {
        return extensions.list();
      },
      extensionsOpen() {
        openExtensions();
        return { ok: true };
      },
      async extensionSet(_event, id, enabled) {
        const list = await extensions.setEnabled(id, enabled !== false);
        block.rebuild();
        rulesReady = true;
        tellExtensions();
        const tab = tabs.get(activeId);
        if (tab && tab.kind !== "phoenix" && tab.kind !== "chimera") tab.view.webContents.reload();
        return { ok: true, list };
      },
      async extensionAdd() {
        const picked = await dialog.showOpenDialog(extWin && !extWin.isDestroyed() ? extWin : win, {
          title: "選擇插件資料夾",
          properties: ["openDirectory"],
        });
        if (picked.canceled || !picked.filePaths[0]) return { ok: false, list: extensions.list() };
        const result = await extensions.add(picked.filePaths[0]);
        block.rebuild();
        rulesReady = true;
        tellExtensions();
        return result;
      },
      extensionPopup(_event, id) {
        return openPopup(id);
      },
      activeTab() {
        return currentTabInfo();
      },
    },
  };
}

module.exports = { installBrowser };
