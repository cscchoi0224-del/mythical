const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const VIDEO = new Set(["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg", "mpeg", "3gp", "ogv", "m2v", "vob"]);

const SHELL = `
$ErrorActionPreference = "Stop"
Add-Type -ReferencedAssemblies System.Drawing @"
using System;
using System.Drawing;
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
  static extern void SHCreateItemFromParsingName([MarshalAs(UnmanagedType.LPWStr)] string pszPath, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory factory);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr ho);
  public static void Save(string file, string dest) {
    IShellItemImageFactory factory;
    SHCreateItemFromParsingName(file, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out factory);
    IntPtr hbmp;
    int hr = factory.GetImage(new SIZE { cx = 480, cy = 270 }, 0, out hbmp);
    if (hr != 0 || hbmp == IntPtr.Zero) return;
    try {
      using (var bmp = Image.FromHbitmap(hbmp)) bmp.Save(dest, ImageFormat.Jpeg);
    } finally { DeleteObject(hbmp); }
  }
}
"@
$jobs = Get-Content -LiteralPath $env:PHOENIX_THUMB_LIST -Raw -Encoding UTF8 | ConvertFrom-Json
if ($jobs -isnot [System.Array]) { $jobs = @($jobs) }
foreach ($job in $jobs) {
  try { [PhoenixThumb]::Save([string]$job.src, [string]$job.dest) } catch {}
}
`;

function mpvBin() {
  const bundled = path.join(__dirname, "mpv", "mpv.exe");
  if (fs.existsSync(bundled)) return bundled;
  return "mpv.exe";
}

function inside(root, file) {
  const base = path.resolve(String(root || "")).toLowerCase();
  const next = path.resolve(String(file || "")).toLowerCase();
  return Boolean(base && next && (next === base || next.startsWith(base + path.sep)));
}

function destFor(cacheDir, file) {
  const key = crypto.createHash("sha1").update(`${file.path}|${file.size}|${file.modifiedTime}`).digest("hex");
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
  const list = path.join(path.dirname(jobs[0].output), "batch.json");
  const script = path.join(path.dirname(jobs[0].output), "batch.ps1");
  await fs.promises.writeFile(list, `\uFEFF${JSON.stringify(jobs.map((job) => ({ src: job.input, dest: job.output })))}`, "utf8");
  await fs.promises.writeFile(script, SHELL, "utf8");
  await run("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", script], 120000, { PHOENIX_THUMB_LIST: list });
  await fs.promises.rm(list, { force: true }).catch(() => undefined);
  await fs.promises.rm(script, { force: true }).catch(() => undefined);
}

function grab(video, dest) {
  const mpv = mpvBin();
  const cwd = path.dirname(mpv);
  const common = ["--no-config", "--really-quiet", "--no-audio", "--ao=null", "--hwdec=no", "--hr-seek=yes", "--frames=1", "--vf=scale=480:270:force_original_aspect_ratio=decrease", `--o=${dest}`, "--ovc=mjpeg"];
  const attempts = [
    [video, ...common, "--start=5", "--of=mjpeg"],
    [video, ...common, "--start=1", "--of=image2", "--ofopts=update=1"],
    [video, ...common, "--of=mjpeg"],
  ];
  return (async () => {
    for (const args of attempts) {
      await fs.promises.rm(dest, { force: true }).catch(() => undefined);
      await run(mpv, args, 45000, null, cwd);
      if (await jpegFile(dest)) return true;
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

async function asData(file, video) {
  let stat = 0;
  try { stat = (await fs.promises.stat(file)).size; } catch { stat = 0; }
  if (!(await jpegFile(file)) || stat > 180000) {
    await fs.promises.rm(file, { force: true }).catch(() => undefined);
    const ok = await grab(video, file);
    if (!ok || !(await jpegFile(file))) return "";
  }
  const data = await fs.promises.readFile(file);
  if (data.length < 32 || data.length > 500000) return "";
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
    return VIDEO.has(ext) && file.path && inside(directory, file.path);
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
  if (pending.length && !canceled()) await shellThumbs(pending);
  let cursor = 0;
  const worker = async () => {
    while (!canceled()) {
      const file = pending[cursor];
      cursor += 1;
      if (!file) return;
      try {
        const thumbnail = await asData(file.output, file.source);
        if (thumbnail) emit({ path: file.source, thumbnail });
      } catch {
        /* one bad file does not stop the folder */
      }
    }
  };
  await Promise.all([worker(), worker()]);
  return items;
}

module.exports = { thumbs };
