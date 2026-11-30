const fs = require("node:fs");
const path = require("node:path");
const { hasRules } = require("./block.cjs");

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function browsers() {
  const local = process.env.LOCALAPPDATA || "";
  return [
    ["Edge", path.join(local, "Microsoft", "Edge", "User Data")],
    ["Chrome", path.join(local, "Google", "Chrome", "User Data")],
  ];
}

function turnedOff(info) {
  if (!info || typeof info !== "object") return false;
  if (info.state === 0 || info.state === "0") return true;
  const reasons = info.disable_reasons;
  if (typeof reasons === "number") return reasons !== 0;
  if (Array.isArray(reasons)) return reasons.length > 0;
  return false;
}

function profilesOf(root) {
  const names = new Set(["Default"]);
  const state = readJson(path.join(root, "Local State"));
  const cache = state?.profile?.info_cache;
  if (cache && typeof cache === "object") {
    for (const name of Object.keys(cache)) names.add(name);
  }
  const last = state?.profile?.last_used;
  if (typeof last === "string" && last) names.add(last);
  return [...names]
    .filter((name) => fs.existsSync(path.join(root, name, "Extensions")))
    .map((name) => path.join(root, name));
}

function localize(dir, manifest, name) {
  const text = String(name || "");
  const token = text.match(/^__MSG_([A-Za-z0-9_@]+)__$/);
  if (!token) return text;
  const locale = manifest.default_locale || "en";
  for (const loc of [locale, "zh_TW", "zh_CN", "zh", "en", "en_US"]) {
    const messages = readJson(path.join(dir, "_locales", loc, "messages.json"));
    const msg = messages?.[token[1]] || messages?.[token[1].toLowerCase()];
    if (msg?.message) return String(msg.message);
  }
  return token[1];
}

function popupOf(manifest) {
  const action = manifest.action || manifest.browser_action || manifest.page_action || {};
  const popup = action.default_popup || manifest.options_ui?.page || manifest.options_page || "";
  return typeof popup === "string" ? popup.replace(/^\//, "") : "";
}

function iconFile(dir, manifest) {
  const action = manifest.action || manifest.browser_action || {};
  const icons = action.default_icon || manifest.icons || {};
  const list = typeof icons === "string" ? [icons] : ["32", "48", "128", "16"].map((size) => icons[size]).filter(Boolean);
  for (const rel of list) {
    const file = path.join(dir, String(rel));
    if (fs.existsSync(file)) return file;
  }
  return "";
}

function iconData(file) {
  if (!file || !fs.existsSync(file)) return "";
  const buf = fs.readFileSync(file);
  if (!buf.length || buf.length > 80000) return "";
  const ext = path.extname(file).toLowerCase();
  const mime = ext === ".svg" ? "image/svg+xml" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function folderOf(profileDir, id, info) {
  const given = String(info?.path || "");
  if (given && path.isAbsolute(given) && fs.existsSync(path.join(given, "manifest.json"))) return given;
  const root = path.join(profileDir, "Extensions");
  if (given) {
    const direct = path.join(root, ...given.split(/[\\/]/).filter(Boolean));
    if (fs.existsSync(path.join(direct, "manifest.json"))) return direct;
  }
  const parent = path.join(root, id);
  if (!fs.existsSync(parent)) return "";
  const versions = fs.readdirSync(parent, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const latest = versions[versions.length - 1];
  return latest && fs.existsSync(path.join(parent, latest, "manifest.json")) ? path.join(parent, latest) : "";
}

function usable(manifest) {
  if (!manifest || typeof manifest !== "object") return false;
  if (manifest.theme && !manifest.content_scripts && !manifest.background && !manifest.action && !manifest.browser_action) return false;
  return true;
}

function discover() {
  const found = [];
  const seen = new Set();
  for (const [browser, root] of browsers()) {
    if (!fs.existsSync(root)) continue;
    for (const profileDir of profilesOf(root)) {
      const prefs = readJson(path.join(profileDir, "Preferences")) || {};
      const secure = readJson(path.join(profileDir, "Secure Preferences")) || {};
      const settings = { ...(secure.extensions?.settings || {}), ...(prefs.extensions?.settings || {}) };
      const extensionsDir = path.join(profileDir, "Extensions");
      let ids = [];
      try {
        ids = fs.readdirSync(extensionsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
      } catch { continue; }
      const known = new Set([...Object.keys(settings), ...ids]);
      for (const id of known) {
        const info = settings[id];
        if (info && turnedOff(info)) continue;
        if (!info && Object.keys(settings).length) continue;
        const folder = folderOf(profileDir, id, info || {});
        if (!folder || seen.has(folder)) continue;
        const manifest = readJson(path.join(folder, "manifest.json"));
        if (!usable(manifest)) continue;
        seen.add(folder);
        found.push({
          storeId: id,
          name: localize(folder, manifest, manifest.name) || id,
          version: String(manifest.version || info?.manifest?.version || ""),
          browser,
          path: folder,
          popup: popupOf(manifest),
          icon: iconFile(folder, manifest),
        });
      }
    }
  }
  return found;
}

function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.name === "_metadata") continue;
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dest);
    else if (entry.isFile()) fs.copyFileSync(src, dest);
  }
}

function stage(userData, item) {
  const dest = path.join(userData, "extension-cache", `${item.browser}-${item.storeId || "local"}-${item.version || "0"}`);
  if (!fs.existsSync(path.join(dest, "manifest.json"))) {
    fs.rmSync(dest, { recursive: true, force: true });
    copyTree(item.path, dest);
  }
  return dest;
}

