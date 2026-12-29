const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const VIDEO = new Set(["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg", "mpeg", "3gp", "ogv", "m2v", "vob"]);
const IMAGE = new Set(["jpg", "jpeg", "jfif", "png", "gif", "webp", "bmp", "avif", "heic", "heif", "tif", "tiff"]);
const DIRECT_RASTER = new Set(["jpg", "jpeg", "jfif", "png", "bmp", "webp"]);
const THUMB_W = 480;
const THUMB_H = 270;
const THUMB_QUALITY = 80;
const EXTRACT_CONCURRENCY = 3;
const PRUNE_INTERVAL_MS = 30 * 60 * 1000;
const MAX_CACHE_FILES = 3000;
const MAX_CACHE_BYTES = 400 * 1024 * 1024;

let cachedNativeImage;
function getNativeImage() {
  if (cachedNativeImage !== undefined) return cachedNativeImage;
  try {
    cachedNativeImage = require("electron")?.nativeImage || null;
  } catch {
    cachedNativeImage = null;
  }
  return cachedNativeImage;
}

let cachedFfmpeg;
function findFfmpeg() {
  if (cachedFfmpeg !== undefined) return cachedFfmpeg;
  const file = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const roots = process.platform === "win32"
    ? [
        path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", file),
        path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", file),
        path.join(process.env["ProgramFiles(x86)"] || "", "ffmpeg", "bin", file),
      ]
    : [`/opt/homebrew/bin/${file}`, `/usr/local/bin/${file}`, `/usr/bin/${file}`];
  cachedFfmpeg = roots.find((item) => item && fs.existsSync(item)) || "";
  return cachedFfmpeg;
}

function playerBins() {
  const list = [];
  try {
    const picked = require("./mpv.cjs").findMpv({});
    if (picked && (picked === "mpv.exe" || fs.existsSync(picked))) list.push(picked);
  } catch { /* playback lookup is optional */ }
  const bundled = path.join(__dirname, "mpv", "mpv.exe");
  if (fs.existsSync(bundled)) list.push(bundled);
  list.push("mpv.exe");
  return list.filter((file, index) => file && list.indexOf(file) === index);
}

function inside(root, file) {
  const base = path.resolve(String(root || "")).replace(/[\\/]+$/, "").toLowerCase();
  const next = path.resolve(String(file || "")).toLowerCase();
  return Boolean(base && next && (next === base || next.startsWith(base + path.sep)));
}

function destFor(cacheDir, file) {
  const key = crypto.createHash("sha1").update(`${file.path}|${file.size}|${file.modifiedTime}|480v2`).digest("hex");
  return path.join(cacheDir, `${key}.jpg`);
}

async function readyAsync(file) {
  try {
    const stat = await fs.promises.stat(file);
    return stat.isFile() && stat.size > 32;
  } catch {
    return false;
  }
}

