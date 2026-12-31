const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const mpvMod = require("./mpv.cjs");

const QUALITY_PRESETS = {
  "720p30": { id: "720p30", label: "省流 720p", width: 1280, height: 720, fps: 30, bitrate: "4M", maxrate: "5M", bufsize: "8M" },
  "1080p60": { id: "1080p60", label: "1080p 60fps", width: 1920, height: 1080, fps: 60, bitrate: "12M", maxrate: "16M", bufsize: "24M" },
  "1440p60": { id: "1440p60", label: "2K 60fps", width: 2560, height: 1440, fps: 60, bitrate: "20M", maxrate: "26M", bufsize: "40M" },
  "4k60": { id: "4k60", label: "4K 60fps", width: 3840, height: 2160, fps: 60, bitrate: "32M", maxrate: "42M", bufsize: "64M" },
};

const PIPES = ["\\\\.\\pipe\\mpvpipe", "\\\\.\\pipe\\phoenix-mpv", "\\\\.\\pipe\\phoenix-dock"];
const HLS_DIR = path.join(os.tmpdir(), "phoenix-mpv-hls");
const HLS_IDLE_MS = 45_000;

let cachedFfmpeg;
let cachedCaps = null;
let activeCapture = null;
let hlsSession = null;
let hlsSeq = 0;
let lastCaptureError = "";
let activeCaptureMode = "";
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

let lastValidLuaState = null;

function readLuaState() {
  try {
    const statePath = mpvMod.cmdPaths?.().state;
    if (!statePath || !fs.existsSync(statePath)) return null;
    const stat = fs.statSync(statePath);
    if (Date.now() - stat.mtimeMs > 8000) return null;
    const raw = fs.readFileSync(statePath, "utf8").trim();
    if (!raw) return lastValidLuaState;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      lastValidLuaState = parsed;
      return parsed;
    }
  } catch {
    // Transient mid-write read: return last valid snapshot if fresh
    return lastValidLuaState;
  }
  return null;
}

async function getMpvRemoteStatus() {
  const caps = probeFfmpegCapabilities();
  const base = {
    ok: true,
    captureAvailable: caps.available,
    nvenc: caps.nvenc,
    hasAudio: Boolean(caps.audioDevice),
    captureMode: activeCaptureMode,
    captureError: lastCaptureError,
  };

  const preferLua = Boolean(mpvMod.isSvpResident?.());
  if (preferLua) {
    const st = readLuaState();
    if (st) {
      return {
        ...base,
        active: Boolean(st.active),
        time: Number.isFinite(Number(st.time)) ? Number(st.time) : 0,
        duration: Number.isFinite(Number(st.duration)) ? Number(st.duration) : 0,
        paused: Boolean(st.paused),
        volume: Number.isFinite(Number(st.volume)) ? Number(st.volume) : 100,
        title: String(st.title || lastLaunchInfo.title || ""),
        subVisible: st.subVisible !== false,
      };
    }
  }

  const res = await callActiveMpv([
    ["get_property", "time-pos"],
    ["get_property", "duration"],
    ["get_property", "pause"],
    ["get_property", "volume"],
    ["get_property", "media-title"],
    ["get_property", "sub-visibility"],
  ]);
  if (res) {
    const time = Number(res.get(1)?.data);
    const duration = Number(res.get(2)?.data);
    const paused = res.get(3)?.data === true;
    const volume = Number(res.get(4)?.data);
    const title = String(res.get(5)?.data || lastLaunchInfo.title || "");
    const subVisible = res.get(6)?.data !== false;
    return {
      ...base,
      active: true,
      time: Number.isFinite(time) ? time : 0,
      duration: Number.isFinite(duration) ? duration : 0,
      paused,
      volume: Number.isFinite(volume) ? volume : 100,
      title,
      subVisible,
    };
  }

  const fallbackState = readLuaState();
  if (fallbackState) {
    return {
      ...base,
      active: Boolean(fallbackState.active),
      time: Number.isFinite(Number(fallbackState.time)) ? Number(fallbackState.time) : 0,
      duration: Number.isFinite(Number(fallbackState.duration)) ? Number(fallbackState.duration) : 0,
      paused: Boolean(fallbackState.paused),
      volume: Number.isFinite(Number(fallbackState.volume)) ? Number(fallbackState.volume) : 100,
      title: String(fallbackState.title || lastLaunchInfo.title || ""),
      subVisible: fallbackState.subVisible !== false,
    };
  }

  return {
    ...base,
    active: false,
    time: 0,
    duration: 0,
    paused: false,
    volume: 100,
    title: lastLaunchInfo.title || "",
    subVisible: true,
  };
}

