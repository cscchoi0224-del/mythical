const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

let proc = null;
let ready = false;
let starting = null;
let seq = 1;
const pending = new Map();

function flushPending() {
  for (const [, entry] of pending) {
    clearTimeout(entry.timer);
    entry.resolve("");
  }
  pending.clear();
}

function reset() {
  proc = null;
  ready = false;
  starting = null;
  flushPending();
}

function start() {
  if (process.platform !== "win32") return Promise.resolve(false);
  if (proc && ready) return Promise.resolve(true);
  if (starting) return starting;
  const script = path.join(__dirname, "win-helper.ps1");
  if (!fs.existsSync(script)) return Promise.resolve(false);
  starting = new Promise((resolve) => {
    let child;
    try {
      child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], {
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      });
    } catch {
      reset();
      resolve(false);
      return;
    }
    proc = child;
    let buf = "";
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      ready = Boolean(ok);
      if (!ok && proc === child) {
        try { child.kill(); } catch { /* already gone */ }
        reset();
      } else if (ok) {
        starting = null;
      }
      resolve(Boolean(ok));
    };
    const bootTimer = setTimeout(() => finish(false), 12000);
    child.once("error", () => {
      clearTimeout(bootTimer);
      finish(false);
    });
    child.once("exit", () => {
      clearTimeout(bootTimer);
      if (!settled) finish(false);
      else if (proc === child) reset();
    });
    child.stdout.on("data", (chunk) => {
      buf += chunk.toString();
      let idx = buf.indexOf("\n");
      while (idx >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        idx = buf.indexOf("\n");
        if (!line) continue;
        if (line === "READY") {
          clearTimeout(bootTimer);
          finish(true);
          continue;
        }
        const match = /^RES\s+(\d+)(?:\s+(.*))?$/.exec(line);
        if (!match) continue;
        const entry = pending.get(match[1]);
        if (!entry) continue;
        pending.delete(match[1]);
        clearTimeout(entry.timer);
        entry.resolve((match[2] || "").trim());
      }
    });
  });
  return starting;
}

function warm() {
  void start();
}

function send(cmd, arg, timeoutMs) {
  if (!proc?.stdin?.writable || !ready) return Promise.resolve(null);
  const id = String(seq++);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve("");
    }, timeoutMs);
    pending.set(id, { resolve, timer });
    try {
      const payload = arg ? `${id} ${cmd} ${arg}\n` : `${id} ${cmd}\n`;
      proc.stdin.write(payload);
    } catch {
      clearTimeout(timer);
      pending.delete(id);
      resolve(null);
    }
  });
}

function legacyHdr(mode) {
  const script = path.join(__dirname, "enable-hdr.ps1");
  if (!fs.existsSync(script)) return Promise.resolve("");
  return new Promise((resolve) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, mode], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    const take = (chunk) => { out = `${out}${chunk.toString()}`.slice(-300); };
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);
    const timer = setTimeout(() => { try { child.kill(); } catch { /* already gone */ } resolve(out.trim()); }, 8000);
    child.once("exit", () => { clearTimeout(timer); resolve(out.trim()); });
    child.once("error", () => { clearTimeout(timer); resolve(""); });
  });
}

function legacyRaise() {
  const script = path.join(__dirname, "raise-player.ps1");
  if (!fs.existsSync(script)) return;
  try {
    const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], {
      windowsHide: true,
      stdio: "ignore",
    });
    setTimeout(() => { try { child.kill(); } catch { /* already finished */ } }, 8000);
  } catch { /* ignored */ }
}

async function hdr(mode = "on", timeoutMs = 2500) {
  if (process.platform !== "win32") return "";
  if (ready) {
    const res = await send("HDR", mode, timeoutMs);
    if (res !== null) return res;
  }
  const ok = await Promise.race([start(), new Promise((resolve) => setTimeout(() => resolve(false), Math.min(timeoutMs, 1800)))]);
  if (ok) {
    const res = await send("HDR", mode, timeoutMs);
    if (res !== null) return res;
  }
  return legacyHdr(mode);
}

function raise() {
  if (process.platform !== "win32") return;
  if (ready) {
    void send("RAISE", "", 800);
    return;
  }
  void start().then((ok) => {
    if (ok) void send("RAISE", "", 800);
    else legacyRaise();
  });
}

function stop() {
  const current = proc;
  try { current?.stdin?.write("QUIT\n"); } catch { /* already gone */ }
  reset();
  if (current) {
    setTimeout(() => { try { current.kill(); } catch { /* already gone */ } }, 300);
  }
}

module.exports = { warm, hdr, raise, stop };
