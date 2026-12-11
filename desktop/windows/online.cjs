const { BrowserWindow, nativeImage, net } = require("electron");

const PAGES = [
  { source: "missav", urls: ["https://missav.ws/cn/new", "https://missav.ai/cn/new"] },
  { source: "jable", urls: ["https://jable.tv/latest-updates/", "https://jable.tv/new/"] },
];

const EXTRACT = `(() => {
  const out = [];
  const seen = new Set();
  const bad = /logo|icon|favicon|sprite|brand|avatar|loading|placeholder|blank|\\.svg/i;
  const coverOf = (node) => {
    if (!node) return "";
    const imgs = Array.from(node.querySelectorAll("img"));
    for (const img of imgs) {
      const set = img.getAttribute("data-srcset") || img.getAttribute("srcset") || "";
      const fromSet = set.split(",").map((part) => part.trim().split(/\\s+/)[0]).filter(Boolean).pop() || "";
      const raw = img.getAttribute("data-src") || img.getAttribute("data-original") || img.getAttribute("data-lazy") || fromSet || "";
      if (!raw || raw.startsWith("data:") || bad.test(raw)) continue;
      try { return new URL(raw, location.href).href; } catch { continue; }
    }
    return "";
  };
  const blocks = document.querySelectorAll(".thumbnail, .video-img-box, .video-item, article");
  const nodes = blocks.length ? blocks : document.querySelectorAll("a[href]");
  for (const node of nodes) {
    const a = node.matches("a[href]") ? node : node.querySelector("a[href]");
    if (!a) continue;
    let url;
    try { url = new URL(a.href); } catch { continue; }
    const last = url.pathname.split("/").filter(Boolean).pop() || "";
    const jable = /jable\\.tv$/i.test(url.hostname) && /^\\/videos\\/[^/]+\\/?$/i.test(url.pathname);
    const miss = /missav\\./i.test(url.hostname) && /[a-z0-9]{2,12}-\\d{2,6}/i.test(last);
    if ((!jable && !miss) || seen.has(url.href)) continue;
    const img = node.querySelector("img");
    const heading = node.querySelector(".title, h6, .text-secondary");
    const title = ((img && img.getAttribute("alt")) || a.getAttribute("title") || (heading && heading.textContent) || a.textContent || "").replace(/\\s+/g, " ").trim();
    if (title.length < 2 || /^https?:/i.test(title) || bad.test(title)) continue;
    seen.add(url.href);
    out.push({ title: title.slice(0, 180), href: url.href, cover: coverOf(node), stream: "" });
    if (out.length >= 24) break;
  }
  return out;
})()`;

const DETAIL = `(() => {
  const bad = /logo|icon|favicon|sprite|brand|avatar/i;
  const abs = (value) => {
    try { return new URL(value, location.href).href; } catch { return ""; }
  };
  const unpack = (html) => {
    const hls = html.match(/hlsUrl\\s*=\\s*['"]([^'"]+)['"]/);
    if (hls && /m3u8|mp4/i.test(hls[1])) return hls[1];
    const direct = html.match(/https?:\\/\\/surrit\\.com\\/[a-f0-9-]+\\/playlist\\.m3u8/i);
    if (direct) return direct[0];
    const packed = html.match(/m3u8\\|([a-f0-9|]+)\\|com\\|surrit\\|https\\|video/i);
    if (packed) {
      const uuid = packed[1].split("|").reverse().join("-");
      if (/^[a-f0-9-]{16,}$/.test(uuid)) return "https://surrit.com/" + uuid + "/playlist.m3u8";
    }
    const chunk = html.split("m3u8|")[1];
    if (chunk) {
      const words = chunk.split("|playlist|source")[0].split("|");
      const at = words.indexOf("video");
      if (at > 5) {
        const protocol = words[at - 1];
        const format = words[at + 1];
        const id = words.slice(0, 5).reverse().join("-");
        const host = words.slice(5, at - 1).reverse().join(".");
        if (/^https?$/.test(protocol) && host && format) return protocol + "://" + host + "/" + id + "/" + format + "/video.m3u8";
      }
    }
    const any = html.match(/https?:[^"'\\\\\\s<>]+\\.m3u8/i);
    return any ? any[0].replace(/\\\\\\//g, "/") : "";
  };
  const html = document.documentElement.innerHTML;
  let stream = unpack(html);
  if (!stream && performance.getEntriesByType) {
    const hit = performance.getEntriesByType("resource").map((row) => row.name).find((name) => /\\.m3u8/i.test(name) && !/ads?\\.|doubleclick|googletag/i.test(name));
    if (hit) stream = hit;
  }
  const video = document.querySelector("video");
  const imgs = Array.from(document.querySelectorAll("img[data-src], img[src], video[poster]"));
  let poster = (video && video.poster) || "";
  if (!poster || bad.test(poster)) {
    const found = imgs.map((node) => node.getAttribute("data-src") || node.getAttribute("poster") || node.getAttribute("src") || "").find((value) => value && !value.startsWith("data:") && !bad.test(value) && /cover|fourhoi|thumbnail|preview|pics|cdn/i.test(value));
    poster = found || "";
  }
  const play = document.querySelector(".plyr__control--overlaid, .vjs-big-play-button, .play-button");
  if (play) play.click();
  return { poster: poster && !bad.test(poster) ? abs(poster) : "", stream: stream || "" };
})()`;