function run(command, args, timeout, env, cwd) {
  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(command, args, { cwd: cwd || undefined, windowsHide: true, stdio: "ignore", env: env ? { ...process.env, ...env } : process.env });
    } catch {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => {
      try { proc.kill(); } catch { /* already gone */ }
      resolve(false);
    }, timeout);
    proc.once("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
    proc.once("error", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

async function writeAtomic(dest, buffer) {
  const tmp = `${dest}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fs.promises.writeFile(tmp, buffer);
  try {
    await fs.promises.rename(tmp, dest);
  } catch {
    await fs.promises.writeFile(dest, buffer);
    await fs.promises.rm(tmp, { force: true }).catch(() => undefined);
  }
}

async function encodeNativeImage(image, dest) {
  if (!image || image.isEmpty()) return false;
  const size = image.getSize();
  if (!size || size.width < 1 || size.height < 1) return false;
  let out = image;
  const maxEdge = Math.max(size.width, size.height);
  if (maxEdge > THUMB_W) {
    const scale = THUMB_W / maxEdge;
    out = image.resize({
      width: Math.max(1, Math.round(size.width * scale)),
      height: Math.max(1, Math.round(size.height * scale)),
      quality: "good",
    });
  }
  const jpeg = out.toJPEG(THUMB_QUALITY);
  if (!jpeg || jpeg.length < 32) return false;
  await writeAtomic(dest, jpeg);
  return true;
}

async function nativeThumb(filePath, dest, ext) {
  const ni = getNativeImage();
  if (!ni) return false;
  if (typeof ni.createThumbnailFromPath === "function") {
    try {
      const img = await ni.createThumbnailFromPath(filePath, { width: THUMB_W, height: THUMB_H });
      if (await encodeNativeImage(img, dest)) return true;
    } catch { /* fall through for unsupported containers */ }
  }
  if (DIRECT_RASTER.has(ext) && typeof ni.createFromPath === "function") {
    try {
      const img = ni.createFromPath(filePath);
      if (await encodeNativeImage(img, dest)) return true;
    } catch { /* fall through */ }
  }
  return false;
}

async function grabFfmpeg(video, dest, low) {
  const bin = findFfmpeg();
  if (!bin) return false;
  const remote = /^https?:\/\//i.test(String(video || ""));
  const width = low ? 320 : THUMB_W;
  const net = remote ? ["-user_agent", "Mozilla/5.0", "-headers", "Referer: https://mypikpak.com/\r\n"] : [];
  for (const start of ["3", "0"]) {
    await fs.promises.rm(dest, { force: true }).catch(() => undefined);
    const ok = await run(bin, [
      "-hide_banner",
      "-loglevel",
      "error",
      ...net,
      "-ss",
      start,
      "-i",
      video,
      "-frames:v",
      "1",
      "-vf",
      `scale='min(${width},iw)':-2`,
      "-q:v",
      "5",
      dest,
    ], 15000);
    if (ok && (await jpegFile(dest))) return true;
  }
  return false;
}

async function grabMpv(video, dest, low) {
  const bins = playerBins();
  const remote = /^https?:\/\//i.test(String(video || ""));
  const net = remote ? ["--user-agent=Mozilla/5.0", "--referrer=https://mypikpak.com/"] : [];
  const scale = [`--vf=scale=${low ? 320 : THUMB_W}:-2`];
  const quiet = ["--no-config", "--really-quiet", "--no-audio", "--ao=null", "--vo=null", "--force-window=no", "--hwdec=no", "--frames=1", `--o=${dest}`, "--ovc=mjpeg", "--of=mjpeg", ...scale, ...net];
  for (const mpv of bins) {
    const cwd = mpv.includes("\\") || mpv.includes("/") ? path.dirname(mpv) : undefined;
    for (const start of ["3", "0"]) {
      await fs.promises.rm(dest, { force: true }).catch(() => undefined);
      await run(mpv, [...quiet, `--start=${start}`, video], 20000, null, cwd);
      if (await jpegFile(dest)) return true;
    }
  }
  return false;
}

async function grabVideo(video, dest, low) {
  if (await grabFfmpeg(video, dest, low)) return true;
  return grabMpv(video, dest, low);
}

async function jpegFile(file) {
  if (!(await readyAsync(file))) return false;
  const fh = await fs.promises.open(file, "r");
  try {
    const head = Buffer.alloc(16);
    const { bytesRead } = await fh.read(head, 0, 16, 0);
    if (bytesRead >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return true;
  } finally {
    await fh.close();
  }
  const data = await fs.promises.readFile(file);
  const start = data.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  if (start < 0) return false;
  if (start > 0) await writeAtomic(file, data.subarray(start));
  return true;
}

async function toThumbOutput(file, urlForFile, cap = 2 * 1024 * 1024) {
  if (!(await jpegFile(file))) return "";
  if (typeof urlForFile === "function") {
    const url = urlForFile(path.basename(file));
    if (url) return url;
  }
  const data = await fs.promises.readFile(file);
  if (data.length < 32 || data.length > cap) return "";
  return `data:image/jpeg;base64,${data.toString("base64")}`;
}

async function asData(file, video, low, urlForFile) {
  const cap = low ? 260000 : 2 * 1024 * 1024;
  const existing = await toThumbOutput(file, urlForFile, cap);
  if (existing) return existing;
  await fs.promises.rm(file, { force: true }).catch(() => undefined);
  const ok = await grabVideo(video, file, low);
  if (!ok) return "";
  return toThumbOutput(file, urlForFile, cap);
}

const lastPruneAt = new Map();
let pruning = false;

function schedulePrune(cacheDir) {
  const now = Date.now();
  const prev = lastPruneAt.get(cacheDir) || 0;
  if (pruning || now - prev < PRUNE_INTERVAL_MS) return;
  lastPruneAt.set(cacheDir, now);
  setTimeout(() => {
    void pruneCacheAsync(cacheDir);
  }, 15000);
}

async function pruneCacheAsync(cacheDir) {
  if (pruning) return;
  pruning = true;
  try {
    const names = (await fs.promises.readdir(cacheDir)).filter((name) => name.endsWith(".jpg"));
    if (names.length <= MAX_CACHE_FILES) return;
    const entries = [];
    for (const name of names) {
      const full = path.join(cacheDir, name);
      try {
        const stat = await fs.promises.stat(full);
        entries.push({ full, mtime: stat.mtimeMs, size: stat.size });
      } catch { /* file removed concurrently */ }
    }
    entries.sort((a, b) => b.mtime - a.mtime);
    let used = 0;
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      used += entry.size;
      if (index >= MAX_CACHE_FILES || used > MAX_CACHE_BYTES) {
        await fs.promises.rm(entry.full, { force: true }).catch(() => undefined);
      }
    }
  } catch {
    /* ignore prune errors */
  } finally {
    pruning = false;
  }
}

const inflightExtract = new Map();

async function extractOne(file, urlForFile) {
  const existing = inflightExtract.get(file.output);
  if (existing) return existing;
  const task = (async () => {
    try {
      const cached = await toThumbOutput(file.output, urlForFile);
      if (cached) return cached;
      const gotNative = await nativeThumb(file.input, file.output, file.ext);
      if (gotNative) {
        const out = await toThumbOutput(file.output, urlForFile);
        if (out) return out;
      }
      if (VIDEO.has(file.ext)) {
        return await asData(file.output, file.source, false, urlForFile);
      }
      return "";
    } catch {
      return "";
    } finally {
      if (inflightExtract.get(file.output) === task) inflightExtract.delete(file.output);
    }
  })();
  inflightExtract.set(file.output, task);
  return task;
}

async function thumbs(cacheDir, directory, files, onOne, canceled, urlForFile) {
  await fs.promises.mkdir(cacheDir, { recursive: true });
  schedulePrune(cacheDir);
  const queue = (Array.isArray(files) ? files : []).filter((file) => {
    const ext = path.extname(String(file.path || "")).slice(1).toLowerCase();
    return (VIDEO.has(ext) || IMAGE.has(ext)) && file.path && inside(directory, file.path);
  }).map((file) => ({
    input: file.path,
    source: file.path,
    ext: path.extname(String(file.path || "")).slice(1).toLowerCase(),
    output: destFor(cacheDir, file),
  }));
  const pending = [];
  const items = [];
  const emit = (item) => {
    items.push(item);
    if (!canceled()) onOne(item);
  };
  await Promise.all(queue.map(async (file) => {
    if (canceled()) return;
    const hit = await toThumbOutput(file.output, urlForFile);
    if (hit) emit({ path: file.source, thumbnail: hit });
    else pending.push(file);
  }));
  if (!pending.length || canceled()) return items;
  let cursor = 0;
  const worker = async () => {
    while (!canceled()) {
      const job = pending[cursor];
      cursor += 1;
      if (!job) return;
      const thumbnail = await extractOne(job, urlForFile);
      if (thumbnail && !canceled()) emit({ path: job.source, thumbnail });
    }
  };
  const width = Math.min(EXTRACT_CONCURRENCY, pending.length);
  await Promise.all(Array.from({ length: width }, () => worker()));
  return items;
}

async function frameOf(cacheDir, id, url, urlForFile) {
  if (!cacheDir || !id || !/^https?:\/\//i.test(String(url || ""))) return "";
  await fs.promises.mkdir(cacheDir, { recursive: true });
  const key = crypto.createHash("sha1").update(String(id)).digest("hex");
  const next = path.join(cacheDir, `cloud-480-${key}.jpg`);
  const prev = path.join(cacheDir, `cloud-160-${key}.jpg`);
  const legacy = path.join(cacheDir, `cloud-sm-${key}.jpg`);
  if (await readyAsync(next)) return toThumbOutput(next, urlForFile, 400000);
  const extracted = await asData(next, url, false, urlForFile);
  if (extracted) return extracted;
  for (const fallback of [prev, legacy]) {
    if (await readyAsync(fallback)) {
      const out = await toThumbOutput(fallback, urlForFile, 2 * 1024 * 1024);
      if (out) return out;
    }
  }
  return "";
}

module.exports = { thumbs, frameOf };
