const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const tls = require("node:tls");

const SAMPLE_RATE = 16000;
const FRAME_MS = 100;
const FRAME_BYTES = Math.round(SAMPLE_RATE * 2 * (FRAME_MS / 1000));
const LEAD_MS = 10000;
const IDLE_RESUME_MS = 25000;
const PAUSE_DROP_MS = 4000;
const SEEK_DEBOUNCE_MS = 400;
const OVERLAY_ID = 81;
const SUBSRELAY_HOSTS = ["https://api-drive.mypikpak.com", "https://api-drive.mypikpak.net"];
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const PIKPAK_HOSTS = [
  "mypikpak.com",
  "mypikpak.net",
  "mypikpak.me",
  "pikpak.me",
  "pikpakdrive.com",
  "pikpak.cloud",
  "xbase.cloud",
];

let active = null;

function isPikpakHost(host) {
  const clean = String(host || "").trim().toLowerCase();
  if (!clean) return false;
  return PIKPAK_HOSTS.some((domain) => clean === domain || clean.endsWith(`.${domain}`));
}

function normalizeNodeUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    return "";
  }
  if (url.username || url.password) return "";
  const scheme = url.protocol.replace(":", "");
  if (scheme !== "ws" && scheme !== "wss" && scheme !== "http" && scheme !== "https") return "";
  let host = url.hostname.toLowerCase();
  if (host.includes("subsrelay")) {
    if (host.endsWith(".pikpakdrive.com")) host = `${host.slice(0, -".pikpakdrive.com".length)}.mypikpak.com`;
    else if (host.endsWith(".pikpak.me")) host = `${host.slice(0, -".pikpak.me".length)}.mypikpak.com`;
  }
  if (!isPikpakHost(host)) return "";
  const port = url.port ? `:${url.port}` : "";
  const pathname = url.pathname && url.pathname !== "/" ? url.pathname : "";
  return `wss://${host}${port}${pathname}${url.search}`;
}

function resolveTargetLanguage(requested, supported) {
  const clean = String(requested || "").trim();
  if (!clean) return "";
  if (!Array.isArray(supported) || !supported.length) return clean;
  const list = supported
    .map((item) => (typeof item === "string" ? item : item?.code))
    .map((item) => String(item || "").trim())
    .filter(Boolean);
  if (!list.length) return clean;
  const findExact = (candidate) => {
    const low = candidate.toLowerCase();
    return list.find((code) => code.toLowerCase() === low) || "";
  };
  const exact = findExact(clean);
  if (exact) return exact;
  const low = clean.toLowerCase();
  if (low === "zh-tw" || low === "zh-hk" || low === "zh-hant") {
    for (const alias of ["zh-TW", "zh-Hant", "zh-HK", "zh", "zh-CN", "zh-Hans"]) {
      const hit = findExact(alias);
      if (hit) return hit;
    }
  } else if (low === "zh-cn" || low === "zh-hans" || low === "zh") {
    for (const alias of ["zh", "zh-CN", "zh-Hans"]) {
      const hit = findExact(alias);
      if (hit) return hit;
    }
  }
  const base = low.split("-")[0] || "";
  if (base) {
    const exactBase = findExact(base);
    if (exactBase) return exactBase;
    const prefixHit = list.find((code) => code.toLowerCase().split("-")[0] === base);
    if (prefixHit) return prefixHit;
  }
  return clean;
}

function humanizeError(err, inSession = false) {
  const code = String(err?.code || "").trim();
  const low = code.toLowerCase();
  const desc = String(err?.description || "").trim();
  const status = Number(err?.status) || 0;
  if (low === "vip_required") return "AI 字幕需要 PikPak 會員";
  if (low === "quota_exceeded") {
    return inSession ? "AI 字幕額度已用完" : "AI 字幕正在別處使用（同一帳號僅限一處）";
  }
  if (low === "unauthenticated" || low === "unauthorized" || status === 401) {
    return "登入已過期，請重新登入 PikPak";
  }
  if (low === "invalid_request") return "這部影片不支援 AI 字幕";
  if (low === "bad_start") {
    return desc ? `拒絕啟動（${desc.slice(0, 80)}）` : "PikPak 拒絕啟動這部影片或語言";
  }
  if (low === "soniox_unavailable") return "PikPak 語音辨識忙碌，重試中";
  if (status) {
    const detail = [code, desc].filter(Boolean).join("：").slice(0, 80);
    return detail ? `連線被拒（HTTP ${status} · ${detail}）` : `連線被拒（HTTP ${status}）`;
  }
  const msg = String(err?.message || "").trim();
  if (msg === "連線逾時" || /timeout|ETIMEDOUT/i.test(msg)) return "連線逾時，請檢查網路或代理";
  if (/ENOTFOUND|EAI_AGAIN/i.test(msg)) return "找不到 PikPak 節點（DNS 失敗）";
  if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH/i.test(msg)) return "連不到 PikPak，請檢查網路或代理";
  if (desc) return desc.slice(0, 120);
  if (msg) return msg.slice(0, 120);
  return "沒有連上 PikPak";
}

function makeRelayError(message, extra) {
  const err = new Error(message);
  if (extra?.status) err.status = extra.status;
  if (extra?.code) err.code = extra.code;
  if (extra?.description) err.description = extra.description;
  return err;
}

function findFfmpeg() {
  const envBin = String(process.env.PIANXIA_FFMPEG || process.env.FFMPEG_PATH || "").trim();
  if (envBin && fs.existsSync(envBin)) return envBin;
  const file = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const roots = process.platform === "win32"
    ? [
        path.join(__dirname, "ffmpeg", file),
        path.join(__dirname, "mpv", file),
        path.join(__dirname, file),
        path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", file),
        path.join(process.env.USERPROFILE || "", "scoop", "shims", file),
        path.join(process.env.ProgramData || "C:\\ProgramData", "chocolatey", "bin", file),
        path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", file),
        path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "ffmpeg", "bin", file),
        path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "SVP 4", "mpv64", file),
        path.join(process.env.ProgramFiles || "C:\\Program Files", "SVP 4", "mpv64", file),
      ]
    : [
        path.join(__dirname, "ffmpeg", file),
        "/opt/homebrew/bin/ffmpeg",
        "/usr/local/bin/ffmpeg",
        "/usr/bin/ffmpeg",
      ];
  const hit = roots.find((item) => item && fs.existsSync(item));
  if (hit) return hit;
  const pathDirs = String(process.env.PATH || "").split(path.delimiter);
  for (const dir of pathDirs) {
    if (!dir) continue;
    const full = path.join(dir, file);
    if (fs.existsSync(full)) return full;
  }
  return file;
}

