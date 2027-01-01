const { spawn } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { armAiSubs, stopAiSubs } = require("./ai-subs.cjs");
const winHelper = require("./win-helper.cjs");

const SVP_CANDIDATES = [
  "C:\\Program Files (x86)\\SVP 4\\mpv64\\mpv.exe",
  "C:\\Program Files\\SVP 4\\mpv64\\mpv.exe",
];

function mpvCandidates() {
  const list = [];
  if (process.env.PIANXIA_MPV) list.push(process.env.PIANXIA_MPV);
  list.push(...SVP_CANDIDATES);
  list.push(path.join(process.env.LOCALAPPDATA || "", "mpv", "mpv.exe"));
  const roots = [process.env.PROGRAMFILES || "C:\\Program Files", process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)"];
  for (const root of roots) list.push(path.join(root, "mpv", "mpv.exe"));
  list.push("mpv.exe");
  return list.filter((file, index) => file && list.indexOf(file) === index && (file === "mpv.exe" || fs.existsSync(file)));
}

function svpMpv() {
  for (const file of SVP_CANDIDATES) {
    if (fs.existsSync(file)) return file;
  }
  return "";
}

function svpDir() {
  const file = svpMpv();
  return file ? path.dirname(file) : "";
}

function svpInstalled() {
  return Boolean(svpDir());
}

function wantSvp(body) {
  if (!svpDir()) return false;
  if (Number(body?.pictureRev) >= 2 && body.interpolate === false) return false;
  return true;
}

function wantPicture(body) {
  return body?.pictureEnabled !== false;
}

function wantNvidiaSr(body) {
  if (!body || !wantPicture(body)) return false;
  if (body.superResolution === true) return true;
  if (body.superResolution === false) return false;
  if (body.nvidiaSr === true) return true;
  if (body.nvidiaSr === false) return false;
  if (Number(body.pictureRev) >= 2) return false;
  return true;
}

function wantNvidiaHdr(body) {
  if (!body || !wantPicture(body)) return false;
  return body.hdr !== undefined ? Boolean(body.hdr) : Boolean(body.nvidiaHdr);
}

function wantNvidia(body) {
  return wantNvidiaSr(body) || wantNvidiaHdr(body);
}

function findMpv(body) {
  if (wantSvp(body)) return svpMpv();
  const bundled = path.join(__dirname, "mpv", "mpv.exe");
  if (fs.existsSync(bundled)) return bundled;
  const env = process.env.PIANXIA_MPV;
  if (env && fs.existsSync(env)) return env;
  const svp = svpMpv();
  const other = mpvCandidates().find((file) => file !== svp);
  if (other) return other;
  return svp || "mpv.exe";
}

function scaleOf(scale) {
  if (scale === "bilinear") return "bilinear";
  if (scale === "spline36" || scale === "soft") return "spline36";
  if (scale === "lanczos") return "lanczos";
  if (scale === "ewa_lanczos" || scale === "ewa") return "ewa_lanczos";
  if (scale === "ewa_lanczossharp" || scale === "sharp" || scale === "sharper") return "ewa_lanczossharp";
  if (scale === "mitchell") return "mitchell";
  if (scale === "nnedi3") return "lanczos";
  return "";
}

function effectiveScale(body) {
  if (!wantPicture(body)) return "bilinear";
  if (wantNvidiaHdr(body) && (wantNvidiaSr(body) || body?.shader === "artcnn-ds-32")) return "bilinear";
  return scaleOf(body?.scale) || "bilinear";
}

function levelAt(level) {
  if (level === "low") return 0;
  if (level === "high") return 2;
  if (level === "ultra") return 3;
  return 1;
}

function pick(level, values) {
  return values[levelAt(level)] || values[1];
}

function debandIterations(level) {
  return pick(level, ["1", "1", "2", "3"]);
}

function debandThreshold(level) {
  return pick(level, ["48", "64", "80", "96"]);
}

function sharpenFilter(kind, level) {
  if (kind === "unsharp") return pick(level, ["unsharp=3:3:0.35:3:3:0.0", "unsharp=5:5:0.8:5:5:0.0", "unsharp=5:5:1.2:5:5:0.0", "unsharp=7:7:1.6:7:7:0.0"]);
  if (kind === "adaptive") return pick(level, ["unsharp=3:3:0.25:3:3:0.0", "unsharp=3:3:0.5:3:3:0.0", "unsharp=5:5:0.75:5:5:0.0", "unsharp=5:5:1.1:5:5:0.0"]);
  return "";
}

function denoiseFilter(kind, level) {
  if (kind === "hqdn3d") return `hqdn3d=${pick(level, ["1:1:1:1", "2:1:2:3", "4:3:6:6", "8:6:8:8"])}`;
  if (kind === "nlmeans") return `nlmeans=s=${pick(level, ["1", "3", "6", "10"])}:p=7:r=15`;
  if (kind === "anime4k") return `nlmeans=s=${pick(level, ["0.6", "1.2", "2.5", "4"])}:p=3:r=9`;
  return "";
}

