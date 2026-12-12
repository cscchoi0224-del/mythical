const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const VIDEO = new Set(["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg", "mpeg", "3gp", "ogv", "m2v", "vob"]);
const IMAGE = new Set(["jpg", "jpeg", "jfif", "png", "gif", "webp", "bmp", "avif", "heic", "heif", "tif", "tiff"]);

const SHELL = `
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$source = @"
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public class PhoenixThumb {
  [StructLayout(LayoutKind.Sequential)]
  public struct SIZE { public int cx; public int cy; }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory {
    [PreserveSig]
    int GetImage([MarshalAs(UnmanagedType.Struct)] SIZE size, int flags, out IntPtr phbm);
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory factory);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr ho);
  static bool Take(IShellItemImageFactory factory, int flags, out IntPtr hbmp) {
    int hr = factory.GetImage(new SIZE { cx = 160, cy = 90 }, flags, out hbmp);
    return hr == 0 && hbmp != IntPtr.Zero;
  }
  public static void Save(string file, string dest) {
    IShellItemImageFactory factory;
    SHCreateItemFromParsingName(file, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out factory);
    IntPtr hbmp;
    if (!Take(factory, 9, out hbmp) && !Take(factory, 0, out hbmp)) return;
    try {
      using (var bmp = Image.FromHbitmap(hbmp)) {
        if (bmp.Width < 1 || bmp.Height < 1) return;
        float scale = Math.Min(160f / bmp.Width, 90f / bmp.Height);
        int w = Math.Max(1, (int)(bmp.Width * scale));
        int h = Math.Max(1, (int)(bmp.Height * scale));
        using (var small = new Bitmap(w, h))
        using (var g = Graphics.FromImage(small)) {
          g.InterpolationMode = InterpolationMode.HighQualityBicubic;
          g.DrawImage(bmp, 0, 0, w, h);
          var quality = new EncoderParameters(1);
          quality.Param[0] = new EncoderParameter(Encoder.Quality, 68L);
          var codec = Array.Find(ImageCodecInfo.GetImageEncoders(), item => item.FormatID == ImageFormat.Jpeg.Guid);
          small.Save(dest, codec, quality);
        }
      }
    } finally { DeleteObject(hbmp); }
  }
}
"@
Add-Type -TypeDefinition $source -ReferencedAssemblies System.Drawing
$jobs = Get-Content -LiteralPath $env:PHOENIX_THUMB_LIST -Raw -Encoding UTF8 | ConvertFrom-Json
if ($jobs -isnot [System.Array]) { $jobs = @($jobs) }
foreach ($job in $jobs) {
  try { [PhoenixThumb]::Save([string]$job.src, [string]$job.dest) } catch {}
}
`;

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
  const key = crypto.createHash("sha1").update(`${file.path}|${file.size}|${file.modifiedTime}|160`).digest("hex");
  return path.join(cacheDir, `${key}.jpg`);
}

function ready(file) {
  try {
    return fs.existsSync(file) && fs.statSync(file).size > 32;
  } catch {
    return false;
  }
}

