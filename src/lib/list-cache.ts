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

export async function writeCachedList(key: string, entry: CachedList): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(entry, key);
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
  const db = await openDb();
  if (!db || !db.objectStoreNames.contains(LOCAL_STORE)) return;
  await new Promise<void>((resolve) => {
    const request = db.transaction(LOCAL_STORE, "readwrite").objectStore(LOCAL_STORE).put(entry, key);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
  });
}

const HEAD_COUNT = 96;
let workerSeq = 0;
let listWorker: Worker | null | undefined;
const workerJobs = new Map<number, { head: (files: CloudFile[]) => void; full: (entry: CachedList | null) => void }>();

const WORKER_SOURCE = `
self.onmessage = (event) => {
  const data = event.data || {};
  const id = data.id;
  const key = data.key;
  const open = indexedDB.open("phoenix-lists", 2);
  open.onerror = () => self.postMessage({ id, phase: "full", files: null });
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains("lists")) {
      self.postMessage({ id, phase: "full", files: null });
      return;
    }
    const request = db.transaction("lists").objectStore("lists").get(key);
    request.onerror = () => self.postMessage({ id, phase: "full", files: null });
    request.onsuccess = () => {
      const value = request.result;
      const files = value && value.files;
      if (!files || !files.length) {
        self.postMessage({ id, phase: "full", files: null });
        return;
      }
      const done = !!value.done;
      if (files.length <= ${HEAD_COUNT}) {
        self.postMessage({ id, phase: "full", files, done });
        return;
      }
      self.postMessage({ id, phase: "head", files: files.slice(0, ${HEAD_COUNT}), done });
      setTimeout(() => self.postMessage({ id, phase: "full", files, done }), 64);
    };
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
      const message = event.data as { id: number; phase: "head" | "full"; files: CloudFile[] | null; done?: boolean };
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
    };
    listWorker = worker;
    return worker;
  } catch {
    listWorker = null;
    return null;
  }
}

/** 先把第一屏交回主執行緒，整包稍後再來。大清單的解析留在 worker。 */
export function readCachedListAhead(
  key: string,
  onHead: (files: CloudFile[]) => void,
  onFull: (entry: CachedList | null) => void,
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
      if (entry.files.length > HEAD_COUNT) head(entry.files.slice(0, HEAD_COUNT));
      window.setTimeout(() => full(entry), entry.files.length > HEAD_COUNT ? 32 : 0);
    });
    return () => {
      live = false;
    };
  }
  const id = ++workerSeq;
  workerJobs.set(id, { head, full });
  host.postMessage({ id, key });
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

const NAMES_KEY = "file-names";

let nameChain: Promise<void> = Promise.resolve();

/** 資料夾清單和重新命名寫入的檔名。全部頁用這本，不跟落後的全部列表。 */
export function mergeNameBook(patch: Record<string, string>): Promise<void> {
  const entries = Object.entries(patch).filter(([id, name]) => id && name);
  if (!entries.length) return Promise.resolve();
  nameChain = nameChain.then(async () => {
    const db = await openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const get = store.get(NAMES_KEY);
      get.onerror = () => resolve();
      get.onsuccess = () => {
        const current = { ...((get.result as { names?: Record<string, string> } | undefined)?.names || {}) };
        let changed = false;
        for (const [id, name] of entries) {
          if (current[id] === name) continue;
          current[id] = name;
          changed = true;
        }
        if (changed) store.put({ names: current }, NAMES_KEY);
        resolve();
      };
    });
  }).catch(() => undefined);
  return nameChain;
}

/** 已存的檔名優先；沒有的才用資料夾快取補上。 */
export async function seedNameBook(): Promise<Record<string, string>> {
  const db = await openDb();
  if (!db) return {};
  return new Promise((resolve) => {
    const book: Record<string, string> = {};
    const folders: Record<string, string> = {};
    let merged: Record<string, string> = {};
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const request = store.openCursor();
    request.onerror = () => resolve(merged);
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const key = String(cursor.key ?? "");
        if (key === NAMES_KEY) {
          const names = (cursor.value as { names?: Record<string, string> } | undefined)?.names;
          if (names) Object.assign(book, names);
        } else if (key.startsWith("folder:")) {
          const value = cursor.value as CachedList | undefined;
          for (const file of value?.files || []) {
            if (file?.id && file.name) folders[file.id] = file.name;
          }
        }
        cursor.continue();
        return;
      }
      merged = { ...folders, ...book };
      store.put({ names: merged }, NAMES_KEY);
    };
    tx.oncomplete = () => {
      resolve(merged);
      void applyNamesToWide(merged);
    };
    tx.onerror = () => resolve(merged);
  });
}

async function applyNamesToWide(names: Record<string, string>): Promise<void> {
  const ids = Object.keys(names);
  if (!ids.length) return;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    const request = tx.objectStore(STORE).openCursor();
    request.onerror = () => resolve();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const key = String(cursor.key ?? "");
      if (key.startsWith("all:") || key.startsWith("star:") || key.startsWith("trash:")) {
        const value = cursor.value as CachedList | undefined;
        if (value?.files?.some((file) => names[file.id] && names[file.id] !== file.name)) {
          cursor.update({
            ...value,
            files: value.files.map((file) => {
              const name = names[file.id];
              return name && name !== file.name ? { ...file, name } : file;
            }),
          });
        }
      }
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}
