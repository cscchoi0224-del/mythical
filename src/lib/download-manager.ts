import { pikpakOriginals } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { desktopBridge } from "@/lib/desktop";
import type { Creds } from "@/lib/pikpak/types";

export type DownloadStatus = "queued" | "linking" | "downloading" | "done" | "error" | "canceled";

export type DownloadJob = {
  id: string;
  name: string;
  size: number;
  loaded: number;
  speed: number;
  threads: number;
  status: DownloadStatus;
  message: string;
};

type Piece = BufferSource | { type: "write"; position: number; data: BufferSource };
type Writer = {
  write: (data: Piece) => Promise<void>;
  close: () => Promise<void>;
  abort?: () => Promise<void>;
  finish?: () => Promise<void>;
};

export type SaveTarget =
  | { kind: "file"; handle: FileSystemFileHandle }
  | { kind: "dir"; handle: FileSystemDirectoryHandle }
  | { kind: "desktop"; directory: string }
  | { kind: "memory" };

const jobs: DownloadJob[] = [];
const targets = new Map<string, SaveTarget>();
const controllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();
let credsRef: Creds | null = null;
let pumping = false;
let emitAt = 0;

export function listJobs() {
  return jobs;
}

export function subscribeDownloads(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(force = false) {
  const now = performance.now();
  if (!force && now - emitAt < 200) return;
  emitAt = now;
  for (const listener of listeners) listener();
}

function patch(id: string, partial: Partial<DownloadJob>, force = false) {
  const job = jobs.find((item) => item.id === id);
  if (!job) return;
  Object.assign(job, partial);
  emit(force);
}

export function cancelDownload(id: string) {
  controllers.get(id)?.abort();
  void desktopBridge()?.cancelDownload?.(id);
  patch(id, { status: "canceled", message: "已取消", speed: 0 }, true);
}

export function clearFinished() {
  for (let index = jobs.length - 1; index >= 0; index -= 1) {
    const status = jobs[index]?.status;
    if (status === "done" || status === "error" || status === "canceled") jobs.splice(index, 1);
  }
  emit(true);
}

export async function pickSaveTarget(names: string[]): Promise<SaveTarget> {
  const host = window as Window & {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;
  };
  if (names.length > 1 && host.showDirectoryPicker) return { kind: "dir", handle: await host.showDirectoryPicker() };
  if (names.length === 1 && host.showSaveFilePicker) return { kind: "file", handle: await host.showSaveFilePicker({ suggestedName: names[0] || "download" }) };
  return { kind: "memory" };
}

function dirDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("phoenix-downloads", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("dir");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readDownloadDir() {
  try {
    const db = await dirDb();
    const handle = await new Promise<FileSystemDirectoryHandle | null>((resolve, reject) => {
      const request = db.transaction("dir").objectStore("dir").get("default");
      request.onsuccess = () => resolve((request.result as FileSystemDirectoryHandle | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

export async function saveDownloadDir(handle: FileSystemDirectoryHandle) {
  const db = await dirDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("dir", "readwrite");
    tx.objectStore("dir").put(handle, "default");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function clearDownloadDir() {
  const db = await dirDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("dir", "readwrite");
    tx.objectStore("dir").delete("default");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

const PATH_KEY = "phoenix-download-path";

export function readDownloadPath() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PATH_KEY) || "null") as { path?: string; name?: string } | null;
    if (parsed?.path && parsed.name) return { path: parsed.path, name: parsed.name };
  } catch {
    /* ignore broken storage */
  }
  return null;
}

export function clearDownloadPath() {
  localStorage.removeItem(PATH_KEY);
}

export async function chooseDownloadPlace() {
  const pick = desktopBridge()?.pickFolder;
  if (pick) {
    const result = await pick();
    if (!result?.ok || !result.path) return null;
    const saved = { path: result.path, name: result.name || result.path };
    localStorage.setItem(PATH_KEY, JSON.stringify(saved));
    return saved;
  }
  const host = window as Window & { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> };
  if (!host.showDirectoryPicker) return null;
  const handle = await host.showDirectoryPicker();
  await saveDownloadDir(handle);
  return { name: handle.name, path: "" };
}

export async function grantDownloadDir(request: boolean) {
  const host = window as Window & { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> };
  let handle = await readDownloadDir();
  if (!handle && request && host.showDirectoryPicker) {
    handle = await host.showDirectoryPicker();
    await saveDownloadDir(handle);
  }
  if (!handle) return null;
  const options = { mode: "readwrite" as const };
  const gated = handle as FileSystemDirectoryHandle & {
    queryPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
    requestPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
  };
  let state = await gated.queryPermission?.(options).catch(() => "prompt" as PermissionState) ?? "prompt";
  if (state !== "granted" && request) state = await gated.requestPermission?.(options).catch(() => "denied" as PermissionState) ?? "denied";
  return state === "granted" ? handle : null;
}

export async function listLocalDirectory(handle: FileSystemDirectoryHandle, prefix: string) {
  const out: {
    id: string;
    name: string;
    kind: "drive#file" | "drive#folder";
    size: number;
    modifiedTime: string;
    thumbnailLink: string;
    mimeType: string;
    extension: string;
    handle?: FileSystemDirectoryHandle;
    localFile?: File;
  }[] = [];
  const directory = handle as FileSystemDirectoryHandle & {
    entries?: () => AsyncIterable<[string, FileSystemHandle]>;
    values?: () => AsyncIterable<FileSystemHandle>;
  };
  const iterator = directory.entries?.() ?? directory.values?.();
  if (!iterator) return out;
  for await (const item of iterator) {
    const entry = Array.isArray(item) ? item[1] : item;
    const name = Array.isArray(item) ? item[0] : entry.name;
    const id = `${prefix}/${name}`;
    if (entry.kind === "directory") {
      out.push({
        id,
        name,
        kind: "drive#folder",
        size: 0,
        modifiedTime: "",
        thumbnailLink: "",
        mimeType: "",
        extension: "",
        handle: entry as FileSystemDirectoryHandle,
      });
      continue;
    }
    const fileHandle = entry as FileSystemFileHandle;
    const file = await fileHandle.getFile();
    const extension = name.includes(".") ? (name.split(".").pop() ?? "") : "";
    const image = file.type.startsWith("image/") || /^(jpe?g|png|gif|webp|bmp|avif|heic|heif|jfif)$/i.test(extension);
    out.push({
      id,
      name,
      kind: "drive#file",
      size: file.size,
      modifiedTime: new Date(file.lastModified).toISOString(),
      thumbnailLink: image ? URL.createObjectURL(file) : "",
      mimeType: file.type,
      extension,
      localFile: file,
    });
  }
  return out;
}

export async function resolveDownloadTarget(names: string[]): Promise<SaveTarget> {
  const saved = readDownloadPath();
  if (saved && desktopBridge()?.download) return { kind: "desktop", directory: saved.path };
  const handle = await readDownloadDir();
  if (handle) {
    const options = { mode: "readwrite" as const };
    const gated = handle as FileSystemDirectoryHandle & {
      queryPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
      requestPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
    };
    const current = await gated.queryPermission?.(options).catch(() => "prompt" as PermissionState) ?? "prompt";
    const next = current === "granted" ? current : await gated.requestPermission?.(options).catch(() => "denied" as PermissionState) ?? "denied";
    if (next === "granted") return { kind: "dir", handle };
  }
  return pickSaveTarget(names);
}

export function enqueueDownloads(files: { id: string; name: string; size: number }[], creds: Creds, target: SaveTarget) {
  credsRef = creds;
  for (const file of files) {
    targets.set(file.id, target);
    const existing = jobs.find((job) => job.id === file.id);
    if (existing && (existing.status === "queued" || existing.status === "linking" || existing.status === "downloading")) continue;
    const next: DownloadJob = {
      id: file.id,
      name: file.name,
      size: file.size,
      loaded: 0,
      speed: 0,
      threads: 0,
      status: "queued",
      message: "排隊中",
    };
    if (existing) Object.assign(existing, next);
    else jobs.unshift(next);
  }
  emit(true);
  void pump();
}

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (credsRef) {
      const job = jobs.find((item) => item.status === "queued");
      if (!job) break;
      await runJob(job);
    }
  } finally {
    pumping = false;
    if (jobs.some((job) => job.status === "queued")) void pump();
  }
}

async function officialUrl(fileId: string) {
  if (!credsRef) throw new Error("請先登入。");
  const result = await pikpakOriginals({ data: { creds: credsRef, fileIds: [fileId], file: true } }) as {
    ok?: boolean;
    message?: string;
    creds?: Creds;
    links?: { id: string; url: string }[];
  };
  if (result.creds) credsRef = result.creds;
  const url = result.links?.find((link) => link.id === fileId)?.url ?? "";
  if (!result.ok || !url) throw new Error(result.message || "沒有拿到官方直鏈。");
  return url;
}

let lane: "" | "direct" | "proxy" = "";

function resetLane() {
  lane = "";
}

async function pull(url: string, range: string, signal: AbortSignal) {
  const headers = range ? { Range: range } : undefined;
  if (lane !== "proxy") {
    try {
      const direct = await fetch(url, { headers, signal, cache: "no-store" });
      if ((direct.status === 200 || direct.status === 206) && direct.type !== "opaque") {
        lane = "direct";
        return direct;
      }
      await direct.body?.cancel();
    } catch (error) {
      if (signal.aborted) throw error;
    }
    if (lane === "direct") throw new Error("官方 CDN 直連中斷。");
  }
  lane = "proxy";
  return fetch(withAppPrefix(`/api/download?u=${encodeURIComponent(url)}`), { headers, signal });
}

async function openWriter(job: DownloadJob, target: SaveTarget): Promise<Writer> {
  if (target.kind === "file") return target.handle.createWritable();
  if (target.kind === "dir") {
    const handle = await target.handle.getFileHandle(job.name.replace(/[\\/]/g, "_"), { create: true });
    return handle.createWritable();
  }
  const parts: { position: number; data: Uint8Array }[] = [];
  return {
    write: async (piece) => {
      if (piece instanceof ArrayBuffer || ArrayBuffer.isView(piece)) {
        const data = piece instanceof Uint8Array ? piece : new Uint8Array(piece instanceof ArrayBuffer ? piece : piece.buffer);
        const position = parts.reduce((sum, part) => sum + part.data.byteLength, 0);
        parts.push({ position, data });
        return;
      }
      const data = piece.data instanceof Uint8Array ? piece.data : new Uint8Array(piece.data instanceof ArrayBuffer ? piece.data : piece.data.buffer);
      parts.push({ position: piece.position, data });
    },
    close: async () => undefined,
    finish: async () => {
      parts.sort((a, b) => a.position - b.position);
      const blob = new Blob(parts.map((part) => new Uint8Array(part.data)));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = job.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    },
  };
}

function threadsFor(size: number) {
  if (size < 8 * 1024 * 1024) return 1;
  if (size < 512 * 1024 * 1024) return 8;
  return 16;
}

async function runDesktop(job: DownloadJob, directory: string, controller: AbortController) {
  const bridge = desktopBridge();
  if (!bridge?.download) throw new Error("這台沒有直連下載。");
  patch(job.id, { status: "linking", message: "正在取得官方直鏈" }, true);
  const url = await officialUrl(job.id);
  if (controller.signal.aborted) throw new DOMException("canceled", "AbortError");
  let mark = performance.now();
  let markLoaded = 0;
  const stop = bridge.onDownload?.((payload) => {
    if (payload.id !== job.id) return;
    const now = performance.now();
    const speed = now - mark >= 400 ? (payload.loaded - markLoaded) / ((now - mark) / 1000) : job.speed;
    if (now - mark >= 400) {
      mark = now;
      markLoaded = payload.loaded;
    }
    patch(job.id, {
      status: "downloading",
      loaded: payload.loaded,
      size: payload.total || job.size,
      threads: payload.threads,
      speed,
      message: `官方 CDN 直連 · ${payload.threads} 線`,
    });
  });
  try {
    const result = await bridge.download({ id: job.id, url, directory, name: job.name });
    if (controller.signal.aborted) throw new DOMException("canceled", "AbortError");
    if (!result?.ok) throw new Error(result?.message || "官方 CDN 直連沒有完成。");
    patch(job.id, { status: "done", message: "已完成", speed: 0, loaded: job.size }, true);
  } finally {
    stop?.();
  }
}

async function runJob(job: DownloadJob) {
  const target = targets.get(job.id) ?? { kind: "memory" as const };
  const controller = new AbortController();
  controllers.set(job.id, controller);
  let writer: Writer | null = null;
  try {
    if (target.kind === "desktop") {
      await runDesktop(job, target.directory, controller);
      return;
    }
    resetLane();
    if (target.kind === "memory" && job.size > 512 * 1024 * 1024) {
      throw new Error("檔案太大，請用 Chrome 或 Edge 選一個資料夾再下載。");
    }
    patch(job.id, { status: "linking", message: "正在取得官方直鏈" }, true);
    const link = { url: await officialUrl(job.id) };
    if (controller.signal.aborted) throw new DOMException("canceled", "AbortError");
    const probe = await pull(link.url, "bytes=0-0", controller.signal);
    const total = Number((probe.headers.get("content-range") ?? "").split("/")[1]) || job.size;
    const ranged = probe.status === 206 && total > 1;
    await probe.body?.cancel();
    writer = await openWriter(job, target);
    job.size = total || job.size;
    job.loaded = 0;
    const threads = ranged ? threadsFor(job.size) : 1;
    patch(job.id, { status: "downloading", threads, size: job.size, message: lane === "direct" ? `${threads} 線 · 官方 CDN` : ranged ? `${threads} 線下載` : "單線下載" }, true);
    if (!ranged) await streamWhole(job, link, writer, controller.signal);
    else await streamParts(job, link, writer, threads, controller.signal);
    await writer.close();
    await writer.finish?.();
    if (job.status !== "canceled") patch(job.id, { status: "done", message: "已完成", speed: 0, loaded: job.size }, true);
  } catch (error) {
    await writer?.abort?.().catch(() => undefined);
    if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      patch(job.id, { status: "canceled", message: "已取消", speed: 0 }, true);
    } else {
      patch(job.id, { status: "error", speed: 0, message: error instanceof Error ? error.message : "下載沒有完成。" }, true);
    }
  } finally {
    controllers.delete(job.id);
  }
}

async function streamWhole(job: DownloadJob, link: { url: string }, writer: Writer, signal: AbortSignal) {
  const response = await pull(link.url, "", signal);
  if (!response.ok || !response.body) throw new Error("官方直鏈沒有開始傳送。");
  const reader = response.body.getReader();
  let mark = performance.now();
  let markLoaded = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    await writer.write(chunk.value);
    job.loaded += chunk.value.byteLength;
    const now = performance.now();
    if (now - mark >= 400) {
      patch(job.id, { loaded: job.loaded, speed: (job.loaded - markLoaded) / ((now - mark) / 1000) });
      mark = now;
      markLoaded = job.loaded;
    }
  }
}

async function streamParts(job: DownloadJob, link: { url: string }, writer: Writer, threads: number, signal: AbortSignal) {
  const chunk = 4 * 1024 * 1024;
  const count = Math.ceil(job.size / chunk);
  let cursor = 0;
  let mark = performance.now();
  let markLoaded = 0;
  const worker = async () => {
    while (!signal.aborted) {
      const index = cursor;
      cursor += 1;
      if (index >= count) return;
      const start = index * chunk;
      const end = Math.min(job.size - 1, start + chunk - 1);
      const data = await readChunk(link, job.id, start, end, signal);
      await writer.write({ type: "write", position: start, data });
      job.loaded += data.byteLength;
      const now = performance.now();
      if (now - mark >= 400) {
        patch(job.id, { loaded: job.loaded, speed: (job.loaded - markLoaded) / ((now - mark) / 1000) });
        mark = now;
        markLoaded = job.loaded;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(threads, count) }, () => worker()));
  if (signal.aborted) throw new DOMException("canceled", "AbortError");
}

async function readChunk(link: { url: string }, fileId: string, start: number, end: number, signal: AbortSignal) {
  let last = "分片失敗";
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (signal.aborted) throw new DOMException("canceled", "AbortError");
    const response = await pull(link.url, `bytes=${start}-${end}`, signal);
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      link.url = await officialUrl(fileId);
      continue;
    }
    if (response.status !== 206 && response.status !== 200) {
      await response.body?.cancel();
      last = `直鏈回應 ${response.status}`;
      await new Promise((resolve) => window.setTimeout(resolve, 300 * (attempt + 1)));
      continue;
    }
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.byteLength === end - start + 1) return data;
    last = "分片長度不對";
  }
  throw new Error(last);
}