function run(command, args, timeout, env, cwd) {
  return new Promise((resolve) => {
    const proc = spawn(command, args, { cwd: cwd || undefined, windowsHide: true, stdio: "ignore", env: env ? { ...process.env, ...env } : process.env });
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

async function shellThumbs(jobs) {
  if (!jobs.length || process.platform !== "win32") return;
  const dir = path.dirname(jobs[0].output);
  const stamp = crypto.randomBytes(6).toString("hex");
  const list = path.join(dir, `batch-${stamp}.json`);
  const script = path.join(dir, `batch-${stamp}.ps1`);
  await fs.promises.writeFile(list, `\uFEFF${JSON.stringify(jobs.map((job) => ({ src: job.input, dest: job.output })))}`, "utf8");
  await fs.promises.writeFile(script, SHELL, "utf8");
  await run("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", script], 20000, { PHOENIX_THUMB_LIST: list });
  await fs.promises.rm(list, { force: true }).catch(() => undefined);
  await fs.promises.rm(script, { force: true }).catch(() => undefined);
}

function grab(video, dest, low) {
  const bins = playerBins();
  const remote = /^https?:\/\//i.test(String(video || ""));
  const net = remote ? ["--user-agent=Mozilla/5.0", "--referrer=https://mypikpak.com/"] : [];
  const scale = [`--vf=scale=${low ? 160 : 240}:-2`];
  const quiet = ["--no-config", "--really-quiet", "--no-audio", "--ao=null", "--vo=null", "--force-window=no", "--hwdec=no", "--frames=1", `--o=${dest}`, "--ovc=mjpeg", "--of=mjpeg", ...scale, ...net];
  return (async () => {
    for (const mpv of bins) {
      const cwd = mpv.includes("\\") || mpv.includes("/") ? path.dirname(mpv) : undefined;
      for (const start of ["3", "0"]) {
        await fs.promises.rm(dest, { force: true }).catch(() => undefined);
        await run(mpv, [...quiet, `--start=${start}`, video], 20000, null, cwd);
        if (await jpegFile(dest)) return true;
      }
    }
    return false;
  })();
}

async function jpegFile(file) {
  if (!ready(file)) return false;
  const data = await fs.promises.readFile(file);
  const start = data.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  if (start < 0) return false;
  if (start > 0) await fs.promises.writeFile(file, data.subarray(start));
  return true;
}

async function asData(file, video, low) {
  const cap = low ? 180000 : 2 * 1024 * 1024;
  let data = null;
  if (await jpegFile(file)) data = await fs.promises.readFile(file);
  if (!data || data.length > cap) {
    await fs.promises.rm(file, { force: true }).catch(() => undefined);
    const ok = await grab(video, file, low);
    if (!ok || !(await jpegFile(file))) return "";
    data = await fs.promises.readFile(file);
  }
  if (data.length < 32 || data.length > cap) return "";
  return `data:image/jpeg;base64,${data.toString("base64")}`;
}

function pruneCache(cacheDir) {
  let entries = [];
  try {
    entries = fs.readdirSync(cacheDir).filter((name) => name.endsWith(".jpg")).map((name) => {
      const full = path.join(cacheDir, name);
      const stat = fs.statSync(full);
      return { full, mtime: stat.mtimeMs, size: stat.size };
    });
  } catch {
    return;
  }
  entries.sort((a, b) => b.mtime - a.mtime);
  let used = 0;
  entries.forEach((entry, index) => {
    used += entry.size;
    if (index >= 800 || used > 180 * 1024 * 1024) fs.rmSync(entry.full, { force: true });
  });
}

async function thumbs(cacheDir, directory, files, onOne, canceled) {
  fs.mkdirSync(cacheDir, { recursive: true });
  pruneCache(cacheDir);
  const queue = (Array.isArray(files) ? files : []).filter((file) => {
    const ext = path.extname(String(file.path || "")).slice(1).toLowerCase();
    return (VIDEO.has(ext) || IMAGE.has(ext)) && file.path && inside(directory, file.path);
  });
  fs.mkdirSync(cacheDir, { recursive: true });
  const pending = [];
  const items = [];
  const emit = (item) => {
    items.push(item);
    if (!canceled()) onOne(item);
  };
  for (const file of queue) {
    if (canceled()) return items;
    const output = destFor(cacheDir, file);
    if (await jpegFile(output)) {
      const thumbnail = await asData(output, file.path);
      if (thumbnail) emit({ path: file.path, thumbnail });
    } else pending.push({ input: file.path, output, source: file.path });
  }
  for (let index = 0; index < pending.length && !canceled(); index += 4) {
    const slice = pending.slice(index, index + 4);
    await shellThumbs(slice);
    for (const file of slice) {
      if (canceled()) return items;
      try {
        const thumbnail = await asData(file.output, file.source);
        if (thumbnail) emit({ path: file.source, thumbnail });
      } catch {
        /* one bad file does not stop the folder */
      }
    }
  }
  return items;
}

async function frameOf(cacheDir, id, url) {
  if (!cacheDir || !id || !/^https?:\/\//i.test(String(url || ""))) return "";
  await fs.promises.mkdir(cacheDir, { recursive: true });
  const key = crypto.createHash("sha1").update(String(id)).digest("hex");
  const next = path.join(cacheDir, `cloud-160-${key}.jpg`);
  const prev = path.join(cacheDir, `cloud-sm-${key}.jpg`);
  if (!(await jpegFile(next)) && (await jpegFile(prev))) {
    const data = await fs.promises.readFile(prev);
    if (data.length > 32 && data.length < 2 * 1024 * 1024) return `data:image/jpeg;base64,${data.toString("base64")}`;
  }
  return asData(next, url, true);
}

module.exports = { thumbs, frameOf };
