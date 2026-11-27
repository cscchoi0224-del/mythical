const fs = require("node:fs");
const path = require("node:path");

const HOSTS = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "google-analytics.com",
  "adservice.google.com",
  "pagead2.googlesyndication.com",
  "adnxs.com",
  "adsrvr.org",
  "rubiconproject.com",
  "pubmatic.com",
  "openx.net",
  "casalemedia.com",
  "criteo.com",
  "criteo.net",
  "taboola.com",
  "outbrain.com",
  "moatads.com",
  "adsafeprotected.com",
  "scorecardresearch.com",
  "quantserve.com",
  "amazon-adsystem.com",
  "media.net",
  "smartadserver.com",
  "adform.net",
  "serving-sys.com",
  "2mdn.net",
  "popads.net",
  "popcash.net",
  "propellerads.com",
  "exoclick.com",
  "trafficjunky.com",
  "juicyads.com",
  "yieldmo.com",
  "sharethrough.com",
  "triplelift.com",
  "indexww.com",
  "bidswitch.net",
  "tapad.com",
  "demdex.net",
  "omtrdc.net",
  "hotjar.com",
  "hotjar.io",
  "chartbeat.com",
  "chartbeat.net",
];

const PATHS = [/\/pagead\//i, /\/adsbygoogle\.js/i, /securepubads\.g\.doubleclick\.net/i];

function fileOf(userData) {
  return path.join(userData, "adblock.txt");
}

function readEnabled(userData) {
  try {
    const saved = fs.readFileSync(fileOf(userData), "utf8").trim();
    if (saved === "off") return false;
    if (saved === "on") return true;
  } catch { /* first launch */ }
  return true;
}

function isAd(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  const host = parsed.hostname.toLowerCase();
  if (HOSTS.some((item) => host === item || host.endsWith(`.${item}`))) return true;
  return PATHS.some((item) => item.test(url));
}

function installAdblock(sess, userData, isAppUrl) {
  let enabled = readEnabled(userData);
  sess.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => {
    if (!enabled || details.resourceType === "mainFrame" || isAppUrl(details.url)) {
      callback({});
      return;
    }
    callback(isAd(details.url) ? { cancel: true } : {});
  });
  return {
    enabled: () => enabled,
    setEnabled(next) {
      enabled = Boolean(next);
      fs.mkdirSync(userData, { recursive: true });
      fs.writeFileSync(fileOf(userData), enabled ? "on" : "off");
      return enabled;
    },
  };
}

const COSMETIC = `(() => {
  const id = "mythical-adblock";
  const old = document.getElementById(id);
  if (old) old.remove();
  if (!window.__mythicalAdblock) return;
  const style = document.createElement("style");
  style.id = id;
  style.textContent = "ins.adsbygoogle,iframe[src*='doubleclick'],iframe[src*='googlesyndication'],div[id^='google_ads'],div[id^='div-gpt-ad'],.ad-banner,.adsbox{display:none!important}";
  (document.documentElement || document.head).appendChild(style);
})()`;

module.exports = { installAdblock, COSMETIC };
