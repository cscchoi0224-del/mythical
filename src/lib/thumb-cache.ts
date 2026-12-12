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
const inflight = new Map<string, Promise<string>>();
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

const MAX_ACTIVE = 6;
let thumbActive = 0;
const thumbWait: Array<() => void> = [];

function takeThumbSlot() {
  if (thumbActive < MAX_ACTIVE) {
    thumbActive += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => thumbWait.push(resolve));
}

function releaseThumbSlot() {
  const next = thumbWait.shift();
  if (next) next();
  else thumbActive -= 1;
}

async function fitCover(blob: Blob): Promise<Blob> {
  if (blob.type === "image/gif" || blob.size < 48 * 1024) return blob;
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
    const ctx = canvas.getContext("2d");
    if (!ctx) return blob;
    ctx.drawImage(fitted, 0, 0);
    const next = await new Promise<Blob | null>((resolve) => canvas.toBlob((file) => resolve(file), "image/webp", 0.82));
    return next && next.size > 0 && next.size < blob.size ? next : blob;
  } catch {
    return blob;
  } finally {
    bitmap?.close();
  }
}

export function loadThumb(id: string, remote: string, signal?: AbortSignal): Promise<string> {
  const hit = memory.get(id);
  if (hit && memoryRemote.get(id) === remote) return Promise.resolve(hit);
  if (signal?.aborted) return Promise.resolve("");
  const flight = `${id}\n${remote}`;
  const running = inflight.get(flight);
  if (running) return running;
  const box: { task: Promise<string> | null } = { task: null };
  const task = (async () => {
    await takeThumbSlot();
    try {
      if (signal?.aborted) return "";
      const cached = await readBlob(id, remote);
      if (signal?.aborted) return "";
      if (cached) return remember(id, URL.createObjectURL(cached), remote);
      if (!remote) return "";
      if (remote.startsWith("data:") || remote.startsWith("blob:")) return remember(id, remote, remote);
      const response = await fetch(remote, { signal });
      if (!response.ok) return "";
      const blob = await response.blob();
      if (signal?.aborted) return "";
      if (!blob.type.startsWith("image/") || blob.size < 32) return "";
      const fitted = await fitCover(blob);
      if (signal?.aborted) return "";
      await writeBlob(id, fitted, remote);
      return remember(id, URL.createObjectURL(fitted), remote);
    } catch {
      return "";
    } finally {
      releaseThumbSlot();
      if (box.task && inflight.get(flight) === box.task) inflight.delete(flight);
    }
  })();
  box.task = task;
  inflight.set(flight, task);
  return task;
}
