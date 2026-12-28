import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import http from "node:http";
import net from "node:net";
import { createRequire } from "node:module";
import test from "node:test";
import {
  buildStartMessage,
  cueAt,
  cuesToSrt,
  cutCues,
  encodeAudioFrame,
  feedDecision,
  humanizeSubsrelayError,
  isPikpakMediaUrl,
  languageLabel,
  mergeCue,
  normalizeNodeUrl,
  parseServerMessage,
  resolveTargetLanguage,
} from "./ai-subtitle.ts";
import { openRelaySocket } from "./subsrelay-socket.server.ts";

const require = createRequire(import.meta.url);
const desktopAiSubs = require("../../../desktop/windows/ai-subs.cjs");

function wsServerFrame(opcode: number, payload: Buffer, fin = true) {
  const len = payload.length;
  const head = len < 126 ? Buffer.alloc(2) : Buffer.alloc(4);
  head[0] = (fin ? 0x80 : 0x00) | opcode;
  if (len < 126) head[1] = len;
  else {
    head[1] = 126;
    head.writeUInt16BE(len, 2);
  }
  return Buffer.concat([head, payload]);
}

function acceptWebSocket(req: http.IncomingMessage, socket: net.Socket) {
  const key = String(req.headers["sec-websocket-key"] || "");
  const accept = createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
}

test("node url allows PikPak domains, preserves ports/paths, and rejects untrusted hosts", () => {
  assert.equal(normalizeNodeUrl("wss://a1.subsrelay.pikpakdrive.com/v1"), "wss://a1.subsrelay.mypikpak.com/v1");
  assert.equal(normalizeNodeUrl("wss://subsrelay.mypikpak.com/subsrelay/v1/stream"), "wss://subsrelay.mypikpak.com/subsrelay/v1/stream");
  assert.equal(normalizeNodeUrl("wss://subsrelay-sg.mypikpak.com:8443/subsrelay/v1/stream?k=1"), "wss://subsrelay-sg.mypikpak.com:8443/subsrelay/v1/stream?k=1");
  assert.equal(normalizeNodeUrl("https://api-drive.mypikpak.com/subsrelay/v1/stream"), "wss://api-drive.mypikpak.com/subsrelay/v1/stream");
  assert.equal(normalizeNodeUrl("ws://a1.subsrelay.mypikpak.com/v1"), "wss://a1.subsrelay.mypikpak.com/v1");
  assert.equal(normalizeNodeUrl("https://evil.example/v1"), "");
  assert.equal(desktopAiSubs.normalizeNodeUrl("wss://subsrelay-sg.mypikpak.com/subsrelay/v1/stream"), "wss://subsrelay-sg.mypikpak.com/subsrelay/v1/stream");
  assert.equal(isPikpakMediaUrl("https://dl-sg.mypikpak.com/download/video.mp4"), "https://dl-sg.mypikpak.com/download/video.mp4");
  assert.equal(isPikpakMediaUrl("http://127.0.0.1/secret"), "");
});

test("resolveTargetLanguage maps locale tags to server supported_languages", () => {
  const shortCodes = [
    { code: "zh", name: "Chinese" },
    { code: "en", name: "English" },
    { code: "ja", name: "Japanese" },
    { code: "ko", name: "Korean" },
  ];
  assert.equal(resolveTargetLanguage("zh-TW", shortCodes), "zh");
  assert.equal(resolveTargetLanguage("en-US", shortCodes), "en");
  assert.equal(resolveTargetLanguage("ja-JP", shortCodes), "ja");
  assert.equal(resolveTargetLanguage("", shortCodes), "");

  const regionalCodes = [
    { code: "zh-TW", name: "繁體中文" },
    { code: "zh-CN", name: "簡體中文" },
  ];
  assert.equal(resolveTargetLanguage("zh-TW", regionalCodes), "zh-TW");
  assert.equal(desktopAiSubs.resolveTargetLanguage("zh-TW", shortCodes), "zh");
  assert.equal(desktopAiSubs.resolveTargetLanguage("zh-TW", regionalCodes), "zh-TW");
});

test("humanizeSubsrelayError surfaces actionable messages for PikPak refusal codes", () => {
  assert.match(humanizeSubsrelayError({ code: "vip_required", status: 403 }), /會員/);
  assert.match(humanizeSubsrelayError({ code: "quota_exceeded", status: 429, inSession: false }), /其他裝置/);
  assert.match(humanizeSubsrelayError({ code: "quota_exceeded", inSession: true }), /額度已用完/);
  assert.match(humanizeSubsrelayError({ code: "unauthenticated", status: 401 }), /重新登入/);
  assert.match(humanizeSubsrelayError({ code: "bad_start", description: "unsupported language" }), /unsupported language/);
  assert.match(desktopAiSubs.humanizeError({ code: "vip_required", status: 403 }), /會員/);
});

