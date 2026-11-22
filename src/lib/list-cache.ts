import type { CloudFile } from "@/lib/pikpak/types";

export type CachedList = { files: CloudFile[]; done: boolean };

const DB_NAME = "phoenix-lists";
const STORE = "lists";

let opening: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (opening) return opening;
  opening = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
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
