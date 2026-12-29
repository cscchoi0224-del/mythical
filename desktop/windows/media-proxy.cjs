const http = require("node:http");
const https = require("node:https");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const HOST = "127.0.0.1";
const ALLOWED = [".mypikpak.com", ".mypikpak.net", ".mypikpak.me", ".pikpak.me"];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0";

let server = null;
let token = "";
let boundPort = 0;

function allowedHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!host || host.includes(":") || /^\d+$/.test(host.replace(/\./g, ""))) return false;
  return ALLOWED.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
}

function privateHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "0.0.0.0" || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.")) return true;
  const parts = host.split(".").map((part) => Number(part));
  return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
}

function safeTarget(raw) {
  let parsed;
  try {
    parsed = new URL(String(raw || ""));
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
  if (privateHost(parsed.hostname) || !allowedHost(parsed.hostname)) return null;
  return parsed;
}

function loopback(address) {
  const host = String(address || "").replace(/^::ffff:/, "");
  return host === "127.0.0.1" || host === "::1";
}

function sameToken(given) {
  const left = Buffer.from(String(given || ""));
  const right = Buffer.from(token);
  if (!token || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

const httpsAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 15000,
  maxSockets: 24,
  maxFreeSockets: 8,
});

const REDIRECT_TTL_MS = 4 * 60 * 1000;
const REDIRECT_CACHE_MAX = 200;
const redirectCache = new Map();

function cachedRedirect(target) {
  const entry = redirectCache.get(target);
  if (!entry) return "";
  if (entry.expiresAt <= Date.now()) {
    redirectCache.delete(target);
    return "";
  }
  redirectCache.delete(target);
  redirectCache.set(target, entry);
  return entry.url;
}

function rememberRedirect(target, finalUrl) {
  if (!target || !finalUrl || target === finalUrl) return;
  redirectCache.delete(target);
  redirectCache.set(target, { url: finalUrl, expiresAt: Date.now() + REDIRECT_TTL_MS });
  while (redirectCache.size > REDIRECT_CACHE_MAX) {
    const oldest = redirectCache.keys().next();
    if (oldest.done) break;
    redirectCache.delete(oldest.value);
  }
}

function request(target, headers) {
  return new Promise((resolve, reject) => {
    const req = https.request(target, { method: "GET", headers, agent: httpsAgent }, (res) => resolve(res));
    req.setTimeout(20000, () => req.destroy(new Error("轉發逾時。")));
    req.on("error", reject);
    req.end();
  });
}

async function followFresh(target, headers, hops = 0, origin = target) {
  if (hops > 3) throw new Error("too many redirects");
  const parsed = hops === 0 ? safeTarget(target) : (() => {
    try { return new URL(target); } catch { return null; }
  })();
  if (!parsed || parsed.protocol !== "https:" || privateHost(parsed.hostname)) throw new Error("host not allowed");
  if (hops === 0 && !allowedHost(parsed.hostname)) throw new Error("host not allowed");
  const upstream = await request(parsed, headers);
  if (upstream.statusCode >= 300 && upstream.statusCode < 400) {
    const next = upstream.headers.location;
    upstream.resume();
    if (!next) throw new Error("bad redirect");
    return followFresh(new URL(next, parsed).toString(), headers, hops + 1, origin);
  }
  if (hops > 0 && (upstream.statusCode === 200 || upstream.statusCode === 206)) {
    rememberRedirect(origin, parsed.toString());
  }
  return upstream;
}

async function follow(target, headers) {
  const initial = safeTarget(target);
  if (!initial) throw new Error("host not allowed");
  const key = initial.toString();
  const hit = cachedRedirect(key);
  if (hit) {
    let parsedHit = null;
    try { parsedHit = new URL(hit); } catch { parsedHit = null; }
    if (parsedHit && parsedHit.protocol === "https:" && !privateHost(parsedHit.hostname)) {
      try {
        const direct = await request(parsedHit, headers);
        if (direct.statusCode === 200 || direct.statusCode === 206) return direct;
        direct.resume();
      } catch {
        /* fall back to fresh redirect chain */
      }
    }
    redirectCache.delete(key);
  }
  return followFresh(key, headers, 0, key);
}

const VIDEO_TYPE = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mov": "video/quicktime",
  ".avi": "video/x-msvideo",
  ".wmv": "video/x-ms-wmv",
  ".flv": "video/x-flv",
  ".ts": "video/mp2t",
  ".m2ts": "video/mp2t",
  ".mpg": "video/mpeg",
  ".mpeg": "video/mpeg",
};

function localFile(raw) {
  const resolved = path.resolve(String(raw || ""));
  const type = VIDEO_TYPE[path.extname(resolved).toLowerCase()];
  if (!type) return null;
  let stat;
  try { stat = fs.statSync(resolved); } catch { return null; }
  if (!stat.isFile()) return null;
  return { file: resolved, type, size: stat.size };
}

function streamLocal(req, res, file) {
  const found = localFile(file);
  if (!found) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  let start = 0;
  let end = found.size - 1;
  let code = 200;
  const range = req.headers.range || "";
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (match && (match[1] || match[2])) {
    if (match[1]) start = Number(match[1]);
    end = match[2] ? Number(match[2]) : found.size - 1;
    if (start < 0 || end < start || start >= found.size) {
      res.writeHead(416, { "Content-Range": `bytes */${found.size}` });
      res.end();
      return;
    }
    end = Math.min(end, found.size - 1);
    code = 206;
  }
  const headers = {
    "Content-Type": found.type,
    "Accept-Ranges": "bytes",
    "Content-Length": String(end - start + 1),
    "Cache-Control": "private, no-store",
  };
  if (code === 206) headers["Content-Range"] = `bytes ${start}-${end}/${found.size}`;
  res.writeHead(code, headers);
  fs.createReadStream(found.file, { start, end }).pipe(res);
}

