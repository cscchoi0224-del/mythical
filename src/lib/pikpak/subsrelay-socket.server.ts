import { createHash, randomBytes } from "node:crypto";
import https from "node:https";
import type { Socket } from "node:net";

type Handlers = {
  onText: (text: string) => void;
  onClose: () => void;
  onError: (error: Error) => void;
};

export type RelaySocket = {
  sendText: (text: string) => void;
  sendBinary: (data: Uint8Array) => void;
  close: () => void;
  ready: Promise<void>;
};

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

export function openRelaySocket(nodeUrl: string, accessToken: string, handlers: Handlers): RelaySocket {
  const url = new URL(nodeUrl);
  const key = randomBytes(16).toString("base64");
  let socket: Socket | null = null;
  let opened = false;
  let failed = false;
  let buffer = Buffer.alloc(0);
  const pending: Buffer[] = [];
  let resolveReady = () => {};
  let rejectReady = (_error: Error) => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  const fail = (error: Error) => {
    if (failed) return;
    failed = true;
    handlers.onError(error);
    if (!opened) rejectReady(error);
    try {
      socket?.destroy();
    } catch {
      /* already gone */
    }
  };

  const write = (chunk: Buffer) => {
    if (!socket || socket.destroyed) return;
    if (!opened) pending.push(chunk);
    else socket.write(chunk);
  };

  const pump = () => {
    while (buffer.length >= 2) {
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
          fail(new Error("AI 字幕封包太大。"));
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
      if (opcode === 0x1) handlers.onText(payload.toString("utf8"));
      else if (opcode === 0x8) {
        handlers.onClose();
        try {
          socket?.end();
        } catch {
          /* already gone */
        }
      } else if (opcode === 0x9 && socket) write(frame(0xa, Buffer.from(payload)));
    }
  };

  const req = https.request({
    protocol: "https:",
    hostname: url.hostname,
    port: url.port || 443,
    path: `${url.pathname || "/"}${url.search}`,
    method: "GET",
    headers: {
      Connection: "Upgrade",
      Upgrade: "websocket",
      "Sec-WebSocket-Version": "13",
      "Sec-WebSocket-Key": key,
      Authorization: `Bearer ${accessToken}`,
      Origin: "https://mypikpak.com",
    },
    timeout: 15000,
  });
  req.once("upgrade", (response, upgraded, head) => {
    const accept = String(response.headers["sec-websocket-accept"] || "");
    const expected = createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    if (accept !== expected) {
      fail(new Error("AI 字幕握手失敗。"));
      upgraded.destroy();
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
    socket.once("close", () => handlers.onClose());
    socket.once("error", (error) => fail(error));
    pump();
  });
  req.once("response", (response) => {
    response.resume();
    fail(new Error(`AI 字幕節點拒絕連線（${response.statusCode || 0}）。`));
  });
  req.once("error", (error) => fail(error));
  req.once("timeout", () => {
    req.destroy();
    fail(new Error("AI 字幕連線逾時。"));
  });
  req.end();

  return {
    ready,
    sendText(text) {
      write(frame(0x1, Buffer.from(text)));
    },
    sendBinary(data) {
      write(frame(0x2, Buffer.from(data)));
    },
    close() {
      write(frame(0x8, Buffer.alloc(0)));
      setTimeout(() => socket?.destroy(), 300);
    },
  };
}
