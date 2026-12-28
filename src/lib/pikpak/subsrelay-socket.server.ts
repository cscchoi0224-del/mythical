import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import https from "node:https";
import tls from "node:tls";
import type { Socket } from "node:net";

type Handlers = {
  onText: (text: string) => void;
  onClose: () => void;
  onError: (error: RelaySocketError) => void;
};

export type RelaySocketError = Error & {
  status?: number;
  code?: string;
  description?: string;
};

export type RelaySocket = {
  sendText: (text: string) => void;
  sendBinary: (data: Uint8Array) => void;
  close: () => void;
  ready: Promise<void>;
  closed: Promise<void>;
};

export type OpenRelayOptions = {
  proxyUrl?: string;
  timeoutMs?: number;
  maxRedirects?: number;
};

function makeRelayError(
  message: string,
  extra?: { status?: number; code?: string; description?: string },
): RelaySocketError {
  const err = new Error(message) as RelaySocketError;
  if (extra?.status) err.status = extra.status;
  if (extra?.code) err.code = extra.code;
  if (extra?.description) err.description = extra.description;
  return err;
}

function frame(opcode: number, payload: Buffer) {
  const mask = randomBytes(4);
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

function envProxyFor(target: URL): string {
  const noProxy = String(process.env.NO_PROXY || process.env.no_proxy || "").trim();
  const host = target.hostname.toLowerCase();
  if (host === "127.0.0.1" || host === "localhost" || host === "::1") return "";
  if (noProxy) {
    for (const rawEntry of noProxy.split(",")) {
      const entry = rawEntry.trim().toLowerCase();
      if (!entry) continue;
      if (entry === "*") return "";
      const bare = entry.replace(/^\./, "");
      if (host === bare || host.endsWith(`.${bare}`)) return "";
    }
  }
  const secure = target.protocol === "wss:" || target.protocol === "https:";
  return String(
    (secure ? process.env.HTTPS_PROXY || process.env.https_proxy : "") ||
      process.env.HTTP_PROXY ||
      process.env.http_proxy ||
      process.env.ALL_PROXY ||
      process.env.all_proxy ||
      "",
  ).trim();
}

function connectViaProxy(proxyRaw: string, targetHost: string, targetPort: number, secure: boolean, timeoutMs: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    let proxyUrl: URL;
    try {
      proxyUrl = new URL(proxyRaw.includes("://") ? proxyRaw : `http://${proxyRaw}`);
    } catch {
      reject(makeRelayError("代理伺服器位址不正確。"));
      return;
    }
    if (proxyUrl.protocol !== "http:" && proxyUrl.protocol !== "https:") {
      reject(makeRelayError(`不支援的代理協議（${proxyUrl.protocol}）。`));
      return;
    }
    const headers: Record<string, string> = {
      Host: `${targetHost}:${targetPort}`,
    };
    if (proxyUrl.username || proxyUrl.password) {
      const auth = Buffer.from(`${decodeURIComponent(proxyUrl.username)}:${decodeURIComponent(proxyUrl.password)}`).toString("base64");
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
    const done = (err: Error | null, sock?: Socket) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else if (sock) resolve(sock);
    };
    req.once("connect", (res, sock) => {
      if (res.statusCode !== 200) {
        sock.destroy();
        done(makeRelayError(`代理伺服器拒絕連線（HTTP ${res.statusCode || 0}）。`, { status: res.statusCode || 0 }));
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
      done(makeRelayError("代理伺服器連線逾時。"));
    });
    req.end();
  });
}

function parseRefusalBody(status: number, text: string) {
  let code = "";
  let description = "";
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      if (typeof parsed.error === "string") code = parsed.error;
      if (typeof parsed.error_description === "string") description = parsed.error_description;
      else if (typeof parsed.message === "string") description = parsed.message;
    }
  } catch {
    description = text.trim().slice(0, 140);
  }
  const detail = [code, description].filter(Boolean).join("：").slice(0, 140);
  const message = detail
    ? `AI 字幕節點拒絕連線（HTTP ${status}，${detail}）。`
    : `AI 字幕節點拒絕連線（HTTP ${status}）。`;
  return makeRelayError(message, { status, code, description });
}

