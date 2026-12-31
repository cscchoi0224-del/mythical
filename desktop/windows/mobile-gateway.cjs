const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { listDirectory, makeDirectory } = require("./download.cjs");
const { localServiceState } = require("./local-server.cjs");
const { safeTarget } = require("./media-proxy.cjs");
const { createMobileAuthStore } = require("./mobile-crypto.cjs");
const {
  getMpvRemoteStatus,
  launchMpvForMobile,
  controlMpvRemote,
  serveMpvHlsPlaylist,
  serveMpvHlsSegment,
  streamMpvCapture,
  stopMpvCapture,
  probeFfmpegCapabilities,
} = require("./mpv-stream.cjs");
const { thumbs } = require("./thumb.cjs");
const { openMobileTunnel, stopMobileTunnel, mobileTunnelState } = require("./tunnel.cjs");

const BASE_PORT = 47891;
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const VIRTUAL_IFACE = /vethernet|wsl|docker|vmware|virtualbox|vbox|hyper-v|tailscale|zerotier|hamachi|loopback|utun|tun|tap|br-|clash|mihomo|meta|wintun|wireguard|openvpn|nord|surfshark|proton|sing|nekobox|v2ray|radmin/i;
const FIREWALL_RULE_NAME = "Phoenix Mobile Access";

const VIDEO_MIME = {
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
  ".3gp": "video/3gpp",
  ".ogv": "video/ogg",
};

const IMAGE_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".jfif": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
};

const PUBLIC_STATIC = new Set([
  "/__grok/manifest.webmanifest",
  "/__grok/manifest.json",
  "/__grok/icon-180.png",
  "/phoenix.png",
  "/mythical.png",
  "/favicon.svg",
]);

let authStore = null;
let gatewayServer = null;
let gatewayPort = 0;
let currentUserData = "";
let tunnelError = "";
let tunnelWarning = "";
let firewallAllowed = null;
let cachedFfmpeg;

function checkWindowsFirewall() {
  if (process.platform !== "win32") return Promise.resolve(true);
  return new Promise((resolve) => {
    try {
      const proc = spawn("netsh.exe", ["advfirewall", "firewall", "show", "rule", `name=${FIREWALL_RULE_NAME}`], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      });
      let out = "";
      proc.stdout?.on("data", (buf) => { out += buf.toString(); });
      proc.on("exit", (code) => {
        const ok = code === 0 && out.includes(FIREWALL_RULE_NAME);
        firewallAllowed = ok;
        resolve(ok);
      });
      proc.on("error", () => resolve(false));
    } catch {
      resolve(false);
    }
  });
}

function allowWindowsFirewall() {
  if (process.platform !== "win32") return Promise.resolve({ ok: true, allowed: true });
  return new Promise((resolve) => {
    const scriptPath = path.join(os.tmpdir(), `phoenix-fw-${process.pid}-${Date.now()}.ps1`);
    try {
      const exe = String(process.execPath || "").replace(/'/g, "''");
      const ruleName = FIREWALL_RULE_NAME.replace(/'/g, "''");
      const appRuleName = `${FIREWALL_RULE_NAME} App`.replace(/'/g, "''");
      const lines = [
        "$ErrorActionPreference = 'SilentlyContinue'",
        `Remove-NetFirewallRule -DisplayName '${ruleName}'`,
        `Remove-NetFirewallRule -DisplayName '${appRuleName}'`,
        `New-NetFirewallRule -DisplayName '${ruleName}' -Direction Inbound -Action Allow -Protocol TCP -LocalPort 47891-47905 -Profile Any | Out-Null`,
        exe ? `Get-NetFirewallApplicationFilter -Program '${exe}' | Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' } | Remove-NetFirewallRule` : "",
        exe ? `New-NetFirewallRule -DisplayName '${appRuleName}' -Direction Inbound -Action Allow -Program '${exe}' -Protocol TCP -Profile Any | Out-Null` : "",
      ].filter(Boolean);
      fs.writeFileSync(scriptPath, lines.join("\r\n"), "utf8");
      const ps = `Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','${scriptPath.replace(/'/g, "''")}' -Verb RunAs -WindowStyle Hidden -Wait`;
      const proc = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps], {
        windowsHide: true,
        stdio: "ignore",
      });
      proc.on("exit", () => {
        try { fs.rmSync(scriptPath, { force: true }); } catch { /* ignore */ }
        void checkWindowsFirewall().then((allowed) => {
          resolve({
            ok: allowed,
            allowed,
            message: allowed
              ? "已放行 Windows 防火牆連接埠（47891–47905）並清除程式封鎖規則。"
              : "未完成防火牆放行（可能取消了管理員權限視窗）。",
          });
        });
      });
      proc.on("error", () => {
        try { fs.rmSync(scriptPath, { force: true }); } catch { /* ignore */ }
        resolve({ ok: false, allowed: false, message: "無法呼叫 Windows 防火牆設定。" });
      });
    } catch {
      try { fs.rmSync(scriptPath, { force: true }); } catch { /* ignore */ }
      resolve({ ok: false, allowed: false, message: "無法呼叫 Windows 防火牆設定。" });
    }
  });
}

function findFfmpeg() {
  if (cachedFfmpeg !== undefined) return cachedFfmpeg;
  const bin = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const candidates = process.platform === "win32"
    ? [
        path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", bin),
        path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", bin),
        path.join(process.env["ProgramFiles(x86)"] || "", "ffmpeg", "bin", bin),
        ...(process.env.PATH || "").split(";").filter(Boolean).map((dir) => path.join(dir, bin)),
      ]
    : [
        `/opt/homebrew/bin/${bin}`,
        `/usr/local/bin/${bin}`,
        `/usr/bin/${bin}`,
        ...(process.env.PATH || "").split(":").filter(Boolean).map((dir) => path.join(dir, bin)),
      ];
  cachedFfmpeg = candidates.find((item) => item && fs.existsSync(item)) || "";
  return cachedFfmpeg;
}

function isFakeOrCgnat(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4) return true;
  if (parts[0] === 198 && (parts[1] === 18 || parts[1] === 19)) return true; // Clash/Mihomo FakeIP
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true; // CGNAT / Tailscale
  return false;
}

