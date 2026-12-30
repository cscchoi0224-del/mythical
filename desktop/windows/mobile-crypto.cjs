const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const PBKDF2_ITERATIONS = 12000;
const CHALLENGE_TTL_MS = 60 * 1000;
const PAIR_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CHALLENGES = 128;
const MAX_SESSIONS = 32;
const COOKIE_NAME = "phoenix_m";
const PASSCODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function getSafeStorage() {
  try {
    const electron = require("electron");
    const ss = electron?.safeStorage;
    if (ss && typeof ss.isEncryptionAvailable === "function" && ss.isEncryptionAvailable()) {
      return ss;
    }
  } catch {
    /* headless / unit test mode */
  }
  return null;
}

function timingEqualHex(leftHex, rightHex) {
  if (typeof leftHex !== "string" || typeof rightHex !== "string") return false;
  const a = Buffer.from(leftHex, "utf8");
  const b = Buffer.from(rightHex, "utf8");
  if (!a.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sha256Hex(value) {
  return crypto.createHash("sha256").update(String(value || ""), "utf8").digest("hex");
}

function generatePasscode(length = 8) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += PASSCODE_ALPHABET[bytes[i] % PASSCODE_ALPHABET.length];
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

function ensureMasterKey(dataDir) {
  const dir = path.join(dataDir, "mobile-access");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const dpapiFile = path.join(dir, "master.dpapi");
  const rawFile = path.join(dir, "master.key");
  const ss = getSafeStorage();

  if (ss && fs.existsSync(dpapiFile)) {
    try {
      const encrypted = fs.readFileSync(dpapiFile);
      const hex = ss.decryptString(encrypted);
      const buf = Buffer.from(hex, "hex");
      if (buf.length === 32) return { key: buf, dpapi: true };
    } catch {
      /* regenerate if corrupted or migrated across Windows accounts */
    }
  }

  if (fs.existsSync(rawFile)) {
    try {
      const hex = fs.readFileSync(rawFile, "utf8").trim();
      const buf = Buffer.from(hex, "hex");
      if (buf.length === 32) {
        if (ss) {
          try {
            fs.writeFileSync(dpapiFile, ss.encryptString(hex), { mode: 0o600 });
            fs.rmSync(rawFile, { force: true });
            return { key: buf, dpapi: true };
          } catch {
            /* keep rawFile if DPAPI write fails */
          }
        }
        return { key: buf, dpapi: false };
      }
    } catch {
      /* regenerate below */
    }
  }

  const key = crypto.randomBytes(32);
  const hex = key.toString("hex");
  if (ss) {
    try {
      fs.writeFileSync(dpapiFile, ss.encryptString(hex), { mode: 0o600 });
      fs.rmSync(rawFile, { force: true });
      return { key, dpapi: true };
    } catch {
      /* fall through to raw key file */
    }
  }
  fs.writeFileSync(rawFile, hex, { mode: 0o600 });
  return { key, dpapi: false };
}

function sealJson(masterKey, value, aad = "phoenix-mobile") {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey, iv);
  cipher.setAAD(Buffer.from(String(aad), "utf8"));
  const plain = Buffer.from(JSON.stringify(value), "utf8");
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${Buffer.concat([iv, tag, encrypted]).toString("base64url")}`;
}

function unsealJson(masterKey, sealed, aad = "phoenix-mobile") {
  try {
    const text = String(sealed || "").trim();
    if (!text.startsWith("v1.")) return null;
    const raw = Buffer.from(text.slice(3), "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey, iv);
    decipher.setAAD(Buffer.from(String(aad), "utf8"));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    return JSON.parse(plain);
  } catch {
    return null;
  }
}

function writeSealedFile(filePath, masterKey, value, aad) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, sealJson(masterKey, value, aad), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

function readSealedFile(filePath, masterKey, aad) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    return unsealJson(masterKey, raw, aad);
  } catch {
    return null;
  }
}

function normalizePasscode(passcode) {
  return String(passcode || "").trim();
}

function deriveClientKey(passcode, saltHex, iterations = PBKDF2_ITERATIONS) {
  return crypto.pbkdf2Sync(
    Buffer.from(normalizePasscode(passcode), "utf8"),
    Buffer.from(String(saltHex), "hex"),
    Number(iterations) || PBKDF2_ITERATIONS,
    32,
    "sha256",
  );
}

function createPasscodeRecord(passcode) {
  const clean = normalizePasscode(passcode);
  if (clean.length < 6 || clean.length > 64) {
    throw new Error("存取密碼長度需為 6 至 64 字元。");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const clientKey = deriveClientKey(clean, salt, PBKDF2_ITERATIONS);
  return {
    salt,
    iterations: PBKDF2_ITERATIONS,
    clientKeyHex: clientKey.toString("hex"),
    passcodeDisplay: clean,
    updatedAt: Date.now(),
  };
}

function computeAuthProof(clientKeyHex, challengeId, nonce) {
  return crypto
    .createHmac("sha256", Buffer.from(String(clientKeyHex), "hex"))
    .update(`phoenix-auth:v1:${challengeId}:${nonce}`, "utf8")
    .digest("hex");
}

function parseCookies(header) {
  const out = {};
  const text = String(header || "");
  for (const part of text.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (name) out[name] = val;
  }
  return out;
}

function formatDeviceName(ua) {
  const text = String(ua || "");
  if (/iPhone/i.test(text)) return /CriOS/i.test(text) ? "iPhone Chrome" : "iPhone Safari";
  if (/iPad/i.test(text)) return "iPad";
  if (/Android/i.test(text)) {
    if (/EdgA/i.test(text)) return "Android Edge";
    if (/Firefox/i.test(text)) return "Android Firefox";
    if (/Chrome/i.test(text)) return "Android Chrome";
    return "Android 裝置";
  }
  if (/Macintosh|Mac OS/i.test(text)) return "Mac 瀏覽器";
  if (/Windows/i.test(text)) return "Windows 瀏覽器";
  return "行動瀏覽器";
}

function createMobileAuthStore(dataDir) {
  const dir = path.join(dataDir, "mobile-access");
  const { key: masterKey, dpapi } = ensureMasterKey(dataDir);
  const configFile = path.join(dir, "config.enc");
  const vaultFile = path.join(dir, "vault.enc");
  const sessionsFile = path.join(dir, "sessions.enc");

  let config = readSealedFile(configFile, masterKey, "mobile-config") || null;
  if (!config || !config.passcode?.clientKeyHex) {
    config = {
      enabled: false,
      publicTunnel: false,
      passcode: createPasscodeRecord(generatePasscode(8)),
    };
    writeSealedFile(configFile, masterKey, config, "mobile-config");
  }

  let vault = readSealedFile(vaultFile, masterKey, "mobile-vault") || {
    username: "",
    creds: null,
    tagBook: null,
    localFolder: null,
    updatedAt: 0,
  };

  const sessions = new Map();
  const savedSessions = readSealedFile(sessionsFile, masterKey, "mobile-sessions");
  if (Array.isArray(savedSessions)) {
    const now = Date.now();
    for (const item of savedSessions) {
      if (item && typeof item.sid === "string" && Number(item.exp) > now) {
        sessions.set(item.sid, item);
      }
    }
  }

  const challenges = new Map();
  const pairTickets = new Map();
  const failures = new Map();

  function persistConfig() {
    writeSealedFile(configFile, masterKey, config, "mobile-config");
  }

  function persistVault() {
    writeSealedFile(vaultFile, masterKey, vault, "mobile-vault");
  }

  function persistSessions() {
    const now = Date.now();
    const list = [];
    for (const [sid, item] of sessions) {
      if (Number(item.exp) <= now) {
        sessions.delete(sid);
        continue;
      }
      list.push(item);
    }
    writeSealedFile(sessionsFile, masterKey, list.slice(-MAX_SESSIONS), "mobile-sessions");
  }

  function checkRateLimit(ip) {
    const key = String(ip || "unknown");
    const now = Date.now();
    const entry = failures.get(key);
    if (!entry) return { allowed: true, retryAfterSec: 0 };
    if (entry.lockUntil > now) {
      return { allowed: false, retryAfterSec: Math.ceil((entry.lockUntil - now) / 1000) };
    }
    if (now - entry.lastAt > 15 * 60 * 1000) {
      failures.delete(key);
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  function recordFailure(ip) {
    const key = String(ip || "unknown");
    const now = Date.now();
    const prev = failures.get(key);
    const count = prev && now - prev.lastAt <= 15 * 60 * 1000 ? prev.count + 1 : 1;
    let lockMs = 0;
    if (count >= 11) lockMs = 15 * 60 * 1000;
    else if (count >= 8) lockMs = 5 * 60 * 1000;
    else if (count >= 5) lockMs = 60 * 1000;
    failures.set(key, { count, lastAt: now, lockUntil: lockMs ? now + lockMs : 0 });
    while (failures.size > 500) {
      const oldest = failures.keys().next().value;
      if (oldest === undefined) break;
      failures.delete(oldest);
    }
    return { count, lockSec: Math.ceil(lockMs / 1000) };
  }

  function clearFailures(ip) {
    failures.delete(String(ip || "unknown"));
  }

  function issueChallenge(ip) {
    const limit = checkRateLimit(ip);
    if (!limit.allowed) return { ok: false, status: 429, retryAfterSec: limit.retryAfterSec, message: `嘗試次數過多，請在 ${limit.retryAfterSec} 秒後再試。` };
    const now = Date.now();
    for (const [id, row] of challenges) {
      if (row.expiresAt <= now) challenges.delete(id);
    }
    while (challenges.size >= MAX_CHALLENGES) {
      const oldest = challenges.keys().next().value;
      if (oldest === undefined) break;
      challenges.delete(oldest);
    }
    const challengeId = crypto.randomBytes(12).toString("base64url");
    const nonce = crypto.randomBytes(32).toString("hex");
    challenges.set(challengeId, { nonce, ip: String(ip || "unknown"), expiresAt: now + CHALLENGE_TTL_MS });
    return {
      ok: true,
      challengeId,
      nonce,
      salt: config.passcode.salt,
      iterations: config.passcode.iterations,
    };
  }

  function verifyChallengeLogin(ip, challengeId, proofHex, meta) {
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      return { ok: false, status: 429, retryAfterSec: limit.retryAfterSec, message: `嘗試次數過多，請在 ${limit.retryAfterSec} 秒後再試。` };
    }
    const row = challenges.get(String(challengeId || ""));
    challenges.delete(String(challengeId || ""));
    if (!row || row.expiresAt <= Date.now()) {
      return { ok: false, status: 400, message: "驗證逾時，請重新提交。" };
    }
    const expected = computeAuthProof(config.passcode.clientKeyHex, challengeId, row.nonce);
    if (!timingEqualHex(String(proofHex || "").toLowerCase(), expected.toLowerCase())) {
      const fail = recordFailure(ip);
      return {
        ok: false,
        status: fail.lockSec ? 429 : 401,
        retryAfterSec: fail.lockSec,
        message: fail.lockSec ? `密碼錯誤次數過多，已鎖定 ${fail.lockSec} 秒。` : "密碼不正確。",
      };
    }
    clearFailures(ip);
    return createSession(meta);
  }

  function issuePairingTicket() {
    const now = Date.now();
    for (const [id, row] of pairTickets) {
      if (row.expiresAt <= now) pairTickets.delete(id);
    }
    while (pairTickets.size >= 8) {
      const oldest = pairTickets.keys().next().value;
      if (oldest === undefined) break;
      pairTickets.delete(oldest);
    }
    const id = crypto.randomBytes(12).toString("base64url");
    const secret = crypto.randomBytes(24).toString("base64url");
    const expiresAt = now + PAIR_TTL_MS;
    pairTickets.set(id, { secretHash: sha256Hex(secret), expiresAt });
    return { ticket: `${id}.${secret}`, expiresAt };
  }

  function redeemPairingTicket(ip, rawTicket, meta) {
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      return { ok: false, status: 429, retryAfterSec: limit.retryAfterSec, message: `嘗試次數過多，請在 ${limit.retryAfterSec} 秒後再試。` };
    }
    const text = String(rawTicket || "").trim();
    const dot = text.indexOf(".");
    if (dot <= 0 || dot === text.length - 1) {
      recordFailure(ip);
      return { ok: false, status: 401, message: "配對碼無效。" };
    }
    const id = text.slice(0, dot);
    const secret = text.slice(dot + 1);
    const row = pairTickets.get(id);
    pairTickets.delete(id);
    if (!row || row.expiresAt <= Date.now()) {
      recordFailure(ip);
      return { ok: false, status: 401, message: "配對碼已失效或已使用，請在電腦重新產生 QR Code。" };
    }
    if (!timingEqualHex(sha256Hex(secret), row.secretHash)) {
      recordFailure(ip);
      return { ok: false, status: 401, message: "配對碼不正確。" };
    }
    clearFailures(ip);
    return createSession(meta);
  }

  function createSession(meta = {}) {
    const now = Date.now();
    const sid = crypto.randomBytes(24).toString("base64url");
    const exp = now + SESSION_TTL_MS;
    const record = {
      sid,
      device: formatDeviceName(meta.ua),
      ip: String(meta.ip || ""),
      mode: meta.viaTunnel ? "public" : "lan",
      createdAt: now,
      lastSeen: now,
      exp,
    };
    sessions.set(sid, record);
    while (sessions.size > MAX_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (oldest === undefined) break;
      sessions.delete(oldest);
    }
    persistSessions();
    const cookieValue = sealJson(masterKey, { sid, exp }, "mobile-session");
    return { ok: true, session: record, cookieValue };
  }

  function verifyCookieHeader(cookieHeader) {
    const cookies = parseCookies(cookieHeader);
    const raw = cookies[COOKIE_NAME];
    if (!raw) return null;
    const payload = unsealJson(masterKey, raw, "mobile-session");
    if (!payload || typeof payload.sid !== "string" || Number(payload.exp) <= Date.now()) {
      return null;
    }
    const record = sessions.get(payload.sid);
    if (!record || Number(record.exp) <= Date.now()) {
      sessions.delete(payload.sid);
      return null;
    }
    const now = Date.now();
    if (now - Number(record.lastSeen || 0) > 60_000) {
      record.lastSeen = now;
      persistSessions();
    }
    return record;
  }

  function revokeSession(sid) {
    if (!sid) return false;
    const existed = sessions.delete(String(sid));
    if (existed) persistSessions();
    return existed;
  }

  function revokeAllSessions() {
    sessions.clear();
    pairTickets.clear();
    persistSessions();
  }

  function listSessions() {
    const now = Date.now();
    const out = [];
    for (const [sid, item] of sessions) {
      if (Number(item.exp) <= now) {
        sessions.delete(sid);
        continue;
      }
      out.push({
        sid: item.sid,
        device: item.device,
        mode: item.mode,
        ip: item.ip,
        createdAt: item.createdAt,
        lastSeen: item.lastSeen,
      });
    }
    return out.sort((a, b) => b.lastSeen - a.lastSeen);
  }

  function setConfig(patch = {}) {
    if (typeof patch.enabled === "boolean") config.enabled = patch.enabled;
    if (typeof patch.publicTunnel === "boolean") config.publicTunnel = patch.publicTunnel;
    if (patch.regeneratePasscode) {
      config.passcode = createPasscodeRecord(generatePasscode(8));
    } else if (typeof patch.passcode === "string" && patch.passcode.trim()) {
      config.passcode = createPasscodeRecord(patch.passcode);
    }
    persistConfig();
    return getConfigSummary();
  }

  function getConfigSummary() {
    return {
      enabled: Boolean(config.enabled),
      publicTunnel: Boolean(config.publicTunnel),
      dpapi,
      passcodeDisplay: config.passcode?.passcodeDisplay || "",
      passcodeUpdatedAt: config.passcode?.updatedAt || 0,
    };
  }

  function updateVault(patch = {}) {
    if (patch.username !== undefined) vault.username = String(patch.username || "");
    if (patch.creds !== undefined) vault.creds = patch.creds || null;
    if (patch.tagBook !== undefined) vault.tagBook = patch.tagBook || null;
    if (patch.localFolder !== undefined) {
      if (patch.localFolder && patch.localFolder.path) {
        vault.localFolder = {
          path: path.resolve(String(patch.localFolder.path)),
          name: String(patch.localFolder.name || path.basename(String(patch.localFolder.path)) || "本地"),
        };
      } else {
        vault.localFolder = null;
      }
    }
    vault.updatedAt = Date.now();
    persistVault();
    return getVaultSummary();
  }

  function getVault() {
    return vault;
  }

  function getVaultSummary() {
    return {
      username: vault.username || "",
      hasCreds: Boolean(vault.creds?.accessToken),
      tagCount: Array.isArray(vault.tagBook?.tags) ? vault.tagBook.tags.length : 0,
      filmTagCount: Array.isArray(vault.tagBook?.films) ? vault.tagBook.films.length : 0,
      localFolderName: vault.localFolder?.name || "",
      hasLocalFolder: Boolean(vault.localFolder?.path),
      updatedAt: vault.updatedAt || 0,
    };
  }

  function buildSetCookieHeader(cookieValue, secure) {
    const parts = [
      `${COOKIE_NAME}=${cookieValue}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ];
    if (secure) parts.push("Secure");
    return parts.join("; ");
  }

  function buildClearCookieHeader(secure) {
    const parts = [
      `${COOKIE_NAME}=`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=0",
    ];
    if (secure) parts.push("Secure");
    return parts.join("; ");
  }

  return {
    COOKIE_NAME,
    PBKDF2_ITERATIONS,
    dpapi,
    getConfigSummary,
    setConfig,
    updateVault,
    getVault,
    getVaultSummary,
    issueChallenge,
    verifyChallengeLogin,
    issuePairingTicket,
    redeemPairingTicket,
    verifyCookieHeader,
    revokeSession,
    revokeAllSessions,
    listSessions,
    buildSetCookieHeader,
    buildClearCookieHeader,
  };
}

module.exports = {
  COOKIE_NAME,
  PBKDF2_ITERATIONS,
  generatePasscode,
  sealJson,
  unsealJson,
  deriveClientKey,
  computeAuthProof,
  createPasscodeRecord,
  createMobileAuthStore,
};
