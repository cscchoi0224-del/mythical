const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const zlib = require("node:zlib");

const MAX_SHELL = 30 * 1024 * 1024;
const MAX_WEB = 180 * 1024 * 1024;
let busy = false;

const SHELL_RELEASE = /^\/cscchoi0224-del\/mythical\/releases\/(?:download\/[^/]+|latest\/download)\/windows-shell\.zip$/i;
const WEB_RELEASE = /^\/cscchoi0224-del\/mythical\/releases\/(?:download\/[^/]+|latest\/download)\/windows-web\.zip$/i;
const SHELL_URL = "https://github.com/cscchoi0224-del/mythical/releases/download/v6.19/windows-shell.zip";
const WEB_URL = "https://github.com/cscchoi0224-del/mythical/releases/download/v6.19/windows-web.zip";
const VERSION_URLS = [
  "https://github.com/cscchoi0224-del/mythical/releases/latest/download/version.json",
  "https://github.com/cscchoi0224-del/mythical/releases/download/v6.19/version.json",
  "https://github.com/cscchoi0224-del/mythical/releases/download/v5.5/version.json",
];

function allowed(url, pageUrl, kind) {
  let target;
  let page;
  try {
    target = new URL(String(url || ""));
    page = pageUrl ? new URL(String(pageUrl)) : null;
  } catch {
    return false;
  }
  const name = kind === "web" ? "/windows-web.zip" : "/windows-shell.zip";
  const release = kind === "web" ? WEB_RELEASE : SHELL_RELEASE;
  if (!target.pathname.endsWith(name)) return false;
  const host = target.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (loopback) return target.protocol === "http:";
  if (target.protocol !== "https:") return false;
  if ((host === "github.com" || host === "www.github.com") && release.test(target.pathname)) return true;
  if (host === "mythical-2.grok.me") return true;
  if (page && target.origin === page.origin) return true;
  return false;
}

function downloadText(url, left = 5, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, {
      headers: { "User-Agent": "Mozilla/5.0 Mythical/6.19", Accept: "application/json,text/plain,*/*" },
    }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && left > 0) {
        res.resume();
        resolve(downloadText(new URL(res.headers.location, url).href, left - 1, timeoutMs));
        return;
      }
      if (code !== 200) {
        res.resume();
        reject(new Error(`版本檢查失敗（${code}）。`));
        return;
      }
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      res.on("error", reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error("版本檢查逾時。")));
    req.on("error", reject);
  });
}

function versionParts(value) {
  return String(value || "").match(/\d+/g)?.map((part) => Number(part)) || [];
}

function compareVersion(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  const count = Math.max(a.length, b.length);
  for (let index = 0; index < count; index += 1) {
    const diff = (a[index] || 0) - (b[index] || 0);
    if (diff) return diff;
  }
  return 0;
}

function isNewer(remote, local) {
  if (!remote?.build && !remote?.shell && !remote?.web) return false;
  const byName = compareVersion(remote.shell || remote.web, local?.shell || local?.web);
  if (byName > 0) return true;
  if (byName < 0) return false;
  return Number(remote.build || 0) > Number(local?.build || 0);
}

async function readRemoteVersion() {
  for (const url of VERSION_URLS) {
    try {
      const parsed = JSON.parse(await downloadText(url));
      if (parsed && (parsed.build || parsed.shell || parsed.web)) return parsed;
    } catch { /* try the next published address */ }
  }
  return null;
}

function releaseZip(kind) {
  const name = kind === "web" ? "windows-web.zip" : "windows-shell.zip";
  return [
    `https://github.com/cscchoi0224-del/mythical/releases/latest/download/${name}`,
    kind === "web" ? WEB_URL : SHELL_URL,
  ];
}

function downloadWithNode(url, dest, maxBytes, left) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Mythical/6.19",
        Accept: "application/octet-stream,application/zip,*/*",
      },
    }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && left > 0) {
        res.resume();
        resolve(downloadWithNode(new URL(res.headers.location, url).href, dest, maxBytes, left - 1));
        return;
      }
      if (code !== 200) {
        res.resume();
        reject(new Error(`更新包下載失敗（${code}）。`));
        return;
      }
      const file = fs.createWriteStream(dest);
      let got = 0;
      res.on("data", (chunk) => {
        got += chunk.length;
        if (got > maxBytes) req.destroy(new Error("更新包太大。"));
      });
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
      file.on("error", reject);
    });
    req.setTimeout(120000, () => req.destroy(new Error("下載更新逾時。")));
    req.on("error", reject);
  });
}

function download(url, dest, maxBytes, left = 5) {
  return downloadWithNode(url, dest, maxBytes, left);
}

