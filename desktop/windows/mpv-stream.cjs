const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const mpvMod = require("./mpv.cjs");

const QUALITY_PRESETS = {
  "720p30": { id: "720p30", label: "省流 720p", width: 1280, height: 720, fps: 30, bitrate: "4M", maxrate: "5M", bufsize: "8M" },
  "1080p60": { id: "1080p60", label: "1080p 60fps", width: 1920, height: 1080, fps: 60, bitrate: "12M", maxrate: "16M", bufsize: "24M" },
  "1440p60": { id: "1440p60", label: "2K 60fps", width: 2560, height: 1440, fps: 60, bitrate: "20M", maxrate: "26M", bufsize: "40M" },
  "4k60": { id: "4k60", label: "4K 60fps", width: 3840, height: 2160, fps: 60, bitrate: "32M", maxrate: "42M", bufsize: "64M" },
};

const PIPES = ["\\\\.\\pipe\\mpvpipe", "\\\\.\\pipe\\phoenix-mpv"];

let cachedFfmpeg;
let cachedCaps = null;
let activeCapture = null;
let lastLaunchInfo = { title: "", startedAt: 0 };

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

function probeFfmpegCapabilities() {
  if (cachedCaps) return cachedCaps;
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    cachedCaps = { available: false, nvenc: false, ddagrab: false, audioDevice: "" };
    return cachedCaps;
  }
  let nvenc = false;
  let ddagrab = false;
  let audioDevice = "";

  try {
    const encoders = execFileSync(ffmpeg, ["-hide_banner", "-encoders"], {
      windowsHide: true,
      timeout: 5000,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    nvenc = /\bh264_nvenc\b/.test(encoders);
  } catch { /* ignore */ }

  try {
    const filters = execFileSync(ffmpeg, ["-hide_banner", "-filters"], {
      windowsHide: true,
      timeout: 5000,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    ddagrab = /\bddagrab\b/.test(filters);
  } catch { /* ignore */ }

  if (process.platform === "win32") {
    try {
      let dshowOut = "";
      try {
        execFileSync(ffmpeg, ["-hide_banner", "-list_devices", "true", "-f", "dshow", "-i", "dummy"], {
          windowsHide: true,
          timeout: 5000,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (err) {
        dshowOut = String(err?.stderr || err?.stdout || "");
      }
      const audioNames = [];
      for (const line of dshowOut.split(/\r?\n/)) {
        const m = /"([^"]+)"\s*\(audio\)/i.exec(line);
        if (m) audioNames.push(m[1]);
      }
      const preferred = /virtual-audio-capturer|stereo mix|立體聲混音|立体声混音|cable output|voicemeeter|what u hear/i;
      audioDevice = audioNames.find((name) => preferred.test(name)) || "";
    } catch { /* ignore */ }
  }

  cachedCaps = { available: true, nvenc, ddagrab, audioDevice };
  return cachedCaps;
}

function readWarmPrefs(userData) {
  try {
    const raw = fs.readFileSync(path.join(userData, "warm-prefs.json"), "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function queryPipe(pipePath, commands, timeoutMs = 600) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    let sock;
    try {
      sock = net.createConnection(pipePath);
    } catch {
      done(null);
      return;
    }
    const results = new Map();
    let buf = "";
    const timer = setTimeout(() => {
      try { sock.destroy(); } catch { /* ignore */ }
      done(results.size ? results : null);
    }, timeoutMs);

    sock.on("connect", () => {
      for (let i = 0; i < commands.length; i += 1) {
        sock.write(`${JSON.stringify({ command: commands[i], request_id: i + 1 })}\n`);
      }
    });
    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const msg = JSON.parse(trimmed);
          if (typeof msg.request_id === "number") {
            results.set(msg.request_id, msg);
          }
        } catch { /* ignore non-json */ }
      }
      if (results.size >= commands.length) {
        clearTimeout(timer);
        try { sock.end(); } catch { /* ignore */ }
        done(results);
      }
    });
    sock.on("error", () => {
      clearTimeout(timer);
      done(null);
    });
  });
}