function envProxyFor(targetUrl) {
  let url;
  try {
    url = new URL(targetUrl);
  } catch {
    return "";
  }
  const host = url.hostname.toLowerCase();
  if (host === "127.0.0.1" || host === "localhost" || host === "::1") return "";
  const noProxy = String(process.env.NO_PROXY || process.env.no_proxy || "").trim();
  if (noProxy) {
    for (const rawEntry of noProxy.split(",")) {
      const entry = rawEntry.trim().toLowerCase();
      if (!entry) continue;
      if (entry === "*") return "";
      const bare = entry.replace(/^\./, "");
      if (host === bare || host.endsWith(`.${bare}`)) return "";
    }
  }
  const secure = url.protocol === "wss:" || url.protocol === "https:";
  return String(
    (secure ? process.env.HTTPS_PROXY || process.env.https_proxy : "") ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      process.env.ALL_PROXY ||
      process.env.all_proxy ||
      "",
  ).trim();
}

async function resolveProxyFor(targetUrl) {
  const fromEnv = envProxyFor(targetUrl);
  if (fromEnv) return fromEnv;
  try {
    const electron = require("electron");
    const sess = electron?.session?.defaultSession;
    if (!sess?.resolveProxy) return "";
    const probe = String(targetUrl).replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
    const pac = await sess.resolveProxy(probe);
    for (const part of String(pac || "").split(";")) {
      const trimmed = part.trim();
      const match = /^(?:PROXY|HTTPS)\s+([^\s;]+)/i.exec(trimmed);
      if (match) {
        const scheme = /^HTTPS/i.test(trimmed) ? "https" : "http";
        return `${scheme}://${match[1]}`;
      }
    }
  } catch {
    /* not inside Electron or proxy unavailable */
  }
  return "";
}

function connectViaProxy(proxyRaw, targetHost, targetPort, secure, timeoutMs) {
  return new Promise((resolve, reject) => {
    let proxyUrl;
    try {
      proxyUrl = new URL(proxyRaw.includes("://") ? proxyRaw : `http://${proxyRaw}`);
    } catch {
      reject(makeRelayError("代理伺服器位址不正確"));
      return;
    }
    if (proxyUrl.protocol !== "http:" && proxyUrl.protocol !== "https:") {
      reject(makeRelayError(`不支援的代理協議（${proxyUrl.protocol}）`));
      return;
    }
    const headers = { Host: `${targetHost}:${targetPort}` };
    if (proxyUrl.username || proxyUrl.password) {
      const auth = Buffer.from(
        `${decodeURIComponent(proxyUrl.username)}:${decodeURIComponent(proxyUrl.password)}`,
      ).toString("base64");
      headers["Proxy-Authorization"] = `Basic ${auth}`;
    }
    const lib = proxyUrl.protocol === "https:" ? https : http;
    const req = lib.request({
      hostname: proxyUrl.hostname,
      port: Number(proxyUrl.port) || (proxyUrl.protocol === "https:" ? 443 : 80),
      method: "CONNECT",
      path: `${targetHost}:${targetPort}`,
      headers,
      timeout: timeoutMs,
    });
    let settled = false;
    const done = (err, sock) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve(sock);
    };
    req.once("connect", (res, sock) => {
      if (res.statusCode !== 200) {
        sock.destroy();
        done(makeRelayError(`代理拒絕連線（HTTP ${res.statusCode || 0}）`, { status: res.statusCode || 0 }));
        return;
      }
      if (!secure) {
        done(null, sock);
        return;
      }
      const tlsSock = tls.connect({
        socket: sock,
        servername: targetHost,
        ALPNProtocols: ["http/1.1"],
      });
      tlsSock.once("secureConnect", () => done(null, tlsSock));
      tlsSock.once("error", (err) => {
        sock.destroy();
        done(err);
      });
    });
    req.once("error", (err) => done(err));
    req.once("timeout", () => {
      req.destroy();
      done(makeRelayError("連線逾時"));
    });
    req.end();
  });
}

function parseHttpError(status, text) {
  let code = "";
  let description = "";
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object") {
      if (typeof parsed.error === "string") code = parsed.error;
      if (typeof parsed.error_description === "string") description = parsed.error_description;
      else if (typeof parsed.message === "string") description = parsed.message;
    }
  } catch {
    description = String(text || "").trim().slice(0, 120);
  }
  return makeRelayError(`HTTP ${status}`, { status, code, description });
}

async function httpGetJson(rawUrl, accessToken, options = {}) {
  const url = new URL(rawUrl);
  const secure = url.protocol === "https:";
  const port = Number(url.port) || (secure ? 443 : 80);
  const timeoutMs = options.timeoutMs ?? 15000;
  const proxyRaw = options.proxyUrl !== undefined ? options.proxyUrl : await resolveProxyFor(rawUrl);
  const tunnel = proxyRaw ? await connectViaProxy(proxyRaw, url.hostname, port, secure, timeoutMs) : null;
  return new Promise((resolve, reject) => {
    const lib = secure ? https : http;
    const reqOpts = {
      protocol: url.protocol,
      hostname: url.hostname,
      port,
      path: `${url.pathname || "/"}${url.search}`,
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      timeout: timeoutMs,
    };
    if (tunnel) {
      reqOpts.createConnection = () => tunnel;
      reqOpts.agent = false;
    }
    const req = lib.request(reqOpts, (res) => {
      const chunks = [];
      let total = 0;
      res.on("data", (chunk) => {
        if (total < 1_048_576) {
          chunks.push(chunk);
          total += chunk.length;
        }
      });
      res.once("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        resolve({ status: res.statusCode || 0, text, json });
      });
      res.once("error", reject);
    });
    req.once("error", reject);
    req.once("timeout", () => {
      req.destroy();
      reject(makeRelayError("連線逾時"));
    });
    req.end();
  });
}

