const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

// Optional mythical-bridge.exe. One JSON object per line.
// request: {"id","method","params"}
// event:   {"rpc","event","..."}  progress stays open
// result:  {"rpc","ok",...} or {"rpc","ok":false,"message"}
// methods: download, cancel, list, gcid, thumbs, frame
// Missing binary returns null and the caller keeps the Node path.
// MPV stays in mpv.cjs. This process does not play video.

function binary() {
  const env = process.env.MYTHICAL_BRIDGE;
  const candidates = [
    env,
    path.join(__dirname, "mythical-bridge.exe"),
    path.join(__dirname, "mythical-bridge"),
    path.join(__dirname, "..", "native", "target", "release", "mythical-bridge.exe"),
    path.join(__dirname, "..", "native", "target", "release", "mythical-bridge"),
  ].filter(Boolean);
  return candidates.find((file) => {
    try {
      return fs.existsSync(file) && fs.statSync(file).isFile();
    } catch {
      return false;
    }
  }) || "";
}

let child = null;
let buf = "";
let seq = 0;
const pending = new Map();

function failAll(message) {
  for (const [id, job] of pending) {
    pending.delete(id);
    job.reject(new Error(message));
  }
}

function takeLine(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  const id = msg.rpc || msg.id;
  const job = id ? pending.get(id) : null;
  if (!job) return;
  if (msg.event) {
    job.onEvent?.(msg);
    return;
  }
  pending.delete(id);
  if (msg.ok) job.resolve(msg);
  else job.reject(new Error(msg.message || "原生工作沒有完成。"));
}

function ensure() {
  if (child && child.exitCode === null && !child.killed) return child;
  const file = binary();
  if (!file) return null;
  child = spawn(file, [], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  buf = "";
  child.stdout.on("data", (chunk) => {
    buf += chunk.toString();
    let nl = buf.indexOf("\n");
    while (nl >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) takeLine(line);
      nl = buf.indexOf("\n");
    }
  });
  child.on("exit", () => {
    failAll("下載引擎已結束。");
    child = null;
  });
  child.on("error", () => {
    failAll("下載引擎沒有起動。");
    child = null;
  });
  return child;
}

function request(method, params, onEvent) {
  const proc = ensure();
  if (!proc) return null;
  const id = `r${++seq}`;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onEvent });
    proc.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
  });
}

function download(body, onProgress) {
  return request("download", body, (msg) => {
    if (msg.event === "progress") onProgress?.({ loaded: msg.loaded, total: msg.total, threads: msg.threads });
  });
}

function call(method, params, onEvent) {
  return request(method, params, onEvent);
}

function cancel(id) {
  if (!child || child.exitCode !== null) return false;
  const proc = child;
  const rpc = `c${++seq}`;
  pending.set(rpc, { resolve() {}, reject() {} });
  proc.stdin.write(`${JSON.stringify({ id: rpc, method: "cancel", params: { id: String(id || "") } })}\n`);
  return true;
}

module.exports = { binary, download, cancel, call };