async function callActiveMpv(commands) {
  if (process.platform !== "win32") return null;
  for (const pipe of PIPES) {
    const res = await queryPipe(pipe, commands, 700);
    if (res && res.size > 0) return res;
  }
  return null;
}

async function getMpvRemoteStatus() {
  const caps = probeFfmpegCapabilities();
  const res = await callActiveMpv([
    ["get_property", "time-pos"],
    ["get_property", "duration"],
    ["get_property", "pause"],
    ["get_property", "volume"],
    ["get_property", "media-title"],
    ["get_property", "sub-visibility"],
  ]);
  if (!res) {
    return {
      ok: true,
      active: false,
      time: 0,
      duration: 0,
      paused: false,
      volume: 100,
      title: lastLaunchInfo.title || "",
      subVisible: true,
      captureAvailable: caps.available,
      nvenc: caps.nvenc,
      hasAudio: Boolean(caps.audioDevice),
    };
  }
  const time = Number(res.get(1)?.data);
  const duration = Number(res.get(2)?.data);
  const paused = res.get(3)?.data === true;
  const volume = Number(res.get(4)?.data);
  const title = String(res.get(5)?.data || lastLaunchInfo.title || "");
  const subVisible = res.get(6)?.data !== false;
  return {
    ok: true,
    active: true,
    time: Number.isFinite(time) ? time : 0,
    duration: Number.isFinite(duration) ? duration : 0,
    paused,
    volume: Number.isFinite(volume) ? volume : 100,
    title,
    subVisible,
    captureAvailable: caps.available,
    nvenc: caps.nvenc,
    hasAudio: Boolean(caps.audioDevice),
  };
}

async function launchMpvForMobile(userData, { url, title, referrer }) {
  const prefs = readWarmPrefs(userData);
  const body = {
    ...prefs,
    urls: [url],
    titles: [String(title || "影片")],
    fullscreen: true,
    autoplay: true,
    referrer: referrer || "https://mypikpak.com/",
  };
  const result = await mpvMod.play(body);
  if (result?.ok) {
    lastLaunchInfo = { title: String(title || "影片"), startedAt: Date.now() };
  }
  const caps = probeFfmpegCapabilities();
  return {
    ok: Boolean(result?.ok),
    message: result?.message || "",
    captureAvailable: caps.available,
    nvenc: caps.nvenc,
    hasAudio: Boolean(caps.audioDevice),
  };
}

async function controlMpvRemote(action, value) {
  if (action === "togglePause") {
    const res = await callActiveMpv([["cycle", "pause"]]);
    return { ok: Boolean(res) };
  }
  if (action === "seek") {
    const sec = Number(value);
    if (!Number.isFinite(sec) || sec < 0) return { ok: false };
    const res = await callActiveMpv([["seek", sec, "absolute"]]);
    return { ok: Boolean(res) };
  }
  if (action === "seekRel") {
    const delta = Number(value);
    if (!Number.isFinite(delta)) return { ok: false };
    const res = await callActiveMpv([["seek", delta, "relative"]]);
    return { ok: Boolean(res) };
  }
  if (action === "volume") {
    const vol = Math.max(0, Math.min(130, Number(value)));
    if (!Number.isFinite(vol)) return { ok: false };
    const res = await callActiveMpv([["set_property", "volume", vol]]);
    return { ok: Boolean(res) };
  }
  if (action === "toggleSub") {
    const res = await callActiveMpv([["cycle", "sub-visibility"]]);
    return { ok: Boolean(res) };
  }
  if (action === "nextSub") {
    const res = await callActiveMpv([["cycle", "sub"]]);
    return { ok: Boolean(res) };
  }
  if (action === "stop") {
    stopMpvCapture();
    const res = await callActiveMpv([["stop"]]);
    return { ok: Boolean(res) };
  }
  return { ok: false, message: "不支援的控制指令。" };
}