function loader(sess) {
  if (sess.extensions && typeof sess.extensions.loadExtension === "function") {
    return (folder) => sess.extensions.loadExtension(folder, { allowFileAccess: true });
  }
  return (folder) => sess.loadExtension(folder, { allowFileAccess: true });
}

function unloader(sess) {
  if (sess.extensions && typeof sess.extensions.removeExtension === "function") {
    return (id) => sess.extensions.removeExtension(id);
  }
  return (id) => sess.removeExtension(id);
}

function bookFile(userData) {
  return path.join(userData, "extensions.json");
}

function readBook(userData) {
  const data = readJson(bookFile(userData)) || {};
  return {
    disabled: Array.isArray(data.disabled) ? data.disabled.map(String) : [],
    added: Array.isArray(data.added) ? data.added.map(String) : [],
  };
}

function writeBook(userData, book) {
  fs.mkdirSync(userData, { recursive: true });
  fs.writeFileSync(bookFile(userData), JSON.stringify({ disabled: book.disabled, added: book.added }));
}

function addedItem(folder) {
  const manifest = readJson(path.join(folder, "manifest.json"));
  if (!usable(manifest)) return null;
  return {
    storeId: "",
    name: localize(folder, manifest, manifest.name) || path.basename(folder),
    version: String(manifest.version || ""),
    browser: "自己加入",
    path: folder,
    popup: popupOf(manifest),
    icon: iconFile(folder, manifest),
  };
}

function createExtensions(sess, userData) {
  const book = readBook(userData);
  const load = loader(sess);
  const unload = unloader(sess);
  let items = [];

  function publish() {
    return items.map((item) => ({
      id: item.id,
      name: item.name,
      version: item.version,
      browser: item.browser,
      enabled: item.enabled,
      error: item.error,
      popup: item.popup,
      icon: item.enabled ? iconData(item.icon) : "",
    }));
  }

  async function loadOne(item) {
    const key = item.storeId || item.path;
    if (book.disabled.includes(key) || book.disabled.includes(item.path)) {
      items.push({ ...item, id: item.storeId || item.path, enabled: false, error: "" });
      return;
    }
    let folder = "";
    try {
      folder = stage(userData, item);
      const loaded = await Promise.race([
        load(folder),
        new Promise((_, reject) => setTimeout(() => reject(new Error("載入逾時")), 12000)),
      ]);
      items.push({
        ...item,
        staged: folder,
        id: loaded.id,
        name: loaded.name || item.name,
        version: loaded.version || item.version,
        enabled: true,
        error: "",
      });
    } catch (error) {
      const rules = folder && hasRules(folder);
      items.push({
        ...item,
        staged: folder,
        id: item.storeId || item.path,
        enabled: Boolean(rules),
        error: rules ? "" : (error instanceof Error ? error.message : "沒有載入。"),
      });
    }
  }

  const ready = (async () => {
    const queue = [];
    const seen = new Set();
    for (const folder of book.added) {
      const item = addedItem(folder);
      if (!item || seen.has(item.path)) continue;
      seen.add(item.path);
      queue.push(item);
    }
    for (const item of discover()) {
      if (seen.has(item.path)) continue;
      seen.add(item.path);
      queue.push(item);
    }
    for (const item of queue) await loadOne(item);
  })();

  return {
    ready,
    list() {
      return publish();
    },
    async setEnabled(id, enabled) {
      await ready;
      const item = items.find((entry) => entry.id === id || entry.storeId === id || entry.path === id);
      if (!item) return publish();
      const keys = new Set([item.id, item.storeId, item.path].filter(Boolean));
      if (!enabled) {
        for (const key of keys) if (!book.disabled.includes(key)) book.disabled.push(key);
        writeBook(userData, book);
        if (item.enabled) {
          try { unload(item.id); } catch { /* already gone */ }
        }
        item.enabled = false;
        return publish();
      }
      book.disabled = book.disabled.filter((key) => !keys.has(key));
      writeBook(userData, book);
      if (!item.enabled) {
        try {
          const folder = stage(userData, item);
          item.staged = folder;
          const loaded = await load(folder);
          item.id = loaded.id;
          item.name = loaded.name || item.name;
          item.enabled = true;
          item.error = "";
        } catch (error) {
          item.enabled = Boolean(item.staged && hasRules(item.staged));
          item.error = item.enabled ? "" : (error instanceof Error ? error.message : "沒有載入。");
        }
      }
      return publish();
    },
    async add(folder) {
      await ready;
      const item = addedItem(folder);
      if (!item) return { ok: false, message: "這個資料夾沒有 manifest.json。", list: publish() };
      if (!book.added.includes(folder)) {
        book.added.push(folder);
        writeBook(userData, book);
      }
      if (!items.some((entry) => entry.path === folder)) await loadOne(item);
      return { ok: true, list: publish() };
    },
    find(id) {
      return items.find((entry) => entry.id === id);
    },
    folders() {
      const out = [];
      for (const item of items) {
        const keys = [item.id, item.storeId, item.path].filter(Boolean);
        if (keys.some((key) => book.disabled.includes(key))) continue;
        if (item.staged) out.push(item.staged);
        else if (item.path) out.push(item.path);
      }
      return out;
    },
  };
}

module.exports = { createExtensions };