async function launchMpvForMobile(userData, { url, title, referrer }) {
  // Reset any previous capture session so DXGI Desktop Duplication never holds a stale
  // swapchain handle across video/resolution/colorspace switches (which causes solid magenta).
  stopMpvCapture();
  const prefs = readWarmPrefs(userData);
  const body = {
    ...prefs,
    // Mobile HLS streams are 8-bit SDR BT.709; forcing SDR in MPV prevents Windows HDR /
    // 10-bit swapchain switches and NVIDIA True HDR d3d11vpp from causing magenta capture frames
    // while keeping SVP 60fps interpolation, shaders, RTX VSR, and AI subtitles active.
    hdr: false,
    nvidiaHdr: false,
    openHdr: false,
    mobileStream: true,
    urls: [url],
    titles: [String(title || "影片")],
    fullscreen: true,
    autoplay: true,
    referrer: referrer || "https://mypikpak.com/",
  };
  const result = await mpvMod.play(body);
  if (result?.ok) {
    lastLaunchInfo = { title: String(title || "影片"), startedAt: Date.now() };
    lastCaptureError = "";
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

async function dispatchMpvCommand(pipeCmd, luaCmd) {
  const preferLua = Boolean(mpvMod.isSvpResident?.());
  if (preferLua && typeof mpvMod.sendCmds === "function") {
    try {
      await mpvMod.sendCmds([luaCmd], { timeoutMs: 2000 });
      return true;
    } catch {
      // fall through to named pipe
    }
  }
  const pipeRes = await callActiveMpv([pipeCmd]);
  if (pipeRes) return true;
  if (!preferLua && typeof mpvMod.sendCmds === "function") {
    try {
      await mpvMod.sendCmds([luaCmd], { timeoutMs: 2000 });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function controlMpvRemote(action, value) {
  if (action === "togglePause") {
    const ok = await dispatchMpvCommand(["cycle", "pause"], ["cycle", "pause"]);
    return { ok };
  }
  if (action === "seek") {
    const sec = Number(value);
    if (!Number.isFinite(sec) || sec < 0) return { ok: false };
    const ok = await dispatchMpvCommand(["seek", sec, "absolute"], ["seek", String(sec), "absolute"]);
    return { ok };
  }
  if (action === "seekRel") {
    const delta = Number(value);
    if (!Number.isFinite(delta)) return { ok: false };
    const ok = await dispatchMpvCommand(["seek", delta, "relative"], ["seek", String(delta), "relative"]);
    return { ok };
  }
  if (action === "volume") {
    const vol = Math.max(0, Math.min(130, Number(value)));
    if (!Number.isFinite(vol)) return { ok: false };
    const ok = await dispatchMpvCommand(["set_property", "volume", vol], ["set", "volume", String(vol)]);
    return { ok };
  }
  if (action === "toggleSub") {
    const ok = await dispatchMpvCommand(["cycle", "sub-visibility"], ["cycle", "sub-visibility"]);
    return { ok };
  }
  if (action === "nextSub") {
    const ok = await dispatchMpvCommand(["cycle", "sub"], ["cycle", "sub"]);
    return { ok };
  }
  if (action === "stop") {
    stopMpvCapture();
    const ok = await dispatchMpvCommand(["stop"], ["stop"]);
    return { ok };
  }
  return { ok: false, message: "不支援的控制指令。" };
}

function killProc(proc) {
  if (!proc) return;
  try { proc.kill("SIGTERM"); } catch { /* ignore */ }
  setTimeout(() => {
    try { if (proc.exitCode == null) proc.kill("SIGKILL"); } catch { /* ignore */ }
  }, 1200);
}

function cleanHlsDir(dir = HLS_DIR) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const entry of fs.readdirSync(dir)) {
      if (/\.(m3u8|ts|tmp)$/i.test(entry)) {
        try { fs.unlinkSync(path.join(dir, entry)); } catch { /* ignore */ }
      }
    }
  } catch { /* ignore */ }
}

function stopHlsSession() {
  const cur = hlsSession;
  hlsSession = null;
  activeCaptureMode = "";
  if (!cur) return;
  cur.cancelled = true;
  if (cur.idleTimer) clearInterval(cur.idleTimer);
  killProc(cur.proc);
}

function stopMpvCapture() {
  stopHlsSession();
  const cur = activeCapture;
  activeCapture = null;
  killProc(cur);
}

function buildCaptureArgs(qualityId, caps, options = {}) {
  const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS["1080p60"];
  const format = options.format === "hls" ? "hls" : "mp4";
  const gop = format === "hls" ? preset.fps : preset.fps * 2;
  const args = ["-hide_banner", "-loglevel", "error"];

  if (caps.ddagrab) {
    args.push(
      "-init_hw_device", "d3d11va",
      "-filter_complex",
      `ddagrab=framerate=${preset.fps}:draw_mouse=0:output_fmt=bgra,hwdownload,format=bgra,scale='min(${preset.width},iw)':-2:flags=fast_bilinear:out_color_matrix=bt709:out_range=tv,format=yuv420p[vout]`,
    );
  } else {
    args.push(
      "-f", "gdigrab",
      "-framerate", String(preset.fps),
      "-draw_mouse", "0",
      "-i", "desktop",
      "-vf", `scale='min(${preset.width},iw)':-2:flags=fast_bilinear:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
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
      "-g", String(gop),
      "-bf", "0",
      "-forced-idr", "1",
      "-profile:v", "high",
      "-pix_fmt", "yuv420p",
    );
  } else {
    args.push(
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-tune", "zerolatency",
      "-b:v", preset.bitrate,
      "-maxrate", preset.maxrate,
      "-bufsize", preset.bufsize,
      "-g", String(gop),
      "-keyint_min", String(gop),
      "-sc_threshold", "0",
      "-profile:v", "main",
      "-pix_fmt", "yuv420p",
    );
  }

  // Explicit BT.709 SDR tags so iOS VideoToolbox never misreads color matrix/range
  args.push(
    "-colorspace", "bt709",
    "-color_primaries", "bt709",
    "-color_trc", "bt709",
    "-color_range", "tv",
  );

  if (caps.audioDevice) {
    args.push("-c:a", "aac", "-ac", "2", "-b:a", "192k");
  } else {
    args.push("-an");
  }

  if (format === "hls") {
    const dir = options.hlsDir || HLS_DIR;
    args.push(
      "-f", "hls",
      "-hls_time", "1",
      "-hls_list_size", "5",
      "-hls_delete_threshold", "2",
      "-hls_flags", "delete_segments+independent_segments+temp_file",
      "-hls_segment_filename", path.join(dir, "seg_%05d.ts"),
      path.join(dir, "index.m3u8"),
    );
  } else {
    args.push(
      "-movflags", "frag_keyframe+empty_moov+default_base_moof",
      "-f", "mp4",
      "pipe:1",
    );
  }
  return args;
}

function buildFallbackCandidates(caps, options = {}) {
  const forceGdi = options.captureMode === "gdi";
  const raw = [];
  if (!forceGdi && caps.ddagrab && caps.nvenc) {
    raw.push({ ddagrab: true, nvenc: true, audioDevice: caps.audioDevice || "", label: "ddagrab+nvenc" });
    if (caps.audioDevice) raw.push({ ddagrab: true, nvenc: true, audioDevice: "", label: "ddagrab+nvenc" });
  }
  if (caps.nvenc) {
    raw.push({ ddagrab: false, nvenc: true, audioDevice: caps.audioDevice || "", label: "gdigrab+nvenc" });
    if (caps.audioDevice) raw.push({ ddagrab: false, nvenc: true, audioDevice: "", label: "gdigrab+nvenc" });
  }
  if (caps.audioDevice) {
    raw.push({ ddagrab: false, nvenc: false, audioDevice: caps.audioDevice, label: "gdigrab+x264" });
  }
  raw.push({ ddagrab: false, nvenc: false, audioDevice: "", label: "gdigrab+x264" });

  const seen = new Set();
  return raw.filter((item) => {
    const key = `${item.ddagrab ? 1 : 0}:${item.nvenc ? 1 : 0}:${item.audioDevice ? 1 : 0}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function tryStartHlsCandidate(ffmpeg, qualityId, candidate, session) {
  return new Promise((resolve) => {
    if (session.cancelled) {
      resolve({ ok: false, error: "已取消串流。" });
      return;
    }
    cleanHlsDir(session.dir);
    const args = buildCaptureArgs(qualityId, candidate, { format: "hls", hlsDir: session.dir });
    const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    session.proc = proc;

    let stderr = "";
    let settled = false;
    let exited = false;
    let exitCode = null;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearInterval(poll);
      clearTimeout(timeout);
      resolve(result);
    };

    proc.stderr?.on("data", (chunk) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-1500);
    });
    proc.on("error", (err) => {
      exited = true;
      finish({ ok: false, error: err instanceof Error ? err.message : "無法啟動 FFmpeg。" });
    });
    proc.on("exit", (code) => {
      exited = true;
      exitCode = code;
      if (!settled) {
        finish({ ok: false, error: stderr.trim() || `FFmpeg 提前結束（code ${code ?? "?"}）` });
      } else if (hlsSession === session) {
        if (stderr.trim()) lastCaptureError = stderr.trim();
        hlsSession = null;
        activeCaptureMode = "";
      }
    });

    const playlistPath = path.join(session.dir, "index.m3u8");
    const poll = setInterval(() => {
      if (session.cancelled || exited) {
        finish({ ok: false, error: stderr.trim() || `FFmpeg 提前結束（code ${exitCode ?? "?"}）` });
        return;
      }
      try {
        const content = fs.readFileSync(playlistPath, "utf8");
        const segMatch = /seg_\d+\.ts/.exec(content);
        if (segMatch && fs.existsSync(path.join(session.dir, segMatch[0]))) {
          finish({ ok: true, mode: candidate.label });
        }
      } catch { /* waiting for first segment */ }
    }, 150);

    const timeout = setTimeout(() => {
      killProc(proc);
      finish({ ok: false, error: stderr.trim() || `等待畫面擷取逾時（${candidate.label}）。` });
    }, 6500);
  });
}

function ensureMpvHls(qualityId = "1080p60", rev = "", captureMode = "auto") {
  const normalizedQuality = QUALITY_PRESETS[qualityId] ? qualityId : "1080p60";
  const normalizedMode = captureMode === "gdi" ? "gdi" : "auto";
  const revKey = String(rev || "");
  if (
    hlsSession &&
    !hlsSession.cancelled &&
    hlsSession.qualityId === normalizedQuality &&
    hlsSession.captureMode === normalizedMode &&
    (!revKey || hlsSession.rev === revKey) &&
    (!hlsSession.proc || hlsSession.proc.exitCode === null)
  ) {
    hlsSession.lastAccess = Date.now();
    return hlsSession.readyPromise;
  }

  const ffmpeg = findFfmpeg();
  const caps = probeFfmpegCapabilities();
  if (!ffmpeg || !caps.available) {
    lastCaptureError = "電腦端尚未安裝 FFmpeg，無法擷取 MPV 畫面。";
    return Promise.resolve({ ok: false, error: lastCaptureError });
  }

  stopMpvCapture();
  lastCaptureError = "";

  const session = {
    id: ++hlsSeq,
    qualityId: normalizedQuality,
    captureMode: normalizedMode,
    rev: revKey,
    dir: HLS_DIR,
    proc: null,
    cancelled: false,
    lastAccess: Date.now(),
    idleTimer: null,
    readyPromise: null,
  };
  hlsSession = session;

  session.readyPromise = (async () => {
    const candidates = buildFallbackCandidates(caps, { captureMode: normalizedMode });
    let lastErr = "無法啟動畫面擷取。";
    for (const candidate of candidates) {
      if (session.cancelled || hlsSession !== session) {
        return { ok: false, error: "串流已切換。" };
      }
      const res = await tryStartHlsCandidate(ffmpeg, normalizedQuality, candidate, session);
      if (res.ok) {
        lastCaptureError = "";
        activeCaptureMode = res.mode || candidate.label;
        session.lastAccess = Date.now();
        session.idleTimer = setInterval(() => {
          if (hlsSession !== session) {
            clearInterval(session.idleTimer);
            return;
          }
          if (Date.now() - session.lastAccess > HLS_IDLE_MS) {
            stopHlsSession();
          }
        }, 10_000);
        return { ok: true, mode: activeCaptureMode };
      }
      lastErr = res.error || lastErr;
      killProc(session.proc);
      session.proc = null;
    }
    lastCaptureError = lastErr;
    if (hlsSession === session) stopHlsSession();
    return { ok: false, error: lastErr };
  })();

  return session.readyPromise;
}

async function serveMpvHlsPlaylist(req, res, qualityId = "1080p60", rev = "", captureMode = "auto") {
  const ready = await ensureMpvHls(qualityId, rev, captureMode);
  if (!ready.ok) {
    res.writeHead(502, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: false, message: ready.error || "無法啟動 MPV HLS 串流。" }));
    return;
  }
  if (hlsSession) hlsSession.lastAccess = Date.now();
  const playlistPath = path.join(HLS_DIR, "index.m3u8");
  let content = "";
  try {
    content = fs.readFileSync(playlistPath, "utf8");
  } catch {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: false, message: "串流播放清單尚未就緒，請稍候重試。" }));
    return;
  }
  res.writeHead(200, {
    "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
    "Cache-Control": "private, no-store, no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(content);
}

function serveMpvHlsSegment(req, res, filename) {
  if (!/^seg_\d+\.ts$/.test(filename)) {
    res.writeHead(400);
    res.end("bad segment");
    return;
  }
  if (hlsSession) hlsSession.lastAccess = Date.now();
  const full = path.join(HLS_DIR, filename);
  let stat;
  try {
    stat = fs.statSync(full);
  } catch {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": "video/mp2t",
    "Content-Length": stat.size,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  fs.createReadStream(full).pipe(res);
}

function streamMpvCapture(req, res, qualityId = "1080p60", captureMode = "auto") {
  const ffmpeg = findFfmpeg();
  const caps = probeFfmpegCapabilities();
  if (!ffmpeg || !caps.available) {
    res.writeHead(501, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: false, message: "電腦端尚未安裝 FFmpeg，無法擷取 MPV 畫面。" }));
    return;
  }

  // Only allow one active live capture process at a time to protect GPU NVENC sessions
  stopMpvCapture();
  lastCaptureError = "";

  const effectiveCaps = captureMode === "gdi" ? { ...caps, ddagrab: false } : caps;
  const args = buildCaptureArgs(qualityId, effectiveCaps, { format: "mp4" });
  activeCaptureMode = effectiveCaps.ddagrab && effectiveCaps.nvenc ? "ddagrab+nvenc" : effectiveCaps.nvenc ? "gdigrab+nvenc" : "gdigrab+x264";
  res.writeHead(200, {
    "Content-Type": "video/mp4",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });

  const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  activeCapture = proc;

  let stderr = "";
  proc.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk.toString("utf8")).slice(-1500);
  });

  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (activeCapture === proc) {
      activeCapture = null;
      activeCaptureMode = "";
    }
    killProc(proc);
  };

  proc.stdout.pipe(res);
  proc.on("error", (err) => {
    lastCaptureError = err instanceof Error ? err.message : "FFmpeg 執行失敗";
    if (!res.headersSent) res.writeHead(502);
    res.end();
    cleanup();
  });
  proc.on("exit", (code) => {
    if (code && stderr.trim()) lastCaptureError = stderr.trim();
    if (activeCapture === proc) {
      activeCapture = null;
      activeCaptureMode = "";
    }
    if (!res.writableEnded) res.end();
  });
  req.on("close", cleanup);
  res.on("close", cleanup);
}

module.exports = {
  QUALITY_PRESETS,
  probeFfmpegCapabilities,
  buildCaptureArgs,
  buildFallbackCandidates,
  getMpvRemoteStatus,
  launchMpvForMobile,
  controlMpvRemote,
  serveMpvHlsPlaylist,
  serveMpvHlsSegment,
  streamMpvCapture,
  stopMpvCapture,
};
