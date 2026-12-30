const { spawn } = require("node:child_process");
const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const { localServiceState } = require("./local-server.cjs");

const MAX_BYTES = 80 * 1024 * 1024;
let downloading = null;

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
  if (downloading) return downloading;
  downloading = (async () => {
    try {
      fs.mkdirSync(userData, { recursive: true });
      const partial = `${dest}.part`;
      const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/${binaryName()}`;
      await download(url, partial);
      fs.renameSync(partial, dest);
      return dest;
    } finally {
      downloading = null;
    }
  })();
  return downloading;
}

function probeHttpsReady(urlStr, timeoutMs = 4500) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    try {
      const req = https.get(urlStr, {
        headers: { "User-Agent": "Mythical-Probe", Accept: "text/html,*/*" },
      }, (res) => {
        res.resume();
        const code = res.statusCode || 0;
        finish(code >= 200 && code < 500);
      });
      req.setTimeout(timeoutMs, () => {
        req.destroy();
        finish(false);
      });
      req.on("error", () => finish(false));
    } catch {
      finish(false);
    }
  });
}

function createTunnelSlot() {
  let child = null;
  let candidateUrl = "";
  let publicUrl = "";
  let registered = false;
  let verified = false;
  let targetPort = 0;
  let starting = null;
  let lastLog = "";

  function alive() {
    return Boolean(child && !child.killed && child.exitCode == null);
  }

  function watch(proc) {
    const take = (buf) => {
      const text = buf.toString();
      const found = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (found) candidateUrl = found[0];
      if (/Registered tunnel connection/i.test(text)) registered = true;
      const line = text.trim().split(/\r?\n/).pop();
      if (line) lastLog = line.slice(0, 240);
    };
    proc.stdout?.on("data", take);
    proc.stderr?.on("data", take);
    proc.on("exit", () => {
      if (child === proc) {
        child = null;
        candidateUrl = "";
        publicUrl = "";
        registered = false;
        verified = false;
        targetPort = 0;
      }
    });
  }

  function stop() {
    const proc = child;
    child = null;
    candidateUrl = "";
    publicUrl = "";
    registered = false;
    verified = false;
    targetPort = 0;
    lastLog = "";
    if (!proc || proc.killed || !proc.pid) return;
    if (process.platform === "win32") {
      try { spawn("taskkill.exe", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); } catch { /* already gone */ }
      return;
    }
    try { proc.kill(); } catch { /* already gone */ }
  }

  async function open(userData, port, options = {}) {
    const wanted = Number(port) || 0;
    const probePath = typeof options.probePath === "string" ? options.probePath : "";
    if (!wanted) return { ok: false, message: "本機服務沒有開。請先用本機模式打開 Phoenix。" };
    if (alive() && publicUrl && targetPort === wanted) return { ok: true, url: publicUrl, verified };
    if (alive() && targetPort !== wanted) stop();
    if (starting) return starting;
    starting = (async () => {
      try {
        if (!alive()) {
          const exe = await ensureBinary(userData);
          candidateUrl = "";
          publicUrl = "";
          registered = false;
          verified = false;
          lastLog = "";
          targetPort = wanted;
          const proc = spawn(exe, [
            "tunnel",
            "--url", `http://127.0.0.1:${wanted}`,
            "--no-autoupdate",
            "--protocol", "http2",
          ], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
          child = proc;
          watch(proc);
        }

        // Phase 1: Wait for cloudflared to emit the trycloudflare URL
        const urlDeadline = Date.now() + 35000;
        while (Date.now() < urlDeadline) {
          if (candidateUrl) break;
          if (!alive()) break;
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
        if (!candidateUrl || !alive()) {
          return { ok: false, message: "公開網址沒有建立。請檢查網路或 VPN／代理設定後再試。" };
        }

        // Phase 2: Wait for Cloudflare edge registration + DNS/HTTPS reachability
        if (probePath) {
          const readyDeadline = Date.now() + 30000;
          let probeUrl = `${candidateUrl.replace(/\/+$/, "")}${probePath}`;
          let registeredAt = registered ? Date.now() : 0;
          while (Date.now() < readyDeadline && alive()) {
            if (registered && !registeredAt) registeredAt = Date.now();
            // Give Cloudflare DNS ~2.5s after registration before first probe to avoid negative DNS caching
            if (registered || Date.now() > readyDeadline - 22000) {
              const reachable = await probeHttpsReady(probeUrl, 4000);
              if (reachable) {
                verified = true;
                publicUrl = candidateUrl;
                return { ok: true, url: publicUrl, verified: true };
              }
            }
            await new Promise((resolve) => setTimeout(resolve, 1500));
          }
          // Even if local PC proxy/DNS couldn't probe trycloudflare.com, expose URL after registration
          if (alive() && candidateUrl) {
            publicUrl = candidateUrl;
            verified = false;
            return {
              ok: true,
              url: publicUrl,
              verified: false,
              warning: "外網通道已建立，但本機暫時無法預檢 DNS。若手機顯示「找不到伺服器」，請稍等 10 秒再重新整理，或改用家用 Wi-Fi 區網。",
            };
          }
          return { ok: false, message: lastLog || "外網通道未能連線至 Cloudflare 伺服器。" };
        }

        publicUrl = candidateUrl;
        verified = true;
        return { ok: true, url: publicUrl, verified: true };
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : "沒有建立公開網址。" };
      } finally {
        starting = null;
      }
    })();
    return starting;
  }

  return {
    open,
    stop,
    url: () => (alive() ? publicUrl : ""),
    busy: () => Boolean(starting),
    verified: () => Boolean(alive() && publicUrl && verified),
  };
}

const grokSlot = createTunnelSlot();
const mobileSlot = createTunnelSlot();

async function openGrokTunnel(userData) {
  const local = localServiceState();
  if (!local?.ok || !local.port) return { ok: false, message: "本機服務沒有開。請先用本機模式打開 Phoenix。" };
  return grokSlot.open(userData, local.port);
}

function stopGrokTunnel() {
  grokSlot.stop();
}

async function openMobileTunnel(userData, port) {
  return mobileSlot.open(userData, port, { probePath: "/mobile-auth" });
}

function stopMobileTunnel() {
  mobileSlot.stop();
}

function mobileTunnelState() {
  return {
    url: mobileSlot.url(),
    busy: mobileSlot.busy(),
    verified: mobileSlot.verified(),
  };
}

module.exports = {
  openGrokTunnel,
  stopGrokTunnel,
  openMobileTunnel,
  stopMobileTunnel,
  mobileTunnelState,
};
