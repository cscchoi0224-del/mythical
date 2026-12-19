import { withAppPrefix } from "@/lib/prefix";

const DB_NAME = "phoenix-thumbs";
const STORE = "thumbs";
const META = "meta";
const DB_VERSION = 4;
const MAX_MEMORY = 240;
const MAX_ROWS = 80000;
const MAX_BYTES = 2 * 1024 * 1024 * 1024;
const COVER_EDGE = 480;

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
  dropThumb(id);
  void openDb().then((db) => {
    if (db) return drop(db, id);
  });
}

/** 新出現、而且還沒有 blob 的雲端檔案，低優先存起來。 */
export function keepCloudThumbs(files: Array<{ id?: string; kind?: string; local?: boolean; online?: boolean; thumbnailLink?: string }>) {
  for (const file of files || []) {
    const id = String(file?.id || "");
    if (!id || file.local || file.online || file.kind === "drive#folder") continue;
    thumbRevive.delete(id);
    if (thumbWanted.has(id) || peekThumb(id)) continue;
    const link = String(file.thumbnailLink || "");
    if (!/^https?:\/\//i.test(link)) continue;
    thumbWanted.add(id);
    const remote = withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`);
    void recallThumb(id, [remote])
      .then((hit) => hit || loadThumb(id, remote, undefined, false))
      .then((url) => {
        if (!url) thumbWanted.delete(id);
      })
      .catch(() => {
        thumbWanted.delete(id);
      });
  }
}
let opening: Promise<IDBDatabase | null> | null = null;

type Meta = { at: number; bytes: number; remote: string };

const NAME = "names";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (opening) return opening;
  opening = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      if (!db.objectStoreNames.contains(NAME)) db.createObjectStore(NAME);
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

let writes = 0;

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
  writes += 1;
  if (writes % 48 === 0) await prune(db);
  const key = thumbIdentity(remote);
  if (key && thumbIdentities) thumbIdentities.set(key, id);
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

const thumbNames = new Map<string, string>();
let namesLoaded: Promise<void> | null = null;

function loadThumbNames() {
  if (namesLoaded) return namesLoaded;
  namesLoaded = (async () => {
    const db = await openDb();
    if (!db || !db.objectStoreNames.contains(NAME)) return;
    await new Promise<void>((resolve) => {
      const request = db.transaction(NAME).objectStore(NAME).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        const id = String((cursor.value as { id?: string } | null)?.id || "");
        if (id && typeof cursor.key === "string") thumbNames.set(cursor.key, id);
        cursor.continue();
      };
      request.onerror = () => resolve();
    });
  })();
  return namesLoaded;
}

export async function thumbIdForName(name: string) {
  const key = thumbNameKey(name);
  if (!key) return "";
  await loadThumbNames();
  return thumbNames.get(key) || thumbNames.get(key.replace(/\.[a-z0-9]{2,5}$/, "")) || "";
}
let thumbIdentities: Map<string, string> | null = null;
let thumbIdentityLoad: Promise<Map<string, string>> | null = null;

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
  thumbNames.set(key, id);
  if (stem && stem !== key) thumbNames.set(stem, id);
  void openDb().then((db) => {
    if (!db || !db.objectStoreNames.contains(NAME)) return;
    const tx = db.transaction(NAME, "readwrite");
    const store = tx.objectStore(NAME);
    store.put({ id }, key);
    if (stem && stem !== key) store.put({ id }, stem);
  });
}

async function identityIndex() {
  if (thumbIdentities) return thumbIdentities;
  if (!thumbIdentityLoad) {
    thumbIdentityLoad = (async () => {
      const map = new Map<string, string>();
      const db = await openDb();
      if (db) {
        await new Promise<void>((resolve) => {
          const request = db.transaction(META).objectStore(META).openCursor();
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              resolve();
              return;
            }
            const meta = cursor.value as Meta | null;
            const key = thumbIdentity(meta?.remote || "");
            if (key && typeof cursor.key === "string") map.set(key, cursor.key);
            cursor.continue();
          };
          request.onerror = () => resolve();
        });
      }
      thumbIdentities = map;
      return map;
    })();
  }
  return thumbIdentityLoad;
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
  const id = (await identityIndex()).get(key) || "";
  return id ? recallThumb(id, []) : "";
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
  if (fitActive < 4) {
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