test("start message asks for original speech or a target language", () => {
  const raw = JSON.parse(buildStartMessage({ gcid: "ab".repeat(20), mediaId: "m", fileId: "f", targetLanguage: "zh-TW" }));
  assert.equal(raw.type, "start");
  assert.equal(raw.target_language, "zh-TW");
  assert.equal(raw.audio_format, "pcm_s16le");
  assert.equal(raw.sample_rate, 16000);
  assert.equal(raw.num_channels, 1);
  assert.equal(raw.gcid, "AB".repeat(20));
});

test("audio frame is a big-endian header plus pcm", () => {
  const frame = encodeAudioFrame(1500, Uint8Array.from([1, 2, 3, 4]));
  const headerLen = (frame[0] << 8) | frame[1];
  const header = new TextDecoder().decode(frame.slice(2, 2 + headerLen));
  assert.equal(header, '{"position_ms":1500}');
  assert.deepEqual([...frame.slice(2 + headerLen)], [1, 2, 3, 4]);
});

test("server tokens become one cue and quota stop is recognized", () => {
  const cue = parseServerMessage(
    JSON.stringify({
      type: "tokens",
      tokens: [
        { text: "Hello ", start_ms: 1000, end_ms: 1400, language: "en-US" },
        { text: "there", start_ms: 1400, end_ms: 1800 },
      ],
    }),
  );
  assert.equal(cue?.type, "cue");
  if (cue?.type === "cue") {
    assert.equal(cue.cue.text, "Hello there");
    assert.equal(cue.cue.startMs, 1000);
    assert.equal(cue.cue.endMs, 1800);
    assert.equal(cue.cue.language, "en-US");
  }
  const stop = parseServerMessage(JSON.stringify({ type: "stop", reason: "quota_exceeded" }));
  assert.equal(stop?.type, "stop");
  if (stop?.type === "stop") assert.equal(stop.quotaExceeded, true);
});

test("feedDecision enforces lead pacing and seek detection", () => {
  assert.equal(feedDecision({ playbackMs: 1000, originMs: 0, sentMs: 3000 }), "run");
  assert.equal(feedDecision({ playbackMs: 1000, originMs: 0, sentMs: 12000 }), "hold");
  assert.equal(feedDecision({ playbackMs: 25000, originMs: 0, sentMs: 3000 }), "seek");
});

test("language labels match the PikPak sheet", () => {
  assert.equal(languageLabel("en-US"), "English (United States)");
  assert.equal(languageLabel("zh-TW"), "繁體中文");
  const cues = [] as { startMs: number; endMs: number; text: string; language: string }[];
  mergeCue(cues, { startMs: 0, endMs: 400, text: "你", language: "zh-TW" });
  mergeCue(cues, { startMs: 0, endMs: 800, text: "你好", language: "zh-TW" });
  assert.equal(cues.length, 1);
  assert.equal(cues[0]?.text, "你好");
  assert.match(cuesToSrt(cues), /你好/);
});

test("parseServerMessage preserves start_ms=0 cues and mergeCue keeps adjacent sentences intact", () => {
  const zeroCue = parseServerMessage(
    JSON.stringify({
      type: "tokens",
      tokens: [{ text: "開場台詞", start_ms: 0, end_ms: 1500, language: "zh-TW" }],
    }),
  );
  assert.equal(zeroCue?.type, "cue");
  if (zeroCue?.type === "cue") {
    assert.equal(zeroCue.cue.startMs, 0);
    assert.equal(zeroCue.cue.endMs, 1500);
    assert.equal(zeroCue.cue.text, "開場台詞");
  }

  const cues: { startMs: number; endMs: number; text: string; language: string }[] = [];
  mergeCue(cues, { startMs: 0, endMs: 2000, text: "第一句", language: "zh-TW" });
  // Back-to-back sentence starting right when the first ends (must NOT overwrite first)
  mergeCue(cues, { startMs: 2000, endMs: 4500, text: "這是第二句比較長的字幕", language: "zh-TW" });
  // Slightly overlapping third sentence (must trim second's endMs instead of overwriting)
  mergeCue(cues, { startMs: 4400, endMs: 6200, text: "第三句台詞", language: "zh-TW" });
  // Exact replay within 80ms deduplicates
  mergeCue(cues, { startMs: 4420, endMs: 6300, text: "第三句台詞", language: "zh-TW" });

  assert.equal(cues.length, 3);
  assert.equal(cues[0]?.text, "第一句");
  assert.equal(cues[1]?.text, "這是第二句比較長的字幕");
  assert.equal(cues[1]?.endMs, 4400);
  assert.equal(cues[2]?.text, "第三句台詞");
  assert.equal(cues[2]?.endMs, 6300);

  // Binary search cueAt finds the right cue across playback timestamps
  assert.equal(cueAt(cues, 0), "第一句");
  assert.equal(cueAt(cues, 1500), "第一句");
  assert.equal(cueAt(cues, 2500), "這是第二句比較長的字幕");
  assert.equal(cueAt(cues, 4450), "第三句台詞");
  assert.equal(cueAt(cues, 9000), "");

  // cutCues trims stale future cues after a seek (cutoff = pos - 500ms)
  cutCues(cues, 2100);
  assert.equal(cues.length, 1);
  assert.equal(cues[0]?.text, "第一句");
});