function adaptiveFile(level) {
  const file = path.join(__dirname, "shaders", "adaptive-sharpen.glsl");
  if (!fs.existsSync(file)) return "";
  const height = pick(level, ["0.45", "0.8", "1.15", "1.6"]);
  const dest = path.join(os.tmpdir(), `phoenix-adaptive-${height}.glsl`);
  if (!fs.existsSync(dest)) {
    const src = fs.readFileSync(file, "utf8");
    fs.writeFileSync(dest, src.replace(/#define curve_height\s+[0-9.]+/, `#define curve_height ${height}`));
  }
  return dest.replace(/\\/g, "/");
}

function casFile(level) {
  const file = path.join(__dirname, "shaders", "cas-hdr.glsl");
  if (!fs.existsSync(file)) return "";
  const strength = pick(level, ["0.35", "0.60", "0.80", "1.00"]);
  const dest = path.join(os.tmpdir(), `phoenix-cas-${strength}.glsl`);
  if (!fs.existsSync(dest)) {
    const src = fs.readFileSync(file, "utf8");
    fs.writeFileSync(dest, src.replace(/#define SHARPENING\s+[0-9.]+/, `#define SHARPENING ${strength}`));
  }
  return dest.replace(/\\/g, "/");
}

function shaderCacheDir() {
  const dir = path.join(process.env.APPDATA || os.tmpdir(), "phoenix", "shader-cache");
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
  return dir.replace(/\\/g, "/");
}

function watchLaterDir() {
  const dir = path.join(process.env.APPDATA || os.tmpdir(), "phoenix", "watch-later");
  try { fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
  return dir.replace(/\\/g, "/");
}

function resumeArgs(body) {
  if (body?.rememberProgress === false) {
    return ["--save-position-on-quit=no", "--no-resume-playback"];
  }
  return [
    "--save-position-on-quit=yes",
    "--resume-playback=yes",
    `--watch-later-directory=${watchLaterDir()}`,
    "--watch-later-options=start",
  ];
}

function shaderFiles(body) {
  if (!wantPicture(body)) return [];
  const hdr = wantNvidiaHdr(body);
  const dir = path.join(__dirname, "shaders");
  const resolve = (names) => names
    .map((name) => (name.includes("/") || name.includes("\\") ? name : path.join(dir, name).replace(/\\/g, "/")))
    .filter((file) => fs.existsSync(file));
  if (hdr) {
    const hdrGroups = {
      artcnn: ["ArtCNN_C4F16_MAIN.glsl"],
      "artcnn-ds": ["ArtCNN_C4F16_DS_MAIN.glsl"],
      "artcnn-ds-32": ["ArtCNN_C4F32_DS_MAIN.glsl"],
      anime4k: ["Anime4K_Restore_CNN_VL.glsl", "Anime4K_Upscale_CNN_x2_VL.glsl", "Anime4K_AutoDownscalePre_x2.glsl", "Anime4K_AutoDownscalePre_x4.glsl", "Anime4K_Upscale_CNN_x2_M.glsl"],
    };
    const names = [...(hdrGroups[body?.shader] || [])];
    if (body?.sharpen === "cas") {
      const file = casFile(body.sharpenLevel);
      if (file) names.push(file);
    }
    return resolve(names);
  }
  const groups = {
    artcnn: ["ArtCNN_C4F16.glsl"],
    "artcnn-ds": ["ArtCNN_C4F16_DS.glsl"],
    "artcnn-ds-32": ["ArtCNN_C4F32_DS.glsl"],
    anime4k: ["Anime4K_Clamp_Highlights.glsl", "Anime4K_Restore_CNN_VL.glsl", "Anime4K_Upscale_CNN_x2_VL.glsl", "Anime4K_AutoDownscalePre_x2.glsl", "Anime4K_AutoDownscalePre_x4.glsl", "Anime4K_Upscale_CNN_x2_M.glsl"],
    krig: ["KrigBilateral.glsl"],
    cfl: ["CfL_Prediction.glsl"],
    ssim: ["SSimSuperRes.glsl"],
    ravu: ["ravu-lite-ar-r4.hook"],
  };
  const names = [];
  if (body.denoise === "nlmeans-lite") names.push("nlmeans_light.glsl");
  if (body.scale === "nnedi3") names.push("nnedi3-nns32-win8x6.hook");
  names.push(...(groups[body.shader] || []));
  if (body.sharpen === "cas") {
    const file = casFile(body.sharpenLevel);
    if (file) names.push(file);
  } else if (body.sharpen === "adaptive-sharpen") {
    const file = adaptiveFile(body.sharpenLevel);
    if (file) names.push(file);
  }
  return resolve(names);
}

function shaderAmount(shader) {
  if (shader === "low" || shader === "light") return "0.25";
  if (shader === "mid") return "0.45";
  if (shader === "high" || shader === "strong") return "0.7";
  if (shader === "ultra") return "1";
  return "";
}

function removeBorrowedDlls() {
  const dest = path.join(__dirname, "mpv");
  let names = [];
  try { names = fs.readdirSync(dest); } catch { return; }
  for (const name of names) {
    if (!/^(vapoursynth.*|vsscript.*|python\d.*)\.(dll|pyd)$/i.test(name)) continue;
    try { fs.unlinkSync(path.join(dest, name)); } catch { /* still in use */ }
  }
}

let envBody = null;

function playerEnv() {
  removeBorrowedDlls();
  if (!wantSvp(envBody)) return process.env;
  const dir = svpDir();
  if (!dir) return process.env;
  return {
    ...process.env,
    PATH: `${dir};${process.env.PATH || ""}`,
    PYTHONPATH: dir,
  };
}

function hwdecOf(svp = false) {
  return svp ? "d3d11va-copy" : "d3d11va";
}

function gpuApiOf(body) {
  if (body?.dlss5) return "d3d11";
  if (body.gpuApi === "vulkan") return "vulkan";
  if (body.gpuApi === "opengl") return "opengl";
  return "d3d11";
}

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PIKPAK_ORIGIN = "https://mypikpak.com";

function referrerFor(body, text) {
  const given = String(body?.referrer || "").trim();
  const custom = /^https:\/\/[^\s"]+$/i.test(given) && given.length < 300 ? given : "";
  if (custom) return custom;
  return /mypikpak\.(?:com|net|me)|pikpak\.me/i.test(text || "") ? "https://mypikpak.com/" : "";
}

function pikpakStream(text, referrer) {
  return /mypikpak\.(?:com|net|me)|pikpak\.me/i.test(`${text || ""}\n${referrer || ""}`);
}

function streamHeaders(body, playlistPath) {
  let text = "";
  try { text = fs.readFileSync(String(playlistPath || ""), "utf8"); } catch { text = ""; }
  if (!/https?:\/\//i.test(text)) return [];
  const referrer = referrerFor(body, text);
  const args = [`--user-agent=${BROWSER_UA}`];
  if (referrer) args.push(`--referrer=${referrer}`);
  if (pikpakStream(text, referrer)) args.push(`--http-header-fields=Origin: ${PIKPAK_ORIGIN}`);
  return args;
}

function bufferCmds(svp = false) {
  const cmds = [
    ["set", "hwdec", hwdecOf(svp)],
    ["set", "vd-lavc-dr", svp ? "no" : "yes"],
    ["set", "cache", "yes"],
    ["set", "demuxer-seekable-cache", "yes"],
    ["set", "demuxer-max-bytes", "512MiB"],
    ["set", "demuxer-max-back-bytes", "256MiB"],
    ["set", "demuxer-readahead-secs", "30"],
    ["set", "prefetch-playlist", "yes"],
    ["set", "framedrop", svp ? "vo" : "no"],
    ["set", "video-sync", "audio"],
  ];
  if (svp) cmds.push(["set", "hr-seek", "no"]);
  return cmds;
}

function headerCmds(body) {
  const urls = (Array.isArray(body?.urls) ? body.urls : []).map((item) => String(item || "")).join("\n");
  if (!/https?:\/\//i.test(urls)) return [];
  const referrer = referrerFor(body, urls);
  const cmds = [["set", "user-agent", BROWSER_UA]];
  if (referrer) cmds.push(["set", "referrer", referrer]);
  cmds.push(["set", "http-header-fields", pikpakStream(urls, referrer) ? `Origin: ${PIKPAK_ORIGIN}` : ""]);
  return cmds;
}

function buildArgs(body, playlistPath, safe) {
  if (!safe && wantSvp(body)) return svpPlayArgs(body, playlistPath);
  const picOn = !safe && wantPicture(body);
  const srOn = !safe && wantNvidiaSr(body);
  const hdr = !safe && wantNvidiaHdr(body);
  const gpuApi = gpuApiOf(body);
  const hwdec = hwdecOf();
  const args = [
    "--hwdec=" + hwdec,
    "--hwdec-codecs=all",
    `--vd-lavc-dr=${wantSvp(body) ? "no" : "yes"}`,
    `--gpu-api=${!safe && (hdr || srOn || (picOn && body.dlss5)) ? "d3d11" : gpuApi}`,
    `--vo=${wantSvp(body) ? "gpu" : (hdr || body.renderer !== "gpu" ? "gpu-next" : "gpu")}`,
    "--gpu-shader-cache=yes",
    `--gpu-shader-cache-dir=${shaderCacheDir()}`,
    "--priority=high",
    "--cache=yes",
    "--demuxer-seekable-cache=yes",
    "--demuxer-max-bytes=512MiB",
    "--demuxer-max-back-bytes=256MiB",
    "--demuxer-readahead-secs=30",
    "--prefetch-playlist=yes",
    "--framedrop=no",
    "--video-sync=audio",
    "--force-window=yes",
    "--focus-on=open",
    "--ontop=yes",
    "--no-terminal",
    "--term-osd=no",
    "--load-osd-console=no",
    "--input-doubleclick-time=0",
    `--input-ipc-server=${!safe && wantSvp(body) ? "mpvpipe" : "phoenix-mpv"}`,
    body.fullscreen === false ? "--no-fs" : "--fs",
    body.closeOnEnd ? "--keep-open=no" : "--keep-open=yes",
    body.autoplay === false ? "--pause=yes" : "--pause=no",
    ...resumeArgs(body),
    `--volume=${volumeOf(body)}`,
  ];
  const scale = picOn ? effectiveScale(body) : "";
  if (scale) args.push(`--scale=${scale}`);
  if (picOn && body.deband && body.deband !== "off") args.push("--deband=yes", `--deband-iterations=${debandIterations(body.deband)}`, `--deband-threshold=${debandThreshold(body.deband)}`);
  const sharp = !picOn || wantSvp(body) || hdr ? "" : sharpenFilter(body.sharpen, body.sharpenLevel);
  const noise = !picOn || wantSvp(body) || hdr ? "" : denoiseFilter(body.denoise, body.denoiseLevel);
  const vfs = [];
  const sr = path.join(__dirname, "phoenix-sr.lua").replace(/\\/g, "/");
  const useNvidia = !safe && fs.existsSync(sr) && (srOn || hdr || wantSvp(body));
  const nvidia = !safe ? nvidiaChain(body) : "";
  if (nvidia) vfs.push(`@phoenix-nv:${nvidia}`);
  if (noise) vfs.push(`@phoenix-denoise:${noise}`);
  if (sharp) vfs.push(`@phoenix-sharp:${sharp}`);
  if (vfs.length && !wantSvp(body)) args.push(`--vf=${vfs.join(",")}`);
  if (!wantSvp(body)) args.push("--no-config", "--load-scripts=no");
  args.push(hdr ? "--target-colorspace-hint=auto" : "--target-colorspace-hint=no");
  if (hdr) args.push("--inverse-tone-mapping=no");
  if (!safe && (wantSvp(body) || hdr || srOn || (picOn && body.dlss5))) args.push("--gpu-context=d3d11");
  const amount = !picOn ? "" : shaderAmount(body.shader);
  if (amount) args.push(`--sharpen=${amount}`);
  if (picOn) {
    for (const file of shaderFiles(body)) args.push(`--glsl-shader=${file}`);
  }
  const skin = path.join(__dirname, "phoenix-osc.lua").replace(/\\/g, "/");
  const opts = [`phoenix-osc-theme=${body.theme === "light" ? "light" : "dark"}`, `phoenix-osc-fullscreen=${body.fullscreen === false ? "no" : "yes"}`];
  if (!safe && fs.existsSync(skin)) args.push("--osc=no", "--osd-bar=no", `--script=${skin}`);
  if (useNvidia) {
    args.push(`--script=${sr}`);
    if (srOn) opts.push("phoenix-sr-on=yes");
    if (hdr) opts.push("phoenix-sr-hdr=yes");
    if (hdr || body.openHdr) opts.push("phoenix-sr-hold=yes");
    if (wantSvp(body)) opts.push("phoenix-sr-svp=yes");
  }
  if (!safe) args.push(`--script-opts=${opts.join(",")}`);
  args.push(...streamHeaders(body, playlistPath));
  args.push(`--playlist=${playlistPath}`);
  return args;
}

function mediaTargets(list) {
  return (Array.isArray(list) ? list : []).map((item) => {
    const raw = String(item || "").trim();
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.startsWith("\\\\")) return raw;
    return "";
  }).filter(Boolean).slice(0, 40);
}

function playlistLine(url) {
  return /^https?:\/\//i.test(url) ? url : url.replace(/\\/g, "/");
}

function writePlaylist(urls, titles, dir) {
  const file = path.join(dir, `pianxia-${Date.now()}.m3u`);
  const lines = ["#EXTM3U"];
  urls.forEach((url, index) => {
    const title = String(titles[index] || "影片").replace(/[\r\n]/g, " ");
    lines.push(`#EXTINF:-1,${title}`, playlistLine(url));
  });
  fs.writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
  return file.replace(/\\/g, "/");
}

let child = null;
const PIPE = "\\\\.\\pipe\\phoenix-mpv";
let playerPipe = PIPE;
let resident = null;
let chain = Promise.resolve();
let ipcSeq = 1;

function alive(proc) {
  return Boolean(proc && !proc.killed && proc.exitCode === null);
}

function ipc(command, timeout = 2500, pipe = PIPE) {
  const requestId = ipcSeq++;
  return new Promise((resolve, reject) => {
    const sock = net.connect(pipe);
    let buf = "";
    let done = false;
    const finish = (error, data) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sock.destroy();
      if (error) reject(error);
      else resolve(data);
    };
    const timer = setTimeout(() => finish(new Error("播放器沒有回應。")), timeout);
    sock.once("connect", () => sock.write(`${JSON.stringify({ command, request_id: requestId })}\n`));
    sock.on("data", (chunk) => {
      buf += chunk.toString();
      let index = buf.indexOf("\n");
      while (index >= 0) {
        const line = buf.slice(0, index).trim();
        buf = buf.slice(index + 1);
        index = buf.indexOf("\n");
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.request_id !== requestId) continue;
          if (msg.error === "success") finish(null, msg.data);
          else finish(new Error(msg.error || "指令失敗。"));
        } catch { /* not our line */ }
      }
    });
    sock.once("error", (error) => finish(error));
  });
}

async function tryIpc(command) {
  try { await ipc(command); } catch { /* this build ignored it */ }
}

function ipcBatch(items, timeout = 2500, pipe = PIPE) {
  const entries = (Array.isArray(items) ? items : [])
    .map((item) => (Array.isArray(item) ? { command: item, optional: false } : item))
    .filter((item) => item && Array.isArray(item.command) && item.command.length > 0);
  if (!entries.length) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    const sock = net.connect(pipe);
    const pending = new Map();
    const results = new Array(entries.length);
    const lines = [];
    entries.forEach((entry, index) => {
      const requestId = ipcSeq++;
      pending.set(requestId, { index, optional: Boolean(entry.optional) });
      lines.push(JSON.stringify({ command: entry.command, request_id: requestId }));
    });
    let buf = "";
    let done = false;
    const finish = (error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { sock.destroy(); } catch { /* already closed */ }
      if (error) reject(error);
      else resolve(results);
    };
    const timer = setTimeout(() => finish(new Error("播放器沒有回應。")), timeout);
    sock.once("connect", () => {
      sock.write(`${lines.join("\n")}\n`);
    });
    sock.on("data", (chunk) => {
      buf += chunk.toString();
      let index = buf.indexOf("\n");
      while (index >= 0) {
        const line = buf.slice(0, index).trim();
        buf = buf.slice(index + 1);
        index = buf.indexOf("\n");
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        const slot = pending.get(msg.request_id);
        if (!slot) continue;
        pending.delete(msg.request_id);
        if (msg.error === "success") {
          results[slot.index] = msg.data;
        } else if (!slot.optional) {
          finish(new Error(msg.error || "指令失敗。"));
          return;
        }
        if (pending.size === 0) {
          finish(null);
          return;
        }
      }
    });
    sock.once("error", (error) => finish(error));
  });
}

function residentMpv(body) {
  return findMpv(body);
}

function processKey(body) {
  const hdr = wantNvidiaHdr(body) ? "hdr" : "";
  const sr = wantNvidiaSr(body) ? "sr" : "";
  const dlss = wantPicture(body) && body?.dlss5
    ? ["dlss", body.dlaa === false ? "0" : "1", body.dlssNeural === false ? "0" : "1", body.dlssScale || "100", body.dlssPasses || "1", body.dlssStrength || "mid", body.dlssNetwork || "a", body.dlssMask ? "1" : "0"].join(":")
    : "";
  if (wantSvp(body)) return `${svpMpv()}|svp|${hdr}|${sr}|${dlss}`;
  const gpuApi = gpuApiOf(body || {});
  const vo = hdr || body?.renderer !== "gpu" ? "gpu-next" : "gpu";
  return `${residentMpv(body)}|${gpuApi}|${vo}|${sr}|${hdr}|${dlss}`;
}

function runtimeSignature(body) {
  const b = body || {};
  const svp = wantSvp(b);
  const picOn = wantPicture(b);
  return JSON.stringify([
    svp ? 1 : 0,
    picOn ? 1 : 0,
    picOn ? scaleOf(b.scale) : "",
    picOn ? (b.deband || "off") : "off",
    picOn ? (b.sharpen || "off") : "off",
    b.sharpenLevel || "mid",
    picOn ? (b.denoise || "off") : "off",
    b.denoiseLevel || "mid",
    wantNvidiaSr(b) ? 1 : 0,
    wantNvidiaHdr(b) ? 1 : 0,
    b.openHdr ? 1 : 0,
    picOn ? (b.shader || "off") : "off",
    b.fullscreen === false ? 0 : 1,
    b.closeOnEnd ? 1 : 0,
    b.autoplay === false ? 0 : 1,
    b.rememberProgress === false ? 0 : 1,
    b.theme === "light" ? "light" : "dark",
    b.mobileStream ? 1 : 0,
    svp ? svpShaderFiles(b) : shaderFiles(b),
  ]);
}

function headerSignature(body) {
  const cmds = headerCmds(body);
  return cmds.length ? JSON.stringify(cmds) : "";
}

function cmdPaths() {
  const dir = os.tmpdir();
  return {
    file: path.join(dir, "phoenix-cmd.json").replace(/\\/g, "/"),
    ack: path.join(dir, "phoenix-cmd-ack.txt").replace(/\\/g, "/"),
    ready: path.join(dir, "phoenix-mpv-ready.txt").replace(/\\/g, "/"),
    state: path.join(dir, "phoenix-mpv-state.json").replace(/\\/g, "/"),
  };
}

function isSvpResident() {
  return Boolean(resident && alive(resident.proc) && resident.svp);
}

function svpShaderFiles(body) {
  if (!wantPicture(body)) return [];
  const hdr = wantNvidiaHdr(body);
  const dir = path.join(__dirname, "shaders");
  const files = [];
  const pushFile = (entry) => {
    if (!entry) return;
    const resolved = entry.includes("/") || entry.includes("\\") ? entry : path.join(dir, entry).replace(/\\/g, "/");
    if (fs.existsSync(resolved) && !files.includes(resolved)) files.push(resolved);
  };
  if (hdr) {
    const hdrGroups = {
      artcnn: ["ArtCNN_C4F16_MAIN.glsl"],
      "artcnn-ds": ["ArtCNN_C4F16_DS_MAIN.glsl"],
      "artcnn-ds-32": ["ArtCNN_C4F32_DS_MAIN.glsl"],
      anime4k: ["Anime4K_Restore_CNN_VL.glsl", "Anime4K_Upscale_CNN_x2_VL.glsl", "Anime4K_AutoDownscalePre_x2.glsl", "Anime4K_AutoDownscalePre_x4.glsl", "Anime4K_Upscale_CNN_x2_M.glsl"],
    };
    for (const name of hdrGroups[body?.shader] || []) pushFile(name);
    if (body?.sharpen === "cas") {
      pushFile(casFile(body.sharpenLevel) || "cas-hdr.glsl");
    }
    return files;
  }
  const deband = body?.deband;
  if (deband === undefined ? true : deband !== "off") {
    pushFile("hdeband.glsl");
  }
  const groups = {
    artcnn: ["ArtCNN_C4F16.glsl"],
    "artcnn-ds": ["ArtCNN_C4F16_DS.glsl"],
    "artcnn-ds-32": ["ArtCNN_C4F32_DS.glsl"],
    anime4k: ["Anime4K_Clamp_Highlights.glsl", "Anime4K_Restore_CNN_VL.glsl", "Anime4K_Upscale_CNN_x2_VL.glsl", "Anime4K_AutoDownscalePre_x2.glsl", "Anime4K_AutoDownscalePre_x4.glsl", "Anime4K_Upscale_CNN_x2_M.glsl"],
  };
  for (const name of groups[body?.shader] || []) pushFile(name);
  if (body?.sharpen === "cas") {
    pushFile(casFile(body.sharpenLevel) || "cas-hdr.glsl");
  } else if (body?.sharpen === "adaptive-sharpen" || body?.sharpen === "adaptive" || body?.sharpen === "unsharp") {
    pushFile(adaptiveFile(body.sharpenLevel) || "adaptive-sharpen.glsl");
  }
  return files;
}

function svpRenderArgs(body) {
  const hdr = wantNvidiaHdr(body);
  const picOn = wantPicture(body);
  const sr = wantNvidiaSr(body);
  const heavyShader = picOn && (body?.shader === "artcnn" || body?.shader === "artcnn-ds" || body?.shader === "artcnn-ds-32");
  const args = [
    "--vo=gpu-next",
    "--gpu-api=d3d11",
    "--gpu-context=d3d11",
    "--gpu-shader-cache=yes",
    `--gpu-shader-cache-dir=${shaderCacheDir()}`,
    "--scaler-resizes-only=yes",
    "--deband=no",
    `--target-colorspace-hint=${hdr ? "auto" : "no"}`,
    ...(hdr ? ["--inverse-tone-mapping=no"] : []),
    ...(hdr && (sr || heavyShader) ? ["--cscale=bilinear", "--dscale=bilinear", "--dither=no", "--swapchain-depth=4"] : []),
    "--target-prim=auto",
    "--target-trc=auto",
    "--d3d11-output-format=auto",
  ];
  if (picOn) {
    const scale = effectiveScale(body);
    if (scale) args.push(`--scale=${scale}`);
    const amount = shaderAmount(body?.shader);
    if (amount) args.push(`--sharpen=${amount}`);
  }
  for (const file of svpShaderFiles(body)) args.push(`--glsl-shader=${file}`);
  return args;
}

function svpPictureScript(body) {
  const args = [];
  const opts = [];
  const sr = path.join(__dirname, "phoenix-sr.lua").replace(/\\/g, "/");
  if (!fs.existsSync(sr)) return { args, opts };
  args.push(`--script=${sr}`);
  opts.push("phoenix-sr-svp=yes");
  if (wantNvidiaSr(body)) opts.push("phoenix-sr-on=yes");
  if (wantNvidiaHdr(body)) opts.push("phoenix-sr-hdr=yes");
  if (wantNvidiaHdr(body) || body?.openHdr) opts.push("phoenix-sr-hold=yes");
  return { args, opts };
}

function svpPlayArgs(body, playlistPath) {
  const picture = svpPictureScript(body);
  const skin = path.join(__dirname, "phoenix-osc.lua").replace(/\\/g, "/");
  const opts = [
    `phoenix-osc-theme=${body.theme === "light" ? "light" : "dark"}`,
    `phoenix-osc-fullscreen=${body.fullscreen === false ? "no" : "yes"}`,
    "phoenix-osc-svp=yes",
    ...picture.opts,
  ];
  const args = [
    "--input-ipc-server=mpvpipe",
    "--hwdec=" + hwdecOf(true),
    "--d3d11va-zero-copy=yes",
    "--hwdec-codecs=all",
    "--vd-lavc-dr=no",
    "--hr-seek=no",
    "--hr-seek-framedrop=no",
    ...resumeArgs(body),
    "--cache=yes",
    "--demuxer-seekable-cache=yes",
    "--demuxer-max-bytes=512MiB",
    "--demuxer-max-back-bytes=256MiB",
    "--demuxer-readahead-secs=30",
    "--prefetch-playlist=yes",
    "--framedrop=vo",
    "--video-sync=audio",
    "--force-window=yes",
    "--focus-on=open",
    "--ontop=yes",
    "--no-terminal",
    "--input-doubleclick-time=0",
    body.fullscreen === false ? "--no-fs" : "--fs",
    body.closeOnEnd ? "--keep-open=no" : "--keep-open=yes",
    body.autoplay === false ? "--pause=yes" : "--pause=no",
    ...svpRenderArgs(body),
  ];
  if (fs.existsSync(skin)) args.push("--osc=no", "--osd-bar=no", `--script=${skin}`);
  args.push(...picture.args);
  if (opts.length) args.push(`--script-opts=${opts.join(",")}`);
  args.push(...streamHeaders(body, playlistPath));
  args.push(`--playlist=${playlistPath}`);
  return args;
}

function svpIdleArgs(body) {
  const cmd = path.join(__dirname, "phoenix-cmd.lua").replace(/\\/g, "/");
  const skin = path.join(__dirname, "phoenix-osc.lua").replace(/\\/g, "/");
  const picture = svpPictureScript(body);
  const args = [
    "--idle=yes",
    "--force-window=no",
    "--keep-open=yes",
    "--input-ipc-server=mpvpipe",
    "--hwdec=" + hwdecOf(true),
    "--d3d11va-zero-copy=yes",
    "--hwdec-codecs=all",
    "--vd-lavc-dr=no",
    "--hr-seek=no",
    "--hr-seek-framedrop=no",
    ...resumeArgs(body),
    "--cache=yes",
    "--demuxer-seekable-cache=yes",
    "--demuxer-max-bytes=512MiB",
    "--demuxer-max-back-bytes=256MiB",
    "--demuxer-readahead-secs=30",
    "--prefetch-playlist=yes",
    "--framedrop=vo",
    "--video-sync=audio",
    "--focus-on=open",
    "--no-terminal",
    "--input-doubleclick-time=0",
    "--term-osd=no",
    ...svpRenderArgs(body),
  ];
  const opts = ["phoenix-osc-svp=yes"];
  if (fs.existsSync(skin)) args.push("--osc=no", "--osd-bar=no", `--script=${skin}`);
  if (fs.existsSync(cmd)) {
    const pipes = cmdPaths();
    args.push(`--script=${cmd}`);
    opts.push(`phoenix-cmd-file=${pipes.file}`, `phoenix-cmd-ack=${pipes.ack}`, `phoenix-cmd-ready=${pipes.ready}`, `phoenix-cmd-state=${pipes.state}`);
  }
  args.push(...picture.args);
  opts.push(...picture.opts);
  if (opts.length) args.push(`--script-opts=${opts.join(",")}`);
  return args;
}

function idleArgs(body, pipeName) {
  if (wantSvp(body)) return svpIdleArgs(body);
  const picOn = wantPicture(body);
  const srOn = wantNvidiaSr(body);
  const hdr = wantNvidiaHdr(body);
  const svp = wantSvp(body);
  const pipe = pipeName || (svp ? "mpvpipe" : "phoenix-mpv");
  const gpuApi = svp ? "d3d11" : gpuApiOf(body || {});
  const vo = svp ? "gpu" : (hdr || body?.renderer !== "gpu" ? "gpu-next" : "gpu");
  const skin = path.join(__dirname, "phoenix-osc.lua").replace(/\\/g, "/");
  const sr = path.join(__dirname, "phoenix-sr.lua").replace(/\\/g, "/");
  const cmd = path.join(__dirname, "phoenix-cmd.lua").replace(/\\/g, "/");
  const nvidia = nvidiaChain(body);
  const args = [
    "--idle=yes",
    "--force-window=no",
    "--keep-open=yes",
    `--hwdec=${hwdecOf(svp)}`,
    "--hwdec-codecs=all",
    `--vd-lavc-dr=${svp ? "no" : "yes"}`,
    `--gpu-api=${hdr || srOn || (picOn && body?.dlss5) ? "d3d11" : gpuApi}`,
    ...(svp || hdr || srOn || (picOn && body?.dlss5) ? ["--gpu-context=d3d11"] : []),
    `--vo=${vo}`,
    "--gpu-shader-cache=yes",
    `--gpu-shader-cache-dir=${shaderCacheDir()}`,
    "--priority=high",
    "--cache=yes",
    "--demuxer-seekable-cache=yes",
    "--demuxer-max-bytes=512MiB",
    "--demuxer-max-back-bytes=256MiB",
    "--demuxer-readahead-secs=30",
    "--prefetch-playlist=yes",
    "--focus-on=open",
    "--ontop=yes",
    "--no-terminal",
    "--term-osd=no",
    "--load-osd-console=no",
    "--input-doubleclick-time=0",
    `--input-ipc-server=${pipe}`,
    "--osc=no",
    "--osd-bar=no",
    "--scaler-resizes-only=yes",
    "--dscale=mitchell",
    "--interpolation=no",
    "--framedrop=no",
    "--video-sync=audio",
  ];
  if (!svp) args.push("--no-config", "--load-scripts=no");
  args.push(hdr ? "--target-colorspace-hint=auto" : "--target-colorspace-hint=no");
  if (hdr) args.push("--inverse-tone-mapping=no");
  if (hdr && srOn) args.push("--cscale=bilinear", "--dscale=bilinear", "--dither=no", "--swapchain-depth=4");
  if (nvidia && !svp) args.push(`--vf=@phoenix-nv:${nvidia}`);
  if (!svp && gpuApi === "d3d11") args.push("--d3d11-sync-interval=1");
  const opts = [];
  if (fs.existsSync(skin)) args.push(`--script=${skin}`);
  if (fs.existsSync(sr)) {
    args.push(`--script=${sr}`);
    if (srOn) opts.push("phoenix-sr-on=yes");
    if (hdr) opts.push("phoenix-sr-hdr=yes");
    if (hdr || (body && body.openHdr)) opts.push("phoenix-sr-hold=yes");
    if (svp) opts.push("phoenix-sr-svp=yes");
  }
  if (svp && fs.existsSync(cmd)) {
    const pipes = cmdPaths();
    args.push(`--script=${cmd}`);
    opts.push(`phoenix-cmd-file=${pipes.file}`, `phoenix-cmd-ack=${pipes.ack}`, `phoenix-cmd-ready=${pipes.ready}`, `phoenix-cmd-state=${pipes.state}`);
  }
  if (opts.length) args.push(`--script-opts=${opts.join(",")}`);
  return args;
}

async function waitFile(file, proc, timeoutMs = 4000, requireFile = false) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (proc && !alive(proc)) return false;
    if (fs.existsSync(file)) return true;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  if (requireFile) return false;
  return proc ? alive(proc) : false;
}

function runtimeList(body, svp = wantSvp(body)) {
  const lead = bufferCmds(svp).concat(headerCmds(body));
  const picOn = wantPicture(body);
  const srOn = wantNvidiaSr(body);
  const hdrOn = wantNvidiaHdr(body);
  const holdOn = hdrOn || Boolean(body?.openHdr);
  if (svp) {
    const scale = effectiveScale(body);
    const list = lead.concat([
      ["set", "fullscreen", body.fullscreen === false ? "no" : "yes"],
      ["set", "keep-open", body.closeOnEnd ? "no" : "yes"],
      ["set", "pause", body.autoplay === false ? "yes" : "no"],
      ["set", "save-position-on-quit", body.rememberProgress === false ? "no" : "yes"],
      ["set", "resume-playback", body.rememberProgress === false ? "no" : "yes"],
      ["set", "ontop", "yes"],
      ["set", "deband", "no"],
      ["set", "sharpen", picOn ? (shaderAmount(body?.shader) || "0") : "0"],
      ["set", "target-colorspace-hint", hdrOn ? "auto" : "no"],
      ["set", "target-prim", body.mobileStream ? "bt.709" : "auto"],
      ["set", "target-trc", body.mobileStream ? "bt.1886" : "auto"],
      ["set", "d3d11-output-format", body.mobileStream ? "rgba8" : "auto"],
      ["script-message", "phoenix-theme", body.theme === "light" ? "light" : "dark"],
    ]);
    if (hdrOn) list.push(["set", "inverse-tone-mapping", "no"]);
    if (scale) list.push(["set", "scale", scale]);
    list.push(["script-message", "phoenix-sr", srOn ? "yes" : "no", hdrOn ? "yes" : "no", holdOn ? "yes" : "no", body.mobileStream ? "yes" : "no"]);
    list.push(["script-message", "phoenix-picture", JSON.stringify({
      shaders: svpShaderFiles(body),
      sharp: "",
      noise: picOn && !hdrOn ? denoiseFilter(body.denoise, body.denoiseLevel) : "",
      nvidia: nvidiaChain(body),
    })]);
    return list;
  }
  const list = lead.slice();
  const scale = effectiveScale(body);
  if (scale) list.push(["set", "scale", scale]);
  if (picOn && body.deband && body.deband !== "off") {
    list.push(["set", "deband", "yes"]);
    list.push(["set", "deband-iterations", debandIterations(body.deband)]);
    list.push(["set", "deband-threshold", debandThreshold(body.deband)]);
  } else list.push(["set", "deband", "no"]);
  const vfs = [];
  const sharp = picOn && !hdrOn ? sharpenFilter(body.sharpen, body.sharpenLevel) : "";
  const noise = picOn && !hdrOn ? denoiseFilter(body.denoise, body.denoiseLevel) : "";
  const nvidia = nvidiaChain(body);
  if (nvidia) vfs.push(`@phoenix-nv:${nvidia}`);
  if (noise) vfs.push(`@phoenix-denoise:${noise}`);
  if (sharp) vfs.push(`@phoenix-sharp:${sharp}`);
  if (!wantSvp(body)) list.push(["set", "vf", vfs.join(",")]);
  list.push(["set", "sharpen", picOn ? (shaderAmount(body.shader) || "0") : "0"]);
  list.push(["change-list", "glsl-shaders", "clr", ""]);
  for (const file of shaderFiles(body)) list.push(["change-list", "glsl-shaders", "append", file]);
  list.push(["set", "fullscreen", body.fullscreen === false ? "no" : "yes"]);
  list.push(["set", "keep-open", body.closeOnEnd ? "no" : "yes"]);
  list.push(["set", "pause", body.autoplay === false ? "yes" : "no"]);
  list.push(["set", "save-position-on-quit", body.rememberProgress === false ? "no" : "yes"]);
  list.push(["set", "resume-playback", body.rememberProgress === false ? "no" : "yes"]);
  list.push(["set", "framedrop", "no"]);
  list.push(["set", "video-sync", "audio"]);
  list.push(["set", "target-colorspace-hint", hdrOn ? "auto" : "no"]);
  if (hdrOn) list.push(["set", "inverse-tone-mapping", "no"]);
  list.push(["set", "target-prim", body.mobileStream ? "bt.709" : "auto"]);
  list.push(["set", "target-trc", body.mobileStream ? "bt.1886" : "auto"]);
  list.push(["set", "d3d11-output-format", body.mobileStream ? "rgba8" : "auto"]);
  list.push(["script-message", "phoenix-theme", body.theme === "light" ? "light" : "dark"]);
  list.push(["script-message", "phoenix-sr", srOn ? "yes" : "no", hdrOn ? "yes" : "no", holdOn ? "yes" : "no", body.mobileStream ? "yes" : "no"]);
  if (wantSvp(body)) {
    list.push(["script-message", "phoenix-picture", JSON.stringify({
      shaders: shaderFiles(body),
      sharp,
      noise,
      nvidia,
    })]);
  }
  return list;
}

function nvidiaChain(body) {
  const sr = wantNvidiaSr(body);
  const hdr = wantNvidiaHdr(body);
  if (!sr && !hdr) return "";
  const parts = [];
  if (sr) parts.push("scaling-mode=nvidia");
  if (hdr) parts.push("nvidia-true-hdr=yes");
  return `d3d11vpp=${parts.join(":")}`;
}

let cmdQueue = Promise.resolve();

async function sendCmdsNow(list, options = {}) {
  const pipes = options.paths || cmdPaths();
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 4000;
  const proc = options.proc !== undefined ? options.proc : (resident?.proc || null);
  const id = String(++ipcSeq);
  try { fs.unlinkSync(pipes.ack); } catch { /* none yet */ }
  const temp = `${pipes.file}.${id}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ id, list }));
  fs.renameSync(temp, pipes.file);
  const ok = await waitFile(pipes.ack, proc, timeoutMs, true);
  if (!ok) throw new Error("播放器沒有回應。");
  const got = fs.readFileSync(pipes.ack, "utf8").trim();
  if (got !== id) throw new Error("播放器沒有回應。");
  return id;
}

function sendCmds(list, options) {
  const run = cmdQueue.then(() => sendCmdsNow(list, options));
  cmdQueue = run.then(() => {}).catch(() => {});
  return run;
}

async function waitReady(proc) {
  const start = Date.now();
  while (Date.now() - start < 4000) {
    if (!alive(proc)) return false;
    try {
      await ipc(["get_version"], 250);
      return true;
    } catch { /* pipe not up yet */ }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return alive(proc);
}

function pipeBusy(name) {
  return new Promise((resolve) => {
    const sock = net.connect(name);
    let settled = false;
    const finish = (busy) => {
      if (settled) return;
      settled = true;
      try { sock.destroy(); } catch { /* already closed */ }
      resolve(busy);
    };
    sock.once("connect", () => finish(true));
    sock.once("error", () => finish(false));
    setTimeout(() => finish(false), 200);
  });
}

async function releasePipe(name) {
  if (!(await pipeBusy(name))) return;
  await new Promise((resolve) => {
    const sock = net.connect(name);
    const done = () => { try { sock.destroy(); } catch { /* already closed */ } resolve(); };
    sock.once("connect", () => {
      try { sock.write(`${JSON.stringify({ command: ["quit"] })}\n`); } catch { /* ignored */ }
      setTimeout(done, 250);
    });
    sock.once("error", done);
    setTimeout(done, 400);
  });
}

function startResident(mpv, args) {
  return spawn(mpv, args, {
    cwd: path.dirname(mpv),
    env: playerEnv(),
    windowsHide: false,
    stdio: "ignore",
  });
}
async function stopProcess() {
  await stopDock();
  const proc = resident && resident.proc;
  resident = null;
  if (!proc) {
    await tryIpc(["quit"]);
    return;
  }
  const gone = new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { proc.kill(); } catch { /* already gone */ }
      resolve();
    }, 600);
    proc.once("exit", () => { clearTimeout(timer); resolve(); });
  });
  await tryIpc(["quit"]);
  await gone;
}

async function ensureNow(body, options = {}) {
  envBody = body || null;
  const key = processKey(body);
  const svp = wantSvp(body);
  const needHdr = wantNvidiaHdr(body);
  const hdrReady = Boolean(options?.hdrReady);
  const forceRestart = Boolean(options?.forceRestart);
  if (!forceRestart && resident && resident.key === key && alive(resident.proc) && (!needHdr || resident.hdrReady)) {
    if (svp) return resident;
    try {
      await ipc(["get_version"], 300);
      return resident;
    } catch { /* pipe died */ }
  }
  await stopProcess();
  const mpv = residentMpv(body);
  if (svp) await releasePipe("\\\\.\\pipe\\mpvpipe");
  const ready = svp ? cmdPaths().ready : "";
  if (ready) { try { fs.unlinkSync(ready); } catch { /* none yet */ } }
  let proc;
  try {
    proc = startResident(mpv, idleArgs(body, svp ? "mpvpipe" : "phoenix-mpv"));
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "沒有啟動。");
  }
  const track = (next) => {
    resident = { proc: next, key, mpv, svp, runtimeSig: "", headerSig: "", playedOnce: false, hdrReady };
    next.once("exit", () => {
      if (resident && resident.proc === next) resident = null;
    });
  };
  track(proc);
  if (!svp) {
    if (!(await waitReady(proc))) throw new Error("播放器沒有留在背景。");
    return resident;
  }
  let up = await waitFile(ready, proc);
  if (!up || !alive(proc)) {
    try { proc.kill(); } catch { /* already gone */ }
    await releasePipe("\\\\.\\pipe\\mpvpipe");
    const start = Date.now();
    while (Date.now() - start < 1500 && (await pipeBusy("\\\\.\\pipe\\mpvpipe"))) {
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    try { fs.unlinkSync(ready); } catch { /* none yet */ }
    proc = startResident(mpv, idleArgs(body, "mpvpipe"));
    track(proc);
    up = await waitFile(ready, proc);
  }
  if (!up || !alive(proc)) throw new Error("播放器沒有留在背景。");
  return resident;
}

function ensure(body, options) {
  const run = chain.then(() => ensureNow(body, options));
  chain = run.then(() => {}).catch(() => {});
  return run;
}

async function svpFilters() {
  try {
    const value = await ipc(["get_property", "vf"], 400);
    const rows = Array.isArray(value) ? value : [];
    return rows.filter((item) => /vapoursynth|svp/i.test(`${item?.name || ""} ${item?.label || ""}`)).map((item) => {
      const label = item.label ? `@${item.label}:` : "";
      const params = item.params && typeof item.params === "object"
        ? Object.entries(item.params).map(([key, entry]) => `${key}=${entry}`).join(":")
        : "";
      return `${label}${item.name}${params ? `=${params}` : ""}`;
    });
  } catch {
    return [];
  }
}

function buildRuntimeBatch(body, keptSvpFilters = [], includeHeaders = true) {
  const cmds = [];
  const push = (command) => cmds.push({ command, optional: true });
  const picOn = wantPicture(body);
  const srOn = wantNvidiaSr(body);
  const hdrOn = wantNvidiaHdr(body);
  const holdOn = hdrOn || Boolean(body?.openHdr);
  const scale = effectiveScale(body);
  if (scale) push(["set_property", "scale", scale]);
  if (picOn && body.deband && body.deband !== "off") {
    push(["set_property", "deband", "yes"]);
    push(["set_property", "deband-iterations", Number(debandIterations(body.deband))]);
    push(["set_property", "deband-threshold", Number(debandThreshold(body.deband))]);
  } else {
    push(["set_property", "deband", "no"]);
  }
  const vfs = [];
  const sharp = picOn && !hdrOn ? sharpenFilter(body.sharpen, body.sharpenLevel) : "";
  const noise = picOn && !hdrOn ? denoiseFilter(body.denoise, body.denoiseLevel) : "";
  const nvChain = nvidiaChain(body);
  if (nvChain) vfs.push(`@phoenix-nv:${nvChain}`);
  if (noise) vfs.push(`@phoenix-denoise:${noise}`);
  if (sharp) vfs.push(`@phoenix-sharp:${sharp}`);
  push(["set_property", "vf", [...keptSvpFilters, ...vfs].filter(Boolean).join(",")]);
  push(["set_property", "sharpen", picOn ? (shaderAmount(body.shader) || "0") : "0"]);
  push(["change-list", "glsl-shaders", "clr", ""]);
  for (const file of shaderFiles(body)) push(["change-list", "glsl-shaders", "append", file]);
  push(["set_property", "fullscreen", body.fullscreen === false ? "no" : "yes"]);
  push(["set_property", "keep-open", body.closeOnEnd ? "no" : "yes"]);
  push(["set_property", "pause", body.autoplay === false ? "yes" : "no"]);
  push(["set_property", "save-position-on-quit", body.rememberProgress === false ? "no" : "yes"]);
  push(["set_property", "resume-playback", body.rememberProgress === false ? "no" : "yes"]);
  push(["set_property", "framedrop", "no"]);
  push(["set_property", "video-sync", "audio"]);
  push(["set_property", "hwdec", hwdecOf()]);
  push(["set_property", "vd-lavc-dr", "yes"]);
  push(["set_property", "cache", "yes"]);
  push(["set_property", "demuxer-seekable-cache", "yes"]);
  push(["set_property", "demuxer-max-bytes", "512MiB"]);
  push(["set_property", "demuxer-max-back-bytes", "256MiB"]);
  push(["set_property", "demuxer-readahead-secs", "30"]);
  push(["set_property", "prefetch-playlist", "yes"]);
  if (includeHeaders) {
    for (const cmd of headerCmds(body)) push(["set_property", cmd[1], cmd[2]]);
  }
  push(["set_property", "target-colorspace-hint", hdrOn ? "auto" : "no"]);
  if (hdrOn) push(["set_property", "inverse-tone-mapping", "no"]);
  push(["set_property", "target-prim", "auto"]);
  push(["set_property", "target-trc", "auto"]);
  push(["set_property", "d3d11-output-format", "auto"]);
  push(["script-message", "phoenix-theme", body.theme === "light" ? "light" : "dark"]);
  push(["script-message", "phoenix-sr", srOn ? "yes" : "no", hdrOn ? "yes" : "no", holdOn ? "yes" : "no"]);
  return cmds;
}

async function applyRuntime(body) {
  const kept = await svpFilters();
  await ipcBatch(buildRuntimeBatch(body, kept, true));
}

function blackFrame() {
  const file = path.join(os.tmpdir(), "phoenix-black.y4m");
  if (fs.existsSync(file)) return file;
  const y = Buffer.alloc(32 * 32, 16);
  const c = Buffer.alloc(16 * 16, 128);
  const header = Buffer.from("YUV4MPEG2 W32 H32 F25:1 Ip A0:0 C420mpeg2\nFRAME\n");
  fs.writeFileSync(file, Buffer.concat([header, y, c, c]));
  return file;
}

const warmingKeys = new Set();

function warmCache(body) {
  const target = body && Object.keys(body).length ? body : DEFAULT_WARM_BODY;
  const svpOn = wantSvp(target);
  const shaders = svpOn ? svpShaderFiles(target) : shaderFiles(target);
  const hdrOn = wantNvidiaHdr(target);
  const srOn = wantNvidiaSr(target);
  const vo = svpOn || hdrOn || target.renderer !== "gpu" ? "gpu-next" : "gpu";
  const gpuApi = svpOn || hdrOn || srOn || (wantPicture(target) && target.dlss5) ? "d3d11" : gpuApiOf(target);
  const key = `${vo}-${gpuApi}-${shaders.map((file) => path.basename(file)).join("+") || "base"}`;
  if (warmingKeys.has(key)) return;
  const stamp = path.join(process.env.APPDATA || os.tmpdir(), "phoenix", `shader-warmed-v3-${key.replace(/[^a-z0-9._+-]/gi, "_").slice(0, 80)}`);
  try { if (fs.existsSync(stamp)) return; } catch { return; }
  const mpv = findMpv(target);
  const hasShaders = shaders.length > 0;
  const args = [
    ...(hasShaders
      ? [
          "--force-window=yes",
          "--border=no",
          "--focus-on=never",
          "--ontop=no",
          "--osc=no",
          "--osd-bar=no",
          "--no-taskbar-progress",
          "--target-colorspace-hint=no",
          // 128x128 vs 32x32 black frame guarantees OUTPUT.w / MAIN.w == 4.0 > 1.1
          // so ArtCNN compute shaders actually compile into the shared cache off-screen.
          "--geometry=128x128+-32000+-32000",
        ]
      : ["--force-window=no"]),
    "--no-audio",
    "--really-quiet",
    "--frames=1",
    `--vo=${vo}`,
    `--gpu-api=${gpuApi}`,
    ...(gpuApi === "d3d11" ? ["--gpu-context=d3d11"] : []),
    "--hwdec=d3d11va",
    "--gpu-shader-cache=yes",
    `--gpu-shader-cache-dir=${shaderCacheDir()}`,
    ...shaders.map((file) => `--glsl-shader=${file}`),
    blackFrame(),
  ];
  let proc;
  try {
    proc = spawn(mpv, args, { cwd: path.dirname(mpv), env: playerEnv(), windowsHide: true, stdio: "ignore" });
  } catch { return; }
  warmingKeys.add(key);
  const mark = () => {
    try {
      fs.mkdirSync(path.dirname(stamp), { recursive: true });
      fs.writeFileSync(stamp, "1");
    } catch { /* cache dir is not writable */ }
  };
  const timer = setTimeout(() => { try { proc.kill(); } catch { /* already gone */ } }, hasShaders ? 90000 : 10000);
  proc.once("exit", (code) => {
    clearTimeout(timer);
    warmingKeys.delete(key);
    if (code === 0) mark();
  });
}

const DEFAULT_WARM_BODY = {
  pictureRev: 2,
  pictureEnabled: true,
  nvidiaSr: true,
  superResolution: true,
  nvidiaHdr: false,
  hdr: false,
  openHdr: false,
  dlss5: false,
  interpolate: true,
  renderer: "gpu-next",
  gpuApi: "d3d11",
  deband: "mid",
  scale: "sharp",
  shader: "off",
  fullscreen: true,
  autoplay: true,
  closeOnEnd: false,
  theme: "dark",
};

let lastWarmBody = null;

async function isResidentIdle() {
  if (!resident || !alive(resident.proc)) return true;
  if (!resident.playedOnce) return true;
  if (resident.svp) return false;
  try {
    const idle = await ipc(["get_property", "idle-active"], 250);
    return idle === true || idle === "yes";
  } catch {
    return false;
  }
}

async function warmNow(body) {
  const target = body && Object.keys(body).length ? { ...DEFAULT_WARM_BODY, ...body } : (lastWarmBody || DEFAULT_WARM_BODY);
  lastWarmBody = target;
  if (wantNvidiaHdr(target)) {
    // Never pre-spawn a resident MPV while Windows is still in SDR; play() turns on Windows HDR first.
    return;
  }
  const key = processKey(target);
  if (resident && alive(resident.proc) && resident.key !== key) {
    // Never interrupt an active video when picture settings change in the background.
    if (!(await isResidentIdle())) return;
  }
  const current = await ensureNow(target);
  if (!current || current.playedOnce) return;
  const rSig = runtimeSignature(target);
  if (current.runtimeSig === rSig) return;
  try {
    if (current.svp) {
      await sendCmds(runtimeList(target));
    } else {
      const kept = await svpFilters();
      await ipcBatch(buildRuntimeBatch(target, kept, false));
    }
    if (resident === current) current.runtimeSig = rSig;
  } catch { /* play() will apply runtime if pre-warm failed */ }
}

function warm(body) {
  winHelper.warm();
  const run = chain.then(() => warmNow(body)).catch(() => {});
  chain = run.then(() => {}).catch(() => {});
  run.finally(() => warmCache(body || lastWarmBody));
  return run;
}

function shutdown(options = {}) {
  stopAiSubs();
  if (options?.exit) winHelper.stop();
  const run = chain.then(() => stopProcess());
  chain = run.then(() => {}).catch(() => {});
  return run;
}

function launch(mpv, args) {
  const logFile = path.join(os.tmpdir(), `phoenix-mpv-${Date.now()}-${Math.random().toString(16).slice(2)}.log`).replace(/\\/g, "/");
  const pipe = pipeOf(args);
  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(mpv, [`--log-file=${logFile}`, ...args], {
        cwd: path.dirname(mpv),
        env: playerEnv(),
        windowsHide: false,
        stdio: "ignore",
      });
    } catch (error) {
      resolve({ ok: false, log: error instanceof Error ? error.message : "沒有啟動。" });
      return;
    }
    let stayed = false;
    let probeTimer = null;
    const stopProbe = () => {
      if (probeTimer) {
        clearTimeout(probeTimer);
        probeTimer = null;
      }
    };
    const succeed = () => {
      if (stayed) return;
      stayed = true;
      clearTimeout(timer);
      stopProbe();
      resolve({ ok: true, proc });
    };
    const timer = setTimeout(succeed, 1600);
    const probe = async () => {
      if (stayed || !alive(proc)) return;
      try {
        await ipc(["get_version"], 150, pipe);
        if (!stayed && alive(proc)) {
          succeed();
          return;
        }
      } catch { /* pipe not up yet */ }
      if (!stayed && alive(proc)) probeTimer = setTimeout(probe, 50);
    };
    probeTimer = setTimeout(probe, 120);
    const fail = (code) => {
      if (stayed) return;
      stayed = true;
      clearTimeout(timer);
      stopProbe();
      setTimeout(() => {
        let text = "";
        try { text = fs.readFileSync(logFile, "utf8"); } catch { /* no log */ }
        const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        const useful = lines.filter((line) => /error|fail|invalid|option|could not|fatal|unrecognized/i.test(line)).slice(-2).join(" ");
        resolve({ ok: false, log: useful || lines.slice(-2).join(" ") || `MPV 退出了（${code}）。` });
      }, 200);
    };
    proc.once("error", () => fail("找不到"));
    proc.once("exit", (code) => fail(code));
  });
}

function raisePlayer() {
  winHelper.raise();
}

function windowsHdr(mode) {
  return winHelper.hdr(mode, 2500);
}

let hdrNote = "";

async function armDisplayHdr(body) {
  const wantNvHdr = wantNvidiaHdr(body);
  const wantWinHdr = Boolean(body?.openHdr);
  if (!wantWinHdr && !wantNvHdr) {
    hdrNote = "";
    return { state: "", on: false, changed: false };
  }
  const state = await Promise.race([windowsHdr("on"), new Promise((resolve) => setTimeout(() => resolve(""), 3000))]);
  const on = /enabled=True/i.test(state);
  const changed = /changed=True/i.test(state);
  if (changed && on) {
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (wantNvHdr) {
    hdrNote = on ? "已一併開啟 Windows HDR 與 NVIDIA HDR。" : "已啟用 NVIDIA HDR（這台螢幕未開啟 Windows HDR）。";
  } else {
    hdrNote = on ? "播放時已打開 Windows HDR。" : "這台螢幕沒有打開 HDR。";
  }
  return { state, on, changed };
}

function readIni(file) {
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  const sections = new Map();
  const order = [];
  let current = "";
  const take = (name) => {
    if (sections.has(name)) return sections.get(name);
    const map = new Map();
    sections.set(name, map);
    order.push(name);
    return map;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const head = /^\[(.+)\]$/.exec(line);
    if (head) {
      current = head[1].trim();
      take(current);
      continue;
    }
    const pair = /^([^=;#][^=]*)=(.*)$/.exec(line);
    if (!pair || !current) continue;
    take(current).set(pair[1].trim(), pair[2].trim());
  }
  return { sections, order };
}

function writeIni(file, doc) {
  const chunks = [];
  for (const name of doc.order) {
    chunks.push(`[${name}]`);
    for (const [key, value] of doc.sections.get(name)) chunks.push(`${key}=${value}`);
    chunks.push("");
  }
  fs.writeFileSync(file, chunks.join("\r\n"));
}

function putIni(file, updates) {
  const doc = readIni(file);
  for (const [section, pairs] of Object.entries(updates)) {
    if (!doc.sections.has(section)) {
      doc.sections.set(section, new Map());
      doc.order.push(section);
    }
    const map = doc.sections.get(section);
    for (const [key, value] of Object.entries(pairs)) map.set(key, value);
  }
  writeIni(file, doc);
}

function putPlain(file, pairs) {
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  const map = new Map();
  const order = [];
  for (const line of text.split(/\r?\n/)) {
    const pair = /^([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
    if (!pair) continue;
    if (!map.has(pair[1])) order.push(pair[1]);
    map.set(pair[1], pair[2]);
  }
  for (const [key, value] of Object.entries(pairs)) {
    if (!map.has(key)) order.push(key);
    map.set(key, value);
  }
  fs.writeFileSync(file, `${order.map((key) => `${key}=${map.get(key)}`).join("\r\n")}\r\n`);
}

function dlssHome(mpv) {
  const dir = path.dirname(mpv || "");
  const ready = Boolean(dir) && fs.existsSync(path.join(dir, "dxgi.dll")) && fs.existsSync(path.join(dir, "renodx-dlss5.addon64"));
  const nested = Boolean(dir) && fs.existsSync(path.join(dir, "externals", "dxgi.dll"));
  return { dir, ready, nested };
}

function dlssPresetDir() {
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const dir = path.join(base, "Mythical", "mpv-dlss");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function writePreset(on) {
  const file = path.join(dlssPresetDir(), "PhoenixDLSS.ini");
  const body = on
    ? [
      "Techniques=Lumenite_Kernel,DLSS5_Feed",
      "TechniqueSorting=Lumenite_Kernel,DLSS5_Feed",
      "",
      "[DLSS5_Feed.fx]",
      "PreprocessorDefinitions=DLSS5_MV_PROVIDER=3",
      "",
    ].join("\r\n")
    : "Techniques=\r\nTechniqueSorting=\r\n";
  fs.writeFileSync(file, body);
  return file;
}

function tryPlain(file, pairs) {
  try { putPlain(file, pairs); } catch { /* Program Files often refuses a new file */ }
}

let dlssNote = "";

function dlssKeys(body) {
  const dlaa = body?.dlaa !== false;
  const scale = dlaa ? "100" : (body?.dlssScale === "75" || body?.dlssScale === "50" ? body.dlssScale : "100");
  const passes = ["1", "2", "3", "4"].includes(body?.dlssPasses) ? body.dlssPasses : "1";
  const strength = body?.dlssStrength === "low" ? "0.4" : body?.dlssStrength === "high" ? "1" : "0.7";
  const keys = {
    ConfigVersion: "10",
    ConfigRevision: "1",
    EnableHooks: "2",
    NeuralUplift: body?.dlssNeural === false ? "0" : "1",
    NRFollowInputRes: "0",
    NRResolutionScale: scale === "100" ? "1" : scale === "75" ? "0.75" : "0.5",
    NRPreUpscale: scale === "100" ? "0" : "1",
    NRPasses: passes,
    NRIntensity: strength,
    NRColorStrength: strength,
    NRPreset: body?.dlssNetwork === "b" ? "2" : "1",
    NRAutoMask: body?.dlssMask ? "1" : "0",
    NRDetailStability: "1",
    NRNormGovernor: "1",
    NRSkinIndependent: "0",
  };
  const count = Number(passes);
  for (let pass = 2; pass <= count; pass += 1) {
    keys[`NRPass${pass}Intensity`] = strength;
    keys[`NRPass${pass}Color`] = strength;
  }
  return { keys, scale, passes, dlaa };
}

function armDlss(mpv, body) {
  const home = dlssHome(mpv);
  const on = Boolean(body?.dlss5);
  if (!on) {
    dlssNote = "";
    if (!home.ready) return "";
    try {
      const preset = writePreset(false);
      putIni(path.join(home.dir, "ReShade.ini"), {
        GENERAL: { PresetPath: preset },
        "RenoDX.DLSS5": { NeuralUplift: "0" },
        OVERLAY: { TutorialProgress: "4" },
      });
      tryPlain(path.join(home.dir, "dlss5-feed.cfg"), { enabled: "0" });
    } catch { /* leave the last config */ }
    return "";
  }
  if (!home.ready) {
    dlssNote = home.nested
      ? "mpv-dlss5 還在 externals 子資料夾。請把裡面的檔案移到 mpv.exe 同一層。"
      : "找不到 mpv-dlss5。請把 mpv-dlss5.zip 裡 externals 的檔案放到這支 mpv.exe 旁邊。";
    return dlssNote;
  }
  const choice = dlssKeys(body);
  try {
    const preset = writePreset(true);
    putIni(path.join(home.dir, "ReShade.ini"), {
      GENERAL: {
        EffectSearchPaths: ".\\reshade-shaders\\Shaders",
        TextureSearchPaths: ".\\reshade-shaders\\Textures",
        PresetPath: preset,
        PreprocessorDefinitions: "DLSS5_MV_PROVIDER=3",
      },
      INPUT: { KeyOverlay: "0,0,0,0" },
      ADDON: { AddonPath: "" },
      OVERLAY: { TutorialProgress: "4" },
      "RenoDX.DLSS5": choice.keys,
    });
    tryPlain(path.join(home.dir, "dlss5-feed.cfg"), { enabled: "1", mode: "2" });
  } catch (error) {
    dlssNote = /EPERM|EACCES|operation not permitted/i.test(error?.message || "")
      ? "SVP 的資料夾不允許寫入。請對 Mythical.exe 按右鍵，以系統管理員身分執行一次。"
      : (error instanceof Error ? error.message : "沒有寫入 DLSS 5 設定。");
    return dlssNote;
  }
  const parts = ["DLSS 5 已打開", choice.dlaa ? "DLAA" : `處理比例 ${choice.scale}%`];
  if (body?.dlssNeural !== false) parts.push("神經渲染");
  if (body?.dlssMask) parts.push("自動遮罩");
  parts.push(`遍數 ${choice.passes}`);
  parts.push(body?.dlssNetwork === "b" ? "網路 B" : "網路 A");
  dlssNote = `${parts.join("，")}。不用按 Home。`;
  return dlssNote;
}

function embedArgs(args, wid) {
  const next = args.map((arg) => {
    if (arg === "--fs") return "--no-fs";
    if (arg === "--ontop=yes") return "--ontop=no";
    if (arg === "--focus-on=open") return "--focus-on=never";
    if (arg.startsWith("--input-ipc-server=")) return "--input-ipc-server=phoenix-dock";
    if (arg.includes("phoenix-osc-fullscreen=yes")) return arg.split("phoenix-osc-fullscreen=yes").join("phoenix-osc-fullscreen=no");
    return arg;
  });
  if (!next.some((arg) => arg.startsWith("--input-ipc-server="))) next.push("--input-ipc-server=phoenix-dock");
  next.push(`--wid=${wid}`, "--no-border", "--no-window-dragging");
  return next;
}

function pipeOf(args) {
  const found = args.find((arg) => arg.startsWith("--input-ipc-server="));
  const name = found ? found.slice("--input-ipc-server=".length) : "phoenix-mpv";
  return name.startsWith("\\\\") ? name : `\\\\.\\pipe\\${name}`;
}

let dock = null;
let dockEnded = () => {};
let dockSawMedia = false;
let statusFlight = null;

function onDockEnded(fn) {
  dockEnded = typeof fn === "function" ? fn : () => {};
}

async function stopDock() {
  const current = dock;
  dock = null;
  dockSawMedia = false;
  if (!current?.proc) return;
  stopAiSubs();
  const pipe = current.pipe;
  const proc = current.proc;
  const gone = new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { proc.kill(); } catch { /* already gone */ }
      resolve();
    }, 500);
    proc.once("exit", () => { clearTimeout(timer); resolve(); });
  });
  try { await ipc(["quit"], 400, pipe); } catch { /* pipe already closed */ }
  await gone;
}

async function playEmbeddedNow(body, wid) {
  const urls = mediaTargets(body?.urls);
  if (!urls.length || !wid) return { ok: false, message: "沒有可播放的直鏈。" };
  envBody = body || null;
  armDlss(findMpv(body), body);
  const playlist = writePlaylist(urls, Array.isArray(body.titles) ? body.titles : [], os.tmpdir());
  const key = `${processKey(body)}|${wid}`;
  const hSig = headerSignature(body);
  if (!wantSvp(body) && dock && dock.key === key && alive(dock.proc)) {
    try {
      const batch = [];
      if (!dock.buffered) {
        for (const cmd of bufferCmds()) batch.push({ command: cmd, optional: true });
      }
      if (hSig && dock.headerSig !== hSig) {
        for (const cmd of headerCmds(body)) batch.push({ command: cmd, optional: true });
      }
      batch.push(["loadlist", playlist, "replace"]);
      batch.push(["set", "pause", body.autoplay === false ? "yes" : "no"]);
      await ipcBatch(batch, 2500, dock.pipe);
      dock.buffered = true;
      dock.headerSig = hSig;
      dockSawMedia = false;
      const hdrState = await armDisplayHdr(body);
      return embeddedResult(body, false, hdrState);
    } catch { /* 這支播放器接不住，改重新打開 */ }
  }
  await stopDock();
  if (child && !child.killed) {
    try { child.kill(); } catch { /* already gone */ }
    child = null;
  }
  try { await stopProcess(); } catch { /* 背景播放器本來就沒開 */ }
  const hdrState = await armDisplayHdr(body);
  const mpv = findMpv(body);
  const full = embedArgs(buildArgs(body, playlist, false), wid);
  const light = ["--scaler-resizes-only=yes", "--dscale=mitchell", "--interpolation=no"];
  if (gpuApiOf(body) === "d3d11") light.push("--d3d11-sync-interval=1");
  const bundled = mpv.endsWith(`${path.sep}mpv${path.sep}mpv.exe`) || /\/mpv\/mpv\.exe$/i.test(mpv);
  const first = bundled ? full.map((arg) => (arg === "--force-window=yes" ? "--force-window=immediate" : arg)).concat(light) : full;
  let attempt = await launch(mpv, first);
  let fellBack = false;
  if (!attempt.ok && bundled) attempt = await launch(mpv, full);
  if (!attempt.ok) {
    fellBack = true;
    attempt = await launch(mpv, embedArgs(buildArgs(body, playlist, true), wid));
  }
  if (!attempt.ok) {
    await stopDock();
    const detail = attempt.log ? attempt.log.replace(/\s+/g, " ").slice(0, 180) : "";
    return { ok: false, message: detail ? `播放器沒有打開。${detail}` : "播放器沒有嵌進視窗。" };
  }
  const pipe = pipeOf(fellBack ? embedArgs(buildArgs(body, playlist, true), wid) : full);
  dock = { proc: attempt.proc, key, pipe, buffered: true, headerSig: hSig };
  dockSawMedia = false;
  for (let attemptNo = 0; attemptNo < 20 && alive(attempt.proc); attemptNo += 1) {
    const ping = await dockCall(["get_property", "idle-active"], 300);
    if (ping != null) break;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  void dockCall(["script-message", "phoenix-embed"], 400);
  attempt.proc.once("exit", () => {
    if (dock?.proc === attempt.proc) dock = null;
  });
  return embeddedResult(body, fellBack, hdrState);
}

function embeddedResult(body, fellBack, hdrState) {
  const windowsOn = /enabled=True/i.test(hdrState || "");
  const viaSvp = wantSvp(body);
  const svp = viaSvp ? "補幀已打開。" : "補幀關閉，使用顯示卡直接播放。";
  if (body.superResolution && !fellBack) return { ok: true, embedded: true, message: `NVIDIA 超分只在畫面比影片大時放大，不會再把 4K 硬做成 8K。${svp}`, dlss: dlssNote, hdr: hdrNote };
  if (body.hdr && !fellBack) return { ok: true, embedded: true, message: `${windowsOn ? "已用新版 MPV 套上 NVIDIA HDR，Windows HDR 已打開。" : "已用新版 MPV 套上 NVIDIA HDR。"}${svp}`, dlss: dlssNote, hdr: hdrNote };
  if (fellBack && body.hdr) return { ok: true, embedded: true, message: "已嵌在視窗裡。NVIDIA HDR 沒被這支 MPV 接受，已改用普通播放。", dlss: dlssNote, hdr: hdrNote };
  if (fellBack) return { ok: true, embedded: true, message: "已嵌在視窗裡。進階畫面設定這次沒套上。", dlss: dlssNote, hdr: hdrNote };
  const base = viaSvp ? "已交給 SVP 4 補幀。" : "已用顯示卡解碼，嵌在視窗裡。";
  const display = body.openHdr && !body.hdr ? (windowsOn ? "播放時已打開 Windows HDR。" : "這台螢幕沒有打開 HDR。") : "";
  return { ok: true, embedded: true, message: `${base}${display}`, dlss: dlssNote, hdr: hdrNote };
}

function playEmbedded(body, wid) {
  const run = chain.then(() => playEmbeddedNow(body, wid)).then((result) => {
    if (result?.ok && dock?.pipe) {
      const pipe = dock.pipe;
      void armAiSubs(body, (command, timeout) => ipc(command, timeout ?? 2500, pipe));
    }
    return result;
  });
  chain = run.then(() => {}).catch(() => {});
  return run;
}

async function dockCall(command, timeout = 700) {
  if (!dock?.pipe) return null;
  try { return await ipc(command, timeout, dock.pipe); } catch { return null; }
}

async function readDockStatus() {
  if (!dock?.pipe) return { ok: false };
  let time = null;
  let duration = null;
  let paused = null;
  let eof = null;
  try {
    [time, duration, paused, eof] = await ipcBatch([
      { command: ["get_property", "time-pos"], optional: true },
      { command: ["get_property", "duration"], optional: true },
      { command: ["get_property", "pause"], optional: true },
      { command: ["get_property", "eof-reached"], optional: true },
    ], 700, dock.pipe);
  } catch {
    return { ok: false };
  }
  if (Number(time) > 0.2 || Number(duration) > 0) dockSawMedia = true;
  if (dockSawMedia && eof === true) dockEnded();
  return {
    ok: time != null || duration != null,
    time: Number(time) || 0,
    duration: Number(duration) || 0,
    paused: paused === true || paused === "yes",
  };
}

function dockStatus() {
  if (statusFlight) return statusFlight;
  statusFlight = readDockStatus().finally(() => { statusFlight = null; });
  return statusFlight;
}

async function dockKey(name) {
  const key = String(name || "");
  const seek = {
    LEFT: "-5",
    RIGHT: "5",
    j: "-5",
    l: "5",
    J: "-1",
    L: "1",
    "Shift+LEFT": "-1",
    "Shift+RIGHT": "1",
    DOWN: "-60",
    UP: "60",
  };
  let result = null;
  if (key === "SPACE" || key === "k" || key === "K") result = await dockCall(["cycle", "pause"]);
  else if (seek[key]) result = await dockCall(["seek", seek[key], "relative"]);
  else if (/^[A-Za-z0-9+]{1,40}$/.test(key)) result = await dockCall(["keypress", key]);
  return { ok: result != null };
}

function dockSeek(seconds) {
  const at = Number(seconds);
  if (!Number.isFinite(at) || at < 0) return Promise.resolve({ ok: false });
  return dockCall(["seek", String(at), "absolute", "exact"], 800).then((result) => ({ ok: result != null }));
}

function playOnce(body) {
  envBody = body || null;
  const urls = mediaTargets(body?.urls);
  if (!urls.length) return Promise.resolve({ ok: false, message: "沒有可播放的直鏈。" });
  armDlss(findMpv(body), body);
  const playlist = writePlaylist(urls, Array.isArray(body.titles) ? body.titles : [], os.tmpdir());
  return (async () => {
    const hdrResult = await armDisplayHdr(body);
    const mpv = findMpv(body);
    const bundled = mpv.endsWith(`${path.sep}mpv${path.sep}mpv.exe`) || /\/mpv\/mpv\.exe$/i.test(mpv);
    if (child && !child.killed) {
      try { child.kill(); } catch { /* already gone */ }
    }
    const full = buildArgs(body, playlist, false);
    const light = ["--scaler-resizes-only=yes", "--dscale=mitchell", "--interpolation=no"];
    if (gpuApiOf(body) === "d3d11") light.push("--d3d11-sync-interval=1");
    const first = bundled
      ? full.map((arg) => (arg === "--force-window=yes" ? "--force-window=immediate" : arg)).concat(light)
      : full;
    let attempt = await launch(mpv, first);
    let fellBack = false;
    if (!attempt.ok && bundled) attempt = await launch(mpv, full);
    if (!attempt.ok) {
      fellBack = true;
      attempt = await launch(mpv, buildArgs(body, playlist, true));
    }
    if (!attempt.ok) {
      const detail = attempt.log ? attempt.log.replace(/\s+/g, " ").slice(0, 180) : "";
      return { ok: false, message: detail ? `播放器沒有打開。${detail}` : "播放器沒有打開。請確認 mpv.exe 或 SVP 4 已安裝。" };
    }
    child = attempt.proc;
    raisePlayer();
    setTimeout(raisePlayer, 450);
    const viaSvp = wantSvp(body);
    const windowsOn = hdrResult.on;
    const svp = viaSvp ? "補幀已打開。" : "補幀關閉，使用顯示卡直接播放。";
    if (body.superResolution && !fellBack) {
      const extra = body.hdr ? (windowsOn ? "NVIDIA HDR 已一併打開。" : "NVIDIA HDR 已交給顯示卡。") : "";
      return { ok: true, message: `NVIDIA 超分只在畫面比影片大時放大，不會再把 4K 硬做成 8K。${svp}${extra}`, dlss: dlssNote, hdr: hdrNote };
    }
    if (body.hdr && bundled && !fellBack) return { ok: true, message: `${windowsOn ? "已用新版 MPV 套上 NVIDIA HDR，Windows HDR 已打開。" : "已用新版 MPV 套上 NVIDIA HDR。若畫面仍平，請在 Windows 設定裡打開 HDR。"}${svp}`, dlss: dlssNote, hdr: hdrNote };
    if (fellBack && body.hdr) return { ok: true, message: "播放器已打開。NVIDIA HDR 沒被這支 MPV 接受，已改用普通播放。", dlss: dlssNote, hdr: hdrNote };
    if (fellBack) return { ok: true, message: "播放器已打開。進階畫面設定這次沒套上。", dlss: dlssNote, hdr: hdrNote };
    const base = viaSvp ? "已交給 SVP 4 補幀。" : "已用顯示卡解碼打開 MPV。";
    const display = body.openHdr && !body.hdr ? (windowsOn ? "播放時已打開 Windows HDR。" : "這台螢幕沒有打開 HDR。") : "";
    return { ok: true, message: `${base}${display}`, dlss: dlssNote, hdr: hdrNote };
  })();
}

function volumeOf(body) {
  const level = Math.round(Number(body?.volume));
  if (!Number.isFinite(level)) return 100;
  return Math.max(0, Math.min(130, level));
}

async function setVolume(value) {
  const level = volumeOf({ volume: value });
  try {
    if (resident?.svp) {
      await sendCmds([["set", "volume", String(level)]]);
    } else {
      await ipc(["set_property", "volume", level]);
    }
    return { ok: true, volume: level };
  } catch {
    return { ok: true, volume: level, pending: true };
  }
}

async function appendPlay(body) {
  const urls = mediaTargets(body?.urls);
  if (!urls.length) return { ok: false, message: "沒有可接上的影片。" };
  const playlist = writePlaylist(urls, Array.isArray(body.titles) ? body.titles : [], os.tmpdir());
  try {
    if (resident?.svp || wantSvp(body)) {
      await sendCmds([["loadlist", playlist, "append"]]);
    } else {
      await ipc(["loadlist", playlist, "append"]);
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error?.message || "沒有接上。" };
  }
}

function play(body) {
  envBody = body || null;
  const withAi = (job) => Promise.resolve(job).then((result) => {
    if (result?.ok) {
      const svp = wantSvp(body);
      playerPipe = svp ? "\\\\.\\pipe\\mpvpipe" : PIPE;
      const aiIpc = svp ? null : (command, timeout) => ipc(command, timeout ?? 2500, playerPipe);
      void armAiSubs(body, aiIpc);
    }
    return result;
  });
  if (body?.fresh) return withAi(playOnce(body));
  const urls = mediaTargets(body?.urls);
  if (!urls.length) return Promise.resolve({ ok: false, message: "沒有可播放的直鏈。" });
  armDlss(findMpv(body), body);
  const playlist = writePlaylist(urls, Array.isArray(body.titles) ? body.titles : [], os.tmpdir());
  const rSig = runtimeSignature(body);
  const hSig = headerSignature(body);
  const ensureAfterHdr = async () => {
    const hdrResult = await armDisplayHdr(body);
    return ensure(body, {
      hdrReady: hdrResult.on,
      forceRestart: wantNvidiaHdr(body) && hdrResult.changed,
    });
  };
  if (wantSvp(body)) {
    return withAi((async () => {
      try {
        const current = await ensureAfterHdr();
        const cmds = [];
        if (!current || current.runtimeSig !== rSig) {
          cmds.push(...runtimeList(body));
        } else if (hSig && current.headerSig !== hSig) {
          cmds.push(...headerCmds(body));
        }
        cmds.push(
          ["set", "ontop", "yes"],
          ["set", "window-minimized", "no"],
          ["script-message", "phoenix-open", body.fullscreen === false ? "no" : "yes"],
          ["loadlist", playlist, "replace"],
          ["set", "pause", body.autoplay === false ? "yes" : "no"],
          ["set", "volume", String(volumeOf(body))],
        );
        await sendCmds(cmds);
        if (current && resident === current) {
          current.runtimeSig = rSig;
          current.headerSig = hSig;
          current.playedOnce = true;
        }
        raisePlayer();
        setTimeout(raisePlayer, 450);
        return { ok: true, dlss: dlssNote, hdr: hdrNote };
      } catch {
        try { await shutdown(); } catch { /* already down */ }
        return playOnce(body);
      }
    })());
  }
  return withAi((async () => {
    try {
      const current = await ensureAfterHdr();
      const batch = [];
      if (!current || current.runtimeSig !== rSig) {
        const kept = await svpFilters();
        batch.push(...buildRuntimeBatch(body, kept, true));
      } else if (hSig && current.headerSig !== hSig) {
        for (const cmd of headerCmds(body)) {
          batch.push({ command: ["set_property", cmd[1], cmd[2]], optional: true });
        }
      }
      batch.push(
        ["script-message", "phoenix-open", body.fullscreen === false ? "no" : "yes"],
        ["set", "ontop", "yes"],
        ["set", "window-minimized", "no"],
        ["loadlist", playlist, "replace"],
        ["set", "pause", body.autoplay === false ? "yes" : "no"],
        { command: ["set_property", "volume", volumeOf(body)], optional: true },
      );
      await ipcBatch(batch);
      if (current && resident === current) {
        current.runtimeSig = rSig;
        current.headerSig = hSig;
        current.playedOnce = true;
      }
      raisePlayer();
      setTimeout(raisePlayer, 450);
      return { ok: true, dlss: dlssNote, hdr: hdrNote };
    } catch {
      try { await shutdown(); } catch { /* already down */ }
      return playOnce(body);
    }
  })());
}

module.exports = { play, appendPlay, setVolume, playEmbedded, stopDock, onDockEnded, dockStatus, dockKey, dockSeek, warm, shutdown, buildArgs, findMpv, armDlss, svpPlayArgs, svpIdleArgs, svpShaderFiles, nvidiaChain, wantNvidiaSr, wantNvidiaHdr, runtimeList, ipcBatch, sendCmds, cmdPaths, isSvpResident, processKey, runtimeSignature, headerSignature };