let cache = { at: 0, files: [] };
let flight = null;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function windowOf() {
  return new BrowserWindow({
    show: false,
    skipTaskbar: true,
    width: 1280,
    height: 900,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      partition: "persist:online",
      backgroundThrottling: false,
    },
  });
}

async function readScript(win, script, url) {
  await win.loadURL(url);
  try { await win.webContents.executeJavaScript("window.scrollTo(0, 900)", true); } catch { /* 頁面還沒好 */ }
  const started = Date.now();
  let last = [];
  while (Date.now() - started < 16000) {
    try { last = await win.webContents.executeJavaScript(script, true); } catch { last = []; }
    if (Array.isArray(last) && last.length >= 4) return last;
    await wait(700);
  }
  return Array.isArray(last) ? last : [];
}

async function readDetail(win, href) {
  try {
    await win.loadURL(href);
  } catch {
    return { poster: "", stream: "" };
  }
  const started = Date.now();
  let last = { poster: "", stream: "" };
  while (Date.now() - started < 7000) {
    try { last = await win.webContents.executeJavaScript(DETAIL, true); } catch { last = { poster: "", stream: "" }; }
    if (last?.stream) return last;
    await wait(500);
  }
  return last || { poster: "", stream: "" };
}

function fetchBuffer(url, referer) {
  return new Promise((resolve) => {
    let req;
    try {
      req = net.request({ url, partition: "persist:online" });
    } catch {
      resolve(null);
      return;
    }
    req.setHeader("Referer", referer);
    req.setHeader("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
    const chunks = [];
    req.on("response", (res) => {
      const code = res.statusCode || 0;
      const next = res.headers.location;
      if (code >= 300 && code < 400 && next) {
        resolve(fetchBuffer(new URL(next, url).href, referer));
        return;
      }
      if (code !== 200) {
        resolve(null);
        return;
      }
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks)));
    });
    req.on("error", () => resolve(null));
    req.end();
  });
}

function photoUrl(url) {
  if (!url || /logo|icon|favicon|sprite|brand|avatar|header|banner/i.test(url)) return "";
  return url;
}

async function coverData(url, referer) {
  const clean = photoUrl(url);
  if (!clean || clean.startsWith("data:")) return clean || "";
  const buf = await fetchBuffer(clean, referer);
  if (!buf || buf.length < 64) return "";
  try {
    const image = nativeImage.createFromBuffer(buf);
    if (image.isEmpty()) return "";
    const jpeg = image.resize({ width: 480, quality: "good" }).toJPEG(72);
    if (!jpeg.length) return "";
    return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    return "";
  }
}

async function scan(sender) {
  const files = [];
  const push = () => {
    if (sender && !sender.isDestroyed()) sender.send("pianxia:online-update", files.map((file) => ({ ...file })));
  };
  const win = windowOf();
  try {
    for (const page of PAGES) {
      let cards = [];
      for (const url of page.urls) {
        cards = await readScript(win, EXTRACT, url);
        if (cards.length) break;
      }
      for (const card of cards) files.push({ ...card, source: page.source });
    }
    push();
    for (const card of files) {
      const detail = await readDetail(win, card.href);
      if (detail.stream) card.stream = detail.stream;
      const cover = photoUrl(detail.poster) || photoUrl(card.cover);
      const data = await coverData(cover, card.href);
      if (data) card.cover = data;
      else if (photoUrl(card.cover)) card.cover = card.cover;
      push();
    }
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
  if (files.some((file) => file.stream)) cache = { at: Date.now(), files };
  return files;
}

async function resolveOne(href) {
  const win = windowOf();
  try {
    const detail = await readDetail(win, href);
    const cover = await coverData(photoUrl(detail.poster), href);
    return { ok: Boolean(detail.stream), stream: detail.stream || "", cover };
  } catch {
    return { ok: false, stream: "", cover: "" };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

function readOnline(sender) {
  if (cache.files.some((file) => file.stream) && Date.now() - cache.at < 10 * 60 * 1000) {
    if (sender && !sender.isDestroyed()) sender.send("pianxia:online-update", cache.files);
    return Promise.resolve(cache.files);
  }
  if (!flight) {
    flight = scan(sender).finally(() => { flight = null; });
    return flight;
  }
  return flight.then((files) => {
    if (sender && !sender.isDestroyed()) sender.send("pianxia:online-update", files);
    return files;
  });
}

module.exports = { readOnline, resolveOne };
