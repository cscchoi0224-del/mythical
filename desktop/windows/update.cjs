const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");

const MAX_BYTES = 30 * 1024 * 1024;
let busy = false;

const RELEASE = /^\/cscchoi0224-del\/mythical\/releases\/download\/[^/]+\/windows-shell\.zip$/i;

function allowed(url, pageUrl) {
  let target;
  let page;
  try {
    target = new URL(String(url || ""));
    page = pageUrl ? new URL(String(pageUrl)) : null;
  } catch {
    return false;
  }
  if (target.protocol !== "https:" || !target.pathname.endsWith("/windows-shell.zip")) return false;
  if (target.hostname === "github.com" && RELEASE.test(target.pathname)) return true;
  if (target.hostname === "mythical-2.grok.me") return true;
  if (page && target.origin === page.origin) return true;
  return false;
}

function download(url, dest, left = 5) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Mythical/2.0",
        Accept: "application/octet-stream,application/zip,*/*",
      },
    }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && left > 0) {
        res.resume();
        resolve(download(new URL(res.headers.location, url).href, dest, left - 1));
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
        if (got > MAX_BYTES) req.destroy(new Error("更新包太大。"));
      });
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
      file.on("error", reject);
    });
    req.setTimeout(60000, () => req.destroy(new Error("下載更新逾時。")));
    req.on("error", reject);
  });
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
    if (!name || name.endsWith("/")) continue;
    if (name.includes("..") || path.isAbsolute(name)) throw new Error("更新包不正確。");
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
    const source = path.join(from, name);
    const target = path.join(appDir, name);
    fs.cpSync(source, target, { recursive: true, force: true });
  }
  if (!fs.existsSync(path.join(appDir, "main.cjs"))) throw new Error("複製後找不到主程式。");
}

async function startUpdate({ url, pageUrl, appDir }) {
  if (busy) return { ok: false, message: "正在更新。" };
  if (!allowed(url, pageUrl)) return { ok: false, message: "這不是 Mythical 的更新包。" };
  if (!appDir) return { ok: false, message: "找不到程式資料夾。" };
  busy = true;
  const work = path.join(os.tmpdir(), `mythical-update-${Date.now()}`);
  const zip = path.join(work, "windows-shell.zip");
  const out = path.join(work, "out");
  fs.mkdirSync(work, { recursive: true });
  try {
    await download(url, zip);
    const stat = fs.statSync(zip);
    const head = fs.readFileSync(zip).subarray(0, 2).toString();
    if (stat.size < 1000 || stat.size > MAX_BYTES || head !== "PK") throw new Error("更新包不正確。");
    unzip(zip, out);
    installInto(out, appDir);
    return { ok: true, message: "已換上新版本，正在重新開啟。" };
  } catch (error) {
    busy = false;
    const text = error instanceof Error ? error.message : "沒有更新。";
    return { ok: false, message: text.includes("EPERM") || text.includes("EBUSY") ? "程式檔案被佔用，請先完全退出再按一次自動更新。" : text };
  }
}

module.exports = { startUpdate };