test("desktop ai-subs cue helpers mirror web semantics for 0ms, adjacent cues, seek trim, and lookup", () => {
  const zero = desktopAiSubs.parseCue(
    JSON.stringify({
      type: "tokens",
      tokens: [{ text: "開頭", start_ms: 0, end_ms: 1200 }],
    }),
  );
  assert.equal(zero?.start, 0);
  assert.equal(zero?.end, 1200);
  assert.equal(zero?.text, "開頭");

  const list: { start: number; end: number; text: string }[] = [];
  desktopAiSubs.addCue(list, { start: 0, end: 1200, text: "開頭" });
  desktopAiSubs.addCue(list, { start: 1200, end: 3600, text: "第二句完整台詞" });
  desktopAiSubs.addCue(list, { start: 3500, end: 5000, text: "第三句" });
  assert.equal(list.length, 3);
  assert.equal(list[1].end, 3500);
  assert.equal(desktopAiSubs.lineAt(list, 500), "開頭");
  assert.equal(desktopAiSubs.lineAt(list, 2000), "第二句完整台詞");
  assert.equal(desktopAiSubs.lineAt(list, 4000), "第三句");
  assert.equal(desktopAiSubs.lineAt(list, 8000), "");

  desktopAiSubs.cutCues(list, 1300);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, "開頭");

  const tsv = desktopAiSubs.formatCuesFile(
    [
      { start: 0, end: 1200, text: "開頭\t測試\n換行" },
      { start: 2400, end: 5100, text: "第二句" },
    ],
    7,
  );
  assert.equal(tsv, "#cues:7\n0\t1200\t開頭 測試 換行\n2400\t5100\t第二句\n#end\n");
  assert.equal(desktopAiSubs.formatCuesFile([], 8), "");

  assert.deepEqual(desktopAiSubs.parseStateFile("42\t0\t0\t18450\n"), {
    seq: 42,
    idle: false,
    paused: false,
    positionMs: 18450,
  });
  assert.deepEqual(desktopAiSubs.parseStateFile("43\t1\t1\t0"), {
    seq: 43,
    idle: true,
    paused: true,
    positionMs: 0,
  });
  assert.equal(desktopAiSubs.parseStateFile("partial"), null);
});