async function fetchNode(gcid, accessToken, options = {}) {
  const hosts = options.hosts || SUBSRELAY_HOSTS;
  let lastError = null;
  let resp = null;
  for (const host of hosts) {
    try {
      resp = await httpGetJson(`${host.replace(/\/$/, "")}/subsrelay/v1/node?gcid=${encodeURIComponent(gcid)}`, accessToken, options);
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!resp) throw lastError || makeRelayError("連不到 PikPak AI 字幕服務");
  if (resp.status !== 200 || !resp.json || resp.json.error) {
    throw parseHttpError(resp.status, resp.text);
  }
  const row = resp.json;
  const data = row.data && typeof row.data === "object" && (row.data.url || row.data.supported_languages || row.data.quota)
    ? row.data
    : row;
  if (data.quota?.exceeded === true) {
    const when = typeof data.quota.next_reset_time === "string" ? data.quota.next_reset_time : "";
    throw makeRelayError(when ? `AI 字幕額度已用完（${when} 恢復）` : "AI 字幕額度已用完", { code: "quota_exceeded" });
  }
  const rawUrl = typeof data.url === "string" ? data.url : "";
  const nodeUrl = options.allowAnyHost ? rawUrl : normalizeNodeUrl(rawUrl);
  if (!rawUrl || !nodeUrl) {
    throw makeRelayError(rawUrl ? `AI 字幕節點不正確（${rawUrl.slice(0, 60)}）` : "PikPak 沒有給 AI 字幕節點");
  }
  const supportedLanguages = Array.isArray(data.supported_languages)
    ? data.supported_languages
        .map((item) => {
          const code = typeof item === "string" ? item : item?.code;
          const name = typeof item === "object" && item ? item.name : "";
          return code ? { code: String(code).slice(0, 32), name: String(name || "").slice(0, 80) } : null;
        })
        .filter(Boolean)
    : [];
  return {
    nodeUrl,
    sourceLanguage: typeof data.source_language === "string" ? data.source_language : "",
    supportedLanguages,
  };
}

function frame(opcode, payload) {
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  const head = len < 126 ? Buffer.alloc(2) : len < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  head[0] = 0x80 | opcode;
  if (len < 126) head[1] = 0x80 | len;
  else if (len < 65536) {
    head[1] = 0x80 | 126;
    head.writeUInt16BE(len, 2);
  } else {
    head[1] = 0x80 | 127;
    head.writeBigUInt64BE(BigInt(len), 2);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i += 1) masked[i] = payload[i] ^ mask[i % 4];
  return Buffer.concat([head, mask, masked]);
}

function openSocket(nodeUrl, accessToken, handlers = {}, options = {}) {
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxRedirects = options.maxRedirects ?? 5;
  let socket = null;
  let opened = false;
  let failed = false;
  let closedDone = false;
  let buffer = Buffer.alloc(0);
  let fragOpcode = 0;
  let fragChunks = [];
  let fragBytes = 0;
  const pending = [];
  const listeners = new Set();
  if (typeof handlers.onText === "function") listeners.add(handlers.onText);

  let resolveReady = () => {};
  let rejectReady = () => {};
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  let resolveClosed = () => {};
  const closed = new Promise((resolve) => {
    resolveClosed = resolve;
  });

  const markClosed = () => {
    if (closedDone) return;
    closedDone = true;
    resolveClosed();
    try { handlers.onClose?.(); } catch { /* ignore */ }
  };

  const fail = (error) => {
    if (failed) return;
    failed = true;
    try { handlers.onError?.(error); } catch { /* ignore */ }
    if (!opened) rejectReady(error);
    try { socket?.destroy(); } catch { /* already gone */ }
    markClosed();
  };

  const write = (chunk) => {
    if (failed || closedDone) return;
    if (!opened) {
      pending.push(chunk);
      return;
    }
    if (!socket || socket.destroyed) return;
    socket.write(chunk);
  };

  const deliverFrame = (opcode, payload) => {
    if (opcode === 0x1) {
      const text = payload.toString("utf8");
      for (const listener of listeners) listener(text);
    }
  };

  const pump = () => {
    while (buffer.length >= 2) {
      const fin = (buffer[0] & 0x80) !== 0;
      const opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      let length = buffer[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (buffer.length < 10) return;
        const big = buffer.readBigUInt64BE(2);
        if (big > BigInt(8_000_000)) {
          fail(makeRelayError("AI 字幕封包太大"));
          return;
        }
        length = Number(big);
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buffer.length < offset + maskLen + length) return;
      let payload = buffer.subarray(offset + maskLen, offset + maskLen + length);
      if (masked) {
        const mask = buffer.subarray(offset, offset + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i % 4];
      }
      buffer = buffer.subarray(offset + maskLen + length);

      if (opcode === 0x8) {
        markClosed();
        try { socket?.end(); } catch { /* already gone */ }
        return;
      }
      if (opcode === 0x9) {
        write(frame(0xa, Buffer.from(payload)));
        continue;
      }
      if (opcode === 0xa) continue;

      if (opcode === 0x0) {
        if (!fragOpcode) continue;
        fragBytes += payload.length;
        if (fragBytes > 8_000_000) {
          fail(makeRelayError("AI 字幕封包太大"));
          return;
        }
        fragChunks.push(Buffer.from(payload));
        if (fin) {
          const full = Buffer.concat(fragChunks);
          const op = fragOpcode;
          fragOpcode = 0;
          fragChunks = [];
          fragBytes = 0;
          deliverFrame(op, full);
        }
        continue;
      }

      if (!fin) {
        fragOpcode = opcode;
        fragChunks = [Buffer.from(payload)];
        fragBytes = payload.length;
        continue;
      }

      fragOpcode = 0;
      fragChunks = [];
      fragBytes = 0;
      deliverFrame(opcode, payload);
    }
  };

  const dial = async (rawUrl, redirectsLeft) => {
    if (failed || closedDone) return;
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      fail(makeRelayError("AI 字幕節點位址不正確"));
      return;
    }
    const secure = url.protocol !== "http:" && url.protocol !== "ws:";
    const port = Number(url.port) || (secure ? 443 : 80);
    const key = crypto.randomBytes(16).toString("base64");
    const proxyRaw = options.proxyUrl !== undefined ? options.proxyUrl : await resolveProxyFor(rawUrl);
    if (failed || closedDone) return;

    let tunnel = null;
    if (proxyRaw) {
      try {
        tunnel = await connectViaProxy(proxyRaw, url.hostname, port, secure, timeoutMs);
      } catch (error) {
        fail(error instanceof Error ? error : makeRelayError("代理連線失敗"));
        return;
      }
      if (failed || closedDone) {
        tunnel.destroy();
        return;
      }
    }

    const lib = secure ? https : http;
    const reqOptions = {
      protocol: secure ? "https:" : "http:",
      hostname: url.hostname,
      port,
      path: `${url.pathname || "/"}${url.search}`,
      method: "GET",
      headers: {
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": key,
        Authorization: `Bearer ${accessToken}`,
      },
      timeout: timeoutMs,
    };
    if (tunnel) {
      reqOptions.createConnection = () => tunnel;
      reqOptions.agent = false;
    }
    const req = lib.request(reqOptions);
    req.once("upgrade", (response, upgraded, head) => {
      const accept = String(response.headers["sec-websocket-accept"] || "");
      const expected = crypto.createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
      if (accept !== expected) {
        upgraded.destroy();
        fail(makeRelayError("AI 字幕握手失敗"));
        return;
      }
      socket = upgraded;
      opened = true;
      if (head?.length) buffer = Buffer.from(head);
      for (const chunk of pending.splice(0)) socket.write(chunk);
      resolveReady();
      socket.on("data", (chunk) => {
        buffer = buffer.length ? Buffer.concat([buffer, chunk]) : Buffer.from(chunk);
        pump();
      });
      socket.once("close", () => markClosed());
      socket.once("error", (error) => fail(error));
      pump();
    });
    req.once("response", (response) => {
      const status = response.statusCode || 0;
      const location = String(response.headers.location || "").trim();
      if ((status === 301 || status === 302 || status === 303 || status === 307 || status === 308) && location && redirectsLeft > 0) {
        response.resume();
        let nextUrl;
        try {
          nextUrl = new URL(location, url);
        } catch {
          fail(makeRelayError(`重導向位址無效（HTTP ${status}）`, { status }));
          return;
        }
        if (secure && nextUrl.protocol !== "https:" && nextUrl.protocol !== "wss:") {
          fail(makeRelayError("拒絕不安全的重導向", { status }));
          return;
        }
        void dial(nextUrl.toString(), redirectsLeft - 1);
        return;
      }
      const chunks = [];
      let total = 0;
      response.on("data", (chunk) => {
        if (total < 16384) {
          chunks.push(chunk);
          total += chunk.length;
        }
      });
      response.once("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        fail(parseHttpError(status, text));
      });
      response.once("error", () => fail(parseHttpError(status, "")));
    });
    req.once("error", (error) => fail(error));
    req.once("timeout", () => {
      req.destroy();
      fail(makeRelayError("連線逾時"));
    });
    req.end();
  };

  void dial(nodeUrl, maxRedirects);

  return {
    ready,
    closed,
    onText(listener) { listeners.add(listener); },
    sendText(text) { write(frame(0x1, Buffer.from(text))); },
    sendBinary(data) { write(frame(0x2, Buffer.from(data))); },
    close() {
      if (closedDone) return;
      try {
        if (opened && socket && !socket.destroyed) socket.write(frame(0x8, Buffer.alloc(0)));
      } catch { /* already gone */ }
      setTimeout(() => {
        try { socket?.destroy(); } catch { /* already gone */ }
        markClosed();
      }, 250);
    },
  };
}