function stopMpvCapture() {
  const cur = activeCapture;
  activeCapture = null;
  if (!cur) return;
  try { cur.kill("SIGTERM"); } catch { /* ignore */ }
  setTimeout(() => {
    try { if (cur.exitCode == null) cur.kill("SIGKILL"); } catch { /* ignore */ }
  }, 1200);
}

function buildCaptureArgs(qualityId, caps) {
  const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS["1080p60"];
  const args = ["-hide_banner", "-loglevel", "error"];

  if (caps.ddagrab) {
    args.push(
      "-filter_complex",
      `ddagrab=framerate=${preset.fps}:draw_mouse=0,hwdownload,format=bgra,scale='min(${preset.width},iw)':-2:flags=fast_bilinear,format=yuv420p[vout]`,
    );
  } else {
    args.push(
      "-f", "gdigrab",
      "-framerate", String(preset.fps),
      "-draw_mouse", "0",
      "-i", "desktop",
      "-vf", `scale='min(${preset.width},iw)':-2:flags=fast_bilinear,format=yuv420p`,
    );
  }

  if (caps.audioDevice) {
    args.push("-f", "dshow", "-i", `audio=${caps.audioDevice}`);
  }

  if (caps.ddagrab) {
    args.push("-map", "[vout]");
    if (caps.audioDevice) args.push("-map", "0:a:0");
  }

  if (caps.nvenc) {
    args.push(
      "-c:v", "h264_nvenc",
      "-preset", "p4",
      "-tune", "ull",
      "-rc", "vbr",
      "-b:v", preset.bitrate,
      "-maxrate", preset.maxrate,
      "-bufsize", preset.bufsize,
      "-g", String(preset.fps * 2),
      "-bf", "0",
      "-profile:v", "high",
    );
  } else {
    args.push(
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-tune", "zerolatency",
      "-b:v", preset.bitrate,
      "-maxrate", preset.maxrate,
      "-bufsize", preset.bufsize,
      "-g", String(preset.fps * 2),
    );
  }

  if (caps.audioDevice) {
    args.push("-c:a", "aac", "-ac", "2", "-b:a", "192k");
  } else {
    args.push("-an");
  }

  args.push(
    "-movflags", "frag_keyframe+empty_moov+default_base_moof",
    "-f", "mp4",
    "pipe:1",
  );
  return args;
}

function streamMpvCapture(req, res, qualityId = "1080p60") {
  const ffmpeg = findFfmpeg();
  const caps = probeFfmpegCapabilities();
  if (!ffmpeg || !caps.available) {
    res.writeHead(501, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: false, message: "電腦端尚未安裝 FFmpeg，無法擷取 MPV 畫面。" }));
    return;
  }

  // Only allow one active live capture process at a time to protect GPU NVENC sessions
  stopMpvCapture();

  const args = buildCaptureArgs(qualityId, caps);
  res.writeHead(200, {
    "Content-Type": "video/mp4",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });

  const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  activeCapture = proc;

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (activeCapture === proc) activeCapture = null;
    try { proc.kill("SIGTERM"); } catch { /* ignore */ }
    setTimeout(() => {
      try { if (proc.exitCode == null) proc.kill("SIGKILL"); } catch { /* ignore */ }
    }, 1200);
  };

  proc.stdout.pipe(res);
  proc.on("error", () => {
    if (!res.headersSent) res.writeHead(502);
    res.end();
    cleanup();
  });
  proc.on("exit", () => {
    if (activeCapture === proc) activeCapture = null;
    if (!res.writableEnded) res.end();
  });
  req.on("close", cleanup);
  res.on("close", cleanup);
}

module.exports = {
  QUALITY_PRESETS,
  probeFfmpegCapabilities,
  buildCaptureArgs,
  getMpvRemoteStatus,
  launchMpvForMobile,
  controlMpvRemote,
  streamMpvCapture,
  stopMpvCapture,
};