test("openRelaySocket handles fragmented frames, redirects, HTTP refusal JSON, and proxy CONNECT", async () => {
  const received: string[] = [];
  let sawAuth = "";
  let sawOrigin: string | undefined = "not-called";

  const openSockets = new Set<net.Socket>();
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/subsrelay/v1/node")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          url: `ws://127.0.0.1:${(server.address() as net.AddressInfo).port}/subsrelay/v1/stream`,
          source_language: "ja",
          supported_languages: [{ code: "zh", name: "Chinese" }],
          quota: { exceeded: false, limit: 3600, usage: 10, next_reset_time: "" },
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on("upgrade", (req, rawSocket) => {
    const socket = rawSocket as net.Socket;
    openSockets.add(socket);
    socket.once("close", () => openSockets.delete(socket));
    if (req.url === "/redirect") {
      socket.end("HTTP/1.1 302 Found\r\nLocation: /subsrelay/v1/stream\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
      return;
    }
    if (req.url === "/vip-refuse") {
      const body = JSON.stringify({ error: "vip_required", error_description: "VIP required" });
      socket.end(
        `HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`,
      );
      return;
    }
    sawAuth = String(req.headers.authorization || "");
    sawOrigin = req.headers.origin;
    acceptWebSocket(req, socket);
    // Send a fragmented text message across 2 frames with an interleaved ping.
    const msg = JSON.stringify({ type: "tokens", tokens: [{ text: "測試字幕", start_ms: 100, end_ms: 900, language: "zh" }] });
    const buf = Buffer.from(msg, "utf8");
    const mid = Math.floor(buf.length / 2);
    socket.write(wsServerFrame(0x1, buf.subarray(0, mid), false));
    socket.write(wsServerFrame(0x9, Buffer.from("hi"), true));
    socket.write(wsServerFrame(0x0, buf.subarray(mid), true));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as net.AddressInfo;

  // Local HTTP CONNECT proxy server
  let proxyTunnels = 0;
  const proxy = http.createServer();
  proxy.on("connect", (req, clientSocket, head) => {
    proxyTunnels += 1;
    openSockets.add(clientSocket as net.Socket);
    clientSocket.once("close", () => openSockets.delete(clientSocket as net.Socket));
    const [host, p] = String(req.url || "").split(":");
    const upstream = net.connect(Number(p), host, () => {
      openSockets.add(upstream);
      upstream.once("close", () => openSockets.delete(upstream));
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length) upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    upstream.on("error", () => clientSocket.destroy());
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  const proxyPort = (proxy.address() as net.AddressInfo).port;

  try {
    // 1. Redirect + fragmented WebSocket frame + no Origin header + Bearer auth
    const gotMessage = new Promise<string>((resolve, reject) => {
      const sock = openRelaySocket(
        `ws://127.0.0.1:${port}/redirect`,
        "tok-1234567890",
        {
          onText(text) {
            received.push(text);
            sock.close();
            resolve(text);
          },
          onClose() {},
          onError(err) {
            reject(err);
          },
        },
        { proxyUrl: "" },
      );
      void sock.ready.catch(reject);
    });
    const text = await gotMessage;
    assert.equal(sawAuth, "Bearer tok-1234567890");
    assert.equal(sawOrigin, undefined);
    const parsed = parseServerMessage(text);
    assert.equal(parsed?.type, "cue");
    if (parsed?.type === "cue") assert.equal(parsed.cue.text, "測試字幕");

    // 2. HTTP 403 JSON refusal parses code + description
    await assert.rejects(
      async () => {
        const sock = openRelaySocket(
          `ws://127.0.0.1:${port}/vip-refuse`,
          "tok-1234567890",
          { onText() {}, onClose() {}, onError() {} },
          { proxyUrl: "" },
        );
        await sock.ready;
      },
      (err: Error & { status?: number; code?: string }) => err.status === 403 && err.code === "vip_required",
    );

    // 3. HTTP CONNECT proxy tunneling works for both server socket and desktop socket + fetchNode
    const viaProxy = new Promise<string>((resolve, reject) => {
      const sock = openRelaySocket(
        `ws://127.0.0.1:${port}/subsrelay/v1/stream`,
        "tok-proxy-12345",
        {
          onText(t) {
            sock.close();
            resolve(t);
          },
          onClose() {},
          onError(err) {
            reject(err);
          },
        },
        { proxyUrl: `http://127.0.0.1:${proxyPort}` },
      );
      void sock.ready.catch(reject);
    });
    assert.match(await viaProxy, /測試字幕/);
    assert.ok(proxyTunnels >= 1);

    const desktopNode = await desktopAiSubs.fetchNode("A".repeat(40), "tok-desktop-123", {
      hosts: [`http://127.0.0.1:${port}`],
      proxyUrl: `http://127.0.0.1:${proxyPort}`,
      allowAnyHost: true,
    });
    assert.equal(desktopNode.sourceLanguage, "ja");
    assert.deepEqual(desktopNode.supportedLanguages, [{ code: "zh", name: "Chinese" }]);

    const desktopMsg = new Promise<string>((resolve, reject) => {
      const sock = desktopAiSubs.openSocket(
        desktopNode.nodeUrl,
        "tok-desktop-123",
        {
          onText(t: string) {
            sock.close();
            resolve(t);
          },
          onError(err: Error) {
            reject(err);
          },
        },
        { proxyUrl: `http://127.0.0.1:${proxyPort}` },
      );
      void sock.ready.catch(reject);
    });
    assert.match(await desktopMsg, /測試字幕/);
  } finally {
    for (const sock of openSockets) sock.destroy();
    server.closeAllConnections?.();
    proxy.closeAllConnections?.();
    server.close();
    proxy.close();
  }
});