function unzip(zipPath, dest) {
  const buf = fs.readFileSync(zipPath);
  const mark = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const eocd = buf.lastIndexOf(mark);
  if (eocd < 0) throw new Error("更新包不正確。");
  const count = buf.readUInt16LE(eocd + 10);
  let cursor = buf.readUInt32LE(eocd + 16);
  const root = path.resolve(dest);
  fs.mkdirSync(root, { recursive: true });
  for (let index = 0; index < count; index += 1) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) throw new Error("更新包不正確。");
    const method = buf.readUInt16LE(cursor + 10);
    const size = buf.readUInt32LE(cursor + 20);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const local = buf.readUInt32LE(cursor + 42);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    cursor += 46 + nameLen + extraLen + commentLen;
    if (!name || name.endsWith("/") || name.endsWith("\\")) continue;
    const parts = name.split(/[/\\]/);
    if (parts.some((part) => part === ".." || part === ".") || path.isAbsolute(name) || /^[a-zA-Z]:/.test(name)) throw new Error("更新包不正確。");
    const nameLenLocal = buf.readUInt16LE(local + 26);
    const extraLocal = buf.readUInt16LE(local + 28);
    const start = local + 30 + nameLenLocal + extraLocal;
    const compressed = buf.subarray(start, start + size);
    const data = method === 0 ? compressed : method === 8 ? zlib.inflateRawSync(compressed) : null;
    if (!data) throw new Error("更新包不正確。");
    const target = path.resolve(root, name);
    if (target !== root && !target.startsWith(`${root}${path.sep}`)) throw new Error("更新包不正確。");
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
  }
}

