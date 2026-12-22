const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");

const SAMPLE_RATE = 16000;
const FRAME_BYTES = SAMPLE_RATE * 2 * 0.1;
const LEAD_MS = 12000;

let active = null;

function findFfmpeg() {
  const file = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const roots = process.platform === "win32"
    ? [
        path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", file),
        path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", file),
        path.join(process.env["ProgramFiles(x86)"] || "", "ffmpeg", "bin", file),
      ]
    : ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"];
  return roots.find((item) => item && fs.existsSync(item)) || file;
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

function openSocket(nodeUrl, accessToken) {
  const url = new URL(nodeUrl);
  const key = crypto.randomBytes(16).toString("base64");
  let socket = null;
  let opened = false;
  let buffer = Buffer.alloc(0);
  const pending = [];
  const waiters = [];
  const ready = new Promise((resolve, reject) => waiters.push({ resolve, reject }));
  const listeners = new Set();
  const write = (chunk) => {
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
        length = Number(buffer.readBigUInt64BE(2));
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
      if (opcode === 0x1) {
        const text = payload.toString("utf8");
        for (const listener of listeners) listener(text);
      } else if (opcode === 0x8) socket.end();
      else if (opcode === 0x9) write(frame(0xa, Buffer.from(payload)));
    }
  };
  const req = https.request({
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
    const expected = crypto.createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
    if (accept !== expected) {
      upgraded.destroy();
      waiters[0].reject(new Error("handshake"));
      return;
    }
    socket = upgraded;
    opened = true;
    if (head?.length) buffer = Buffer.from(head);
    socket.on("data", (chunk) => {
      buffer = buffer.length ? Buffer.concat([buffer, chunk]) : Buffer.from(chunk);
      pump();
    });
    socket.once("error", (error) => waiters[0].reject(error));
    for (const chunk of pending.splice(0)) socket.write(chunk);
    waiters[0].resolve();
    pump();
  });
  req.once("response", (response) => {
    response.resume();
    waiters[0].reject(new Error(String(response.statusCode || "rejected")));
  });
  req.once("error", (error) => waiters[0].reject(error));
  req.end();
  return {
    ready,
    onText(listener) { listeners.add(listener); },
    sendText(text) { write(frame(0x1, Buffer.from(text))); },
    sendBinary(data) { write(frame(0x2, Buffer.from(data))); },
    close() {
      write(frame(0x8, Buffer.alloc(0)));
      setTimeout(() => socket?.destroy(), 250);
    },
  };
}

