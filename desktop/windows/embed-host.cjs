const { spawn } = require("node:child_process");
const path = require("node:path");

let proc = null;
let hwnd = "";
let dpiAware = false;
let starting = null;

function fail() {
  proc = null;
  hwnd = "";
  dpiAware = false;
  starting = null;
}

function start(parentHwnd) {
  if (proc && hwnd) return Promise.resolve({ hwnd, dpiAware });
  if (starting) return starting;
  starting = new Promise((resolve) => {
    const script = path.join(__dirname, "embed-host.ps1");
    let child;
    try {
      child = spawn("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", script, "-Parent", String(parentHwnd || "0")], {
        windowsHide: true,
        stdio: ["pipe", "pipe", "ignore"],
      });
    } catch {
      fail();
      resolve(null);
      return;
    }
    proc = child;
    let buf = "";
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (!value) fail();
      resolve(value);
    };
    child.once("error", () => finish(null));
    child.once("exit", () => {
      if (!settled) finish(null);
      else if (proc === child) fail();
    });
    child.stdout.on("data", (chunk) => {
      buf += chunk.toString();
      const id = buf.match(/HWND\s+(\d+)/);
      const dpi = buf.match(/DPI\s+([01])/);
      if (!id || !dpi) return;
      hwnd = id[1];
      dpiAware = dpi[1] === "1";
      finish({ hwnd, dpiAware });
    });
    setTimeout(() => finish(hwnd ? { hwnd, dpiAware } : null), 8000);
  });
  return starting;
}

function send(line) {
  if (!proc?.stdin?.writable) return;
  try { proc.stdin.write(`${line}\n`); } catch { /* host is gone */ }
}

function place(rect) {
  const radius = Math.max(8, Math.round(Number(rect.r) || 16));
  send(`PLACE ${Math.round(rect.x)} ${Math.round(rect.y)} ${Math.round(rect.w)} ${Math.round(rect.h)} ${radius}`);
}

function hide() {
  send("HIDE");
}

function stop() {
  const current = proc;
  send("QUIT");
  fail();
  setTimeout(() => { try { current?.kill(); } catch { /* already gone */ } }, 400);
}

module.exports = { start, place, hide, stop };
