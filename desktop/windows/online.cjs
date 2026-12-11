const { BrowserWindow } = require("electron");

const PAGES = [
  { source: "missav", urls: ["https://missav.ws/cn/new", "https://missav.ai/cn/new"] },
  { source: "jable", urls: ["https://jable.tv/latest-updates/", "https://jable.tv/new/"] },
];

const EXTRACT = `(() => {
  const out = [];
  const seen = new Set();
  for (const a of document.querySelectorAll("a[href]")) {
    let url;
    try { url = new URL(a.href); } catch { continue; }
    const last = url.pathname.split("/").filter(Boolean).pop() || "";
    const jable = /jable\\.tv$/i.test(url.hostname) && /^\\/videos\\/[^/]+\\/?$/i.test(url.pathname);
    const miss = /missav\\./i.test(url.hostname) && /[a-z0-9]{2,12}-\\d{2,6}/i.test(last);
    if (!jable && !miss) continue;
    if (seen.has(url.href)) continue;
    const root = a.closest(".thumbnail, .video-img-box, article, .group") || a;
    const img = a.querySelector("img") || root.querySelector("img");
    if (!img) continue;
    const cover = img.getAttribute("data-src") || img.getAttribute("data-original") || img.currentSrc || img.src || "";
    const heading = root.querySelector(".title, h6, .text-secondary");
    const title = (img.getAttribute("alt") || a.getAttribute("title") || (heading && heading.textContent) || "").replace(/\\s+/g, " ").trim();
    if (title.length < 2 || /^https?:/i.test(title)) continue;
    seen.add(url.href);
    out.push({ title: title.slice(0, 180), href: url.href, cover: cover.startsWith("data:") ? "" : cover });
    if (out.length >= 48) break;
  }
  return out;
})()`;

let cache = { at: 0, files: [] };

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readOne(url) {
  const win = new BrowserWindow({
    show: false,
    skipTaskbar: true,
    width: 1280,
    height: 900,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  try {
    await win.loadURL(url);
    const started = Date.now();
    let cards = [];
    while (Date.now() - started < 14000) {
      cards = await win.webContents.executeJavaScript(EXTRACT, true);
      if (Array.isArray(cards) && cards.length >= 6) return cards;
      await wait(700);
    }
    return Array.isArray(cards) ? cards : [];
  } catch {
    return [];
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

async function readOnline() {
  if (cache.files.length && Date.now() - cache.at < 10 * 60 * 1000) return cache.files;
  const files = [];
  for (const page of PAGES) {
    let cards = [];
    for (const url of page.urls) {
      cards = await readOne(url);
      if (cards.length) break;
    }
    for (const card of cards) files.push({ ...card, source: page.source });
  }
  if (files.length) cache = { at: Date.now(), files };
  return files;
}

module.exports = { readOnline };
