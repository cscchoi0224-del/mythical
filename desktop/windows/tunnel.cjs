const { spawn } = require("node:child_process");
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const { localServiceState } = require("./local-server.cjs");

const MAX_BYTES = 80 * 1024 * 1024;
let child = null;
let publicUrl = "";
let starting = null;

function binaryName() {
  return process.arch === "arm64" ? "cloudflared-windows-arm64.exe" : "cloudflared-windows-amd64.exe";
}

function binaryPath(userData) {
  return path.join(userData, "cloudflared.exe");
}

function download(url, dest, left = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { "User-Agent": "Mythical", Accept: "application/octet-stream" },
    }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location && left > 0) {
        res.resume();
        resolve(download(new URL(res.headers.location, url).href, dest, left - 1));
        return;
      }
      if (code !== 200) {
        res.resume();
        reject(new Error(`通道程式下載失敗（${code}）。`));
        return;
      }
      const file = fs.createWriteStream(dest);
      let size = 0;
      res.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          req.destroy(new Error("通道程式太大。"));
        }
      });
      res.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
      file.on("error", reject);
      res.on("error", reject);
    });
    req.setTimeout(120000, () => req.destroy(new Error("通道程式下載逾時。")));
    req.on("error", reject);
  });
}

async function ensureBinary(userData) {
  const dest = binaryPath(userData);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1024 * 1024) return dest;
  fs.mkdirSync(userData, { recursive: true });
  const partial = `${dest}.part`;
  const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/${binaryName()}`;
  await download(url, partial);
  fs.renameSync(partial, dest);
  return dest;
}

function watch(proc) {
  const take = (buf) => {
    const text = buf.toString();
    const found = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (found) publicUrl = found[0];
  };
  proc.stdout?.on("data", take);
  proc.stderr?.on("data", take);
  proc.on("exit", () => {
    if (child === proc) {
      child = null;
      publicUrl = "";
    }
  });
}

function alive() {
  return Boolean(child && !child.killed && child.exitCode == null);
}

async function openGrokTunnel(userData) {
  const local = localServiceState();
  if (!local?.ok || !local.port) return { ok: false, message: "本機服務沒有開。請先用本機模式打開 Phoenix。" };
  if (alive() && publicUrl) return { ok: true, url: publicUrl };
  if (starting) return starting;
  starting = (async () => {
    try {
      if (!alive()) {
        const exe = await ensureBinary(userData);
        publicUrl = "";
        const proc = spawn(exe, [
          "tunnel",
          "--url", `http://127.0.0.1:${local.port}`,
          "--no-autoupdate",
          "--protocol", "http2",
        ], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
        child = proc;
        watch(proc);
      }
      const deadline = Date.now() + 45000;
      while (Date.now() < deadline) {
        if (publicUrl) return { ok: true, url: publicUrl };
        if (!alive()) break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return { ok: false, message: "公開網址沒有建立。請檢查網路後再試。" };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "沒有建立公開網址。" };
    } finally {
      starting = null;
    }
  })();
  return starting;
}

function stopGrokTunnel() {
  const proc = child;
  child = null;
  publicUrl = "";
  if (!proc || proc.killed || !proc.pid) return;
  if (process.platform === "win32") {
    try { spawn("taskkill.exe", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); } catch { /* already gone */ }
    return;
  }
  try { proc.kill(); } catch { /* already gone */ }
}

module.exports = { openGrokTunnel, stopGrokTunnel };