function parseCue(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { return null; }
  if (!obj || obj.type !== "tokens" || !Array.isArray(obj.tokens)) {
    if (obj?.type === "stop") return { stop: obj.reason || "" };
    if (obj?.type === "error") {
      return {
        error: humanizeError({ code: obj.error, description: obj.error_description }, true),
        code: obj.error || "",
        recoverable: obj.error === "soniox_unavailable" || obj.error === "bad_audio_frame" || obj.error === "bad_message",
      };
    }
    return null;
  }
  let line = "";
  let start = Infinity;
  let end = 0;
  for (const token of obj.tokens) {
    line += token?.text || "";
    if (token?.start_ms != null && token.start_ms !== "") {
      const s = Number(token.start_ms);
      if (Number.isFinite(s) && s >= 0 && s < start) start = s;
    }
    if (token?.end_ms != null && token.end_ms !== "") {
      const e = Number(token.end_ms);
      if (Number.isFinite(e) && e > end) end = e;
    }
  }
  line = line.trim();
  if (!line) return null;
  if (!Number.isFinite(start)) start = 0;
  return { start: Math.round(start), end: Math.max(Math.round(end), Math.round(start) + 400), text: line };
}

function addCue(cues, rawNext) {
  const text = String(rawNext?.text || "").trim();
  if (!text) return;
  const start = Math.max(0, Math.round(rawNext.start || 0));
  const end = Math.max(Math.round(rawNext.end || 0), start + 400);
  const next = { start, end, text };

  let index = 0;
  while (index < cues.length && cues[index].start < next.start) index += 1;

  for (let i = Math.max(0, index - 1); i <= Math.min(cues.length - 1, index); i += 1) {
    const existing = cues[i];
    if (!existing) continue;
    if (Math.abs(existing.start - next.start) <= 80) {
      if (existing.text === next.text) {
        existing.end = Math.max(existing.end, next.end);
        return;
      }
      if (next.text.startsWith(existing.text) || existing.text.startsWith(next.text)) {
        existing.text = next.text.length >= existing.text.length ? next.text : existing.text;
        existing.end = Math.max(existing.end, next.end);
        return;
      }
    }
  }

  if (index > 0 && cues[index - 1].end > next.start) {
    cues[index - 1].end = next.start;
  }
  if (index < cues.length && next.end > cues[index].start) {
    next.end = cues[index].start;
  }
  cues.splice(index, 0, next);
}

