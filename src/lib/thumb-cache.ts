const DB_NAME = "phoenix-thumbs";
const STORE = "thumbs";
const DB_VERSION = 2;

const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
let opening: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (opening) return opening;
  opening = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE);
      db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      resolve(null);
    };
  });
  return opening;
}

function remember(id: string, url: string) {
  if (memory.has(id)) return memory.get(id) ?? url;
  memory.set(id, url);
  return url;
}

async function readBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const request = db.transaction(STORE).objectStore(STORE).get(id);
    request.onsuccess = () => {
      const blob = request.result as Blob | undefined;
      resolve(blob instanceof Blob ? blob : null);
    };
    request.onerror = () => resolve(null);
  });
}

async function writeBlob(id: string, blob: Blob) {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(blob, id);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

export function peekThumb(id: string) {
  return memory.get(id) ?? "";
}

export function loadThumb(id: string, remote: string): Promise<string> {
  const hit = memory.get(id);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(id);
  if (running) return running;
  const task = (async () => {
    try {
      const cached = await readBlob(id);
      if (cached) return remember(id, URL.createObjectURL(cached));
      if (!remote) return "";
      if (remote.startsWith("data:") || remote.startsWith("blob:")) return remember(id, remote);
      const response = await fetch(remote);
      if (!response.ok) return "";
      const blob = await response.blob();
      if (!blob.type.startsWith("image/") || blob.size < 32) return "";
      await writeBlob(id, blob);
      return remember(id, URL.createObjectURL(blob));
    } catch {
      return "";
    } finally {
      inflight.delete(id);
    }
  })();
  inflight.set(id, task);
  return task;
}
