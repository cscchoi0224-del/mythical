const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const VIDEO = new Set(["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg", "mpeg", "3gp", "ogv", "m2v", "vob"]);
const waiters = [];
let running = 0;
const PREVIEW_SLOTS = 3;

function takeSlot() {
  if (running < PREVIEW_SLOTS) {
    running += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiters.push(resolve));
}

function freeSlot() {
  const next = waiters.shift();
  if (next) next();
  else running = Math.max(0, running - 1);
}

let cachedFfmpeg;
function findBin(name) {
  if (name === "ffmpeg" && cachedFfmpeg !== undefined) return cachedFfmpeg;
  const file = process.platform === "win32" ? `${name}.exe` : name;
  const roots = process.platform === "win32"
    ? [
        path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", file),
        path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", file),
        path.join(process.env["ProgramFiles(x86)"] || "", "ffmpeg", "bin", file),
      ]
    : [`/opt/homebrew/bin/${file}`, `/usr/local/bin/${file}`, `/usr/bin/${file}`];
  const found = roots.find((item) => item && fs.existsSync(item)) || file;
  if (name === "ffmpeg") cachedFfmpeg = found;
  return found;
}

function runCapture(command, args, timeout) {
  return new Promise((resolve) => {
    let out = "";
    let proc;
    try {
      proc = spawn(command, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      resolve({ ok: false, out: "" });
      return;
    }
    const timer = setTimeout(() => {
      try { proc.kill(); } catch { /* already gone */ }
      resolve({ ok: false, out });
    }, timeout);
    proc.stdout?.on("data", (chunk) => { out += chunk; });
    proc.stderr?.on("data", (chunk) => { out += chunk; });
    proc.once("exit", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, out });
    });
    proc.once("error", () => {
      clearTimeout(timer);
      resolve({ ok: false, out });
    });
  });
}

function durationOf(text) {
  const match = String(text || "").match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function frameCount(seconds) {
  if (seconds < 60) return 2;
  if (seconds < 180) return 3;
  if (seconds < 600) return 4;
  if (seconds < 1200) return 5;
  if (seconds < 2400) return 6;
  if (seconds < 3600) return 7;
  if (seconds < 5400) return 8;
  return 9;
}

function hwArgs() {
  if (process.platform === "win32") return ["-hwaccel", "d3d11va"];
  if (process.platform === "darwin") return ["-hwaccel", "videotoolbox"];
  if (fs.existsSync("/dev/dri/renderD128")) return ["-hwaccel", "vaapi", "-hwaccel_device", "/dev/dri/renderD128"];
  return [];
}

async function fileReady(dest) {
  try {
    const stat = await fs.promises.stat(dest);
    return stat.isFile() && stat.size > 32;
  } catch {
    return false;
  }
}

async function oneFrame(ffmpeg, video, at, dest, hardware) {
  await fs.promises.rm(dest, { force: true }).catch(() => undefined);
  const accel = hardware ? hwArgs() : [];
  if (hardware && !accel.length) return false;
  const result = await runCapture(ffmpeg, [
    "-hide_banner",
    "-loglevel",
    "error",
    ...accel,
    "-ss",
    String(Math.max(0, at)),
    "-i",
    video,
    "-frames:v",
    "1",
    "-vf",
    "scale=320:-2",
    "-q:v",
    "6",
    dest,
  ], 20000);
  return result.ok && (await fileReady(dest));
}

async function encodeFrame(dest, urlForFile) {
  if (!(await fileReady(dest))) return "";
  if (typeof urlForFile === "function") {
    const url = urlForFile(path.basename(dest));
    if (url) return url;
  }
  const data = await fs.promises.readFile(dest);
  if (data.length > 32 && data.length < 400000) return `data:image/jpeg;base64,${data.toString("base64")}`;
  return "";
}

async function previewFrames(cacheDir, file, urlForFile) {
  const video = String(file?.path || "");
  const ext = path.extname(video).slice(1).toLowerCase();
  if (!VIDEO.has(ext) || !fs.existsSync(video)) return [];
  await fs.promises.mkdir(cacheDir, { recursive: true });
  const key = crypto.createHash("sha1").update(`${video}|${file.size || 0}|${file.modifiedTime || ""}|preview-v2`).digest("hex");
  const manifest = path.join(cacheDir, `${key}.json`);
  try {
    const saved = JSON.parse(await fs.promises.readFile(manifest, "utf8"));
    if (Array.isArray(saved?.files) && saved.files.length) {
      const hits = await Promise.all(saved.files.map((name) => encodeFrame(path.join(cacheDir, path.basename(String(name))), urlForFile)));
      if (hits.every(Boolean)) return hits;
    }
  } catch { /* cache miss, extract below */ }

  const ffmpeg = findBin("ffmpeg");
  const probed = await runCapture(ffmpeg, ["-hide_banner", "-i", video], 12000);
  const seconds = durationOf(probed.out) || 60;
  const count = frameCount(seconds);
  const stamps = Array.from({ length: count }, (_, index) => {
    const ratio = (index + 1) / (count + 1);
    return Math.max(0.2, Math.min(seconds - 0.4, seconds * ratio));
  });

  const outNames = new Array(stamps.length).fill("");
  const outUrls = new Array(stamps.length).fill("");
  let hwOk = hwArgs().length > 0;

  let cursor = 0;
  const worker = async () => {
    while (cursor < stamps.length) {
      const index = cursor;
      cursor += 1;
      const name = `${key}-${index}.jpg`;
      const dest = path.join(cacheDir, name);
      let ready = await fileReady(dest);
      if (!ready) {
        await takeSlot();
        try {
          if (hwOk) {
            ready = await oneFrame(ffmpeg, video, stamps[index], dest, true);
            if (!ready) {
              hwOk = false;
              ready = await oneFrame(ffmpeg, video, stamps[index], dest, false);
            }
          } else {
            ready = await oneFrame(ffmpeg, video, stamps[index], dest, false);
          }
        } finally {
          freeSlot();
        }
      }
      if (!ready) continue;
      const url = await encodeFrame(dest, urlForFile);
      if (url) {
        outNames[index] = name;
        outUrls[index] = url;
      }
    }
  };

  const width = Math.min(PREVIEW_SLOTS, stamps.length);
  await Promise.all(Array.from({ length: width }, () => worker()));

  const readyNames = outNames.filter(Boolean);
  if (readyNames.length) {
    await fs.promises.writeFile(manifest, JSON.stringify({ files: readyNames }), "utf8").catch(() => undefined);
  }
  return outUrls.filter(Boolean);
}

module.exports = { previewFrames };
