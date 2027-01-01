import type { CloudFile } from "@/lib/pikpak/types";

export type CachedList = { files: CloudFile[]; done: boolean };

export type LocalCacheFile = {
  id: string;
  name: string;
  kind: string;
  size: number;
  modifiedTime: string;
  thumbnailLink?: string;
  category?: string;
  mimeType?: string;
  extension?: string;
  duration?: number;
  width?: number;
  height?: number;
  starred?: boolean;
  local?: boolean;
  localPath?: string;
};

export type LocalCachedList = { files: LocalCacheFile[]; total: number; done: boolean; at: number };

const DB_NAME = "phoenix-lists";
const STORE = "lists";
const LOCAL_STORE = "local";

let opening: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (opening) return opening;
  opening = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      if (!request.result.objectStoreNames.contains(LOCAL_STORE)) request.result.createObjectStore(LOCAL_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      resolve(null);
    };
  });
  return opening;
}

export async function readCachedList(key: string): Promise<CachedList | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const request = db.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = () => {
      const value = request.result as CachedList | undefined;
      resolve(value?.files ? value : null);
    };
    request.onerror = () => resolve(null);
  });
}

async function writeStoreMain(store: string, key: string, entry: unknown): Promise<void> {
  const db = await openDb();
  if (!db || !db.objectStoreNames.contains(store)) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(store, "readwrite").objectStore(store).put(entry, key);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

export async function writeCachedList(key: string, entry: CachedList): Promise<void> {
  await writeStoreViaWorker(STORE, key, entry);
}

export async function readCachedCloudFiles(): Promise<Array<{ id: string; name: string; thumbnailLink: string }>> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const out: Array<{ id: string; name: string; thumbnailLink: string }> = [];
    const request = db.transaction(STORE).objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(out);
        return;
      }
      const files = Array.isArray(cursor.value?.files) ? cursor.value.files : [];
      for (const file of files) {
        if (!file?.id || !file?.name || file.kind === "drive#folder") continue;
        out.push({ id: String(file.id), name: String(file.name), thumbnailLink: String(file.thumbnailLink || "") });
      }
      cursor.continue();
    };
    request.onerror = () => resolve(out);
  });
}

