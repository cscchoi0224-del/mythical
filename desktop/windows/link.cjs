const fs = require("node:fs");

function classifyHome(url) {
  const next = String(url || "").trim();
  if (!next) return { ok: false, message: "請貼上 http 或 https 網址。" };
  if (/^file:/i.test(next) || /^[a-zA-Z]:[\\/]/.test(next) || next.startsWith("\\\\") || next.startsWith("/")) {
    return { ok: false, message: "本機請用 http://127.0.0.1，不要貼檔案路徑。" };
  }
  let parsed;
  try {
    parsed = new URL(next);
  } catch {
    return { ok: false, message: "請貼上 http 或 https 網址。" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, message: "請貼上 http 或 https 網址。" };
  }
  if (parsed.username || parsed.password) return { ok: false, message: "網址不能帶帳號密碼。" };
  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (local && parsed.protocol !== "http:") return { ok: false, message: "本機服務只走 http://127.0.0.1。" };
  return { ok: true, mode: local ? "local" : "remote", url: parsed.href };
}

function isLoopback(url) {
  const judged = classifyHome(url);
  return Boolean(judged.ok && judged.mode === "local");
}

function readStatus(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function writeStatus(file, data) {
  fs.mkdirSync(require("node:path").dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

function readVersions(root) {
  const path = require("node:path");
  const shell = readStatus(path.join(root, "version.json"));
  const web = readStatus(path.join(root, "web", "version.json"));
  const published = readStatus(path.join(root, "web", "public", "desktop-version.json"));
  const webVersion = String(web.web || published.web || "");
  const shellVersion = String(shell.shell || "");
  const expectedWeb = String(shell.web || "");
  const match = Boolean(shellVersion && webVersion && shellVersion === String(web.shell || published.shell || "") && expectedWeb === webVersion);
  const build = String(shell.build || "");
  const webBuild = String(web.build || published.build || "");
  return {
    shell: shellVersion,
    web: webVersion,
    build,
    webBuild,
    expectedWeb,
    match,
    warning: match || !shellVersion ? "" : webVersion ? `殼 ${shellVersion} 與網頁 ${webVersion} 不一致。` : "還沒有本機網頁建置。",
  };
}

module.exports = { classifyHome, isLoopback, readStatus, writeStatus, readVersions };
