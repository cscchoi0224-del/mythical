const fs = require("node:fs");
const path = require("node:path");

const TYPE_BIT = {
  main_frame: 1,
  sub_frame: 2,
  stylesheet: 4,
  script: 8,
  image: 16,
  font: 32,
  object: 64,
  xmlhttprequest: 128,
  ping: 256,
  csp_report: 512,
  media: 1024,
  websocket: 2048,
  other: 4096,
};
const ALL_TYPES = 8191;
const ELECTRON_TYPE = {
  mainFrame: "main_frame",
  subFrame: "sub_frame",
  stylesheet: "stylesheet",
  script: "script",
  image: "image",
  font: "font",
  object: "object",
  xhr: "xmlhttprequest",
  ping: "ping",
  cspReport: "csp_report",
  media: "media",
  webSocket: "websocket",
  other: "other",
};

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function hasRules(folder) {
  const manifest = readJson(path.join(folder, "manifest.json"));
  const list = manifest?.declarative_net_request?.rule_resources;
  return Array.isArray(list) && list.some((item) => item && item.enabled !== false && item.path);
}

function hostIs(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function typeMask(list) {
  if (!Array.isArray(list) || !list.length) return 0;
  let mask = 0;
  for (const name of list) mask |= TYPE_BIT[name] || 0;
  return mask;
}

function partyOf(host, initiator) {
  if (!initiator) return "";
  if (host === initiator || hostIs(host, initiator) || hostIs(initiator, host)) return "firstParty";
  return "thirdParty";
}

function simpleHost(filter) {
  const match = String(filter || "").match(/^\|\|([a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?)+)\^?\|?$/i);
  return match ? match[1].toLowerCase() : "";
}

function simplePath(filter) {
  const match = String(filter || "").match(/^\|\|([a-z0-9.-]+\.[a-z]{2,})(\^)?(\/[^|*^]*)(\^)?\|?$/i);
  if (!match) return null;
  return { host: match[1].toLowerCase(), path: match[3], sep: Boolean(match[4]) };
}

function filterBody(filter) {
  let text = String(filter || "");
  let domain = false;
  let left = false;
  let right = false;
  if (text.startsWith("||")) {
    domain = true;
    text = text.slice(2);
  } else if (text.startsWith("|")) {
    left = true;
    text = text.slice(1);
  }
  if (text.endsWith("|")) {
    right = true;
    text = text.slice(0, -1);
  }
  return { text, domain, left, right };
}

function toRegExp(filter, sensitive) {
  const part = filterBody(filter);
  if (!part.text || part.text.split("*").length > 5) return null;
  const body = part.text.split("*").map((piece) => {
    return piece.replace(/[.+?${}()|[\]\\]/g, "\\$&").replace(/\^/g, "(?:[^A-Za-z0-9_\\-.%]|$)");
  }).join("[\\s\\S]{0,180}");
  let source = body;
  if (part.domain) source = `(?:^|://|\\.)${source}`;
  else if (part.left) source = `^${source}`;
  if (part.right) source += "$";
  try {
    return new RegExp(source, sensitive ? "" : "i");
  } catch {
    return null;
  }
}

function tokenOf(filter) {
  const plain = filterBody(filter).text.toLowerCase();
  let best = "";
  for (const piece of plain.split(/[^a-z0-9%]+/)) {
    if (piece.length >= 4 && piece.length > best.length) best = piece;
  }
  return best;
}

function bump(map, key, priority) {
  const prev = map.get(key);
  if (prev === undefined || priority > prev) map.set(key, priority);
}

function emptyEngine() {
  return {
    blocks: 0,
    blockHost: new Map(),
    allowHost: new Map(),
    paths: new Map(),
    buckets: new Map(),
    loose: [],
    hostExtra: new Map(),
  };
}

function hostScoped(condition) {
  return !(
    condition.initiatorDomains || condition.excludedInitiatorDomains
    || condition.domains || condition.excludedDomains
    || condition.requestDomains || condition.excludedRequestDomains
    || condition.regexFilter
  );
}

function remember(engine, rule) {
  const action = rule?.action?.type;
  const block = action === "block";
  if (!block && action !== "allow" && action !== "allowAllRequests") return;
  const condition = rule.condition || {};
  const priority = Number(rule.priority) > 0 ? Number(rule.priority) : 1;
  const host = simpleHost(condition.urlFilter);
  if (host && hostScoped(condition)) {
    if (!condition.resourceTypes && !condition.excludedResourceTypes && !condition.domainType) {
      bump(block ? engine.blockHost : engine.allowHost, host, priority);
      if (block) engine.blocks += 1;
      return;
    }
    const list = engine.hostExtra.get(host) || [];
    list.push({
      block,
      priority,
      types: typeMask(condition.resourceTypes),
      excluded: typeMask(condition.excludedResourceTypes),
      party: condition.domainType === "firstParty" || condition.domainType === "thirdParty" ? condition.domainType : "",
    });
    engine.hostExtra.set(host, list);
    if (block) engine.blocks += 1;
    return;
  }
  const pathRule = hostScoped(condition) && !condition.resourceTypes && !condition.domainType ? simplePath(condition.urlFilter) : null;
  if (pathRule) {
    const list = engine.paths.get(pathRule.host) || [];
    list.push({ path: pathRule.path, sep: pathRule.sep, block, priority });
    engine.paths.set(pathRule.host, list);
    if (block) engine.blocks += 1;
    return;
  }
  const extra = {
    block,
    priority,
    types: typeMask(condition.resourceTypes),
    excluded: typeMask(condition.excludedResourceTypes),
    party: condition.domainType === "firstParty" || condition.domainType === "thirdParty" ? condition.domainType : "",
    initiators: condition.initiatorDomains || condition.domains || null,
    notInitiators: condition.excludedInitiatorDomains || condition.excludedDomains || null,
    requests: condition.requestDomains || null,
    notRequests: condition.excludedRequestDomains || null,
    text: "",
    re: null,
  };
  if (!condition.regexFilter && condition.urlFilter && !/[*|^]/.test(condition.urlFilter)) {
    extra.text = condition.isUrlFilterCaseSensitive ? condition.urlFilter : condition.urlFilter.toLowerCase();
    extra.sensitive = Boolean(condition.isUrlFilterCaseSensitive);
  } else if (condition.regexFilter) {
    if (condition.regexFilter.length > 180) return;
    try {
      extra.re = new RegExp(condition.regexFilter, condition.isUrlFilterCaseSensitive ? "" : "i");
    } catch {
      return;
    }
  } else if (condition.urlFilter) {
    extra.re = toRegExp(condition.urlFilter, condition.isUrlFilterCaseSensitive);
    if (!extra.re) return;
  } else if (!extra.requests) {
    return;
  }
  const token = tokenOf(condition.urlFilter || condition.regexFilter || extra.requests?.[0] || "");
  if (!token) {
    if (engine.loose.length < 200) engine.loose.push(extra);
  } else {
    const list = engine.buckets.get(token) || [];
    if (list.length < 40) list.push(extra);
    engine.buckets.set(token, list);
  }
  if (block) engine.blocks += 1;
}

function addFolder(engine, folder) {
  const manifest = readJson(path.join(folder, "manifest.json"));
  const resources = manifest?.declarative_net_request?.rule_resources;
  if (!Array.isArray(resources)) return;
  for (const resource of resources) {
    if (!resource || resource.enabled === false || !resource.path) continue;
    const file = path.join(folder, ...String(resource.path).split(/[\\/]/).filter(Boolean));
    let data = null;
    try {
      if (!fs.existsSync(file) || fs.statSync(file).size > 40 * 1024 * 1024) continue;
      data = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      continue;
    }
    const rules = Array.isArray(data) ? data : data?.rules;
    if (!Array.isArray(rules)) continue;
    for (const rule of rules) remember(engine, rule);
  }
}

function compile(folders) {
  const engine = emptyEngine();
  for (const folder of folders || []) addFolder(engine, folder);
  return engine;
}

function listed(host, domains) {
  if (!domains) return true;
  return domains.some((domain) => hostIs(host, String(domain || "").toLowerCase()));
}

function extraMatch(rule, details) {
  const bit = TYPE_BIT[ELECTRON_TYPE[details.resourceType] || "other"] || TYPE_BIT.other;
  if (rule.types && (rule.types & bit) === 0) return false;
  if (rule.excluded && (rule.excluded & bit) !== 0) return false;
  if (rule.party && rule.party !== details.party) return false;
  if (!listed(details.initiator, rule.initiators)) return false;
  if (rule.notInitiators && listed(details.initiator, rule.notInitiators)) return false;
  if (!listed(details.host, rule.requests)) return false;
  if (rule.notRequests && listed(details.host, rule.notRequests)) return false;
  if (rule.text) {
    const hay = rule.sensitive ? details.url : details.lower;
    if (!hay.includes(rule.text)) return false;
  } else if (rule.re && !rule.re.test(details.url)) {
    return false;
  }
  return true;
}

function consider(score, rule) {
  if (!rule) return;
  if (rule.block) score.block = Math.max(score.block, rule.priority);
  else score.allow = Math.max(score.allow, rule.priority);
}

function blocked(engine, details) {
  if (!engine || !engine.blocks) return false;
  let url;
  try { url = new URL(details.url); } catch { return false; }
  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost") return false;
  const initiator = (() => {
    try { return new URL(details.initiator || "").hostname.toLowerCase(); } catch { return ""; }
  })();
  const view = {
    url: details.url,
    lower: details.url.toLowerCase(),
    host,
    initiator,
    party: partyOf(host, initiator),
    resourceType: details.resourceType,
  };
  const score = { block: -1, allow: -1 };
  const path = `${url.pathname || "/"}${url.search || ""}`;
  const bit = TYPE_BIT[ELECTRON_TYPE[details.resourceType] || "other"] || TYPE_BIT.other;
  let name = host;
  while (name.includes(".")) {
    const blockedPriority = engine.blockHost.get(name);
    const allowedPriority = engine.allowHost.get(name);
    if (blockedPriority !== undefined) score.block = Math.max(score.block, blockedPriority);
    if (allowedPriority !== undefined) score.allow = Math.max(score.allow, allowedPriority);
    const extras = engine.hostExtra.get(name);
    if (extras) {
      for (const rule of extras) {
        if (rule.types && (rule.types & bit) === 0) continue;
        if (rule.excluded && (rule.excluded & bit) !== 0) continue;
        if (rule.party && rule.party !== view.party) continue;
        consider(score, rule);
      }
    }
    const paths = engine.paths.get(name);
    if (paths) {
      for (const rule of paths) {
        if (!path.startsWith(rule.path)) continue;
        if (rule.sep && path.length > rule.path.length && /[A-Za-z0-9_\-.%]/.test(path[rule.path.length])) continue;
        consider(score, rule);
      }
    }
    const dot = name.indexOf(".");
    const next = name.slice(dot + 1);
    if (!next.includes(".")) break;
    name = next;
  }
  const seen = new Set();
  const tokens = view.lower.split(/[^a-z0-9%]+/);
  for (const token of tokens) {
    if (token.length < 4 || seen.has(token)) continue;
    seen.add(token);
    const list = engine.buckets.get(token);
    if (!list) continue;
    for (const rule of list) {
      if (extraMatch(rule, view)) consider(score, rule);
    }
  }
  for (const rule of engine.loose) {
    if (extraMatch(rule, view)) consider(score, rule);
  }
  if (score.allow > score.block) return false;
  if (score.allow === score.block) return false;
  return score.block >= 0;
}

function installBlock(sess, foldersOf, isAppUrl) {
  let engine = emptyEngine();
  let listening = false;
  const cache = new Map();
  const CACHE_MAX = 2000;
  const listener = (details, callback) => {
    if (!engine.blocks || isAppUrl(details.url)) {
      callback({});
      return;
    }
    const key = `${details.resourceType || ""}\0${details.initiator || ""}\0${details.url}`;
    const cached = cache.get(key);
    if (cached !== undefined) {
      callback(cached ? { cancel: true } : {});
      return;
    }
    try {
      const hit = blocked(engine, details);
      if (cache.size >= CACHE_MAX) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(key, hit);
      callback(hit ? { cancel: true } : {});
    } catch {
      callback({});
    }
  };
  return {
    rebuild() {
      cache.clear();
      try {
        engine = compile(foldersOf());
      } catch {
        engine = emptyEngine();
      }
      if (engine.blocks > 0 && !listening) {
        sess.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, listener);
        listening = true;
      } else if (!engine.blocks && listening) {
        try { sess.webRequest.onBeforeRequest(null); } catch { /* already clear */ }
        listening = false;
      }
      return engine.blocks;
    },
  };
}

module.exports = { compile, blocked, hasRules, installBlock, emptyEngine };