function installInto(from, appDir) {
  if (!fs.existsSync(path.join(from, "main.cjs"))) throw new Error("更新包不完整。");
  fs.mkdirSync(appDir, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (name === "web") continue;
    const source = path.join(from, name);
    const target = path.join(appDir, name);
    fs.cpSync(source, target, { recursive: true, force: true });
  }
  if (!fs.existsSync(path.join(appDir, "main.cjs"))) throw new Error("複製後找不到主程式。");
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function validateWeb(from, appDir) {
  const incoming = readJson(path.join(from, "version.json")) || readJson(path.join(from, "public", "desktop-version.json"));
  const shell = readJson(path.join(appDir, "version.json"));
  if (!incoming?.web || !incoming?.shell) throw new Error("網頁包沒有版本號，已停止安裝。");
  if (!fs.existsSync(path.join(from, "server", "index.mjs"))) throw new Error("網頁包不完整，找不到伺服器。");
  if (shell?.shell && incoming.shell !== shell.shell) {
    throw new Error(`這個網頁包要配合殼 ${incoming.shell}，現在的殼是 ${shell.shell}。請先更新殼，或改下同一版的網頁包。`);
  }
}

function installWeb(from, appDir) {
  validateWeb(from, appDir);
  const dest = path.join(appDir, "web");
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(from, dest, { recursive: true });
}

function fileHash(file) {
  try {
    return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  } catch {
    return "";
  }
}

function scheduleWindowsApply({ from, appDir, exe, web }) {
  const cmd = path.join(os.tmpdir(), "mythical-apply-update.cmd");
  const dest = web ? path.join(appDir, "web") : appDir;
  const skipWeb = web ? "" : " /XD web";
  const lines = [
    "@echo off",
    "timeout /t 3 /nobreak >nul",
    `robocopy "${from}" "${dest}" /E /R:10 /W:1 /NFL /NDL /NJH /NJS${skipWeb}`,
    `if exist "${exe}" start "" "${exe}"`,
  ];
  fs.writeFileSync(cmd, `${lines.join("\r\n")}\r\n`, "utf8");
  const proc = spawn("cmd.exe", ["/d", "/c", cmd], { detached: true, stdio: "ignore", windowsHide: true });
  proc.unref();
}

function loopback(url) {
  try {
    const host = new URL(String(url)).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
}

function where(url) {
  try {
    const target = new URL(String(url));
    return `${target.host}${target.pathname}`;
  } catch {
    return "網址不正確";
  }
}

async function installFrom({ url, pageUrl, appDir, exe, kind = "shell", beforeApply }) {
  const web = kind === "web";
  if (!allowed(url, pageUrl, web ? "web" : "shell")) return { ok: false, message: `這不是 Mythical 的更新包（${where(url)}）。` };
  if (!appDir) return { ok: false, message: "找不到程式資料夾。" };
  const maxBytes = web ? MAX_WEB : MAX_SHELL;
  const work = path.join(os.tmpdir(), `mythical-update-${Date.now()}`);
  const zip = path.join(work, web ? "windows-web.zip" : "windows-shell.zip");
  const out = path.join(work, "out");
  fs.mkdirSync(work, { recursive: true });
  try {
    await download(url, zip, maxBytes);
    const baked = path.join(appDir, "web", "public", web ? "windows-web.zip" : "windows-shell.zip");
    const got = fileHash(zip);
    const old = fileHash(baked);
    if (got && old && got === old) return { ok: false, message: "抓到的是程式自己帶的舊包，已略過。" };
    const stat = fs.statSync(zip);
    const head = fs.readFileSync(zip).subarray(0, 2).toString();
    if (stat.size < 1000 || stat.size > maxBytes || head !== "PK") throw new Error("更新包不正確。");
    unzip(zip, out);
    if (web) validateWeb(out, appDir);
    else if (!fs.existsSync(path.join(out, "main.cjs"))) throw new Error("更新包不完整。");
    if (typeof beforeApply === "function") await beforeApply();
    if (web) installWeb(out, appDir);
    else installInto(out, appDir);
    return { ok: true, message: web ? "已換上新的網頁，正在重新開啟。" : "已換上新版本，正在重新開啟。" };
  } catch (error) {
    const text = error instanceof Error ? error.message : "沒有更新。";
    const code = error && error.code ? String(error.code) : "";
    const locked = /EPERM|EBUSY|EACCES/i.test(`${code} ${text}`);
    if (locked && process.platform === "win32" && exe && fs.existsSync(path.join(out, web ? "server" : "main.cjs"))) {
      try {
        scheduleWindowsApply({ from: out, appDir, exe, web });
        return { ok: true, defer: true, message: "檔案被佔用。正在退出後換上，請稍等它自己打開。" };
      } catch { /* the message below is clearer than a second failure */ }
    }
    return { ok: false, message: locked ? "程式檔案被本機服務佔用。請完全退出後，到發布頁下載整包蓋掉。" : /ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN/i.test(`${code} ${text}`) ? "連不上更新伺服器。請用瀏覽器下載整包。" : text };
  }
}

async function startUpdate({ url, pageUrl, appDir, exe, kind = "shell", beforeApply }) {
  if (busy) return { ok: false, message: "正在更新。" };
  const web = kind === "web";
  const urls = [];
  for (const item of [...releaseZip(web ? "web" : "shell"), url]) {
    if (!item || urls.includes(item) || loopback(item)) continue;
    urls.push(item);
  }
  busy = true;
  const notes = [];
  try {
    for (const item of urls) {
      const result = await installFrom({ url: item, pageUrl, appDir, exe, kind, beforeApply });
      if (result.ok) return result;
      if (result.message && result.message !== "抓到的是程式自己帶的舊包，已略過。") notes.push(result.message);
    }
    const useful = notes.filter((item) => !item.startsWith("這不是 Mythical 的更新包"));
    const shown = useful.length ? useful : notes;
    return { ok: false, message: [...new Set(shown)].join(" ") || "沒有更新。" };
  } finally {
    busy = false;
  }
}

async function checkLatest({ local }) {
  const remote = await readRemoteVersion();
  if (!remote) return { hasUpdate: false, remote: null, shellOld: false, webOld: false };
  const shellOld = isNewer(remote, { shell: local?.shell, web: local?.shell, build: local?.build });
  const webOld = isNewer(remote, { shell: local?.web || local?.shell, web: local?.web, build: local?.webBuild || local?.build });
  return { hasUpdate: Boolean(shellOld || webOld), remote, shellOld, webOld };
}

async function pullLatest({ appDir, exe, local, remote, beforeApply }) {
  const latest = remote || (await readRemoteVersion());
  if (!latest) return { ok: false, message: "" };
  const shellOld = isNewer(latest, { shell: local?.shell, web: local?.shell, build: local?.build });
  const webOld = isNewer(latest, { shell: local?.web || local?.shell, web: local?.web, build: local?.webBuild || local?.build });
  if (!shellOld && !webOld) return { ok: false, message: "" };
  if (shellOld) {
    const shell = await startUpdate({ url: SHELL_URL, pageUrl: "https://github.com/cscchoi0224-del/mythical/", appDir, exe, kind: "shell", beforeApply });
    if (!shell.ok) return shell;
    if (shell.defer) return shell;
  }
  if (webOld || shellOld) {
    const web = await startUpdate({ url: WEB_URL, pageUrl: "https://github.com/cscchoi0224-del/mythical/", appDir, exe, kind: "web", beforeApply });
    if (!web.ok) return shellOld ? { ok: true, message: "殼已更新，網頁稍後再換。" } : web;
    return web;
  }
  return { ok: true, message: "已換上新版本，正在重新開啟。" };
}

module.exports = { startUpdate, pullLatest, checkLatest, allowed, WEB_URL, isNewer };