export function openRelaySocket(
  nodeUrl: string,
  accessToken: string,
  handlers: Handlers,
  options: OpenRelayOptions = {},
): RelaySocket {
  const timeoutMs = options.timeoutMs ?? 15000;
  const maxRedirects = options.maxRedirects ?? 5;
  let socket: Socket | null = null;
  let opened = false;
  let failed = false;
  let closedDone = false;
  let buffer = Buffer.alloc(0);
  let fragOpcode = 0;
  let fragChunks: Buffer[] = [];
  let fragBytes = 0;
  const pending: Buffer[] = [];

  let resolveReady = () => {};
  let rejectReady = (_error: Error) => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  let resolveClosed = () => {};
  const closed = new Promise<void>((resolve) => {
    resolveClosed = resolve;
  });

  const markClosed = () => {
    if (closedDone) return;
    closedDone = true;
    resolveClosed();
    handlers.onClose();
  };

  const fail = (error: Error) => {
    if (failed) return;
    failed = true;
    const relayErr = error as RelaySocketError;
    handlers.onError(relayErr);
    if (!opened) rejectReady(relayErr);
    try {
      socket?.destroy();
    } catch {
      /* already gone */
    }
    markClosed();
  };

  const write = (chunk: Buffer) => {
    if (failed || closedDone) return;
    if (!opened) {
      pending.push(chunk);
      return;
    }
    if (!socket || socket.destroyed) return;
    socket.write(chunk);
  };

  const deliverFrame = (opcode: number, payload: Buffer) => {
    if (opcode === 0x1) handlers.onText(payload.toString("utf8"));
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
          fail(makeRelayError("AI 字幕封包太大。"));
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

      // Control frames may be interleaved inside fragmented data frames (RFC 6455 §5.4).
      if (opcode === 0x8) {
        markClosed();
        try {
          socket?.end();
        } catch {
          /* already gone */
        }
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
          fail(makeRelayError("AI 字幕封包太大。"));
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

  const dial = (rawUrl: string, redirectsLeft: number) => {
    if (failed || closedDone) return;
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      fail(makeRelayError("AI 字幕節點位址不正確。"));
      return;
    }
    const secure = url.protocol === "wss:" || url.protocol === "https:";
    const port = Number(url.port) || (secure ? 443 : 80);
    const key = randomBytes(16).toString("base64");
    const proxyRaw = options.proxyUrl !== undefined ? options.proxyUrl : envProxyFor(url);

    const startRequest = (tunnelSocket?: Socket) => {
      if (failed || closedDone) {
        tunnelSocket?.destroy();
        return;
      }
      const lib = secure ? https : http;
      const reqOptions: https.RequestOptions = {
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
      if (tunnelSocket) {
        reqOptions.createConnection = () => tunnelSocket;
        reqOptions.agent = false;
      }
      const req = lib.request(reqOptions);
      req.once("upgrade", (response, upgraded, head) => {
        const accept = String(response.headers["sec-websocket-accept"] || "");
        const expected = createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
        if (accept !== expected) {
          upgraded.destroy();
          fail(makeRelayError("AI 字幕握手失敗。"));
          return;
        }
        socket = upgraded;
        opened = true;
        if (head.length) buffer = Buffer.from(head);
        resolveReady();
        for (const chunk of pending.splice(0)) socket.write(chunk);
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
          let nextUrl: URL;
          try {
            nextUrl = new URL(location, url);
          } catch {
            fail(makeRelayError(`AI 字幕節點重導向位址無效（HTTP ${status}）。`, { status }));
            return;
          }
          if (secure && nextUrl.protocol !== "https:" && nextUrl.protocol !== "wss:") {
            fail(makeRelayError("AI 字幕節點拒絕不安全的重導向。", { status }));
            return;
          }
          dial(nextUrl.toString(), redirectsLeft - 1);
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        response.on("data", (chunk: Buffer) => {
          if (total < 16384) {
            chunks.push(chunk);
            total += chunk.length;
          }
        });
        response.once("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          fail(parseRefusalBody(status, text));
        });
        response.once("error", () => {
          fail(parseRefusalBody(status, ""));
        });
      });
      req.once("error", (error) => fail(error));
      req.once("timeout", () => {
        req.destroy();
        fail(makeRelayError("AI 字幕連線逾時。"));
      });
      req.end();
    };

    if (proxyRaw) {
      void connectViaProxy(proxyRaw, url.hostname, port, secure, timeoutMs)
        .then((tunnel) => startRequest(tunnel))
        .catch((err: unknown) => fail(err instanceof Error ? err : makeRelayError("代理連線失敗。")));
    } else {
      startRequest();
    }
  };

  dial(nodeUrl, maxRedirects);

  return {
    ready,
    closed,
    sendText(text) {
      write(frame(0x1, Buffer.from(text)));
    },
    sendBinary(data) {
      write(frame(0x2, Buffer.from(data)));
    },
    close() {
      if (closedDone) return;
      try {
        if (opened && socket && !socket.destroyed) {
          socket.write(frame(0x8, Buffer.alloc(0)));
        }
      } catch {
        /* already closed */
      }
      setTimeout(() => {
        try {
          socket?.destroy();
        } catch {
          /* already gone */
        }
        markClosed();
      }, 300);
    },
  };
}
