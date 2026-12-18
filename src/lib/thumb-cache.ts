const DB_NAME = "phoenix-thumbs";
const STORE = "thumbs";
const META = "meta";
const DB_VERSION = 3;
const MAX_MEMORY = 240;
const MAX_ROWS = 1500;
const MAX_BYTES = 288 * 1024 * 1024;
const COVER_EDGE = 480;

const memory = new Map<string, string>();
const memoryRemote = new Map<string, string>();
const inflight = new Map<string, Flight>();

type Flight = {
  task: Promise<string>;
  ac: AbortController;
  users: number;
};

export function dropThumb(id: string) {
  const prev = memory.get(id) ?? "";
  memory.delete(id);
  memoryRemote.delete(id);
  if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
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
      for (const name of [STORE, META]) {
        if (db.objectStoreNames.contains(name)) db.deleteObjectStore(name);
        db.createObjectStore(name);
      }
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
  while (memory.size > MAX_MEMORY) {
    const oldest = memory.keys().next().value;
    if (!oldest) break;
    const prev = memory.get(oldest) ?? "";
    memory.delete(oldest);
    memoryRemote.delete(oldest);
    if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
  }
  return url;
}

function readRecord(db: IDBDatabase, store: string, id: string): Promise<unknown> {
  return new Promise((resolve) => {
    const request = db.transaction(store).objectStore(store).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function readBlob(id: string, remote: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  const meta = (await readRecord(db, META, id)) as Meta | null;
  if (meta?.remote && remote && meta.remote !== remote) {
    await drop(db, id);
    return null;
  }
  const blob = await readRecord(db, STORE, id);
  return blob instanceof Blob ? blob : null;
}

function drop(db: IDBDatabase, id: string) {
  return new Promise<void>((resolve) => {
    const tx = db.transaction([STORE, META], "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.objectStore(META).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

async function prune(db: IDBDatabase) {
  const rows = await new Promise<{ id: string; meta: Meta }[]>((resolve) => {
    const out: { id: string; meta: Meta }[] = [];
    const request = db.transaction(META).objectStore(META).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(out);
        return;
      }
      const meta = cursor.value as Meta;
      if (meta && typeof cursor.key === "string") out.push({ id: cursor.key, meta });
      cursor.continue();
    };
    request.onerror = () => resolve(out);
  });
  rows.sort((a, b) => b.meta.at - a.meta.at);
  let bytes = 0;
  const stale: string[] = [];
  rows.forEach((row, index) => {
    bytes += row.meta.bytes || 0;
    if (index >= MAX_ROWS || bytes > MAX_BYTES) stale.push(row.id);
  });
  for (const id of stale) await drop(db, id);
}

async function writeBlob(id: string, blob: Blob, remote: string) {
  const db = await openDb();
  if (!db) return;
  const meta: Meta = { at: Date.now(), bytes: blob.size, remote };
  await new Promise<void>((resolve) => {
    const tx = db.transaction([STORE, META], "readwrite");
    tx.objectStore(STORE).put(blob, id);
    tx.objectStore(META).put(meta, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
  await prune(db);
}

export function peekThumb(id: string, remote = "") {
  const hit = memory.get(id) ?? "";
  if (!hit) return "";
  if (remote && memoryRemote.get(id) !== remote) return "";
  return hit;
}

/** 只讀本機。記憶體或 IndexedDB 命中且 remote 一致才回 blob，不發網路。 */
export async function recallThumb(id: string, remotes: string[]): Promise<string> {
  const keys = remotes.filter(Boolean);
  for (const remote of keys) {
    const hit = peekThumb(id, remote);
    if (hit) return hit;
  }
  for (const remote of keys) {
    const cached = await readBlob(id, remote);
    if (cached) return remember(id, URL.createObjectURL(cached), remote);
  }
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

let fitActive = 0;
const fitWait: Array<() => void> = [];

function takeFit() {
  if (fitActive < 2) {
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

async function fitCover(blob: Blob): Promise<Blob> {
  if (blob.type === "image/gif" || blob.size < 180 * 1024) return blob;
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return blob;
  await takeFit();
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
    releaseFit();
  }
}

export function loadThumb(id: string, remote: string, signal?: AbortSignal, urgent = false): Promise<string> {
  const hit = memory.get(id);
  if (hit && memoryRemote.get(id) === remote) return Promise.resolve(hit);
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
        const fitted = await fitCover(blob);
        if (live.aborted) return "";
        await writeBlob(id, fitted, remote);
        return remember(id, URL.createObjectURL(fitted), remote);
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
