import { withAppPrefix } from "@/lib/prefix";

const DB_NAME = "phoenix-thumbs";
const STORE = "thumbs";
const META = "meta";
const NAME = "names";
const IDENT = "identities";
const META_BY_AT = "by_at";
const IDENT_MIGRATED_KEY = "__migrated__";
const DB_VERSION = 5;
const MAX_MEMORY_WIDE = 640;
const MAX_MEMORY_COMPACT = 280;
const MAX_ROWS = 80000;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const COVER_EDGE = 640;

let cachedMaxMemory = 0;
function maxMemory() {
  if (cachedMaxMemory > 0) return cachedMaxMemory;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return MAX_MEMORY_WIDE;
  cachedMaxMemory = window.matchMedia("(min-width: 1024px)").matches ? MAX_MEMORY_WIDE : MAX_MEMORY_COMPACT;
  return cachedMaxMemory;
}

function scheduleIdle(run: () => void, timeout = 500): () => void {
  if (typeof window === "undefined") return () => {};
  const host = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (host.requestIdleCallback) {
    const handle = host.requestIdleCallback(run, { timeout });
    return () => host.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(run, Math.min(timeout, 120));
  return () => window.clearTimeout(handle);
}

const memory = new Map<string, string>();
const memoryRemote = new Map<string, string>();
const pinned = new Set<string>();
const pinCount = new Map<string, number>();

function trimMemory() {
  const limit = maxMemory();
  if (memory.size <= limit) return;
  for (const id of memory.keys()) {
    if (memory.size <= limit) break;
    if (pinned.has(id)) continue;
    const prev = memory.get(id) ?? "";
    memory.delete(id);
    memoryRemote.delete(id);
    if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
  }
}

export function holdThumb(id: string) {
  const key = String(id || "");
  if (!key) return;
  pinCount.set(key, (pinCount.get(key) || 0) + 1);
  pinned.add(key);
}

export function releaseThumb(id: string) {
  const key = String(id || "");
  if (!key) return;
  const next = (pinCount.get(key) || 0) - 1;
  if (next > 0) {
    pinCount.set(key, next);
    return;
  }
  pinCount.delete(key);
  pinned.delete(key);
  trimMemory();
}
const inflight = new Map<string, Flight>();

type Flight = {
  task: Promise<string>;
  ac: AbortController;
  users: number;
};

export function dropThumb(id: string) {
  if (pinned.has(String(id))) return;
  const prev = memory.get(id) ?? "";
  memory.delete(id);
  memoryRemote.delete(id);
  if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
}

const thumbWanted = new Set<string>();
const thumbRevive = new Set<string>();

/** 還原之後，下次再看到這部片子就重新存 blob。 */
export function reviveThumb(id: string) {
  if (id) thumbRevive.add(id);
}

export function thumbRevived(id: string) {
  return thumbRevive.has(String(id || ""));
}

/** 刪除檔案時連本機 blob 一起清掉。 */
export function forgetThumb(id: string) {
  if (!id) return;
  thumbWanted.delete(id);
  cloudQueued.delete(id);
  dropThumb(id);
  void openDb().then((db) => {
    if (db) return drop(db, id);
  });
}

const CLOUD_CAP = 2;
const cloudQueue: Array<{ id: string; remote: string }> = [];
const cloudQueued = new Set<string>();
let cloudActive = 0;
let cloudScheduled = false;

function scheduleCloudPump() {
  if (cloudScheduled || !cloudQueue.length || cloudActive >= CLOUD_CAP) return;
  cloudScheduled = true;
  scheduleIdle(() => {
    cloudScheduled = false;
    pumpCloud();
  }, 600);
}

function pumpCloud() {
  if (!cloudQueue.length || cloudActive >= CLOUD_CAP) return;
  // 若有畫面上正在急需的縮圖，先讓位，等主佇列消化後再續跑
  if (urgentWait.length > 0) {
    scheduleCloudPump();
    return;
  }
  while (cloudQueue.length && cloudActive < CLOUD_CAP) {
    const job = cloudQueue.shift();
    if (!job) break;
    const { id, remote } = job;
    if (!cloudQueued.delete(id)) continue;
    if (thumbWanted.has(id) || memory.has(id)) continue;
    thumbWanted.add(id);
    cloudActive += 1;
    void cacheThumbOnly(id, remote)
      .then((ok) => {
        if (!ok) thumbWanted.delete(id);
      })
      .catch(() => {
        thumbWanted.delete(id);
      })
      .finally(() => {
        cloudActive = Math.max(0, cloudActive - 1);
        scheduleCloudPump();
      });
  }
}

/** 新出現、而且還沒有 blob 的雲端檔案，低優先排隊存起來。 */
export function keepCloudThumbs(files: Array<{ id?: string; kind?: string; local?: boolean; online?: boolean; thumbnailLink?: string }>) {
  let added = false;
  for (const file of files || []) {
    const id = String(file?.id || "");
    if (!id || file.local || file.online || file.kind === "drive#folder") continue;
    thumbRevive.delete(id);
    if (thumbWanted.has(id) || cloudQueued.has(id) || memory.has(id)) continue;
    const link = String(file.thumbnailLink || "");
    if (!/^https?:\/\//i.test(link)) continue;
    const remote = withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`);
    cloudQueued.add(id);
    cloudQueue.push({ id, remote });
    added = true;
  }
  if (added) scheduleCloudPump();
}
let opening: Promise<IDBDatabase | null> | null = null;

type Meta = { at: number; bytes: number; remote: string };

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (opening) return opening;
  opening = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      const metaStore = db.objectStoreNames.contains(META)
        ? request.transaction!.objectStore(META)
        : db.createObjectStore(META);
      if (!metaStore.indexNames.contains(META_BY_AT)) {
        metaStore.createIndex(META_BY_AT, "at", { unique: false });
      }
      if (!db.objectStoreNames.contains(NAME)) db.createObjectStore(NAME);
      if (!db.objectStoreNames.contains(IDENT)) db.createObjectStore(IDENT);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      resolve(null);
    };
  });
  return opening;
}

function remember(id: string, url: string, remote: string) {
  const prev = memory.get(id);
  if (prev && prev !== url && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
  memoryRemote.set(id, remote);
  if (memory.has(id)) memory.delete(id);
  memory.set(id, url);
  trimMemory();
  return url;
}

function readRecord(db: IDBDatabase, store: string, id: string): Promise<unknown> {
  return new Promise((resolve) => {
    const request = db.transaction(store).objectStore(store).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function readBlob(id: string, _remote: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  const blob = await readRecord(db, STORE, id);
  return blob instanceof Blob ? blob : null;
}

function drop(db: IDBDatabase, id: string) {
  return new Promise<void>((resolve) => {
    const hasIdent = db.objectStoreNames.contains(IDENT);
    const stores = hasIdent ? [STORE, META, IDENT] : [STORE, META];
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore(STORE).delete(id);
    const metaStore = tx.objectStore(META);
    if (hasIdent) {
      const identStore = tx.objectStore(IDENT);
      const req = metaStore.get(id);
      req.onsuccess = () => {
        const meta = req.result as Meta | null;
        const identKey = thumbIdentity(meta?.remote || "");
        if (identKey) {
          identStore.delete(identKey);
          thumbIdentities.delete(identKey);
        }
        metaStore.delete(id);
      };
      req.onerror = () => {
        metaStore.delete(id);
      };
    } else {
      metaStore.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

function countStore(db: IDBDatabase, store: string): Promise<number> {
  return new Promise((resolve) => {
    const req = db.transaction(store).objectStore(store).count();
    req.onsuccess = () => resolve(Number(req.result || 0));
    req.onerror = () => resolve(0);
  });
}

let pruneScheduled = false;
let pruning = false;

function schedulePrune(db: IDBDatabase) {
  if (pruneScheduled || pruning) return;
  pruneScheduled = true;
  scheduleIdle(() => {
    pruneScheduled = false;
    void pruneIdle(db);
  }, 1500);
}

async function pruneIdle(db: IDBDatabase) {
  if (pruning) return;
  pruning = true;
  let needMore = false;
  try {
    const count = await countStore(db, META);
    let overBytes = false;
    try {
      const est = await navigator.storage?.estimate?.();
      if (est && typeof est.usage === "number" && est.usage > MAX_BYTES) overBytes = true;
    } catch {
      /* ignore estimate failures */
    }
    if (count <= MAX_ROWS && !overBytes) return;
    const limit = overBytes ? 128 : Math.min(count - MAX_ROWS + 64, 256);
    const deleted = await deleteOldestBatch(db, limit);
    if (deleted >= limit && (count - deleted > MAX_ROWS || overBytes)) {
      needMore = true;
    }
  } finally {
    pruning = false;
  }
  if (needMore) schedulePrune(db);
}

function deleteOldestBatch(db: IDBDatabase, limit: number): Promise<number> {
  return new Promise((resolve) => {
    const hasIdent = db.objectStoreNames.contains(IDENT);
    const stores = hasIdent ? [STORE, META, IDENT] : [STORE, META];
    const tx = db.transaction(stores, "readwrite");
    const blobStore = tx.objectStore(STORE);
    const metaStore = tx.objectStore(META);
    const identStore = hasIdent ? tx.objectStore(IDENT) : null;
    if (!metaStore.indexNames.contains(META_BY_AT)) {
      resolve(0);
      return;
    }
    let deleted = 0;
    const req = metaStore.index(META_BY_AT).openCursor(null, "next");
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || deleted >= limit) return;
      const id = cursor.primaryKey;
      const meta = cursor.value as Meta | null;
      blobStore.delete(id);
      cursor.delete();
      if (identStore && meta?.remote) {
        const identKey = thumbIdentity(meta.remote);
        if (identKey) {
          identStore.delete(identKey);
          thumbIdentities.delete(identKey);
        }
      }
      deleted += 1;
      if (deleted < limit) cursor.continue();
    };
    tx.oncomplete = () => resolve(deleted);
    tx.onerror = () => resolve(deleted);
    tx.onabort = () => resolve(deleted);
  });
}

let writes = 0;

async function writeBlob(id: string, blob: Blob, remote: string) {
  const db = await openDb();
  if (!db) return;
  const meta: Meta = { at: Date.now(), bytes: blob.size, remote };
  const identKey = thumbIdentity(remote);
  const hasIdent = Boolean(identKey) && db.objectStoreNames.contains(IDENT);
  await new Promise<void>((resolve) => {
    const tx = db.transaction(hasIdent ? [STORE, META, IDENT] : [STORE, META], "readwrite");
    tx.objectStore(STORE).put(blob, id);
    tx.objectStore(META).put(meta, id);
    if (hasIdent) tx.objectStore(IDENT).put({ id }, identKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
  if (identKey) cacheIdentity(identKey, id);
  writes += 1;
  if (writes % 64 === 0) schedulePrune(db);
}

export function shareThumb(fromId: string, toId: string) {
  if (!fromId || !toId || fromId === toId) return "";
  const hit = memory.get(fromId) || "";
  if (!hit) return "";
  return remember(toId, hit, memoryRemote.get(fromId) || "");
}

export function peekThumb(id: string, _remote = "") {
  const hit = memory.get(id);
  if (!hit) return "";
  memory.delete(id);
  memory.set(id, hit);
  return hit;
}

const recalling = new Map<string, Promise<string>>();

/** 這部片子只要本機有 blob 就用，簽名網址換過也不丟掉。 */
export function recallThumb(id: string, remotes: string[]): Promise<string> {
  const key = String(id || "");
  if (!key) return Promise.resolve("");
  const hit = peekThumb(key);
  if (hit) return Promise.resolve(hit);
  const existing = recalling.get(key);
  if (existing) return existing;
  const task = readStored(key, remotes).finally(() => {
    if (recalling.get(key) === task) recalling.delete(key);
  });
  recalling.set(key, task);
  return task;
}

async function readStored(id: string, remotes: string[]) {
  const hit = peekThumb(id);
  if (hit) return hit;
  const db = await openDb();
  if (!db) return "";
  const blob = await readRecord(db, STORE, id);
  if (!(blob instanceof Blob)) return "";
  const again = peekThumb(id);
  if (again) return again;
  const remote = remotes.find(Boolean) || "";
  return remember(id, URL.createObjectURL(blob), remote);
}

/** 輕量檢查某個 id 是否已有快取 blob（只查 key，不讀檔案本體，也不建 blob URL）。 */
export async function hasThumb(id: string): Promise<boolean> {
  const key = String(id || "");
  if (!key) return false;
  if (memory.has(key)) return true;
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE).objectStore(STORE).getKey(key);
      req.onsuccess = () => resolve(req.result !== undefined);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

const MAX_LOOKUP_CACHE = 4000;
const thumbNames = new Map<string, string>();
const thumbIdentities = new Map<string, string>();

function cacheName(key: string, id: string) {
  if (thumbNames.size >= MAX_LOOKUP_CACHE && !thumbNames.has(key)) {
    const first = thumbNames.keys().next().value;
    if (first !== undefined) thumbNames.delete(first);
  }
  thumbNames.set(key, id);
}

function cacheIdentity(key: string, id: string) {
  if (thumbIdentities.size >= MAX_LOOKUP_CACHE && !thumbIdentities.has(key)) {
    const first = thumbIdentities.keys().next().value;
    if (first !== undefined) thumbIdentities.delete(first);
  }
  thumbIdentities.set(key, id);
}

export async function thumbIdForName(name: string) {
  const key = thumbNameKey(name);
  if (!key) return "";
  const stem = key.replace(/\.[a-z0-9]{2,5}$/, "");
  const memExact = thumbNames.get(key);
  if (memExact) return memExact;
  if (stem && stem !== key) {
    const memStem = thumbNames.get(stem);
    if (memStem) return memStem;
  }
  if (thumbNames.has(key) && (!stem || stem === key || thumbNames.has(stem))) return "";
  const db = await openDb();
  if (!db || !db.objectStoreNames.contains(NAME)) return "";
  const [exactRec, stemRec] = await new Promise<[{ id?: string } | null, { id?: string } | null]>((resolve) => {
    const tx = db.transaction(NAME);
    const store = tx.objectStore(NAME);
    let exact: { id?: string } | null = null;
    let stemVal: { id?: string } | null = null;
    const req1 = store.get(key);
    req1.onsuccess = () => { exact = (req1.result as { id?: string } | null) ?? null; };
    if (stem && stem !== key) {
      const req2 = store.get(stem);
      req2.onsuccess = () => { stemVal = (req2.result as { id?: string } | null) ?? null; };
    }
    tx.oncomplete = () => resolve([exact, stemVal]);
    tx.onerror = () => resolve([exact, stemVal]);
    tx.onabort = () => resolve([exact, stemVal]);
  });
  const exactId = String(exactRec?.id || "");
  cacheName(key, exactId);
  if (exactId) return exactId;
  if (stem && stem !== key) {
    const stemId = String(stemRec?.id || "");
    cacheName(stem, stemId);
    if (stemId) return stemId;
  }
  return "";
}

export function thumbNameKey(name: string) {
  return String(name || "").trim().toLowerCase();
}

/** 簽名會變，檔案本身的網址不會。用這個把舊連結對回已存的 blob。 */
export function thumbIdentity(value: string) {
  let text = String(value || "").trim();
  if (!text) return "";
  try {
    const outer = new URL(text, "http://local");
    const inner = outer.searchParams.get("u");
    if (inner) text = inner;
    const pic = new URL(text);
    const drop = /^(sign|signature|expire|expires|token|auth_key|timestamp|ts)$/i;
    const keep = [...pic.searchParams.entries()].filter(([key]) => !drop.test(key) && !/^x-(amz|oss)-/i.test(key));
    keep.sort((a, b) => a[0].localeCompare(b[0]));
    return `${pic.origin}${pic.pathname}?${keep.map(([key, item]) => `${key}=${item}`).join("&")}`;
  } catch {
    return "";
  }
}

/** 批次寫入檔名與檔案 id 對照，單一 IDB 交易完成並跳過已記錄的項目。 */
export function rememberThumbNames(entries: Array<{ id?: string; name?: string }>) {
  const writesBatch: Array<{ key: string; id: string }> = [];
  for (const item of entries || []) {
    const id = String(item?.id || "");
    const key = thumbNameKey(item?.name || "");
    if (!id || !key) continue;
    const stem = key.replace(/\.[a-z0-9]{2,5}$/, "");
    if (thumbNames.get(key) !== id) {
      cacheName(key, id);
      writesBatch.push({ key, id });
    }
    if (stem && stem !== key && thumbNames.get(stem) !== id) {
      cacheName(stem, id);
      writesBatch.push({ key: stem, id });
    }
  }
  if (!writesBatch.length) return;
  void openDb().then((db) => {
    if (!db || !db.objectStoreNames.contains(NAME)) return;
    const tx = db.transaction(NAME, "readwrite");
    const store = tx.objectStore(NAME);
    for (const item of writesBatch) store.put({ id: item.id }, item.key);
  });
}

export function rememberThumbName(id: string, name: string) {
  rememberThumbNames([{ id, name }]);
}

let backfillStarted = false;

function scheduleIdentityBackfill(db: IDBDatabase) {
  if (backfillStarted || !db.objectStoreNames.contains(IDENT)) return;
  backfillStarted = true;
  void readRecord(db, IDENT, IDENT_MIGRATED_KEY).then((flag) => {
    if (flag) return;
    let lastKey: IDBValidKey | null = null;
    const step = () => {
      scheduleIdle(async () => {
        const batch: Array<{ key: string; id: string }> = [];
        let done = true;
        await new Promise<void>((resolve) => {
          const range = lastKey !== null ? IDBKeyRange.lowerBound(lastKey, true) : null;
          const req = db.transaction(META).objectStore(META).openCursor(range);
          let seen = 0;
          req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) {
              done = true;
              resolve();
              return;
            }
            lastKey = cursor.key;
            const meta = cursor.value as Meta | null;
            const identKey = thumbIdentity(meta?.remote || "");
            if (identKey && typeof cursor.key === "string") {
              batch.push({ key: identKey, id: cursor.key });
            }
            seen += 1;
            if (seen >= 120) {
              done = false;
              resolve();
              return;
            }
            cursor.continue();
          };
          req.onerror = () => {
            done = true;
            resolve();
          };
        });
        if (batch.length || done) {
          await new Promise<void>((resolve) => {
            const tx = db.transaction(IDENT, "readwrite");
            const store = tx.objectStore(IDENT);
            for (const item of batch) store.put({ id: item.id }, item.key);
            if (done) store.put({ id: "1" }, IDENT_MIGRATED_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.onabort = () => resolve();
          });
        }
        if (!done) step();
      }, 1500);
    };
    step();
  });
}

export async function recallNamedThumb(name: string) {
  const id = await thumbIdForName(name);
  return id ? recallThumb(id, []) : "";
}

/** 單一唯讀交易同時查完候選 id、檔名與去簽名網址，避免 6～8 次串行 IDB 瀑布。 */
export async function storedThumb(ids: string[], name = "", link = ""): Promise<{ id: string; url: string }> {
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  const pushId = (raw: string) => {
    const key = String(raw || "");
    if (!key || seen.has(key)) return;
    seen.add(key);
    uniqueIds.push(key);
  };
  for (const id of ids) pushId(id);

  // 先從記憶體快取與已知對照秒回
  for (const id of uniqueIds) {
    const hit = peekThumb(id);
    if (hit) return { id, url: hit };
  }

  const nameKey = thumbNameKey(name);
  const stem = nameKey ? nameKey.replace(/\.[a-z0-9]{2,5}$/, "") : "";
  const memNameId = (nameKey ? thumbNames.get(nameKey) : "") || (stem && stem !== nameKey ? thumbNames.get(stem) : "") || "";
  if (memNameId) {
    const hit = peekThumb(memNameId);
    if (hit) return { id: memNameId, url: hit };
    pushId(memNameId);
  }
  const needNameDb = Boolean(nameKey) && !memNameId && !(thumbNames.has(nameKey) && (!stem || stem === nameKey || thumbNames.has(stem)));

  const identKey = link ? thumbIdentity(link) : "";
  const memIdentId = identKey ? thumbIdentities.get(identKey) || "" : "";
  if (memIdentId) {
    const hit = peekThumb(memIdentId);
    if (hit) return { id: memIdentId, url: hit };
    pushId(memIdentId);
  }
  const needIdentDb = Boolean(identKey) && !memIdentId && !thumbIdentities.has(identKey);

  if (!uniqueIds.length && !needNameDb && !needIdentDb) return { id: "", url: "" };

  const db = await openDb();
  if (!db) return { id: "", url: "" };

  const hasNameStore = needNameDb && db.objectStoreNames.contains(NAME);
  const hasIdentStore = needIdentDb && db.objectStoreNames.contains(IDENT);
  const stores: string[] = [STORE];
  if (hasNameStore) stores.push(NAME);
  if (hasIdentStore) stores.push(IDENT);

  const result = await new Promise<{
    blobs: Map<string, Blob>;
    exactNameId: string;
    stemNameId: string;
    identId: string;
  }>((resolve) => {
    const blobs = new Map<string, Blob>();
    let exactNameId = "";
    let stemNameId = "";
    let identId = "";
    try {
      const tx = db.transaction(stores, "readonly");
      const blobStore = tx.objectStore(STORE);
      for (const id of uniqueIds) {
        const req = blobStore.get(id);
        req.onsuccess = () => {
          if (req.result instanceof Blob) blobs.set(id, req.result);
        };
      }
      if (hasNameStore) {
        const nameStore = tx.objectStore(NAME);
        const req1 = nameStore.get(nameKey);
        req1.onsuccess = () => { exactNameId = String((req1.result as { id?: string } | null)?.id || ""); };
        if (stem && stem !== nameKey) {
          const req2 = nameStore.get(stem);
          req2.onsuccess = () => { stemNameId = String((req2.result as { id?: string } | null)?.id || ""); };
        }
      }
      if (hasIdentStore) {
        const req = tx.objectStore(IDENT).get(identKey);
        req.onsuccess = () => { identId = String((req.result as { id?: string } | null)?.id || ""); };
      }
      tx.oncomplete = () => resolve({ blobs, exactNameId, stemNameId, identId });
      tx.onerror = () => resolve({ blobs, exactNameId, stemNameId, identId });
      tx.onabort = () => resolve({ blobs, exactNameId, stemNameId, identId });
    } catch {
      resolve({ blobs, exactNameId, stemNameId, identId });
    }
  });

  if (hasNameStore) {
    cacheName(nameKey, result.exactNameId);
    if (stem && stem !== nameKey) cacheName(stem, result.stemNameId);
  }
  if (hasIdentStore) {
    if (result.identId) cacheIdentity(identKey, result.identId);
    else scheduleIdentityBackfill(db);
  }

  for (const id of uniqueIds) {
    const blob = result.blobs.get(id);
    if (!blob) continue;
    const again = peekThumb(id);
    if (again) return { id, url: again };
    return { id, url: remember(id, URL.createObjectURL(blob), link || "") };
  }

  const aliasIds = [result.exactNameId, result.stemNameId, result.identId].filter((id) => id && !seen.has(id));
  for (const alias of aliasIds) {
    const url = await recallThumb(alias, link ? [link] : []);
    if (url) return { id: alias, url };
  }
  return { id: "", url: "" };
}

export async function recallLinkedThumb(link: string) {
  const key = thumbIdentity(link);
  if (!key) return "";
  const cached = thumbIdentities.get(key);
  if (cached) return recallThumb(cached, []);
  if (thumbIdentities.has(key)) return "";
  const db = await openDb();
  if (!db || !db.objectStoreNames.contains(IDENT)) return "";
  const rec = (await readRecord(db, IDENT, key)) as { id?: string } | null;
  const id = String(rec?.id || "");
  if (id) {
    cacheIdentity(key, id);
    return recallThumb(id, []);
  }
  scheduleIdentityBackfill(db);
  return "";
}

const URGENT_CAP = 14;
const LAZY_CAP = 6;
let thumbActive = 0;
type SlotWaiter = { wake: () => void; aborted: boolean };
const urgentWait: SlotWaiter[] = [];
const lazyWait: SlotWaiter[] = [];

function popWaiter(queue: SlotWaiter[]) {
  while (queue.length) {
    const item = queue.shift();
    if (item && !item.aborted) return item;
  }
  return null;
}

function pumpThumbs() {
  while (thumbActive < URGENT_CAP) {
    const next = popWaiter(urgentWait);
    if (!next) break;
    thumbActive += 1;
    next.wake();
  }
  while (!urgentWait.length && thumbActive < LAZY_CAP) {
    const next = popWaiter(lazyWait);
    if (!next) break;
    thumbActive += 1;
    next.wake();
  }
  if (!urgentWait.length && cloudQueue.length && cloudActive < CLOUD_CAP) {
    scheduleCloudPump();
  }
}

function takeThumbSlot(urgent: boolean, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  const cap = urgent ? URGENT_CAP : LAZY_CAP;
  if (thumbActive < cap && (urgent || !urgentWait.length)) {
    thumbActive += 1;
    return Promise.resolve(true);
  }
  return new Promise<boolean>((resolve) => {
    const queue = urgent ? urgentWait : lazyWait;
    const entry: SlotWaiter = {
      aborted: false,
      wake: () => {
        signal?.removeEventListener("abort", onAbort);
        resolve(true);
      },
    };
    const onAbort = () => {
      if (entry.aborted) return;
      entry.aborted = true;
      const idx = queue.indexOf(entry);
      if (idx >= 0) queue.splice(idx, 1);
      resolve(false);
    };
    queue.push(entry);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function releaseThumbSlot() {
  thumbActive = Math.max(0, thumbActive - 1);
  pumpThumbs();
}

const FIT_CAP = 2;
let fitActive = 0;
const fitWait: Array<() => void> = [];

function takeFit() {
  if (fitActive < FIT_CAP) {
    fitActive += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => fitWait.push(resolve));
}

function releaseFit() {
  fitActive = Math.max(0, fitActive - 1);
  const next = fitWait.shift();
  if (next) {
    fitActive += 1;
    next();
  }
}

const FIT_WORKER_SRC = `
self.onmessage = async (e) => {
  const { seq, blob, edge } = e.data;
  let bitmap = null;
  let fitted = null;
  try {
    bitmap = await createImageBitmap(blob);
    const origMax = Math.max(bitmap.width, bitmap.height);
    if (origMax <= edge) {
      self.postMessage({ seq, blob: null });
      return;
    }
    const scale = edge / origMax;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    fitted = await createImageBitmap(bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: "medium" });
    bitmap.close();
    bitmap = null;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      self.postMessage({ seq, blob: null });
      return;
    }
    ctx.drawImage(fitted, 0, 0);
    const next = await canvas.convertToBlob({ type: "image/webp", quality: 0.78 });
    const keep = next && next.size > 0 && (next.size < blob.size || origMax > edge * 1.25);
    self.postMessage({ seq, blob: keep ? next : null });
  } catch {
    self.postMessage({ seq, blob: null });
  } finally {
    if (bitmap) bitmap.close();
    if (fitted) fitted.close();
  }
};
`;

let fitWorker: Worker | null = null;
let fitWorkerBroken = false;
let fitSeq = 0;
const fitPending = new Map<number, (blob: Blob | null) => void>();

function getFitWorker(): Worker | null {
  if (fitWorkerBroken) return null;
  if (fitWorker) return fitWorker;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || typeof URL === "undefined") {
    fitWorkerBroken = true;
    return null;
  }
  try {
    const url = URL.createObjectURL(new Blob([FIT_WORKER_SRC], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (event: MessageEvent<{ seq: number; blob: Blob | null }>) => {
      const { seq, blob } = event.data || {};
      const resolve = fitPending.get(seq);
      if (resolve) {
        fitPending.delete(seq);
        resolve(blob instanceof Blob ? blob : null);
      }
    };
    worker.onerror = () => {
      fitWorkerBroken = true;
      fitWorker?.terminate();
      fitWorker = null;
      for (const resolve of fitPending.values()) resolve(null);
      fitPending.clear();
    };
    fitWorker = worker;
    return worker;
  } catch {
    fitWorkerBroken = true;
    return null;
  }
}

function fitCoverWorker(blob: Blob): Promise<Blob | null> {
  const worker = getFitWorker();
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    fitSeq += 1;
    const seq = fitSeq;
    fitPending.set(seq, resolve);
    try {
      worker.postMessage({ seq, blob, edge: COVER_EDGE });
    } catch {
      fitPending.delete(seq);
      fitWorkerBroken = true;
      resolve(null);
    }
  });
}

async function fitCoverMain(blob: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return blob;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const origMax = Math.max(bitmap.width, bitmap.height);
    if (origMax <= COVER_EDGE) return blob;
    const scale = COVER_EDGE / origMax;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const fitted = await createImageBitmap(bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: "medium" });
    bitmap.close();
    bitmap = fitted;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return blob;
    ctx.drawImage(fitted, 0, 0);
    const next = await new Promise<Blob | null>((resolve) => canvas.toBlob((file) => resolve(file), "image/webp", 0.78));
    return next && next.size > 0 && (next.size < blob.size || origMax > COVER_EDGE * 1.25) ? next : blob;
  } catch {
    return blob;
  } finally {
    bitmap?.close();
  }
}

async function fitCover(blob: Blob): Promise<Blob> {
  if (blob.type === "image/gif" || blob.size < 45 * 1024) return blob;
  await takeFit();
  try {
    if (!fitWorkerBroken) {
      const next = await fitCoverWorker(blob);
      if (next && next.size > 0) return next;
      if (!fitWorkerBroken) return blob;
    }
    return await fitCoverMain(blob);
  } finally {
    releaseFit();
  }
}

export async function storeThumbData(id: string, dataUrl: string) {
  if (!id || !String(dataUrl || "").startsWith("data:")) return "";
  const known = await recallThumb(id, []);
  if (known) return known;
  try {
    const blob = await (await fetch(dataUrl)).blob();
    if (!blob.type.startsWith("image/") || blob.size < 32) return "";
    const fitted = await fitCover(blob);
    await writeBlob(id, fitted, `local:${id}`);
    return remember(id, URL.createObjectURL(fitted), `local:${id}`);
  } catch {
    return "";
  }
}

const bgInflight = new Map<string, Promise<boolean>>();

/** 專供背景預存（初始化／雲端背景快取）：只寫入 IndexedDB，不佔用 UI RAM LRU、不建立 blob URL。 */
export function cacheThumbOnly(id: string, remote: string, signal?: AbortSignal): Promise<boolean> {
  const key = String(id || "");
  if (!key || !remote || signal?.aborted) return Promise.resolve(false);
  if (memory.has(key)) return Promise.resolve(true);
  const existing = bgInflight.get(key);
  if (existing) return existing;
  const run = async () => {
    try {
      if (signal?.aborted) return false;
      if (await hasThumb(key)) return true;
      if (signal?.aborted) return false;
      if (remote.startsWith("data:") || remote.startsWith("blob:")) return false;
      const taken = await takeThumbSlot(false, signal);
      if (!taken) return false;
      let blob: Blob | null = null;
      try {
        if (signal?.aborted) return false;
        const response = await fetch(remote, { signal });
        if (!response.ok) return false;
        blob = await response.blob();
      } finally {
        releaseThumbSlot();
      }
      if (signal?.aborted || !blob || !blob.type.startsWith("image/") || blob.size < 32) return false;
      const fitted = await fitCover(blob);
      await writeBlob(key, fitted, remote);
      return true;
    } catch {
      return false;
    }
  };
  const task: Promise<boolean> = run().finally(() => {
    if (bgInflight.get(key) === task) bgInflight.delete(key);
  });
  bgInflight.set(key, task);
  return task;
}

export function loadThumb(id: string, remote: string, signal?: AbortSignal, urgent = false, skipIdb = false): Promise<string> {
  const hit = peekThumb(id);
  if (hit) return Promise.resolve(hit);
  if (signal?.aborted) return Promise.resolve("");
  const key = `${id}\n${remote}`;
  let flight = inflight.get(key);
  if (!flight || flight.ac.signal.aborted) {
    const ac = new AbortController();
    const box: { flight: Flight | null } = { flight: null };
    const task = (async () => {
      const live = ac.signal;
      try {
        if (live.aborted) return "";
        if (!skipIdb) {
          const cached = await readBlob(id, remote);
          if (live.aborted) return "";
          if (cached) return remember(id, URL.createObjectURL(cached), remote);
        }
        if (!remote) return "";
        if (remote.startsWith("data:") || remote.startsWith("blob:")) return remember(id, remote, remote);
        const taken = await takeThumbSlot(urgent, live);
        if (!taken) return "";
        let blob: Blob | null = null;
        try {
          if (live.aborted) return "";
          const response = await fetch(remote, { signal: live });
          if (!response.ok) return "";
          blob = await response.blob();
        } finally {
          releaseThumbSlot();
        }
        if (live.aborted || !blob) return "";
        if (!blob.type.startsWith("image/") || blob.size < 32) return "";
        const quick = URL.createObjectURL(blob);
        remember(id, quick, remote);
        const snapshot = blob;
        void (async () => {
          try {
            const fitted = await fitCover(snapshot);
            await writeBlob(id, fitted, remote);
          } catch {
            /* 畫面上的位址先留著，下次再開再存 */
          }
        })();
        return quick;
      } catch {
        return "";
      } finally {
        if (box.flight && inflight.get(key) === box.flight) inflight.delete(key);
      }
    })();
    flight = { task, ac, users: 0 };
    box.flight = flight;
    inflight.set(key, flight);
  }
  const current = flight;
  current.users += 1;
  let dropped = false;
  const drop = () => {
    if (dropped) return;
    dropped = true;
    current.users -= 1;
    if (current.users <= 0) current.ac.abort();
  };
  if (signal) {
    if (signal.aborted) drop();
    else signal.addEventListener("abort", drop, { once: true });
  }
  return current.task;
}

export async function thumbCacheStats(): Promise<{ count: number; bytes: number; memoryCount: number }> {
  const db = await openDb();
  if (!db) return { count: 0, bytes: 0, memoryCount: memory.size };
  return new Promise((resolve) => {
    let count = 0;
    let bytes = 0;
    try {
      const tx = db.transaction(META, "readonly");
      const req = tx.objectStore(META).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve({ count, bytes, memoryCount: memory.size });
          return;
        }
        count += 1;
        const val = cursor.value as Meta | undefined;
        if (val && typeof val.bytes === "number" && Number.isFinite(val.bytes)) bytes += val.bytes;
        cursor.continue();
      };
      req.onerror = () => resolve({ count, bytes, memoryCount: memory.size });
    } catch {
      resolve({ count: 0, bytes: 0, memoryCount: memory.size });
    }
  });
}

export async function clearThumbCache(): Promise<void> {
  for (const [, url] of memory) {
    if (url.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
    }
  }
  memory.clear();
  memoryRemote.clear();
  pinned.clear();
  pinCount.clear();
  thumbWanted.clear();
  thumbRevive.clear();
  cloudQueue.length = 0;
  cloudQueued.clear();
  thumbNames.clear();
  thumbIdentities.clear();
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const names = [STORE, META, NAME, IDENT].filter((s) => db.objectStoreNames.contains(s));
        if (!names.length) {
          resolve();
          return;
        }
        const tx = db.transaction(names, "readwrite");
        for (const name of names) tx.objectStore(name).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("mythical-cache-cleared", { detail: { scope: "thumbs" } }));
  }
}

