import { withAppPrefix } from "@/lib/prefix";

const DB_NAME = "phoenix-thumbs";
const STORE = "thumbs";
const META = "meta";
const NAME = "names";
const IDENT = "identities";
const META_BY_AT = "by_at";
const IDENT_MIGRATED_KEY = "__migrated__";
const DB_VERSION = 5;
const MAX_MEMORY = 240;
const MAX_ROWS = 80000;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const COVER_EDGE = 480;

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
  if (memory.size <= MAX_MEMORY) return;
  const spare: string[] = [];
  for (const id of memory.keys()) {
    if (!pinned.has(id)) spare.push(id);
  }
  while (memory.size > MAX_MEMORY && spare.length) {
    const id = spare.shift() || "";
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
    if (thumbWanted.has(id) || peekThumb(id)) continue;
    thumbWanted.add(id);
    cloudActive += 1;
    void recallThumb(id, [remote])
      .then((hit) => hit || loadThumb(id, remote, undefined, false))
      .then((url) => {
        if (!url) thumbWanted.delete(id);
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
    if (thumbWanted.has(id) || cloudQueued.has(id) || peekThumb(id)) continue;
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
  return memory.get(id) ?? "";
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
  const meta = (await readRecord(db, META, id)) as Meta | null;
  const remote = meta?.remote || remotes.find(Boolean) || "";
  return remember(id, URL.createObjectURL(blob), remote);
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
  const exactRec = (await readRecord(db, NAME, key)) as { id?: string } | null;
  const exactId = String(exactRec?.id || "");
  cacheName(key, exactId);
  if (exactId) return exactId;
  if (stem && stem !== key) {
    const stemRec = (await readRecord(db, NAME, stem)) as { id?: string } | null;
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

export function rememberThumbName(id: string, name: string) {
  const key = thumbNameKey(name);
  if (!id || !key) return;
  const stem = key.replace(/\.[a-z0-9]{2,5}$/, "");
  cacheName(key, id);
  if (stem && stem !== key) cacheName(stem, id);
  void openDb().then((db) => {
    if (!db || !db.objectStoreNames.contains(NAME)) return;
    const tx = db.transaction(NAME, "readwrite");
    const store = tx.objectStore(NAME);
    store.put({ id }, key);
    if (stem && stem !== key) store.put({ id }, stem);
  });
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

/** 初始化存下來的 blob。先對檔案 id，再對檔名。有就直接給畫面，不要重抓。 */
export async function storedThumb(ids: string[], name = ""): Promise<{ id: string; url: string }> {
  const seen = new Set<string>();
  const take = async (id: string) => {
    const key = String(id || "");
    if (!key || seen.has(key)) return "";
    seen.add(key);
    return recallThumb(key, []);
  };
  for (const id of ids) {
    const url = await take(id);
    if (url) return { id: String(id || ""), url };
  }
  const named = await thumbIdForName(name);
  const url = await take(named);
  return url ? { id: named, url } : { id: "", url: "" };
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
const urgentWait: Array<() => void> = [];
const lazyWait: Array<() => void> = [];

function pumpThumbs() {
  while (urgentWait.length && thumbActive < URGENT_CAP) {
    thumbActive += 1;
    urgentWait.shift()?.();
  }
  while (!urgentWait.length && lazyWait.length && thumbActive < LAZY_CAP) {
    thumbActive += 1;
    lazyWait.shift()?.();
  }
  if (!urgentWait.length && cloudQueue.length && cloudActive < CLOUD_CAP) {
    scheduleCloudPump();
  }
}

function takeThumbSlot(urgent: boolean) {
  const cap = urgent ? URGENT_CAP : LAZY_CAP;
  if (thumbActive < cap && (urgent || !urgentWait.length)) {
    thumbActive += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => (urgent ? urgentWait : lazyWait).push(resolve));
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
    if (bitmap.width <= edge && bitmap.height <= edge) {
      self.postMessage({ seq, blob: null });
      return;
    }
    const scale = edge / Math.max(bitmap.width, bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    fitted = await createImageBitmap(bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: "low" });
    bitmap.close();
    bitmap = null;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      self.postMessage({ seq, blob: null });
      return;
    }
    ctx.drawImage(fitted, 0, 0);
    const next = await canvas.convertToBlob({ type: "image/webp", quality: 0.72 });
    self.postMessage({ seq, blob: next && next.size > 0 && next.size < blob.size ? next : null });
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
    if (bitmap.width <= COVER_EDGE && bitmap.height <= COVER_EDGE) return blob;
    const scale = COVER_EDGE / Math.max(bitmap.width, bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const fitted = await createImageBitmap(bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: "low" });
    bitmap.close();
    bitmap = fitted;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return blob;
    ctx.drawImage(fitted, 0, 0);
    const next = await new Promise<Blob | null>((resolve) => canvas.toBlob((file) => resolve(file), "image/webp", 0.72));
    return next && next.size > 0 && next.size < blob.size ? next : blob;
  } catch {
    return blob;
  } finally {
    bitmap?.close();
  }
}

async function fitCover(blob: Blob): Promise<Blob> {
  if (blob.type === "image/gif" || blob.size < 180 * 1024) return blob;
  await takeFit();
  try {
    if (!fitWorkerBroken) {
      const next = await fitCoverWorker(blob);
      if (next && next.size > 0 && next.size < blob.size) return next;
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

export function loadThumb(id: string, remote: string, signal?: AbortSignal, urgent = false): Promise<string> {
  const hit = memory.get(id);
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
        const cached = await readBlob(id, remote);
        if (live.aborted) return "";
        if (cached) return remember(id, URL.createObjectURL(cached), remote);
        if (!remote) return "";
        if (remote.startsWith("data:") || remote.startsWith("blob:")) return remember(id, remote, remote);
        await takeThumbSlot(urgent);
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