function cutCues(cues, positionMs) {
  const cutoff = Math.max(0, Math.round(positionMs) - 500);
  for (let i = cues.length - 1; i >= 0; i -= 1) {
    if (cues[i].start >= cutoff) cues.splice(i, 1);
  }
}

function feedDecision(playbackMs, originMs, sentMs) {
  const cursor = originMs + sentMs;
  const ahead = cursor - playbackMs;
  if (sentMs > 400 && (playbackMs + 2000 < originMs || playbackMs > cursor + 2000)) return "seek";
  if (ahead >= LEAD_MS) return "hold";
  return "run";
}

function audioFrame(positionMs, pcm) {
  const header = Buffer.from(`{"position_ms":${Math.max(0, Math.round(positionMs))}}`);
  const out = Buffer.alloc(2 + header.length + pcm.length);
  out.writeUInt16BE(header.length, 0);
  header.copy(out, 2);
  pcm.copy(out, 2 + header.length);
  return out;
}

function lineAt(cues, now) {
  if (!cues.length) return "";
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= now + 150) lo = mid + 1;
    else hi = mid;
  }
  const hit = lo > 0 ? cues[lo - 1] : null;
  if (!hit) return "";
  const next = lo < cues.length ? cues[lo] : null;
  const maxEnd = next ? Math.min(hit.end + 400, next.start) : hit.end + 700;
  return now >= hit.start - 150 && now <= maxEnd ? hit.text : "";
}

const TEMP_DIR = process.env.TEMP || process.env.TMP || os.tmpdir() || ".";
const WANT_FILE = path.join(TEMP_DIR, "phoenix-ai-want.txt");
const STATUS_FILE = path.join(TEMP_DIR, "phoenix-ai-status.txt");
const CAPTION_FILE = path.join(TEMP_DIR, "phoenix-ai-caption.txt");
const STATE_FILE = path.join(TEMP_DIR, "phoenix-ai-state.txt");
const CUES_FILE = path.join(TEMP_DIR, "phoenix-ai-cues.tsv");
let cueFileGen = 0;

function writeCaptionFile(text) {
  try { fs.writeFileSync(CAPTION_FILE, String(text || ""), "utf8"); } catch { /* script-message still runs */ }
}

function formatCuesFile(cues, gen) {
  if (!Array.isArray(cues) || !cues.length) return "";
  const lines = [`#cues:${gen}`];
  for (const cue of cues) {
    const text = String(cue?.text || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, 220);
    if (!text) continue;
    const start = Math.max(0, Math.round(Number(cue.start) || 0));
    const end = Math.max(start + 400, Math.round(Number(cue.end) || 0));
    lines.push(`${start}\t${end}\t${text}`);
  }
  if (lines.length <= 1) return "";
  lines.push("#end");
  return `${lines.join("\n")}\n`;
}

function writeCuesFile(cues) {
  cueFileGen += 1;
  const body = formatCuesFile(cues, cueFileGen);
  const tmp = `${CUES_FILE}.tmp`;
  try {
    fs.writeFileSync(tmp, body, "utf8");
    fs.renameSync(tmp, CUES_FILE);
  } catch {
    try { fs.writeFileSync(CUES_FILE, body, "utf8"); } catch { /* best effort */ }
  }
}

function parseStateFile(raw) {
  const match = /^(\d+)\t([01])\t([01])\t(\d+)$/.exec(String(raw || "").trim());
  if (!match) return null;
  return {
    seq: Number(match[1]) || 0,
    idle: match[2] === "1",
    paused: match[3] === "1",
    positionMs: Number(match[4]) || 0,
  };
}

