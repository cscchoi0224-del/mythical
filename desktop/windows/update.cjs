const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const https = require("node:https");
const os = require("node:os");
const path = require("node:path");

const MAX_BYTES = 30 * 1024 * 1024;
let busy = false;

function allowed(url, pageUrl) {
  let target;
  let page;
  try {
    target = new URL(String(url || ""));
    page = new URL(String(pageUrl || ""));
  } catch {
    return false;
  }
  if (target.origin !== page.origin) return false;
  if (target.protocol !== "https:" && target.hostname !== "localhost" && target.hostname !== "127.0.0.1") return false;
  return target.pathname.endsWith("/windows-shell.zip");
}

function download(url, dest, left = 5) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : http;
    const req = lib.get(url, { headers: { "User-Agent": "Mythical", Accept: "application/zip" } }, (res) => {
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
    req.on("error", reject);
  });
}

function runPowerShell(script, env) {
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
      windowsHide: true,
      env: { ...process.env, ...env },
    });
    let errorText = "";
    child.stderr.on("data", (chunk) => {
      errorText += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(errorText.trim() || "沒有解開更新包。"));
    });
  });
}

async function startUpdate({ url, pageUrl, appDir, exe }) {
  if (busy) return { ok: false, message: "正在更新。" };
  if (!allowed(url, pageUrl)) return { ok: false, message: "這不是 Mythical 的更新包。" };
  busy = true;
  const work = path.join(os.tmpdir(), `mythical-update-${Date.now()}`);
  const zip = path.join(work, "windows-shell.zip");
  const out = path.join(work, "out");
  fs.mkdirSync(work, { recursive: true });
  try {
    await download(url, zip);
    const stat = fs.statSync(zip);
    if (stat.size < 1000 || stat.size > MAX_BYTES) throw new Error("更新包不正確。");
    await runPowerShell(
      "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; Expand-Archive -LiteralPath $env:MYTHICAL_ZIP -DestinationPath $env:MYTHICAL_OUT -Force; if (-not (Test-Path -LiteralPath (Join-Path $env:MYTHICAL_OUT 'main.cjs'))) { throw '更新包不完整。' }",
      { MYTHICAL_ZIP: zip, MYTHICAL_OUT: out },
    );
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; while (Get-Process -Id $env:MYTHICAL_PID -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 300 }; Start-Sleep -Seconds 1; Copy-Item -LiteralPath (Join-Path $env:MYTHICAL_OUT '*') -Destination $env:MYTHICAL_DEST -Recurse -Force; Start-Process -FilePath $env:MYTHICAL_EXE"],
      {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: {
          ...process.env,
          MYTHICAL_OUT: out,
          MYTHICAL_PID: String(process.pid),
          MYTHICAL_DEST: appDir,
          MYTHICAL_EXE: exe,
        },
      },
    );
    child.unref();
    return { ok: true, message: "正在更新，完成後會自己打開。" };
  } catch (error) {
    busy = false;
    return { ok: false, message: error instanceof Error ? error.message : "沒有更新。" };
  }
}

module.exports = { startUpdate };