function stamp(ms) {
  const total = Math.max(0, Math.round(ms));
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(total / 3600000))}:${pad(Math.floor((total % 3600000) / 60000))}:${pad(Math.floor((total % 60000) / 1000))},${pad(total % 1000, 3)}`;
}

function parseCue(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { return null; }
  if (!obj || obj.type !== "tokens" || !Array.isArray(obj.tokens)) {
    if (obj?.type === "stop") return { stop: obj.reason || "" };
    if (obj?.type === "error") return { error: obj.error_description || obj.error || "AI 字幕中斷。" };
    return null;
  }
  let line = "";
  let start = Infinity;
  let end = 0;
  for (const token of obj.tokens) {
    line += token?.text || "";
    if (token?.start_ms > 0 && token.start_ms < start) start = token.start_ms;
    if (token?.end_ms > end) end = token.end_ms;
  }
  line = line.trim();
  if (!line) return null;
  if (!Number.isFinite(start)) start = 0;
  return { start, end: Math.max(end, start + 400), text: line };
}

function audioFrame(positionMs, pcm) {
  const header = Buffer.from(`{"position_ms":${Math.max(0, Math.round(positionMs))}}`);
  const out = Buffer.alloc(2 + header.length + pcm.length);
  out.writeUInt16BE(header.length, 0);
  header.copy(out, 2);
  pcm.copy(out, 2 + header.length);
  return out;
}

async function showText(ipc, text) {
  try { await ipc(["show-text", String(text).slice(0, 180), "3500"]); } catch { /* osd optional */ }
}

function stopAiSubs() {
  const run = active;
  active = null;
  if (!run) return;
  run.dead = true;
  try { run.ffmpeg?.kill(); } catch { /* already gone */ }
  try {
    run.socket?.sendText(JSON.stringify({ type: "stop" }));
    run.socket?.close();
  } catch { /* already gone */ }
}

async function armAiSubs(body, ipc) {
  stopAiSubs();
  const ai = body?.ai;
  if (!ai || (ai.mode !== "detect" && ai.mode !== "translate") || !ai.nodeUrl || !ai.accessToken || !ai.gcid || !ai.url) return;
  const run = { dead: false, ffmpeg: null, socket: null, sid: "", cues: [], sentMs: 0, origin: 0 };
  active = run;
  const srt = path.join(os.tmpdir(), "phoenix-ai-subs.srt");
  const writeSrt = async () => {
    const bodyText = run.cues.map((cue, index) => `${index + 1}\n${stamp(cue.start)} --> ${stamp(cue.end)}\n${cue.text}\n`).join("\n");
    fs.writeFileSync(srt, bodyText, "utf8");
    const file = srt.replace(/\\/g, "/");
    if (!run.sid) {
      try {
        await ipc(["sub-add", file, "select", "AI 字幕"]);
        const count = await ipc(["get_property", "track-list"]);
        const tracks = Array.isArray(count) ? count : [];
        const track = [...tracks].reverse().find((item) => item?.type === "sub");
        run.sid = track?.id != null ? String(track.id) : "";
      } catch { /* retry on the next cue */ }
      return;
    }
    try { await ipc(["sub-reload", run.sid]); } catch {
      try { await ipc(["sub-reload"]); } catch { /* older mpv */ }
    }
  };
  try {
    const socket = openSocket(ai.nodeUrl, ai.accessToken);
    run.socket = socket;
    await socket.ready;
    if (run.dead) return;
    socket.sendText(JSON.stringify({
      type: "start",
      gcid: String(ai.gcid).toUpperCase(),
      media_id: ai.mediaId || ai.fileId || "",
      file_id: ai.fileId || "",
      target_language: ai.mode === "translate" ? (ai.targetLanguage || "zh-TW") : "",
      audio_format: "pcm_s16le",
      sample_rate: SAMPLE_RATE,
      num_channels: 1,
    }));
    socket.onText((text) => {
      const cue = parseCue(text);
      if (!cue || run.dead) return;
      if (cue.stop === "quota_exceeded") void showText(ipc, "AI 字幕額度已用完。");
      else if (cue.error) void showText(ipc, cue.error);
      else if (cue.text) {
        const last = run.cues[run.cues.length - 1];
        if (last && cue.start <= last.end + 80 && cue.start >= last.start - 200 && cue.text.length >= last.text.length) {
          last.text = cue.text;
          last.end = Math.max(last.end, cue.end);
        } else run.cues.push(cue);
        void writeSrt();
      }
    });
    const ffmpeg = findFfmpeg();
    const headers = `Referer: ${ai.referer || "https://mypikpak.com/"}\r\nUser-Agent: Mozilla/5.0\r\n`;
    const startDecoder = (originMs) => {
      if (run.ffmpeg) {
        try { run.ffmpeg.kill(); } catch { /* replacing */ }
      }
      run.origin = Math.max(0, originMs);
      run.sentMs = 0;
      const args = ["-hide_banner", "-loglevel", "error"];
      if (originMs > 500) args.push("-ss", (originMs / 1000).toFixed(3));
      args.push("-headers", headers, "-i", ai.url, "-vn", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "s16le", "-acodec", "pcm_s16le", "pipe:1");
      const child = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
      run.ffmpeg = child;
      let leftover = Buffer.alloc(0);
      child.stdout.on("data", (chunk) => {
        if (run.dead || active !== run || run.ffmpeg !== child) return;
        leftover = leftover.length ? Buffer.concat([leftover, chunk]) : chunk;
        while (leftover.length >= FRAME_BYTES) {
          const piece = leftover.subarray(0, FRAME_BYTES);
          leftover = leftover.subarray(FRAME_BYTES);
          socket.sendBinary(audioFrame(run.origin + run.sentMs, piece));
          run.sentMs += 100;
        }
      });
      child.once("error", () => { if (!run.dead) void showText(ipc, "找不到 ffmpeg，AI 字幕需要它把聲音送給 PikPak。"); });
      return child;
    };
    startDecoder(0);
    let pausedSent = false;
    const timer = setInterval(async () => {
      if (run.dead || active !== run) {
        clearInterval(timer);
        return;
      }
      let position = 0;
      let paused = false;
      try {
        position = Number(await ipc(["get_property", "time-pos"], 800)) || 0;
        const flag = await ipc(["get_property", "pause"], 800);
        paused = flag === true || flag === "yes";
      } catch { return; }
      const now = position * 1000;
      if (paused && !pausedSent) {
        pausedSent = true;
        socket.sendText(JSON.stringify({ type: "pause" }));
      } else if (!paused && pausedSent) {
        pausedSent = false;
        socket.sendText(JSON.stringify({ type: "resume" }));
      }
      if (run.sentMs > 400 && Math.abs(now - (run.origin + run.sentMs)) > 5000) {
        socket.sendText(JSON.stringify({ type: "seek" }));
        startDecoder(now);
      }
    }, 800);
    if (run.ffmpeg) run.ffmpeg.once("exit", () => { if (run.dead) clearInterval(timer); });
    await showText(ipc, ai.mode === "translate" ? "AI 字幕 · 自動翻譯" : "AI 字幕 · 自動偵測語言");
  } catch {
    if (!run.dead) await showText(ipc, "AI 字幕沒有連上 PikPak。");
    stopAiSubs();
  }
}

module.exports = { armAiSubs, stopAiSubs };