function readStateFile(minMtimeMs) {
  try {
    const stat = fs.statSync(STATE_FILE);
    const now = Date.now();
    if (now - stat.mtimeMs > 3000) return null;
    if (minMtimeMs && stat.mtimeMs < minMtimeMs) return null;
    return parseStateFile(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return null;
  }
}

async function readPlayerState(ipc, run) {
  const fromFile = readStateFile(run.startedAt - 1500);
  if (fromFile) return fromFile;
  if (!ipc) return null;
  try {
    const idleFlag = await ipc(["get_property", "idle-active"], 800);
    const idle = idleFlag === true || idleFlag === "yes";
    if (idle) return { seq: 0, idle: true, paused: true, positionMs: 0 };
    const position = Number(await ipc(["get_property", "time-pos"], 800)) || 0;
    const flag = await ipc(["get_property", "pause"], 800);
    return {
      seq: 0,
      idle: false,
      paused: flag === true || flag === "yes",
      positionMs: Math.max(0, Math.round(position * 1000)),
    };
  } catch {
    return null;
  }
}

async function paint(ipc, text) {
  const clean = String(text || "").trim().slice(0, 220);
  writeCaptionFile(clean);
  if (!ipc) return;
  try {
    await ipc(["script-message", "phoenix-ai-caption", clean], 800);
  } catch {
    if (clean) {
      try { await ipc(["show-text", clean, "2500"], 800); } catch { /* osd optional */ }
    }
  }
}

async function showText(ipc, text) {
  if (!ipc) return;
  try { await ipc(["show-text", String(text).slice(0, 180), "3500"]); } catch { /* osd optional */ }
}

function readWant() {
  try { return fs.readFileSync(WANT_FILE, "utf8").trim(); } catch { return ""; }
}

function writeWant(value) {
  try { fs.writeFileSync(WANT_FILE, value); } catch { /* the player can still write it */ }
}

async function publish(ipc, status, mode) {
  const line = `${mode || "off"}\t${String(status || "").replace(/[\r\n\t]/g, " ")}`;
  try { fs.writeFileSync(STATUS_FILE, line); } catch { /* panel will keep the last line */ }
  if (!ipc) return;
  try { await ipc(["script-message", "phoenix-ai-status", String(status || ""), mode || ""], 800); } catch { /* file is the one the panel reads */ }
}

async function closeLink(run, waitCloseMs = 0) {
  if (run.seekTimer) {
    clearTimeout(run.seekTimer);
    run.seekTimer = null;
  }
  run.seekTargetMs = null;
  if (run.pumpTimer) {
    clearInterval(run.pumpTimer);
    run.pumpTimer = 0;
  }
  try { run.ffmpeg?.kill("SIGKILL"); } catch { /* already gone */ }
  run.ffmpeg = null;
  const socket = run.socket;
  run.socket = null;
  if (socket) {
    try {
      socket.sendText(JSON.stringify({ type: "stop" }));
      socket.close();
    } catch { /* already gone */ }
    if (waitCloseMs > 0) {
      await Promise.race([
        socket.closed,
        new Promise((resolve) => setTimeout(resolve, waitCloseMs)),
      ]);
    }
  }
  run.cues = [];
  run.shown = "";
  run.sentMs = 0;
  run.holding = false;
  run.leftover = Buffer.alloc(0);
  run.ended = false;
  writeCuesFile([]);
  void paint(run.ipc, "");
}

function stopAiSubs() {
  const run = active;
  active = null;
  if (!run) {
    writeCuesFile([]);
    writeCaptionFile("");
    return;
  }
  run.dead = true;
  if (run.timer) clearInterval(run.timer);
  void closeLink(run, 0);
}

async function openLink(run, ai, ipc) {
  await closeLink(run, 1200);
  if (run.dead || active !== run) return;
  if (ai.mode !== "detect" && ai.mode !== "translate") {
    run.status = "已關閉";
    await publish(ipc, run.status, "off");
    return;
  }
  run.status = ai.mode === "translate" ? "正在連上 PikPak，準備翻譯" : "正在連上 PikPak，準備聽寫";
  await publish(ipc, run.status, ai.mode);

  // Resolve /subsrelay/v1/node on demand if not pre-fetched (e.g. started in "off" mode or retrying).
  let nodeUrl = ai.nodeUrl ? normalizeNodeUrl(ai.nodeUrl) : "";
  let supportedLanguages = Array.isArray(ai.supportedLanguages) ? ai.supportedLanguages : [];
  if (!nodeUrl) {
    const info = await fetchNode(String(ai.gcid).toUpperCase(), ai.accessToken);
    if (run.dead || active !== run) return;
    nodeUrl = info.nodeUrl;
    supportedLanguages = info.supportedLanguages;
    ai.nodeUrl = nodeUrl;
    ai.supportedLanguages = supportedLanguages;
  }

  const targetLanguage = ai.mode === "translate"
    ? resolveTargetLanguage(ai.targetLanguage || "zh-TW", supportedLanguages)
    : "";

  let socket = null;
  let lastDialError = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (run.dead || active !== run) return;
    let dialed = false;
    const candidate = openSocket(nodeUrl, ai.accessToken, {
      onText(text) {
        const cue = parseCue(text);
        if (!cue || run.dead || run.socket !== candidate) return;
        if (cue.stop === "quota_exceeded") {
          run.status = "AI 字幕額度已用完";
          void publish(ipc, run.status, ai.mode);
          void showText(ipc, "AI 字幕額度已用完。");
        } else if (cue.stop) {
          if (!run.cues.length && !/拒絕|失敗|會員|過期|額度/.test(run.status)) {
            run.status = `連線結束（${cue.stop}）`;
            void publish(ipc, run.status, ai.mode);
          }
        } else if (cue.error) {
          run.status = cue.error;
          void publish(ipc, run.status, ai.mode);
        } else if (cue.text) {
          addCue(run.cues, cue);
          writeCuesFile(run.cues);
          run.status = `已生成 ${run.cues.length} 句`;
          const liveLine = lineAt(run.cues, run.playbackMs);
          if (liveLine && liveLine !== run.shown) {
            run.shown = liveLine;
            void paint(ipc, liveLine);
          }
        }
      },
      onError(error) {
        if (!dialed || run.dead || run.socket !== candidate) return;
        run.status = humanizeError(error, true);
        void publish(ipc, run.status, ai.mode);
      },
      onClose() {
        if (!dialed || run.dead || run.socket !== candidate) return;
        run.socket = null;
        try { run.ffmpeg?.kill("SIGKILL"); } catch { /* already gone */ }
        run.ffmpeg = null;
        if (run.pumpTimer) {
          clearInterval(run.pumpTimer);
          run.pumpTimer = 0;
        }
      },
    });
    run.socket = candidate;
    try {
      await candidate.ready;
      dialed = true;
      socket = candidate;
      break;
    } catch (error) {
      if (run.socket === candidate) run.socket = null;
      lastDialError = error;
      if (error?.code === "quota_exceeded" && attempt < 3 && !run.dead && active === run) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      throw error;
    }
  }
  if (!socket || run.dead || active !== run || run.socket !== socket) {
    if (lastDialError) throw lastDialError;
    return;
  }

  socket.sendText(JSON.stringify({
    type: "start",
    gcid: String(ai.gcid).toUpperCase(),
    media_id: ai.mediaId || ai.fileId || "",
    file_id: ai.fileId || "",
    target_language: targetLanguage,
    audio_format: "pcm_s16le",
    sample_rate: SAMPLE_RATE,
    num_channels: 1,
  }));

  const ffmpeg = findFfmpeg();
  const proxyForMedia = /^https?:\/\//i.test(ai.url) ? await resolveProxyFor(ai.url) : "";
  if (run.dead || active !== run || run.socket !== socket) return;

  run.budgetMs = Math.max(0, run.playbackMs || 0) + FRAME_MS * 2;
  run.lastTickAt = Date.now();
  run.lastSentAt = 0;

  const drain = () => {
    if (run.dead || active !== run || run.socket !== socket || run.paused) return;
    while (run.leftover.length >= FRAME_BYTES) {
      const nextPos = run.origin + run.sentMs;
      if (nextPos >= run.budgetMs) {
        if (run.leftover.length >= FRAME_BYTES * 20 && !run.holding && run.ffmpeg?.stdout) {
          run.holding = true;
          run.ffmpeg.stdout.pause();
        }
        return;
      }
      const decision = feedDecision(run.playbackMs, run.origin, run.sentMs);
      if (decision === "hold") {
        if (!run.holding && run.ffmpeg?.stdout) {
          run.holding = true;
          run.ffmpeg.stdout.pause();
        }
        return;
      }
      if (decision === "seek") return;
      if (run.lastSentAt > 0 && Date.now() - run.lastSentAt > IDLE_RESUME_MS) {
        socket.sendText(JSON.stringify({ type: "resume" }));
      }
      const piece = run.leftover.subarray(0, FRAME_BYTES);
      run.leftover = run.leftover.subarray(FRAME_BYTES);
      socket.sendBinary(audioFrame(nextPos, piece));
      run.sentMs += FRAME_MS;
      run.lastSentAt = Date.now();
    }
    if (run.holding && run.leftover.length < FRAME_BYTES * 10 && run.ffmpeg?.stdout) {
      run.holding = false;
      run.ffmpeg.stdout.resume();
    }
    if (run.ended && run.leftover.length < FRAME_BYTES) {
      run.ended = false;
      socket.sendText(JSON.stringify({ type: "finalize" }));
    }
  };

  const startDecoder = (originMs) => {
    if (run.ffmpeg) {
      try { run.ffmpeg.kill("SIGKILL"); } catch { /* replacing */ }
    }
    run.origin = Math.max(0, Math.round(originMs));
    run.sentMs = 0;
    run.budgetMs = run.origin + FRAME_MS * 2;
    run.leftover = Buffer.alloc(0);
    run.holding = false;
    run.ended = false;
    const args = ["-hide_banner", "-loglevel", "error", "-nostdin"];
    if (run.origin > 500) args.push("-ss", (run.origin / 1000).toFixed(3));
    if (/^https?:\/\//i.test(ai.url)) {
      const referer = ai.referer || "https://mypikpak.com/";
      args.push(
        "-user_agent",
        BROWSER_UA,
        "-headers",
        `Referer: ${referer}\r\nOrigin: https://mypikpak.com\r\n`,
      );
    }
    args.push("-i", ai.url, "-vn", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "s16le", "-acodec", "pcm_s16le", "pipe:1");
    const env = proxyForMedia
      ? { ...process.env, http_proxy: proxyForMedia, https_proxy: proxyForMedia, HTTP_PROXY: proxyForMedia, HTTPS_PROXY: proxyForMedia }
      : process.env;
    const child = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env });
    run.ffmpeg = child;
    let err = "";
    child.stderr.on("data", (chunk) => { err = (err + chunk.toString()).slice(-240); });
    child.once("exit", (code, signal) => {
      if (signal || run.ffmpeg !== child || run.dead || active !== run || run.socket !== socket) return;
      if (code === 0) {
        run.ended = true;
        drain();
        return;
      }
      if (run.sentMs >= 1000) return;
      const denied = /40[13]|Forbidden|Unauthorized/i.test(err);
      run.status = denied ? "直鏈被拒絕（401/403），請重開影片" : err.trim().slice(0, 80) || "聲音沒有送出";
      void publish(ipc, run.status, ai.mode);
    });
    child.stdout.on("data", (chunk) => {
      if (run.dead || active !== run || run.ffmpeg !== child || run.socket !== socket) return;
      run.leftover = run.leftover.length ? Buffer.concat([run.leftover, chunk]) : Buffer.from(chunk);
      drain();
    });
    child.once("error", () => {
      if (!run.dead && run.socket === socket) {
        run.status = "找不到 ffmpeg，請安裝 ffmpeg";
        void publish(ipc, run.status, ai.mode);
      }
    });
  };

  run.startDecoder = startDecoder;
  run.pumpTimer = setInterval(() => {
    if (run.dead || active !== run || run.socket !== socket) return;
    const now = Date.now();
    const dt = Math.min(500, Math.max(0, now - run.lastTickAt));
    run.lastTickAt = now;
    if (run.paused) return;
    run.budgetMs = Math.min(Math.max(run.budgetMs + dt * 2, run.playbackMs), run.playbackMs + LEAD_MS);
    drain();
  }, 100);

  startDecoder(Math.max(0, run.playbackMs || 0));
  run.status = ai.mode === "translate" ? "正在翻譯" : "正在聽寫";
  await publish(ipc, run.status, ai.mode);
}

