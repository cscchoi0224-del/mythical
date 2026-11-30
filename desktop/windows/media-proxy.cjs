const http = require("node:http");
const https = require("node:https");
const crypto = require("node:crypto");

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

function request(target, headers) {
  return new Promise((resolve, reject) => {
    const req = https.request(target, { method: "GET", headers }, (res) => resolve(res));
    req.setTimeout(20000, () => req.destroy(new Error("轉發逾時。")));
    req.on("error", reject);
    req.end();
  });
}

async function follow(target, headers, hops = 0) {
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
    return follow(new URL(next, parsed).toString(), headers, hops + 1);
  }
  return upstream;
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
  if (current) current.close();
}

function mediaFallback(raw) {
  const target = safeTarget(raw);
  if (!server || !token || !target) return { ok: false, message: "這個位址不能轉發。" };
  const url = `http://${HOST}:${boundPort}/media?t=${token}&u=${encodeURIComponent(target.toString())}`;
  return { ok: true, url };
}

module.exports = { allowedHost, privateHost, safeTarget, startMediaProxy, stopMediaProxy, mediaFallback };