export async function deleteCachedList(key: string): Promise<void> {
  if (!key) return;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

export async function readLocalList(key: string): Promise<LocalCachedList | null> {
  const db = await openDb();
  if (!db || !db.objectStoreNames.contains(LOCAL_STORE)) return null;
  return new Promise((resolve) => {
    const request = db.transaction(LOCAL_STORE).objectStore(LOCAL_STORE).get(key);
    request.onsuccess = () => {
      const value = request.result as LocalCachedList | undefined;
      resolve(value?.files ? value : null);
    };
    request.onerror = () => resolve(null);
  });
}

export async function writeLocalList(key: string, entry: LocalCachedList): Promise<void> {
  await writeStoreViaWorker(LOCAL_STORE, key, entry);
}

export async function deleteLocalList(key: string): Promise<void> {
  if (!key) return;
  const db = await openDb();
  if (!db || !db.objectStoreNames.contains(LOCAL_STORE)) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(LOCAL_STORE, "readwrite").objectStore(LOCAL_STORE).delete(key);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

const HEAD_COUNT = 96;
let workerSeq = 0;
let listWorker: Worker | null | undefined;
const workerJobs = new Map<number, { head: (files: CloudFile[]) => void; full: (entry: CachedList | null) => void }>();
const writeJobs = new Map<number, () => void>();

const WORKER_SOURCE = `
let dbPromise = null;
function openListDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    const open = indexedDB.open("phoenix-lists", 2);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("lists")) db.createObjectStore("lists");
      if (!db.objectStoreNames.contains("local")) db.createObjectStore("local");
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => {
      dbPromise = null;
      resolve(null);
    };
  });
  return dbPromise;
}

self.onmessage = async (event) => {
  const data = event.data || {};
  const id = data.id;
  const op = data.op || "read";
  const db = await openListDb();
  if (op === "write") {
    const store = data.store === "local" ? "local" : "lists";
    if (!db || !db.objectStoreNames.contains(store)) {
      self.postMessage({ id, op: "write", ok: false });
      return;
    }
    try {
      const request = db.transaction(store, "readwrite").objectStore(store).put(data.entry, data.key);
      request.onsuccess = () => self.postMessage({ id, op: "write", ok: true });
      request.onerror = () => self.postMessage({ id, op: "write", ok: false });
    } catch {
      self.postMessage({ id, op: "write", ok: false });
    }
    return;
  }
  const key = data.key;
  const headOnly = !!data.headOnly;
  if (!db || !db.objectStoreNames.contains("lists")) {
    self.postMessage({ id, op: "read", phase: "full", files: null });
    return;
  }
  const request = db.transaction("lists").objectStore("lists").get(key);
  request.onerror = () => self.postMessage({ id, op: "read", phase: "full", files: null });
  request.onsuccess = () => {
    const value = request.result;
    const files = value && value.files;
    if (!files || !files.length) {
      self.postMessage({ id, op: "read", phase: "full", files: null });
      return;
    }
    const done = !!value.done;
    if (headOnly) {
      self.postMessage({ id, op: "read", phase: "head", files: files.slice(0, ${HEAD_COUNT}) });
      self.postMessage({ id, op: "read", phase: "full", files: null });
      return;
    }
    if (files.length <= ${HEAD_COUNT}) {
      self.postMessage({ id, op: "read", phase: "full", files, done });
      return;
    }
    self.postMessage({ id, op: "read", phase: "head", files: files.slice(0, ${HEAD_COUNT}), done });
    setTimeout(() => self.postMessage({ id, op: "read", phase: "full", files, done }), 64);
  };
};
`;

function cacheWorker(): Worker | null {
  if (listWorker !== undefined) return listWorker;
  if (typeof Worker === "undefined" || typeof indexedDB === "undefined") {
    listWorker = null;
    return null;
  }
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (event) => {
      const message = event.data as {
        id: number;
        op?: "read" | "write";
        phase?: "head" | "full";
        files?: CloudFile[] | null;
        done?: boolean;
      };
      if (message.op === "write") {
        const finish = writeJobs.get(message.id);
        if (finish) {
          writeJobs.delete(message.id);
          finish();
        }
        return;
      }
      const job = workerJobs.get(message.id);
      if (!job) return;
      if (message.phase === "head" && message.files?.length) job.head(message.files);
      if (message.phase === "full") {
        workerJobs.delete(message.id);
        job.full(message.files?.length ? { files: message.files, done: Boolean(message.done) } : null);
      }
    };
    worker.onerror = () => {
      listWorker = null;
      for (const job of workerJobs.values()) job.full(null);
      workerJobs.clear();
      for (const finish of writeJobs.values()) finish();
      writeJobs.clear();
    };
    listWorker = worker;
    return worker;
  } catch {
    listWorker = null;
    return null;
  }
}

async function writeStoreViaWorker(store: string, key: string, entry: unknown): Promise<void> {
  const host = cacheWorker();
  if (!host) {
    await writeStoreMain(store, key, entry);
    return;
  }
  const id = ++workerSeq;
  await new Promise<void>((resolve) => {
    writeJobs.set(id, resolve);
    try {
      host.postMessage({ id, op: "write", store, key, entry });
    } catch {
      writeJobs.delete(id);
      void writeStoreMain(store, key, entry).then(resolve);
    }
  });
}

/** 先把第一屏交回主執行緒。headOnly 時不把整包清單送回主執行緒。 */
export function readCachedListAhead(
  key: string,
  onHead: (files: CloudFile[]) => void,
  onFull: (entry: CachedList | null) => void,
  headOnly = false,
): () => void {
  let live = true;
  const head = (files: CloudFile[]) => {
    if (live && files.length) onHead(files);
  };
  const full = (entry: CachedList | null) => {
    if (live) onFull(entry);
  };
  const host = cacheWorker();
  if (!host) {
    void readCachedList(key).then((entry) => {
      if (!entry?.files.length) {
        full(null);
        return;
      }
      if (headOnly) {
        head(entry.files.slice(0, HEAD_COUNT));
        full(null);
        return;
      }
      if (entry.files.length > HEAD_COUNT) head(entry.files.slice(0, HEAD_COUNT));
      window.setTimeout(() => full(entry), entry.files.length > HEAD_COUNT ? 32 : 0);
    });
    return () => {
      live = false;
    };
  }
  const id = ++workerSeq;
  workerJobs.set(id, { head, full });
  host.postMessage({ id, op: "read", key, headOnly });
  return () => {
    live = false;
    workerJobs.delete(id);
  };
}

/** 重新命名後，已寫進磁碟的雲端清單也改成新檔名。 */
export async function patchCachedName(id: string, name: string): Promise<void> {
  if (!id || !name) return;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    const request = tx.objectStore(STORE).openCursor();
    request.onerror = () => resolve();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const value = cursor.value as CachedList | undefined;
      if (value?.files?.some((file) => file.id === id && file.name !== name)) {
        cursor.update({
          ...value,
          files: value.files.map((file) => (file.id === id ? { ...file, name } : file)),
        });
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function listCacheStats(): Promise<{ cloudCount: number; localCount: number }> {
  const db = await openDb();
  if (!db) return { cloudCount: 0, localCount: 0 };
  const countOne = (store: string) =>
    new Promise<number>((resolve) => {
      if (!db.objectStoreNames.contains(store)) {
        resolve(0);
        return;
      }
      try {
        const req = db.transaction(store, "readonly").objectStore(store).count();
        req.onsuccess = () => resolve(Number(req.result || 0));
        req.onerror = () => resolve(0);
      } catch {
        resolve(0);
      }
    });
  const [cloudCount, localCount] = await Promise.all([countOne(STORE), countOne(LOCAL_STORE)]);
  return { cloudCount, localCount };
}

export async function clearListCache(): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const stores = [STORE, LOCAL_STORE].filter((name) => db.objectStoreNames.contains(name));
        if (!stores.length) {
          resolve();
          return;
        }
        const tx = db.transaction(stores, "readwrite");
        for (const store of stores) tx.objectStore(store).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("mythical-cache-cleared", { detail: { scope: "lists" } }));
  }
}


