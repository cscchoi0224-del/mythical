const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const HOST = "127.0.0.1";
const BASE_PORT = 47821;

let child = null;
let adoptedPid = 0;
let generation = 0;
let state = { ok: false, url: "", port: 0, error: "", log: "" };
let restartTimer = null;
let restarts = 0;
let startedAt = 0;

function killTree(pid) {
  if (!pid) return;
  if (process.platform === "win32") {
    try { spawn("taskkill.exe", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" }); } catch { /* already gone */ }
    return;
  }
  try { process.kill(pid); } catch { /* already gone */ }
}

function logFile(userData) {
  return path.join(userData, "local-server.log");
}

function note(userData, line) {
  try {
    const file = logFile(userData);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.existsSync(file) && fs.statSync(file).size > 512 * 1024) {
      fs.rmSync(`${file}.1`, { force: true });
      fs.renameSync(file, `${file}.1`);
    }
    fs.appendFileSync(file, `${new Date().toISOString()} ${String(line).slice(0, 2000)}\n`);
  } catch { /* logging must not block startup */ }
}

function portFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, HOST);
  });
}

function healthy(port, timeout = 2000) {
  return new Promise((resolve) => {
    const req = http.get({ host: HOST, port, path: "/", timeout }, (res) => {
      res.resume();
      resolve((res.statusCode || 500) < 500);
    });
    req.on("error", () => resolve(false));
    req.setTimeout(timeout, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function pickPort() {
  for (let port = BASE_PORT; port < BASE_PORT + 20; port += 1) {
    if (await portFree(port)) return port;
  }
  return 0;
}

function entryPath(root) {
  return path.join(root, "web", "server", "index.mjs");
}

function fail(userData, error) {
  state = { ok: false, url: "", port: 0, error, log: logFile(userData) };
  note(userData, error);
  return state;
}

function remember(userData, pid, port) {
  try {
    fs.writeFileSync(path.join(userData, "local-server.json"), JSON.stringify({ pid, port, at: Date.now() }));
  } catch { /* the health check still works */ }
}

async function adopt(userData) {
  try {
    const saved = JSON.parse(fs.readFileSync(path.join(userData, "local-server.json"), "utf8"));
    if (!alive(saved.pid) || !(await healthy(saved.port, 500))) return null;
    state = { ok: true, url: `http://${HOST}:${saved.port}/`, port: saved.port, error: "", log: logFile(userData) };
    adoptedPid = Number(saved.pid) || 0;
    note(userData, `reuse ${state.url}`);
    return state;
  } catch {
    return null;
  }
}

function spawnServer(root, userData, port) {
  const entry = entryPath(root);
  const mine = ++generation;
  startedAt = Date.now();
  adoptedPid = 0;
  child = spawn(process.execPath, [entry], {
    cwd: path.join(root, "web"),
    windowsHide: true,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      HOST,
      PORT: String(port),
      NITRO_HOST: HOST,
      NITRO_PORT: String(port),
      MYTHICAL_DESKTOP: "1",
      MYTHICAL_DATA: userData,
      NODE_ENV: "production",
    },
  });
  remember(userData, child.pid, port);
  const write = (chunk) => note(userData, chunk.toString("utf8").trim());
  child.stdout?.on("data", write);
  child.stderr?.on("data", write);
  child.on("error", (error) => note(userData, error.message));
  child.on("exit", (code) => {
    note(userData, `exit ${code}`);
    if (child && child.pid) adoptedPid = 0;
    child = null;
    if (mine !== generation) return;
    if (Date.now() - startedAt > 20000) restarts = 0;
    restarts += 1;
    if (restarts > 3) {
      state = { ok: false, url: "", port: 0, error: `本機服務退出（${code ?? "?"}）。已停止重試，可改用遠端網址。`, log: logFile(userData) };
      return;
    }
    clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      void startLocalService({ root, userData, force: true });
    }, 400 * restarts);
  });
}

async function waitReady(port) {
  for (let i = 0; i < 200; i += 1) {
    if (!child) return false;
    if (await healthy(port, 500)) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}

async function startLocalService({ root, userData, force = false }) {
  if (!force && state.ok && state.port && (await healthy(state.port, 500))) return state;
  if (!force) {
    const reused = await adopt(userData);
    if (reused) return reused;
  }
  const entry = entryPath(root);
  if (!fs.existsSync(entry)) {
    return fail(userData, "安裝包裡沒有本機網頁。可以改用遠端網址，或先裝含網頁建置的版本。");
  }
  const port = await pickPort();
  if (!port) return fail(userData, "127.0.0.1:47821–47840 都被占用。請關掉其他 Mythical 後重試，或改用遠端網址。");
  try {
    spawnServer(root, userData, port);
  } catch (error) {
    const text = error instanceof Error ? error.message : "沒有啟動本機服務。";
    return fail(userData, /EACCES|EPERM/i.test(text) ? "系統不允許聽 127.0.0.1。請檢查防火牆後重試，或改用遠端網址。" : text);
  }
  const ready = await waitReady(port);
  if (!ready) {
    generation += 1;
    try { child?.kill(); } catch { /* already gone */ }
    child = null;
    return fail(userData, "本機服務沒有在時限內就緒。可改用遠端網址。詳情寫在應用程式資料夾的 local-server.log。");
  }
  restarts = 0;
  state = { ok: true, url: `http://${HOST}:${port}/`, port, error: "", log: logFile(userData) };
  note(userData, `ready ${state.url}`);
  return state;
}

function stopLocalService() {
  generation += 1;
  clearTimeout(restartTimer);
  const pid = child?.pid || adoptedPid;
  const proc = child;
  child = null;
  adoptedPid = 0;
  state = { ...state, ok: false, url: "", port: 0 };
  if (proc && !proc.killed) killTree(proc.pid);
  else killTree(pid);
  return new Promise((resolve) => {
    if (!pid || !alive(pid)) {
      resolve();
      return;
    }
    const timer = setInterval(() => {
      if (!alive(pid)) {
        clearInterval(timer);
        resolve();
      }
    }, 100);
    setTimeout(() => {
      clearInterval(timer);
      try { killTree(pid); } catch { /* already gone */ }
      resolve();
    }, 2500);
  });
}

function localServiceState() {
  return state;
}

module.exports = { startLocalService, stopLocalService, localServiceState };