const thumbDirs = new Map();
const THUMB_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".png": "image/png",
};

function registerThumbDir(kind, dirPath) {
  const key = String(kind || "");
  const dir = path.resolve(String(dirPath || ""));
  if ((key === "thumbs" || key === "previews") && dir) thumbDirs.set(key, dir);
}

function streamThumb(res, kind, name) {
  const dir = thumbDirs.get(String(kind || ""));
  const file = String(name || "");
  if (!dir || !/^[a-zA-Z0-9._-]+\.(jpg|jpeg|webp|png)$/.test(file) || file.includes("..")) {
    res.writeHead(400);
    res.end("bad thumb");
    return;
  }
  const full = path.join(dir, file);
  const type = THUMB_TYPES[path.extname(file).toLowerCase()] || "image/jpeg";
  let stat;
  try {
    stat = fs.statSync(full);
  } catch {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  if (!stat.isFile() || stat.size < 32) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": String(stat.size),
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  fs.createReadStream(full).pipe(res);
}

function listen(port) {
  return new Promise((resolve, reject) => {
    const next = http.createServer((req, res) => {
      if (!loopback(req.socket.remoteAddress)) {
        res.writeHead(403);
        res.end("local only");
        return;
      }
      const url = new URL(req.url || "/", "http://127.0.0.1");
      if (req.method === "GET" && url.pathname === "/thumb") {
        if (!sameToken(url.searchParams.get("t"))) {
          res.writeHead(403);
          res.end("token");
          return;
        }
        streamThumb(res, url.searchParams.get("d"), url.searchParams.get("f"));
        return;
      }
      if (req.method === "GET" && url.pathname === "/local") {
        if (!sameToken(url.searchParams.get("t"))) {
          res.writeHead(403);
          res.end("token");
          return;
        }
        streamLocal(req, res, url.searchParams.get("p"));
        return;
      }
      if (req.method !== "GET" || url.pathname !== "/media") {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      if (!sameToken(url.searchParams.get("t"))) {
        res.writeHead(403);
        res.end("token");
        return;
      }
      const target = safeTarget(url.searchParams.get("u"));
      if (!target) {
        res.writeHead(400);
        res.end("host not allowed");
        return;
      }
      const headers = {
        Referer: "https://mypikpak.com/",
        Origin: "https://mypikpak.com",
        "User-Agent": UA,
        Accept: "*/*",
      };
      if (req.headers.range) headers.Range = req.headers.range;
      follow(target.toString(), headers).then((upstream) => {
        const type = String(upstream.headers["content-type"] || "video/mp4");
        const out = {
          "Content-Type": type.startsWith("application/octet-stream") ? "video/mp4" : type,
          "Accept-Ranges": upstream.headers["accept-ranges"] || "bytes",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        };
        for (const name of ["content-length", "content-range"]) {
          if (upstream.headers[name]) out[name] = upstream.headers[name];
        }
        res.writeHead(upstream.statusCode || 502, out);
        upstream.pipe(res);
      }).catch(() => {
        if (!res.headersSent) res.writeHead(502);
        res.end("playback failed");
      });
    });
    next.once("error", reject);
    next.listen(port, HOST, () => resolve(next));
  });
}

async function startMediaProxy() {
  if (server && token) return { ok: true, port: boundPort };
  token = crypto.randomBytes(24).toString("hex");
  let last = "轉發服務沒有啟動。";
  for (let port = 47861; port < 47881; port += 1) {
    try {
      server = await listen(port);
      boundPort = port;
      return { ok: true, port };
    } catch (error) {
      last = error instanceof Error ? error.message : last;
      server = null;
    }
  }
  token = "";
  return { ok: false, error: /EACCES|EPERM/i.test(last) ? "系統不允許本機轉發。請檢查防火牆。" : "本機轉發埠被占用。" };
}

function stopMediaProxy() {
  const current = server;
  server = null;
  token = "";
  boundPort = 0;
  redirectCache.clear();
  try { httpsAgent.destroy(); } catch { /* already closed */ }
  if (current) current.close();
}

function mediaFallback(raw) {
  const target = safeTarget(raw);
  if (!server || !token || !target) return { ok: false, message: "這個位址不能轉發。" };
  const url = `http://${HOST}:${boundPort}/media?t=${token}&u=${encodeURIComponent(target.toString())}`;
  return { ok: true, url };
}

function localPlayUrl(filePath) {
  if (!server || !token) return { ok: false, message: "播放服務沒開。" };
  if (!localFile(filePath)) return { ok: false, message: "這支本地影片打不開。" };
  const url = `http://${HOST}:${boundPort}/local?t=${token}&p=${encodeURIComponent(path.resolve(String(filePath)))}`;
  return { ok: true, url };
}

function thumbFileUrl(kind, filename) {
  const key = String(kind || "");
  const name = path.basename(String(filename || ""));
  if (!server || !token || !thumbDirs.has(key) || !name) return "";
  return `http://${HOST}:${boundPort}/thumb?t=${token}&d=${encodeURIComponent(key)}&f=${encodeURIComponent(name)}`;
}

module.exports = { allowedHost, privateHost, safeTarget, startMediaProxy, stopMediaProxy, mediaFallback, localPlayUrl, registerThumbDir, thumbFileUrl };
