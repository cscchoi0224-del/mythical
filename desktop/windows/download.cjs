const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");

function allowed(raw) {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const pikpak = host.endsWith(".mypikpak.com") || host.endsWith(".mypikpak.net");
    return parsed.protocol === "https:" && pikpak && host.startsWith("dl-") && parsed.pathname.startsWith("/download") && parsed.searchParams.has("sign");
  } catch {
    return false;
  }
}

function safeJoin(root, relative) {
  const base = path.resolve(String(root || ""));
  const next = path.resolve(base, String(relative || "."));
  if (next !== base && !next.startsWith(base + path.sep)) throw new Error("路徑不對。");
  return next;
}

const agent = new https.Agent({ keepAlive: true, maxSockets: 12 });

function headers(extra) {
  return {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Referer: "https://mypikpak.com/",
    Accept: "*/*",
    ...extra,
  };
}

function request(url, extra, signal, hops = 0) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("canceled"));
      return;
    }
    if (hops > 5) {
      reject(new Error("官方 CDN 轉址太多次。"));
      return;
    }
    const req = https.get(url, { headers: headers(extra), agent }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, url).href;
        if (!next.startsWith("https://")) {
          reject(new Error("官方 CDN 轉址不對。"));
          return;
        }
        resolve(request(next, extra, signal, hops + 1));
        return;
      }
      resolve({ res, url });
    });
    const fail = (error) => reject(error instanceof Error ? error : new Error("canceled"));
    req.on("error", fail);
    signal?.addEventListener("abort", () => req.destroy(new Error("canceled")), { once: true });
  });
}

function readBody(res, signal) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const fail = (error) => reject(error instanceof Error ? error : new Error("canceled"));
    res.on("data", (chunk) => chunks.push(chunk));
    res.on("end", () => resolve(Buffer.concat(chunks)));
    res.on("error", fail);
    signal?.addEventListener("abort", () => res.destroy(new Error("canceled")), { once: true });
  });
}

function threadsFor() {
  return 6;
}

function rangeStart(header) {
  const match = /^bytes (\d+)-/i.exec(String(header || ""));
  return match ? Number(match[1]) : NaN;
}

