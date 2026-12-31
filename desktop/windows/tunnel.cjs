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

function findSsh() {
  if (process.platform === "win32") {
    const sysRoot = process.env.SystemRoot || "C:\\Windows";
    const candidates = [
      path.join(sysRoot, "System32", "OpenSSH", "ssh.exe"),
      path.join(process.env.ProgramFiles || "C:\\Program Files", "Git", "usr", "bin", "ssh.exe"),
      "ssh.exe",
    ];
    return candidates.find((p) => p === "ssh.exe" || fs.existsSync(p)) || "ssh.exe";
  }
  return "/usr/bin/ssh";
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

function killProc(proc) {
  if (!proc || proc.killed || !proc.pid) return;
  if (process.platform === "win32") {
    try { spawn("taskkill.exe", ["/PID", String(proc.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); } catch { /* already gone */ }
    return;
  }
  try { proc.kill(); } catch { /* already gone */ }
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
  let publicUrl = "";
  let providerName = "";
  let verified = false;
  let targetPort = 0;
  let starting = null;

  function alive() {
    return Boolean(child && !child.killed && child.exitCode == null);
  }

  function stop() {
    const proc = child;
    child = null;
    publicUrl = "";
    providerName = "";
    verified = false;
    targetPort = 0;
    killProc(proc);
  }

  async function tryProvider({ name, cmd, args, urlRegex, readyRegex, probePath, urlTimeoutMs, probeTimeoutMs }) {
    let proc;
    try {
      proc = spawn(cmd, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      return { ok: false, message: `${name} 無法啟動。` };
    }
    let foundUrl = "";
    let registered = !readyRegex;
    let lastLog = "";
    const onData = (buf) => {
      const text = buf.toString();
      const match = text.match(urlRegex);
      if (match && !foundUrl) foundUrl = match[0];
      if (readyRegex && readyRegex.test(text)) registered = true;
      const line = text.trim().split(/\r?\n/).pop();
      if (line) lastLog = line.slice(0, 200);
    };
    proc.stdout?.on("data", onData);
    proc.stderr?.on("data", onData);

    const isUp = () => Boolean(proc && !proc.killed && proc.exitCode == null);
    const urlDeadline = Date.now() + (urlTimeoutMs || 15000);
    while (Date.now() < urlDeadline && isUp()) {
      if (foundUrl) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    if (!foundUrl || !isUp()) {
      killProc(proc);
      return { ok: false, message: lastLog || `${name} 未能取得公開網址。` };
    }

    if (probePath) {
      const probeUrl = `${foundUrl.replace(/\/+$/, "")}${probePath}`;
      const probeDeadline = Date.now() + (probeTimeoutMs || 16000);
      while (Date.now() < probeDeadline && isUp()) {
        if (registered || Date.now() > probeDeadline - 10000) {
          const ok = await probeHttpsReady(probeUrl, 4000);
          if (ok) {
            return { ok: true, proc, url: foundUrl, provider: name, verified: true };
          }
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      killProc(proc);
      return { ok: false, message: `${name} 連通測試失敗（DNS 或節點無法連線）。` };
    }

    return { ok: true, proc, url: foundUrl, provider: name, verified: true };
  }

  async function open(userData, port, options = {}) {
    const wanted = Number(port) || 0;
    const probePath = typeof options.probePath === "string" ? options.probePath : "";
    const multiProvider = Boolean(options.multiProvider);
    const force = Boolean(options.force);
    if (!wanted) return { ok: false, message: "本機服務沒有開。請先用本機模式打開 Phoenix。" };
    if (!force && alive() && publicUrl && targetPort === wanted) {
      return { ok: true, url: publicUrl, provider: providerName, verified };
    }
    if (alive()) stop();
    if (starting) return starting;

    starting = (async () => {
      try {
        const nullHostFile = process.platform === "win32" ? "NUL" : "/dev/null";
        const sshBin = findSsh();
        const attempts = [];

        if (multiProvider) {
          // 1. localhost.run via built-in OpenSSH (instant wildcard *.lhr.life DNS, zero propagation delay)
          attempts.push(async () =>
            tryProvider({
              name: "localhost.run",
              cmd: sshBin,
              args: [
                "-T",
                "-o", "StrictHostKeyChecking=no",
                "-o", `UserKnownHostsFile=${nullHostFile}`,
                "-o", "ServerAliveInterval=25",
                "-o", "ServerAliveCountMax=3",
                "-o", "ExitOnForwardFailure=yes",
                "-o", "ConnectTimeout=10",
                "-R", `80:127.0.0.1:${wanted}`,
                "nokey@localhost.run",
              ],
              urlRegex: /https:\/\/[a-z0-9-]+\.lhr\.life/i,
              probePath,
              urlTimeoutMs: 14000,
              probeTimeoutMs: 14000,
            }),
          );

          // 2. pinggy.io over port 443 (works even when ISP/router blocks port 22)
          attempts.push(async () =>
            tryProvider({
              name: "Pinggy",
              cmd: sshBin,
              args: [
                "-T",
                "-p", "443",
                "-o", "StrictHostKeyChecking=no",
                "-o", `UserKnownHostsFile=${nullHostFile}`,
                "-o", "ServerAliveInterval=25",
                "-o", "ServerAliveCountMax=3",
                "-o", "ExitOnForwardFailure=yes",
                "-o", "ConnectTimeout=10",
                "-R0:127.0.0.1:" + wanted,
                "a.pinggy.io",
              ],
              urlRegex: /https:\/\/[a-z0-9-]+\.a\.free\.pinggy\.link/i,
              probePath,
              urlTimeoutMs: 14000,
              probeTimeoutMs: 14000,
            }),
          );
        }

        // 3. Cloudflare Quick Tunnel (auto protocol + IPv4 edge)
        attempts.push(async () => {
          const exe = await ensureBinary(userData);
          return tryProvider({
            name: "Cloudflare",
            cmd: exe,
            args: [
              "tunnel",
              "--url", `http://127.0.0.1:${wanted}`,
              "--no-autoupdate",
              "--edge-ip-version", "4",
            ],
            urlRegex: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
            readyRegex: /Registered tunnel connection/i,
            probePath,
            urlTimeoutMs: 25000,
            probeTimeoutMs: 22000,
          });
        });

        const errors = [];
        for (const runAttempt of attempts) {
          const result = await runAttempt();
          if (result.ok && result.proc && result.url) {
            child = result.proc;
            publicUrl = result.url;
            providerName = result.provider || "";
            verified = Boolean(result.verified);
            targetPort = wanted;
            result.proc.on("exit", () => {
              if (child === result.proc) {
                child = null;
                publicUrl = "";
                providerName = "";
                verified = false;
                targetPort = 0;
              }
            });
            return { ok: true, url: publicUrl, provider: providerName, verified };
          }
          if (result.message) errors.push(result.message);
        }

        return {
          ok: false,
          message: `所有外網線路皆無法連通（${errors.slice(0, 2).join(" / ") || "請檢查電腦網路或 VPN 設定"}）。`,
        };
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
    provider: () => (alive() ? providerName : ""),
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

async function openMobileTunnel(userData, port, force = false) {
  return mobileSlot.open(userData, port, { probePath: "/mobile-auth", multiProvider: true, force });
}

function stopMobileTunnel() {
  mobileSlot.stop();
}

function mobileTunnelState() {
  return {
    url: mobileSlot.url(),
    provider: mobileSlot.provider(),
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
