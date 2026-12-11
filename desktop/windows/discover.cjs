const { BrowserWindow } = require("electron");

const ALLOWED = new Set([
  "javbus.com",
  "www.javbus.com",
  "javdb.com",
  "www.javdb.com",
  "javten.com",
  "www.javten.com",
  "fc2ppv-db.com",
  "www.fc2ppv-db.com",
  "javarchive.com",
  "www.javarchive.com",
  "avbase.net",
  "www.avbase.net",
  "fc2cmadb.com",
  "www.fc2cmadb.com",
]);

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function allowed(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && ALLOWED.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

let windowPromise = null;

function hiddenWindow() {
  if (!windowPromise) {
    windowPromise = Promise.resolve().then(() => {
      const win = new BrowserWindow({
        show: false,
        skipTaskbar: true,
        width: 1280,
        height: 900,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          partition: "persist:discover",
          backgroundThrottling: false,
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.on("closed", () => { windowPromise = null; });
      return win;
    });
  }
  return windowPromise;
}

async function htmlOf(win) {
  try {
    return String(await win.webContents.executeJavaScript("document.documentElement.outerHTML", true) || "");
  } catch {
    return "";
  }
}

async function passGate(win) {
  try {
    await win.webContents.executeJavaScript(`(() => {
      const text = (node) => ((node.innerText || node.value || "") + "").replace(/\\s+/g, " ").trim();
      const nodes = [...document.querySelectorAll("a,button,input[type=button],input[type=submit]")];
      const hit = nodes.find((node) => /18|滿|满|同意|進入|进入|over|agree|yes/i.test(text(node)));
      if (hit) hit.click();
    })()`, true);
  } catch { /* 頁面還沒好 */ }
}

async function readDiscoverPage(target, code) {
  const url = String(target || "");
  const wanted = String(code || "").toUpperCase();
  if (!allowed(url)) return { ok: false, html: "", url: "", reason: "這個網址不在本機瀏覽器名單。" };
  const win = await hiddenWindow();
  if (win.isDestroyed()) return { ok: false, html: "", url: "", reason: "瀏覽器已經關掉。" };
  try {
    await win.loadURL(url);
    let html = "";
    const started = Date.now();
    while (Date.now() - started < 9000) {
      html = await htmlOf(win);
      const here = win.webContents.getURL();
      if (/driver-verify|age-verify|Just a moment|challenge/i.test(here) || /driver-verify|age-verify|Just a moment/i.test(html.slice(0, 1500))) {
        await passGate(win);
        await wait(700);
        continue;
      }
      if (html.includes("bigImage") || html.includes("current-title") || (wanted && html.toUpperCase().includes(wanted) && html.length > 8000)) break;
      await wait(400);
    }
    const here = win.webContents.getURL();
    if (/javdb\.com/i.test(here) && here.includes("/search") && wanted) {
      const next = await win.webContents.executeJavaScript(`(() => {
        const wanted = ${JSON.stringify(wanted)};
        const link = [...document.querySelectorAll("a.box")].find((node) => (node.innerText || "").toUpperCase().includes(wanted));
        return link ? link.href : "";
      })()`, true).catch(() => "");
      if (allowed(next)) {
        await win.loadURL(next);
        await wait(600);
        html = await htmlOf(win);
      }
    }
    if (/javten\.com/i.test(win.webContents.getURL()) && /\/search/.test(win.webContents.getURL())) {
      const next = await win.webContents.executeJavaScript(`(() => {
        const link = document.querySelector("a[href*='/video/']");
        return link ? link.href : "";
      })()`, true).catch(() => "");
      if (allowed(next)) {
        await win.loadURL(next);
        await wait(600);
        html = await htmlOf(win);
      }
    }
    return { ok: html.length > 500, html: html.slice(0, 1_500_000), url: win.webContents.getURL(), reason: html.length > 500 ? "" : "頁面是空的。" };
  } catch (error) {
    return { ok: false, html: "", url: "", reason: error instanceof Error ? error.message : "本機瀏覽器沒打開。" };
  }
}

module.exports = { readDiscoverPage };