function getLanUrls(port) {
  if (!port) return [];
  const nets = os.networkInterfaces();
  const preferred = [];
  const fallback = [];
  for (const [name, list] of Object.entries(nets)) {
    for (const item of list || []) {
      if (!item || item.internal || item.family !== "IPv4") continue;
      const ip = String(item.address || "");
      if (!ip || ip.startsWith("169.254.") || ip.startsWith("127.") || isFakeOrCgnat(ip)) continue;
      const url = `http://${ip}:${port}`;
      if (VIRTUAL_IFACE.test(name)) fallback.push({ name, ip, url });
      else preferred.push({ name, ip, url });
    }
  }
  const rank = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  preferred.sort((a, b) => rank(a.ip) - rank(b.ip));
  fallback.sort((a, b) => rank(a.ip) - rank(b.ip));
  return [...preferred, ...fallback];
}

function isSecureRequest(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").toLowerCase();
  if (proto === "https") return true;
  const cfVisitor = String(req.headers["cf-visitor"] || "");
  if (cfVisitor.includes('"https"')) return true;
  return Boolean(req.socket && req.socket.encrypted);
}

function isViaTunnel(req) {
  return Boolean(req.headers["cf-connecting-ip"] || req.headers["cf-ray"] || /\.trycloudflare\.com$/i.test(String(req.headers.host || "")));
}

function clientIp(req) {
  const cf = String(req.headers["cf-connecting-ip"] || "").trim();
  if (cf) return cf;
  return String(req.socket?.remoteAddress || "unknown").replace(/^::ffff:/, "");
}

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

function sendJson(res, status, body, extraHeaders = {}) {
  setSecurityHeaders(res);
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": String(Buffer.byteLength(payload)),
    ...extraHeaders,
  });
  res.end(payload);
}

function sendHtml(res, status, html, extraHeaders = {}) {
  setSecurityHeaders(res);
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": String(Buffer.byteLength(html)),
    ...extraHeaders,
  });
  res.end(html);
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("payload_too_large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

function sameOriginOk(req) {
  const site = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (site && site !== "same-origin" && site !== "none") return false;
  const origin = String(req.headers.origin || "").trim();
  const host = String(req.headers.host || "").trim().toLowerCase();
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host.toLowerCase() !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function resolveInsideRoot(rootDir, relativePath) {
  if (!rootDir || typeof rootDir !== "string" || !rootDir.trim()) return null;
  const root = path.resolve(rootDir);
  if (!fs.existsSync(root)) return null;
  const cleanRel = String(relativePath || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleanRel.includes("\0")) return null;
  const target = path.resolve(root, cleanRel || ".");
  const rootReal = fs.realpathSync(root);
  const normRoot = process.platform === "win32" ? rootReal.toLowerCase() : rootReal;
  const normTarget = process.platform === "win32" ? target.toLowerCase() : target;
  if (normTarget !== normRoot && !normTarget.startsWith(normRoot + path.sep)) return null;
  if (fs.existsSync(target)) {
    const targetReal = fs.realpathSync(target);
    const normReal = process.platform === "win32" ? targetReal.toLowerCase() : targetReal;
    if (normReal !== normRoot && !normReal.startsWith(normRoot + path.sep)) return null;
    return targetReal;
  }
  return target;
}

function toRelativePosix(rootDir, fullPath) {
  const rel = path.relative(path.resolve(rootDir), path.resolve(fullPath));
  return rel.split(path.sep).join("/");
}

function streamRangeFile(req, res, filePath, contentType) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  setSecurityHeaders(res);
  const total = stat.size;
  const range = String(req.headers.range || "");
  if (!range) {
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": String(total),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
    });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
    res.on("close", () => stream.destroy());
    return;
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match) {
    res.writeHead(416, { "Content-Range": `bytes */${total}` });
    res.end();
    return;
  }
  let start = match[1] ? Number(match[1]) : 0;
  let end = match[2] ? Number(match[2]) : total - 1;
  if (!match[1] && match[2]) {
    start = Math.max(0, total - Number(match[2]));
    end = total - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
    res.writeHead(416, { "Content-Range": `bytes */${total}` });
    res.end();
    return;
  }
  end = Math.min(end, total - 1);
  res.writeHead(206, {
    "Content-Type": contentType,
    "Content-Length": String(end - start + 1),
    "Content-Range": `bytes ${start}-${end}/${total}`,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  });
  const stream = fs.createReadStream(filePath, { start, end });
  stream.pipe(res);
  res.on("close", () => stream.destroy());
}

