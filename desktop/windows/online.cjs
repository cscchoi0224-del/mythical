const { BrowserWindow, nativeImage, net, session } = require("electron");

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
    if (out.length >= 48) break;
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
let guarded = false;
let moreFlight = null;
const cursor = {
  missav: "https://missav.ws/cn/new?page=2",
  jable: "https://jable.tv/latest-updates/?page=2",
};

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function guardAds() {
  if (guarded) return;
  guarded = true;
  const junk = /exoclick|juicyads|popcash|trafficjunky|tsyndicate|doubleclick|googlesyndication|popads|clickadu|hilltopads|adsterra|propellerads|exosrv|magsrv|realsrv|adskeeper|mgid|trafficstars|onclickads|adsco\.re|hot-movie|popunder|ad-maven|adnxs|adservice/i;
  session.fromPartition("persist:online").webRequest.onBeforeRequest((details, callback) => {
    callback(junk.test(details.url) ? { cancel: true } : {});
  });
}

function windowOf() {
  guardAds();
  const win = new BrowserWindow({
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
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  return win;
}

const NEXT = `(() => {
  const rel = document.querySelector("a[rel='next']");
  if (rel && rel.href) return rel.href;
  const links = Array.from(document.querySelectorAll("a[href]"));
  const hit = links.find((node) => /^(下一頁|下一页|next|›|»)$/i.test((node.textContent || "").trim()));
  return hit ? hit.href : "";
})()`;

async function readScript(win, script, url) {
  await win.loadURL(url);
  const started = Date.now();
  let last = [];
  let steady = 0;
  let previous = 0;
  while (Date.now() - started < 12000) {
    try { await win.webContents.executeJavaScript("window.scrollTo(0, document.body.scrollHeight)", true); } catch { /* 頁面還沒好 */ }
    try { last = await win.webContents.executeJavaScript(script, true); } catch { last = []; }
    const count = Array.isArray(last) ? last.length : 0;
    if (count >= 36) return last;
    if (count >= 12 && count === previous) {
      steady += 1;
      if (steady >= 2) return last;
    } else steady = 0;
    previous = count;
    await wait(500);
  }
  return Array.isArray(last) ? last : [];
}

function safeNext(url, source) {
  try {
    const parsed = new URL(url);
    if (source === "jable" && /jable\.tv$/i.test(parsed.hostname)) return parsed.href;
    if (source === "missav" && /missav\./i.test(parsed.hostname)) return parsed.href;
  } catch { /* 不是下一頁 */ }
  return "";
}

function bumpPage(url) {
  try {
    const parsed = new URL(url);
    const page = Number(parsed.searchParams.get("page") || "1") + 1;
    parsed.searchParams.set("page", String(page));
    return parsed.href;
  } catch {
    return "";
  }
}

function streamFromHtml(html) {
  const text = String(html || "");
  const hls = text.match(/hlsUrl\s*=\s*['"]([^'"]+)['"]/);
  if (hls && /m3u8/i.test(hls[1])) return hls[1];
  const direct = text.match(/https?:\/\/(?:c\.)?surrit\.com\/[a-f0-9-]+\/playlist\.m3u8/i);
  if (direct) return direct[0];
  const at = text.indexOf("seek");
  if (at > 40) {
    const token = text.slice(at - 38, at - 2);
    if (/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(token)) return `https://c.surrit.com/${token}/playlist.m3u8`;
    const loose = text.slice(Math.max(0, at - 90), at).match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i);
    if (loose) return `https://c.surrit.com/${loose[0]}/playlist.m3u8`;
  }
  const packed = text.match(/m3u8\|([a-f0-9|]+)\|com\|surrit\|https\|video/i);
  if (packed) {
    const uuid = packed[1].split("|").reverse().join("-");
    if (/^[a-f0-9-]{16,}$/i.test(uuid)) return `https://surrit.com/${uuid}/playlist.m3u8`;
  }
  return "";
}

function coverGuesses(href) {
  let last = "";
  try { last = new URL(String(href || "")).pathname.split("/").filter(Boolean).pop() || ""; } catch { last = ""; }
  if (!/^[a-z0-9][a-z0-9-]{2,80}$/i.test(last)) return [];
  const id = last.toLowerCase();
  return [`https://fourhoi.com/${id}/cover-t.jpg`, `https://fourhoi.com/${id}/cover-n.jpg`];
}

const RESOLVE_TTL_MS = 10 * 60 * 1000;
const RESOLVE_CACHE_MAX = 150;
const resolvedCache = new Map();
const resolveFlight = new Map();

function readResolvedCache(href) {
  const entry = resolvedCache.get(href);
  if (!entry) return null;
  if (Date.now() - entry.at >= RESOLVE_TTL_MS) {
    resolvedCache.delete(href);
    return null;
  }
  resolvedCache.delete(href);
  resolvedCache.set(href, entry);
  return entry;
}

function writeResolvedCache(href, stream, cover = "") {
  if (!href || !stream) return;
  resolvedCache.delete(href);
  resolvedCache.set(href, { stream, cover, at: Date.now() });
  while (resolvedCache.size > RESOLVE_CACHE_MAX) {
    const oldest = resolvedCache.keys().next();
    if (oldest.done) break;
    resolvedCache.delete(oldest.value);
  }
}

function fetchHtmlFast(url, timeoutMs = 4500, hops = 0) {
  if (hops > 3) return Promise.resolve("");
  return new Promise((resolve) => {
    let req;
    let settled = false;
    const finish = (html) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(html || "");
    };
    const timer = setTimeout(() => {
      try { req?.abort(); } catch { /* ignored */ }
      finish("");
    }, timeoutMs);
    try {
      req = net.request({ url, partition: "persist:online", redirect: "manual" });
    } catch {
      finish("");
      return;
    }
    req.setHeader("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
    req.setHeader("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
    req.setHeader("Accept-Language", "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7");
    try { req.setHeader("Referer", `${new URL(url).origin}/`); } catch { /* ignored */ }
    const chunks = [];
    let bytes = 0;
    req.on("redirect", (_status, _method, redirectUrl) => {
      try { req.abort(); } catch { /* ignored */ }
      if (!redirectUrl) { finish(""); return; }
      clearTimeout(timer);
      settled = true;
      resolve(fetchHtmlFast(new URL(redirectUrl, url).href, timeoutMs, hops + 1));
    });
    req.on("response", (res) => {
      const code = res.statusCode || 0;
      const loc = res.headers.location;
      if (code >= 300 && code < 400 && loc) {
        const next = Array.isArray(loc) ? loc[0] : loc;
        clearTimeout(timer);
        settled = true;
        resolve(fetchHtmlFast(new URL(next, url).href, timeoutMs, hops + 1));
        return;
      }
      if (code !== 200) {
        finish("");
        return;
      }
      res.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes <= 2 * 1024 * 1024) chunks.push(chunk);
      });
      res.on("end", () => finish(Buffer.concat(chunks).toString("utf8")));
      res.on("error", () => finish(""));
    });
    req.on("error", () => finish(""));
    req.end();
  });
}