async function downloadFile({ url, directory, name, threads: wanted, onProgress, signal }) {
  if (!allowed(url)) throw new Error("不是官方 CDN 直鏈。");
  const safe = path.basename(String(name || "download")).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_") || "download";
  const folder = safeJoin(directory, ".");
  fs.mkdirSync(folder, { recursive: true });
  const dest = path.join(folder, safe);
  const part = `${dest}.part`;
  const opened = await request(url, { Range: "bytes=0-0" }, signal);
  const probe = opened.res;
  const fileUrl = opened.url;
  const total = Number(String(probe.headers["content-range"] || "").split("/")[1]) || Number(probe.headers["content-length"]) || 0;
  const ranged = probe.statusCode === 206 && total > 1;
  if (probe.statusCode !== 200 && probe.statusCode !== 206) {
    probe.resume();
    throw new Error(`CDN ${probe.statusCode || "失敗"}`);
  }
  if (!ranged) {
    const body = await readBody(probe, signal);
    await fs.promises.writeFile(dest, body);
    onProgress?.({ loaded: body.length, total: body.length, threads: 1 });
    return { bytes: body.length };
  }
  probe.resume();
  const threads = Math.min(Number(wanted) || threadsFor(), total);
  const span = Math.ceil(total / threads);
  const handle = await fs.promises.open(part, "w");
  await handle.truncate(total);
  const local = new AbortController();
  const stop = () => local.abort();
  signal?.addEventListener("abort", stop, { once: true });
  let loaded = 0;
  let quietUntil = 0;
  let reported = 0;
  let tail = Promise.resolve();
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const busy = (code) => code === 429 || code === 502 || code === 503 || code === 504;
  const writeAt = (buf, position) => {
    const job = tail.then(() => handle.write(buf, 0, buf.length, position));
    tail = job.then(() => undefined, () => undefined);
    return job;
  };
  const report = (force) => {
    const now = Date.now();
    if (!force && now - reported < 400) return;
    reported = now;
    onProgress?.({ loaded, total, threads });
  };
  const downloadSpan = async (start, end) => {
    let pos = start;
    let failures = 0;
    let last = "分片失敗";
    while (pos <= end) {
      if (local.signal.aborted) throw new Error("canceled");
      if (failures >= 24) throw new Error(last);
      const waitQuiet = quietUntil - Date.now();
      if (waitQuiet > 0) await sleep(waitQuiet);
      let code = 0;
      let advanced = false;
      try {
        const res = await request(fileUrl, { Range: `bytes=${pos}-${end}` }, local.signal);
        code = res.res.statusCode || 0;
        const stated = rangeStart(res.res.headers["content-range"]);
        if (code !== 206 || stated !== pos) {
          res.res.resume();
          last = `CDN ${code || "失敗"}`;
          if (busy(code)) quietUntil = Math.max(quietUntil, Date.now() + 1000);
        } else {
          try {
            for await (const piece of res.res) {
              if (local.signal.aborted) {
                res.res.destroy(new Error("canceled"));
                throw new Error("canceled");
              }
              const buf = Buffer.isBuffer(piece) ? piece : Buffer.from(piece);
              const room = end - pos + 1;
              const take = buf.length > room ? buf.subarray(0, room) : buf;
              await writeAt(take, pos);
              pos += take.length;
              loaded += take.length;
              advanced = true;
              report(false);
              if (pos > end) {
                res.res.destroy();
                return;
              }
            }
          } catch (error) {
            if (pos > end) return;
            if (local.signal.aborted || error?.message === "canceled") throw error;
            last = "CDN 連線中斷";
          }
          if (pos > end) return;
          if (!advanced) last = "CDN 連線中斷";
        }
      } catch (error) {
        if (pos > end) return;
        if (local.signal.aborted || error?.message === "canceled") throw error;
        last = "CDN 連線中斷";
      }
      failures = advanced ? 0 : failures + 1;
      await sleep(Math.min(8000, (busy(code) || !advanced ? 700 : 400) * (failures + 1)));
    }
  };
  try {
    const jobs = [];
    for (let index = 0; index < threads; index += 1) {
      const start = index * span;
      if (start >= total) break;
      jobs.push(downloadSpan(start, Math.min(total - 1, start + span - 1)));
    }
    await Promise.all(jobs);
    if (local.signal.aborted) throw new Error(signal?.aborted ? "canceled" : "分片失敗");
    await tail;
    report(true);
    await handle.close();
    await fs.promises.rm(dest, { force: true });
    await fs.promises.rename(part, dest);
    return { bytes: total };
  } catch (error) {
    local.abort();
    await handle.close().catch(() => undefined);
    await fs.promises.rm(part, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

const scans = new Map();
const PAGE = 250;

function byName(a, b) {
  return String(a).localeCompare(String(b), "zh-Hant", { numeric: true, sensitivity: "base" });
}

function rowOf(folder, entry, stat) {
  return {
    name: entry.name,
    path: path.join(folder, entry.name),
    kind: entry.isDirectory() ? "drive#folder" : "drive#file",
    size: stat?.size || 0,
    modifiedTime: stat ? stat.mtime.toISOString() : "",
  };
}

async function statPage(folder, entries, stats) {
  const items = [];
  for (const entry of entries) {
    let row = stats.get(entry.name);
    if (!row) {
      const stat = await fs.promises.stat(path.join(folder, entry.name)).catch(() => null);
      row = rowOf(folder, entry, stat);
      stats.set(entry.name, row);
    }
    items.push(row);
  }
  return items;
}

async function statAll(folder, entries) {
  const listed = [];
  const queue = entries.slice();
  const workers = Array.from({ length: Math.min(24, Math.max(1, queue.length)) }, async () => {
    while (queue.length) {
      const entry = queue.shift();
      const stat = await fs.promises.stat(path.join(folder, entry.name)).catch(() => null);
      listed.push(rowOf(folder, entry, stat));
    }
  });
  await Promise.all(workers);
  return listed;
}

async function listDirectory(directory, relative, options = {}) {
  const folder = safeJoin(directory, relative);
  const limit = Math.min(1000, Math.max(1, Number(options.limit) || PAGE));
  const offset = Math.max(0, Number(options.offset) || 0);
  const sort = options.sort === "name" || options.sort === "size" ? options.sort : "new";
  const dirStat = await fs.promises.stat(folder);
  const sig = `${folder}|${dirStat.mtimeMs}|${sort}`;
  let scan = scans.get(sig);
  if (!scan || Date.now() - scan.at > 30000) {
    const entries = (await fs.promises.readdir(folder, { withFileTypes: true })).filter((entry) => !entry.name.endsWith(".part"));
    if (sort === "name") {
      entries.sort((a, b) => Number(!a.isDirectory()) - Number(!b.isDirectory()) || byName(a.name, b.name));
      scan = { at: Date.now(), names: entries, stats: new Map(), partial: true };
    } else {
      const listed = await statAll(folder, entries);
      listed.sort((a, b) => {
        const folderRank = Number(a.kind !== "drive#folder") - Number(b.kind !== "drive#folder");
        if (folderRank) return folderRank;
        if (sort === "size") return b.size - a.size || byName(a.name, b.name);
        return b.modifiedTime.localeCompare(a.modifiedTime) || byName(a.name, b.name);
      });
      scan = { at: Date.now(), listed, partial: false };
    }
    scans.set(sig, scan);
    while (scans.size > 8) scans.delete(scans.keys().next().value);
  } else scan.at = Date.now();
  if (scan.partial) {
    const items = await statPage(folder, scan.names.slice(offset, offset + limit), scan.stats);
    const total = scan.names.length;
    return { items, total, done: offset + items.length >= total };
  }
  const items = scan.listed.slice(offset, offset + limit);
  return { items, total: scan.listed.length, done: offset + items.length >= scan.listed.length };
}

module.exports = { downloadFile, listDirectory, makeDirectory, allowed };

function makeDirectory(directory, relative) {
  const rel = String(relative || "").replace(/\\/g, "/");
  const name = rel.split("/").filter(Boolean).pop() || "";
  if (!name || name === "." || name === ".." || /[\\/<>:"|?*\u0000-\u001f]/.test(name) || /[. ]$/.test(name)) {
    return { ok: false, message: "這個名稱不能用。" };
  }
  let folder;
  try {
    folder = safeJoin(directory, rel);
  } catch {
    return { ok: false, message: "路徑不對。" };
  }
  if (fs.existsSync(folder)) return { ok: false, message: "已經有這個名稱。" };
  fs.mkdirSync(folder);
  return { ok: true };
}