function streamFfmpegTranscode(req, res, inputSpec, startSec = 0) {
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    sendJson(res, 501, { ok: false, message: "電腦端尚未安裝 FFmpeg，無法即時轉碼串流。" });
    return;
  }
  const args = ["-hide_banner", "-loglevel", "error"];
  if (inputSpec.headers) {
    args.push("-headers", inputSpec.headers);
  }
  const seek = Number(startSec);
  if (Number.isFinite(seek) && seek > 0) {
    args.push("-ss", String(Math.floor(seek)));
  }
  args.push(
    "-i", inputSpec.input,
    "-map", "0:v:0",
    "-map", "0:a:0?",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "23",
    "-pix_fmt", "yuv420p",
    "-vf", "scale=min(1920\\,iw):-2",
    "-c:a", "aac",
    "-ac", "2",
    "-b:a", "192k",
    "-movflags", "frag_keyframe+empty_moov+default_base_moof",
    "-f", "mp4",
    "pipe:1",
  );
  setSecurityHeaders(res);
  res.writeHead(200, {
    "Content-Type": "video/mp4",
    "Cache-Control": "private, no-store",
  });
  const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    try { proc.kill("SIGTERM"); } catch { /* already dead */ }
    setTimeout(() => {
      try { if (proc.exitCode == null) proc.kill("SIGKILL"); } catch { /* ignore */ }
    }, 1500);
  };
  proc.stdout.pipe(res);
  proc.on("error", () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
    cleanup();
  });
  proc.on("exit", () => {
    if (!res.writableEnded) res.end();
  });
  req.on("close", cleanup);
  res.on("close", cleanup);
}

const PURE_JS_CRYPTO = `
function utf8Bytes(s){if(typeof TextEncoder!=="undefined")return new TextEncoder().encode(s);var o=[];for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);if(c<128)o.push(c);else if(c<2048){o.push(192|(c>>6),128|(c&63));}else if((c&0xfc00)===0xd800&&i+1<s.length&&(s.charCodeAt(i+1)&0xfc00)===0xdc00){c=0x10000+((c&0x3ff)<<10)+(s.charCodeAt(++i)&0x3ff);o.push(240|(c>>18),128|((c>>12)&63),128|((c>>6)&63),128|(c&63));}else{o.push(224|(c>>12),128|((c>>6)&63),128|(c&63));}}return new Uint8Array(o);}
function hexToBytes(h){var a=new Uint8Array(h.length/2);for(var i=0;i<a.length;i++)a[i]=parseInt(h.substr(i*2,2),16);return a;}
function bytesToHex(b){var s="";for(var i=0;i<b.length;i++)s+=(b[i]<16?"0":"")+b[i].toString(16);return s;}
var K=new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
function sha256(msg){var l=msg.length,bl=((l+9+63)>>6)<<6,b=new Uint8Array(bl);b.set(msg);b[l]=0x80;var dv=new DataView(b.buffer);dv.setUint32(bl-8,Math.floor(l/0x20000000),false);dv.setUint32(bl-4,(l<<3)>>>0,false);var h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19,w=new Uint32Array(64);for(var o=0;o<bl;o+=64){for(var i=0;i<16;i++)w[i]=dv.getUint32(o+i*4,false);for(var i=16;i<64;i++){var s0=((w[i-15]>>>7)|(w[i-15]<<25))^((w[i-15]>>>18)|(w[i-15]<<14))^(w[i-15]>>>3);var s1=((w[i-2]>>>17)|(w[i-2]<<15))^((w[i-2]>>>19)|(w[i-2]<<13))^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}var a=h0,bb=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;for(var i=0;i<64;i++){var S1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));var ch=(e&f)^((~e)&g);var t1=(h+S1+ch+K[i]+w[i])>>>0;var S0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));var maj=(a&bb)^(a&c)^(bb&c);var t2=(S0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=bb;bb=a;a=(t1+t2)>>>0;}h0=(h0+a)>>>0;h1=(h1+bb)>>>0;h2=(h2+c)>>>0;h3=(h3+d)>>>0;h4=(h4+e)>>>0;h5=(h5+f)>>>0;h6=(h6+g)>>>0;h7=(h7+h)>>>0;}var out=new Uint8Array(32),odv=new DataView(out.buffer);odv.setUint32(0,h0,false);odv.setUint32(4,h1,false);odv.setUint32(8,h2,false);odv.setUint32(12,h3,false);odv.setUint32(16,h4,false);odv.setUint32(20,h5,false);odv.setUint32(24,h6,false);odv.setUint32(28,h7,false);return out;}
function hmacSha256(key,data){var k=key.length>64?sha256(key):key;var ip=new Uint8Array(64+data.length),op=new Uint8Array(64+32);for(var i=0;i<64;i++){var b=i<k.length?k[i]:0;ip[i]=b^0x36;op[i]=b^0x5c;}ip.set(data,64);op.set(sha256(ip),64);return sha256(op);}
function pbkdf2Sha256(pass,salt,iter){var p=utf8Bytes(pass),sb=new Uint8Array(salt.length+4);sb.set(salt);sb[salt.length+3]=1;var u=hmacSha256(p,sb),t=new Uint8Array(u);for(var i=1;i<iter;i++){u=hmacSha256(p,u);for(var j=0;j<32;j++)t[j]^=u[j];}return t;}
`;