function armSniffer(win, onHit) {
  const urls = [];
  const dbg = win.webContents.debugger;
  const onMessage = (_event, method, params) => {
    if (method !== "Network.requestWillBeSent" && method !== "Network.responseReceived") return;
    const url = String(params?.request?.url || params?.response?.url || "");
    if (!/playlist\.m3u8|surrit\.com\/.+\.m3u8/i.test(url) || /ad|pop|exo|juicy|doubleclick/i.test(url) || urls.includes(url)) return;
    urls.push(url);
    if (/playlist\.m3u8/i.test(url) && typeof onHit === "function") onHit(url);
  };
  try {
    if (!dbg.isAttached()) dbg.attach("1.3");
    dbg.on("message", onMessage);
    void dbg.sendCommand("Network.enable");
  } catch { /* 頁面原文還能解析 */ }
  return {
    urls,
    stop() {
      try { dbg.removeListener("message", onMessage); } catch { /* 已經卸下 */ }
      try { if (dbg.isAttached()) dbg.detach(); } catch { /* 已經卸下 */ }
    },
  };
}

async function readDetail(win, href) {
  let resolveHit = null;
  const hitPromise = new Promise((resolve) => { resolveHit = resolve; });
  const sniff = armSniffer(win, (url) => {
    if (resolveHit) {
      const done = resolveHit;
      resolveHit = null;
      done(url);
    }
  });
  try {
    // Don't block until all subresources finish if the sniffer already caught playlist.m3u8 during navigation.
    const loadJob = win.loadURL(href).catch(() => undefined);
    const early = await Promise.race([
      hitPromise,
      loadJob.then(() => ""),
    ]);
    if (early) return { stream: early };
    const started = Date.now();
    let stream = "";
    while (Date.now() - started < 12000) {
      stream = sniff.urls.find((url) => /playlist\.m3u8/i.test(url)) || "";
      if (!stream) {
        let html = "";
        try { html = await win.webContents.executeJavaScript("document.documentElement.outerHTML", true); } catch { html = ""; }
        stream = streamFromHtml(html);
      }
      if (stream) return { stream };
      const raced = await Promise.race([hitPromise, wait(150).then(() => "")]);
      if (raced) return { stream: raced };
    }
    return { stream: "" };
  } catch {
    return { stream: "" };
  } finally {
    sniff.stop();
  }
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

async function readPage(win, url, source) {
  const cards = await readScript(win, EXTRACT, url);
  let next = "";
  try { next = await win.webContents.executeJavaScript(NEXT, true); } catch { next = ""; }
  const href = safeNext(next, source) || bumpPage(url);
  return { cards: Array.isArray(cards) ? cards : [], next: href && href !== url ? href : "" };
}

function paint(card, source) {
  const guesses = coverGuesses(card.href);
  return { ...card, source, cover: guesses[0] || card.cover || "", stream: card.stream || "" };
}

async function scan(sender) {
  const files = [];
  const push = () => {
    if (sender && !sender.isDestroyed()) sender.send("pianxia:online-update", files.map((file) => ({ ...file })));
  };
  const win = windowOf();
  try {
    for (const page of PAGES) {
      let result = { cards: [], next: "" };
      for (const url of page.urls) {
        result = await readPage(win, url, page.source);
        if (result.cards.length) break;
      }
      if (result.next) cursor[page.source] = result.next;
      for (const card of result.cards) files.push(paint(card, page.source));
      push();
    }
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
  if (files.length) cache = { at: Date.now(), files };
  return files;
}

async function moreOnline(sender) {
  const win = windowOf();
  const added = [];
  try {
    for (const source of ["missav", "jable"]) {
      const url = cursor[source];
      if (!url) continue;
      const result = await readPage(win, url, source);
      if (!result.cards.length) {
        cursor[source] = "";
        continue;
      }
      cursor[source] = result.next;
      const seen = new Set(cache.files.map((file) => file.href));
      for (const card of result.cards) {
        if (!card.href || seen.has(card.href)) continue;
        seen.add(card.href);
        added.push(paint(card, source));
      }
    }
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
  if (added.length) {
    cache = { at: Date.now(), files: cache.files.concat(added) };
    if (sender && !sender.isDestroyed()) sender.send("pianxia:online-update", cache.files);
  }
  return added;
}

async function resolveOneFresh(href) {
  // Fast path: lightweight HTTP HTML fetch (~200-400ms, no Chromium renderer spin-up).
  try {
    const html = await fetchHtmlFast(href, 4000);
    const fastStream = streamFromHtml(html);
    if (fastStream) {
      writeResolvedCache(href, fastStream, "");
      return { ok: true, stream: fastStream, cover: "" };
    }
  } catch { /* fall through to BrowserWindow */ }
  // Fallback path: full BrowserWindow when site requires JS execution or Cloudflare clearance.
  const win = windowOf();
  try {
    const detail = await readDetail(win, href);
    const stream = detail.stream || "";
    if (stream) writeResolvedCache(href, stream, "");
    return { ok: Boolean(stream), stream, cover: "" };
  } catch {
    return { ok: false, stream: "", cover: "" };
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

function resolveOne(href) {
  const hit = readResolvedCache(href);
  if (hit) return Promise.resolve({ ok: true, stream: hit.stream, cover: hit.cover });
  const existing = resolveFlight.get(href);
  if (existing) return existing;
  const job = resolveOneFresh(href).finally(() => {
    if (resolveFlight.get(href) === job) resolveFlight.delete(href);
  });
  resolveFlight.set(href, job);
  return job;
}

function readOnline(sender) {
  if (cache.files.length && Date.now() - cache.at < 10 * 60 * 1000) {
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

function readMore(sender) {
  if (!cache.files.length) return readOnline(sender);
  if (moreFlight) return moreFlight;
  moreFlight = moreOnline(sender).finally(() => { moreFlight = null; });
  return moreFlight;
}

module.exports = { readOnline, readMore, resolveOne, streamFromHtml };