async function armAiSubs(body, ipc) {
  stopAiSubs();
  writeCuesFile([]);
  writeCaptionFile("");
  const ai = body?.ai ? { ...body.ai } : {};
  const missingInputs = !ai.accessToken || !ai.gcid || !ai.url;
  const reason = String(ai.error || (missingInputs ? "這次播放沒有 PikPak AI 資訊，請重開影片" : ""));
  if (ai.mode !== "detect" && ai.mode !== "translate") ai.mode = "off";
  const run = {
    dead: false,
    startedAt: Date.now(),
    ffmpeg: null,
    socket: null,
    ipc,
    cues: [],
    sentMs: 0,
    origin: 0,
    playbackMs: 0,
    budgetMs: 0,
    lastTickAt: Date.now(),
    lastSentAt: 0,
    paused: false,
    pausedAt: 0,
    holding: false,
    ended: false,
    leftover: Buffer.alloc(0),
    shown: "",
    status: "已關閉",
    sentStatus: "",
    want: `${ai.mode}|${ai.targetLanguage || "zh-TW"}`,
    timer: 0,
    pumpTimer: 0,
    seekTimer: null,
    seekTargetMs: null,
    startDecoder: null,
    opening: false,
    ticking: false,
    sawPlayback: false,
  };
  active = run;
  writeWant(run.want);
  let pausedSent = false;
  const applyWant = () => {
    const want = readWant();
    if (!want || want === run.want) return false;
    const [mode, target] = want.split("|");
    if (mode !== "off" && mode !== "detect" && mode !== "translate") return false;
    run.want = want;
    ai.mode = mode;
    ai.targetLanguage = target || ai.targetLanguage || "zh-TW";
    pausedSent = false;
    return true;
  };
  const connectNow = async () => {
    if (run.opening) return;
    run.opening = true;
    try {
      const latest = await readPlayerState(ipc, run);
      if (latest && !latest.idle) {
        run.sawPlayback = true;
        run.playbackMs = latest.positionMs;
        run.paused = latest.paused;
      }
      await openLink(run, ai, ipc);
    } catch (error) {
      if (!run.dead && active === run) {
        run.status = humanizeError(error, false);
        await publish(ipc, run.status, ai.mode);
      }
    } finally {
      run.opening = false;
    }
  };

  run.timer = setInterval(async () => {
    if (run.dead || active !== run) {
      clearInterval(run.timer);
      return;
    }
    if (run.ticking) return;
    run.ticking = true;
    try {
      const state = await readPlayerState(ipc, run);
      if (state) {
        if (!state.idle) {
          run.sawPlayback = true;
          run.playbackMs = state.positionMs;
          run.paused = state.paused;
        } else if (run.sawPlayback && run.socket) {
          await closeLink(run, 500);
          run.status = "已關閉";
          run.sentStatus = run.status;
          await publish(ipc, run.status, "off");
          return;
        }
      }
      let changed = false;
      try { changed = applyWant(); } catch { changed = false; }
      if (missingInputs) {
        const status = ai.mode === "off" ? "已關閉" : reason;
        if (status !== run.sentStatus || changed) {
          run.sentStatus = status;
          await publish(ipc, status, ai.mode);
        }
        return;
      }
      if (changed) {
        if (ai.mode !== "off" && ai.error) {
          ai.error = "";
          ai.nodeUrl = "";
        }
        await connectNow();
      }
      if (run.status && run.status !== run.sentStatus) {
        run.sentStatus = run.status;
        void publish(ipc, run.status, ai.mode);
      }
      if (!run.socket || !state || state.idle) return;
      const now = run.playbackMs;
      const paused = run.paused;
      const line = lineAt(run.cues, now);
      if (line !== run.shown) {
        run.shown = line;
        void paint(ipc, line);
      }
      const socket = run.socket;
      if (!socket) return;
      if (paused && !pausedSent) {
        pausedSent = true;
        run.pausedAt = Date.now();
        if (run.seekTimer) {
          clearTimeout(run.seekTimer);
          run.seekTimer = null;
          run.seekTargetMs = null;
        }
        if (run.sentMs > 0) socket.sendText(JSON.stringify({ type: "pause" }));
      } else if (!paused && pausedSent) {
        pausedSent = false;
        const pausedFor = run.pausedAt ? Date.now() - run.pausedAt : 0;
        run.pausedAt = 0;
        run.lastTickAt = Date.now();
        if (run.sentMs > 0 && pausedFor >= PAUSE_DROP_MS) {
          socket.sendText(JSON.stringify({ type: "seek" }));
          cutCues(run.cues, now);
          writeCuesFile(run.cues);
          run.startDecoder?.(now);
          return;
        }
        if (run.sentMs > 0) socket.sendText(JSON.stringify({ type: "resume" }));
      }
      if (paused) return;
      const decision = feedDecision(now, run.origin, run.sentMs);
      if (decision === "seek") {
        if (!run.holding && run.ffmpeg?.stdout) {
          run.holding = true;
          run.ffmpeg.stdout.pause();
        }
        const shifted = run.seekTargetMs === null || Math.abs(now - run.seekTargetMs) >= 1500;
        if (!run.seekTimer || shifted) {
          if (run.seekTimer) clearTimeout(run.seekTimer);
          run.seekTargetMs = now;
          run.seekTimer = setTimeout(() => {
            run.seekTimer = null;
            run.seekTargetMs = null;
            if (run.dead || active !== run || run.socket !== socket || run.paused) return;
            const target = run.playbackMs;
            if (feedDecision(target, run.origin, run.sentMs) !== "seek") return;
            socket.sendText(JSON.stringify({ type: "seek" }));
            cutCues(run.cues, target);
            writeCuesFile(run.cues);
            run.startDecoder?.(target);
          }, SEEK_DEBOUNCE_MS);
        }
      } else {
        if (run.seekTimer) {
          clearTimeout(run.seekTimer);
          run.seekTimer = null;
          run.seekTargetMs = null;
        }
        if (decision === "run" && run.holding && run.ffmpeg?.stdout) {
          run.holding = false;
          run.ffmpeg.stdout.resume();
        }
      }
    } finally {
      run.ticking = false;
    }
  }, 150);

  if (missingInputs || ai.mode === "off") {
    await publish(ipc, missingInputs && ai.mode !== "off" ? reason : "已關閉", ai.mode === "off" ? "off" : ai.mode);
    return;
  }
  if (ai.error && !ai.nodeUrl) {
    run.status = ai.error;
    run.sentStatus = ai.error;
    await publish(ipc, ai.error, ai.mode);
    return;
  }
  await connectNow();
}

module.exports = {
  armAiSubs,
  stopAiSubs,
  normalizeNodeUrl,
  resolveTargetLanguage,
  humanizeError,
  feedDecision,
  openSocket,
  fetchNode,
  parseCue,
  addCue,
  cutCues,
  lineAt,
  formatCuesFile,
  parseStateFile,
};