function renderAuthPage() {
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#110e0b" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="apple-mobile-web-app-title" content="Phoenix" />
<link rel="manifest" href="/__grok/manifest.webmanifest" />
<link rel="apple-touch-icon" href="/phoenix.png" />
<title>Phoenix 手機存取驗證</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 20px;
    background: radial-gradient(circle at 20% 15%, rgba(224,176,99,.14), transparent 52%), #110e0b;
    color: #f4eee4; font-family: -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif;
  }
  .card {
    width: min(100%, 400px); padding: 28px 24px; border-radius: 22px;
    background: rgba(29, 25, 21, 0.84); border: 1px solid rgba(255, 240, 214, 0.14);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255,255,255,.08);
    backdrop-filter: blur(18px);
  }
  .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
  .brand img { width: 42px; height: 42px; border-radius: 12px; }
  h1 { margin: 0; font-size: 20px; font-weight: 600; letter-spacing: .02em; }
  .sub { margin: 3px 0 0; font-size: 12px; color: #a79e90; }
  .badge {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px;
    background: rgba(224,176,99,.12); border: 1px solid rgba(224,176,99,.34);
    color: #e0b063; font-size: 11px; margin-bottom: 18px;
  }
  label { display: block; font-size: 12px; color: #b7ae9f; margin-bottom: 8px; }
  input {
    width: 100%; height: 46px; padding: 0 14px; border-radius: 12px;
    border: 1px solid rgba(255, 240, 214, 0.16); background: rgba(14, 12, 10, 0.8);
    color: #f4eee4; font-size: 16px; letter-spacing: .06em; outline: none;
  }
  input:focus { border-color: rgba(224,176,99,.8); box-shadow: 0 0 0 2px rgba(224,176,99,.22); }
  button {
    margin-top: 14px; width: 100%; height: 46px; border-radius: 12px; border: 1px solid rgba(224,176,99,.55);
    background: linear-gradient(180deg, rgba(224,176,99,.28), rgba(224,176,99,.14));
    color: #f7deb0; font-size: 15px; font-weight: 600; cursor: pointer;
  }
  button:disabled { opacity: .55; cursor: default; }
  .msg { min-height: 20px; margin: 12px 0 0; font-size: 13px; color: #f07b7b; }
  .hint { margin: 14px 0 0; font-size: 12px; color: #8c8376; line-height: 1.5; }
</style>
</head>
<body>
  <main class="card">
    <div class="brand">
      <img src="/phoenix.png" alt="Phoenix" />
      <div>
        <h1>Phoenix 私人片庫</h1>
        <p class="sub">手機端安全存取驗證</p>
      </div>
    </div>
    <div class="badge">零明文挑戰加密驗證 · AES-256-GCM 會話保護</div>
    <form id="f">
      <label for="p">請輸入電腦端「手機存取」顯示的存取密碼</label>
      <input id="p" type="password" autocomplete="current-password" placeholder="輸入存取密碼" required autofocus />
      <button id="b" type="submit">驗證並進入</button>
    </form>
    <p id="m" class="msg"></p>
    <p class="hint">也可以直接在電腦的 Phoenix 設定 →「手機存取」掃描單次配對 QR Code 免輸入密碼進入。</p>
  </main>
<script>
${PURE_JS_CRYPTO}
const form = document.getElementById("f");
const input = document.getElementById("p");
const btn = document.getElementById("b");
const msg = document.getElementById("m");
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const pass = input.value.trim();
  if (!pass) return;
  btn.disabled = true;
  btn.textContent = "加密驗證中…";
  msg.textContent = "";
  try {
    const chRes = await fetch("/api/mobile/auth/challenge", { method: "POST", credentials: "same-origin" });
    const ch = await chRes.json();
    if (!chRes.ok || !ch.ok) {
      msg.textContent = ch.message || "無法取得驗證挑戰。";
      btn.disabled = false; btn.textContent = "驗證並進入"; return;
    }
    const key = pbkdf2Sha256(pass, hexToBytes(ch.salt), ch.iterations);
    const proof = bytesToHex(hmacSha256(key, utf8Bytes("phoenix-auth:v1:" + ch.challengeId + ":" + ch.nonce)));
    const loginRes = await fetch("/api/mobile/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: ch.challengeId, proof }),
    });
    const login = await loginRes.json();
    if (!loginRes.ok || !login.ok) {
      msg.textContent = login.message || "驗證失敗。";
      btn.disabled = false; btn.textContent = "驗證並進入"; return;
    }
    location.replace("/");
  } catch {
    msg.textContent = "連線失敗，請確認電腦端 Phoenix 仍在開啟狀態。";
    btn.disabled = false; btn.textContent = "驗證並進入";
  }
});
</script>
</body>
</html>`;
}

function renderPairPage() {
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#110e0b" />
<title>Phoenix 安全配對中</title>
<style>
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 20px;
    background: #110e0b; color: #f4eee4; font-family: -apple-system, BlinkMacSystemFont, "Noto Sans TC", sans-serif;
  }
  .box {
    width: min(100%, 360px); padding: 26px 22px; border-radius: 20px; text-align: center;
    background: rgba(29,25,21,.86); border: 1px solid rgba(255,240,214,.14);
  }
  h1 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 0; font-size: 13px; color: #a79e90; line-height: 1.5; }
  a { display: inline-block; margin-top: 16px; color: #e0b063; font-size: 13px; text-decoration: none; }
</style>
</head>
<body>
  <div class="box">
    <h1 id="t">正在完成加密配對…</h1>
    <p id="d">單次配對憑證驗證後將自動失效，並建立加密會話。</p>
    <a id="l" href="/mobile-auth" style="display:none">改用存取密碼登入</a>
  </div>
<script>
(async () => {
  const ticket = (location.hash || "").replace(/^#/, "").trim();
  if (history.replaceState) history.replaceState(null, "", "/mobile-pair");
  if (!ticket) { location.replace("/mobile-auth"); return; }
  try {
    const res = await fetch("/api/mobile/auth/pair", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      location.replace("/");
      return;
    }
    document.getElementById("t").textContent = "配對碼已失效";
    document.getElementById("d").textContent = data.message || "請回電腦重新產生 QR Code，或改用密碼登入。";
    document.getElementById("l").style.display = "inline-block";
  } catch {
    document.getElementById("t").textContent = "無法連線至電腦";
    document.getElementById("d").textContent = "請確認手機與電腦在相同 Wi-Fi，或改用外網 HTTPS 網址。";
    document.getElementById("l").style.display = "inline-block";
  }
})();
</script>
</body>
</html>`;
}

