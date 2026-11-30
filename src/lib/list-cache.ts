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