function proxyToLocalNitro(req, res, targetPort) {
  const headers = { ...req.headers };
  headers.host = `127.0.0.1:${targetPort}`;
  headers["sec-fetch-site"] = "same-origin";
  delete headers["x-forwarded-host"];
  const proxyReq = http.request(
    {
      hostname: "127.0.0.1",
      port: targetPort,
      path: req.url,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      const outHeaders = { ...proxyRes.headers };
      outHeaders["x-content-type-options"] = "nosniff";
      outHeaders["x-frame-options"] = "DENY";
      outHeaders["referrer-policy"] = "no-referrer";
      res.writeHead(proxyRes.statusCode || 502, outHeaders);
      proxyRes.pipe(res);
    },
  );
  proxyReq.on("error", () => {
    if (!res.headersSent) {
      sendJson(res, 502, { ok: false, message: "本機 Phoenix 服務暫時沒有回應。" });
    }
  });
  req.pipe(proxyReq);
}

async function handleGatewayRequest(req, res) {
  const store = authStore;
  const local = localServiceState();
  const url = new URL(req.url || "/", `http://${req.headers.host || "127.0.0.1"}`);
  const pathname = url.pathname;
  const method = (req.method || "GET").toUpperCase();
  const secure = isSecureRequest(req);
  const ip = clientIp(req);

  if (method !== "GET" && method !== "HEAD" && !sameOriginOk(req)) {
    sendJson(res, 403, { ok: false, message: "跨站請求已被拒絕。" });
    return;
  }

  // Public auth endpoints (strictly allowlisted)
  if (method === "GET" && pathname === "/mobile-auth") {
    const existing = store.verifyCookieHeader(req.headers.cookie);
    if (existing) {
      res.writeHead(302, { Location: "/" });
      res.end();
      return;
    }
    sendHtml(res, 200, renderAuthPage());
    return;
  }
  if (method === "GET" && pathname === "/mobile-pair") {
    sendHtml(res, 200, renderPairPage());
    return;
  }
  if (method === "POST" && pathname === "/api/mobile/auth/challenge") {
    const result = store.issueChallenge(ip);
    if (!result.ok) {
      const headers = result.retryAfterSec ? { "Retry-After": String(result.retryAfterSec) } : {};
      sendJson(res, result.status || 429, { ok: false, message: result.message }, headers);
      return;
    }
    sendJson(res, 200, result);
    return;
  }
  if (method === "POST" && pathname === "/api/mobile/auth/login") {
    let body;
    try { body = await readJsonBody(req, 16 * 1024); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    const result = store.verifyChallengeLogin(ip, body.challengeId, body.proof, {
      ua: req.headers["user-agent"],
      ip,
      viaTunnel: isViaTunnel(req),
    });
    if (!result.ok) {
      const headers = result.retryAfterSec ? { "Retry-After": String(result.retryAfterSec) } : {};
      sendJson(res, result.status || 401, { ok: false, message: result.message }, headers);
      return;
    }
    sendJson(res, 200, { ok: true }, { "Set-Cookie": store.buildSetCookieHeader(result.cookieValue, secure) });
    return;
  }
  if (method === "POST" && pathname === "/api/mobile/auth/pair") {
    let body;
    try { body = await readJsonBody(req, 16 * 1024); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    const result = store.redeemPairingTicket(ip, body.ticket, {
      ua: req.headers["user-agent"],
      ip,
      viaTunnel: isViaTunnel(req),
    });
    if (!result.ok) {
      const headers = result.retryAfterSec ? { "Retry-After": String(result.retryAfterSec) } : {};
      sendJson(res, result.status || 401, { ok: false, message: result.message }, headers);
      return;
    }
    sendJson(res, 200, { ok: true }, { "Set-Cookie": store.buildSetCookieHeader(result.cookieValue, secure) });
    return;
  }

  // Allow static PWA icons & manifest for the unlock page
  if (method === "GET" && PUBLIC_STATIC.has(pathname) && local?.ok && local.port) {
    proxyToLocalNitro(req, res, local.port);
    return;
  }

  // Enforce encrypted session cookie on EVERY other request
  const session = store.verifyCookieHeader(req.headers.cookie);
  if (!session) {
    const accept = String(req.headers.accept || "");
    if (method === "GET" && accept.includes("text/html")) {
      res.writeHead(302, { Location: "/mobile-auth", "Cache-Control": "no-store" });
      res.end();
      return;
    }
    sendJson(res, 401, { ok: false, authRequired: true, message: "請先完成安全驗證。" });
    return;
  }

  // Authenticated mobile endpoints
  if (method === "POST" && pathname === "/api/mobile/auth/logout") {
    store.revokeSession(session.sid);
    sendJson(res, 200, { ok: true }, { "Set-Cookie": store.buildClearCookieHeader(secure) });
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/bootstrap") {
    const vault = store.getVault();
    const caps = probeFfmpegCapabilities();
    sendJson(res, 200, {
      ok: true,
      mobileGateway: true,
      device: session.device,
      mode: session.mode,
      username: vault.username || "",
      creds: vault.creds || null,
      tagBook: vault.tagBook || null,
      localFolder: vault.localFolder?.path
        ? { available: true, name: vault.localFolder.name || "本地" }
        : { available: false, name: "" },
      transcodeAvailable: Boolean(findFfmpeg()),
      mpvStreamAvailable: Boolean(caps.available && process.platform === "win32"),
      mpvNvenc: Boolean(caps.nvenc),
      updatedAt: vault.updatedAt || 0,
    });
    return;
  }

  if (method === "POST" && pathname === "/api/mobile/mpv/play") {
    let body;
    try { body = await readJsonBody(req, 32 * 1024); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    let target = "";
    if (body.localPath) {
      const root = store.getVault().localFolder?.path || "";
      const full = resolveInsideRoot(root, String(body.localPath));
      if (!full) {
        sendJson(res, 403, { ok: false, message: "本地檔案路徑不在允許範圍內。" });
        return;
      }
      target = full;
    } else if (body.url) {
      const rawUrl = String(body.url);
      if (rawUrl.startsWith("/api/mobile/local/stream")) {
        try {
          const parsedLocal = new URL(rawUrl, "http://127.0.0.1");
          const rel = parsedLocal.searchParams.get("p") || "";
          const root = store.getVault().localFolder?.path || "";
          const full = resolveInsideRoot(root, rel);
          if (!full) {
            sendJson(res, 403, { ok: false, message: "本地檔案路徑不在允許範圍內。" });
            return;
          }
          target = full;
        } catch {
          sendJson(res, 400, { ok: false, message: "本地串流位址無效。" });
          return;
        }
      } else {
        const parsed = safeTarget(rawUrl);
        if (!parsed) {
          sendJson(res, 400, { ok: false, message: "不允許的影片來源網址。" });
          return;
        }
        target = parsed.toString();
      }
    } else {
      sendJson(res, 400, { ok: false, message: "缺少影片位址。" });
      return;
    }
    try {
      const launched = await launchMpvForMobile(currentUserData, {
        url: target,
        title: String(body.title || "影片"),
      });
      sendJson(res, launched.ok ? 200 : 500, launched);
    } catch (error) {
      sendJson(res, 500, { ok: false, message: error instanceof Error ? error.message : "無法啟動電腦 MPV。" });
    }
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/mpv/status") {
    const status = await getMpvRemoteStatus();
    sendJson(res, 200, status);
    return;
  }

  if (method === "POST" && pathname === "/api/mobile/mpv/control") {
    let body;
    try { body = await readJsonBody(req, 16 * 1024); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    const result = await controlMpvRemote(String(body.action || ""), body.value);
    sendJson(res, result.ok ? 200 : 400, result);
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/mpv/hls/index.m3u8") {
    const quality = String(url.searchParams.get("q") || "1080p60");
    const rev = String(url.searchParams.get("r") || "");
    const mode = String(url.searchParams.get("m") || "auto");
    await serveMpvHlsPlaylist(req, res, quality, rev, mode);
    return;
  }

  if (method === "GET" && pathname.startsWith("/api/mobile/mpv/hls/")) {
    const filename = pathname.slice("/api/mobile/mpv/hls/".length);
    serveMpvHlsSegment(req, res, filename);
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/mpv/stream") {
    const quality = String(url.searchParams.get("q") || "1080p60");
    const mode = String(url.searchParams.get("m") || "auto");
    streamMpvCapture(req, res, quality, mode);
    return;
  }

  if (method === "POST" && pathname === "/api/mobile/sync-tags") {
    let body;
    try { body = await readJsonBody(req, MAX_BODY_BYTES); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    if (body && body.tagBook && typeof body.tagBook === "object") {
      store.updateVault({ tagBook: body.tagBook });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/local/list") {
    const root = store.getVault().localFolder?.path || "";
    if (!root || !fs.existsSync(root)) {
      sendJson(res, 404, { ok: false, message: "電腦端尚未設定本地資料夾。" });
      return;
    }
    const relative = url.searchParams.get("relative") || "";
    const limit = Number(url.searchParams.get("limit") || "120");
    const offset = Number(url.searchParams.get("offset") || "0");
    const sort = url.searchParams.get("sort") || "new";
    if (!resolveInsideRoot(root, relative)) {
      sendJson(res, 403, { ok: false, message: "路徑不在允許範圍內。" });
      return;
    }
    try {
      const page = await listDirectory(root, relative, { limit, offset, sort });
      const items = (page.items || []).map((item) => ({
        ...item,
        path: item.path ? toRelativePosix(root, item.path) : "",
      }));
      sendJson(res, 200, { ok: true, items, total: page.total, done: page.done });
    } catch {
      sendJson(res, 500, { ok: false, message: "無法讀取電腦本地資料夾。" });
    }
    return;
  }

  if (method === "POST" && pathname === "/api/mobile/local/mkdir") {
    const root = store.getVault().localFolder?.path || "";
    if (!root || !fs.existsSync(root)) {
      sendJson(res, 404, { ok: false, message: "電腦端尚未設定本地資料夾。" });
      return;
    }
    let body;
    try { body = await readJsonBody(req, 16 * 1024); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    const result = makeDirectory(root, String(body.relative || ""));
    sendJson(res, result.ok ? 200 : 400, result);
    return;
  }

  if (method === "POST" && pathname === "/api/mobile/local/thumbs") {
    const root = store.getVault().localFolder?.path || "";
    if (!root || !fs.existsSync(root)) {
      sendJson(res, 200, { ok: true, items: [] });
      return;
    }
    let body;
    try { body = await readJsonBody(req, 512 * 1024); } catch {
      sendJson(res, 400, { ok: false, message: "格式不正確。" });
      return;
    }
    const requested = Array.isArray(body.files) ? body.files.slice(0, 64) : [];
    const mapped = [];
    const backMap = new Map();
    for (const item of requested) {
      const rel = String(item?.path || "");
      const full = resolveInsideRoot(root, rel);
      if (!full) continue;
      backMap.set(full.toLowerCase(), rel);
      mapped.push({ path: full, size: Number(item.size) || 0, modifiedTime: String(item.modifiedTime || "") });
    }
    if (!mapped.length) {
      sendJson(res, 200, { ok: true, items: [] });
      return;
    }
    const cacheDir = path.join(currentUserData, "thumbs");
    const urlFor = (name) => `/api/mobile/local/thumb?f=${encodeURIComponent(name)}`;
    try {
      const generated = await thumbs(cacheDir, root, mapped, null, urlFor);
      const out = (generated || []).map((row) => ({
        path: backMap.get(String(row.path || "").toLowerCase()) || toRelativePosix(root, row.path),
        thumbnail: row.thumbnail,
      }));
      sendJson(res, 200, { ok: true, items: out });
    } catch {
      sendJson(res, 200, { ok: true, items: [] });
    }
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/local/thumb") {
    const name = String(url.searchParams.get("f") || "");
    if (!/^[a-f0-9]{40}\.jpg$/i.test(name)) {
      res.writeHead(400);
      res.end("bad thumb");
      return;
    }
    const full = path.join(currentUserData, "thumbs", name);
    let stat;
    try { stat = fs.statSync(full); } catch {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    if (!stat.isFile() || stat.size < 32) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    setSecurityHeaders(res);
    res.writeHead(200, {
      "Content-Type": "image/jpeg",
      "Content-Length": String(stat.size),
      "Cache-Control": "private, max-age=31536000, immutable",
    });
    const stream = fs.createReadStream(full);
    stream.pipe(res);
    res.on("close", () => stream.destroy());
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/local/image") {
    const root = store.getVault().localFolder?.path || "";
    const full = resolveInsideRoot(root, url.searchParams.get("p") || "");
    if (!full) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }
    const type = IMAGE_MIME[path.extname(full).toLowerCase()];
    if (!type) {
      res.writeHead(415);
      res.end("unsupported");
      return;
    }
    let stat;
    try { stat = fs.statSync(full); } catch {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    if (!stat.isFile() || stat.size <= 0 || stat.size > 80 * 1024 * 1024) {
      res.writeHead(413);
      res.end("too large");
      return;
    }
    setSecurityHeaders(res);
    res.writeHead(200, {
      "Content-Type": type,
      "Content-Length": String(stat.size),
      "Cache-Control": "private, max-age=86400",
    });
    const stream = fs.createReadStream(full);
    stream.pipe(res);
    res.on("close", () => stream.destroy());
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/local/stream") {
    const root = store.getVault().localFolder?.path || "";
    const full = resolveInsideRoot(root, url.searchParams.get("p") || "");
    if (!full) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }
    const ext = path.extname(full).toLowerCase();
    const type = VIDEO_MIME[ext];
    if (!type) {
      res.writeHead(415);
      res.end("unsupported");
      return;
    }
    if (url.searchParams.get("transcode") === "1") {
      streamFfmpegTranscode(req, res, { input: full }, Number(url.searchParams.get("t") || "0"));
      return;
    }
    streamRangeFile(req, res, full, type);
    return;
  }

  if (method === "GET" && pathname === "/api/mobile/transcode") {
    const target = safeTarget(url.searchParams.get("u") || "");
    if (!target) {
      sendJson(res, 400, { ok: false, message: "不允許的影片來源。" });
      return;
    }
    const headers = "Referer: https://mypikpak.com/\r\nOrigin: https://mypikpak.com\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0\r\n";
    streamFfmpegTranscode(req, res, { input: target.toString(), headers }, Number(url.searchParams.get("t") || "0"));
    return;
  }

  // Proxy everything else to local Nitro
  if (!local?.ok || !local.port) {
    sendJson(res, 503, { ok: false, message: "電腦端本機服務未啟動。" });
    return;
  }
  proxyToLocalNitro(req, res, local.port);
}

function listenGateway() {
  if (gatewayServer && gatewayPort) return Promise.resolve({ ok: true, port: gatewayPort });
  return new Promise((resolve) => {
    let port = BASE_PORT;
    const tryNext = () => {
      if (port >= BASE_PORT + 15) {
        resolve({ ok: false, message: "手機存取連接埠（47891–47905）都被占用。" });
        return;
      }
      const next = http.createServer((req, res) => {
        void handleGatewayRequest(req, res);
      });
      next.once("error", () => {
        port += 1;
        tryNext();
      });
      next.listen(port, "0.0.0.0", () => {
        gatewayServer = next;
        gatewayPort = port;
        resolve({ ok: true, port });
      });
    };
    tryNext();
  });
}

function closeGateway() {
  const srv = gatewayServer;
  gatewayServer = null;
  gatewayPort = 0;
  if (srv) {
    try { srv.close(); } catch { /* ignore */ }
  }
}

function ensureStore(userData) {
  currentUserData = userData;
  if (!authStore) authStore = createMobileAuthStore(userData);
  return authStore;
}

async function initMobileGateway(userData) {
  const store = ensureStore(userData);
  const cfg = store.getConfigSummary();
  void checkWindowsFirewall();
  if (!cfg.enabled) return getMobileStatus(userData);
  const started = await listenGateway();
  if (started.ok && cfg.publicTunnel) {
    tunnelError = "";
    tunnelWarning = "";
    void openMobileTunnel(userData, started.port).then((res) => {
      if (!res?.ok) tunnelError = res?.message || "公開通道建立失敗。";
      else if (res?.warning) tunnelWarning = res.warning;
    });
  }
  return getMobileStatus(userData);
}

async function setMobileAccess(userData, patch = {}) {
  const store = ensureStore(userData);
  let cfg;
  try {
    cfg = store.setConfig(patch);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "設定失敗。" };
  }
  if (!cfg.enabled) {
    stopMobileTunnel();
    closeGateway();
    tunnelError = "";
    tunnelWarning = "";
    return { ok: true, status: getMobileStatus(userData) };
  }
  const started = await listenGateway();
  if (!started.ok) {
    return { ok: false, message: started.message || "無法啟動手機存取服務。" };
  }
  await checkWindowsFirewall();
  if (cfg.publicTunnel) {
    tunnelError = "";
    tunnelWarning = "";
    const tun = await openMobileTunnel(userData, started.port);
    if (!tun?.ok) tunnelError = tun?.message || "公開通道建立失敗。";
    else if (tun?.warning) tunnelWarning = tun.warning;
  } else {
    stopMobileTunnel();
    tunnelError = "";
    tunnelWarning = "";
  }
  return { ok: true, status: getMobileStatus(userData) };
}

async function allowMobileFirewall(userData) {
  const res = await allowWindowsFirewall();
  return { ...res, status: getMobileStatus(userData) };
}

async function reconnectMobileTunnel(userData) {
  const store = ensureStore(userData);
  const cfg = store.getConfigSummary();
  if (!cfg.enabled || !gatewayPort) {
    return { ok: false, message: "請先開啟手機存取。", status: getMobileStatus(userData) };
  }
  tunnelError = "";
  tunnelWarning = "";
  const tun = await openMobileTunnel(userData, gatewayPort, true);
  if (!tun?.ok) tunnelError = tun?.message || "外網通道建立失敗。";
  else if (tun?.warning) tunnelWarning = tun.warning;
  return { ok: Boolean(tun?.ok), message: tunnelError || "", status: getMobileStatus(userData) };
}

function getMobileStatus(userData) {
  const store = ensureStore(userData);
  const cfg = store.getConfigSummary();
  const vault = store.getVaultSummary();
  const tunnel = mobileTunnelState();
  const running = Boolean(gatewayServer && gatewayPort);
  if (firewallAllowed === null) void checkWindowsFirewall();
  return {
    ok: true,
    enabled: cfg.enabled,
    running,
    port: gatewayPort,
    publicTunnel: cfg.publicTunnel,
    lanUrls: running ? getLanUrls(gatewayPort) : [],
    publicUrl: tunnel.url || "",
    tunnelProvider: tunnel.provider || "",
    tunnelBusy: tunnel.busy,
    tunnelVerified: tunnel.verified,
    tunnelError,
    tunnelWarning,
    firewallAllowed: firewallAllowed === true,
    dpapi: cfg.dpapi,
    passcode: cfg.passcodeDisplay,
    passcodeUpdatedAt: cfg.passcodeUpdatedAt,
    sessions: store.listSessions(),
    vault,
    transcodeAvailable: Boolean(findFfmpeg()),
  };
}

function issueMobilePairTicket(userData) {
  const store = ensureStore(userData);
  const issued = store.issuePairingTicket();
  return { ok: true, ...issued };
}

function revokeMobileSessions(userData, body = {}) {
  const store = ensureStore(userData);
  if (body.all) {
    store.revokeAllSessions();
  } else if (body.sid) {
    store.revokeSession(body.sid);
  }
  return { ok: true, status: getMobileStatus(userData) };
}

function syncMobileVault(userData, patch = {}) {
  const store = ensureStore(userData);
  const summary = store.updateVault(patch);
  return { ok: true, vault: summary };
}

function stopMobileGateway() {
  stopMpvCapture();
  stopMobileTunnel();
  closeGateway();
}

module.exports = {
  initMobileGateway,
  setMobileAccess,
  getMobileStatus,
  issueMobilePairTicket,
  revokeMobileSessions,
  syncMobileVault,
  allowMobileFirewall,
  reconnectMobileTunnel,
  stopMobileGateway,
  resolveInsideRoot,
};
