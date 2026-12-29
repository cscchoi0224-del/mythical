import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

const ALLOWED = [".mypikpak.com", ".mypikpak.net", ".mypikpak.me", ".pikpak.me", ".fourhoi.com", ".jable.tv", ".dmm.co.jp", ".javdatabase.com", ".fc2.com", ".jdbstatic.com", ".javarchive.com"];

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0";

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
};

function allowed(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host.includes(":") || /^\d+$/.test(host.replace(/\./g, ""))) return false;
  return ALLOWED.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
}

function parseHttps(target: string) {
  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  return parsed;
}

function privateHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "0.0.0.0" || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.")) return true;
  const parts = host.split(".").map((part) => Number(part));
  return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
}

const REDIRECT_TTL_MS = 4 * 60 * 1000;
const REDIRECT_CACHE_MAX = 200;
const redirectCache = new Map<string, { url: string; expiresAt: number }>();

function cachedRedirect(target: string) {
  const entry = redirectCache.get(target);
  if (!entry) return "";
  if (entry.expiresAt <= Date.now()) {
    redirectCache.delete(target);
    return "";
  }
  redirectCache.delete(target);
  redirectCache.set(target, entry);
  return entry.url;
}

function rememberRedirect(target: string, finalUrl: string) {
  if (!target || !finalUrl || target === finalUrl) return;
  redirectCache.delete(target);
  redirectCache.set(target, { url: finalUrl, expiresAt: Date.now() + REDIRECT_TTL_MS });
  while (redirectCache.size > REDIRECT_CACHE_MAX) {
    const oldest = redirectCache.keys().next();
    if (oldest.done) break;
    redirectCache.delete(oldest.value);
  }
}

async function followFresh(target: string, init: RequestInit, hops = 0, origin = target): Promise<Response> {
  if (hops > 3) return new Response("too many redirects", { status: 502 });
  const parsed = parseHttps(target);
  if (!parsed || privateHost(parsed.hostname)) return new Response("host not allowed", { status: 400 });
  if (hops === 0 && !allowed(parsed.hostname)) return new Response("host not allowed", { status: 400 });
  const upstream = await fetch(parsed, { ...init, redirect: "manual" });
  if (upstream.status >= 300 && upstream.status < 400) {
    const next = upstream.headers.get("location");
    if (!next) return new Response("bad redirect", { status: 502 });
    return followFresh(new URL(next, parsed).toString(), init, hops + 1, origin);
  }
  if (hops > 0 && (upstream.status === 200 || upstream.status === 206)) {
    rememberRedirect(origin, parsed.toString());
  }
  return upstream;
}

async function follow(target: string, init: RequestInit): Promise<Response> {
  const initial = parseHttps(target);
  if (!initial || privateHost(initial.hostname) || !allowed(initial.hostname)) {
    return new Response("host not allowed", { status: 400 });
  }
  const hit = cachedRedirect(target);
  if (hit) {
    const parsedHit = parseHttps(hit);
    if (parsedHit && !privateHost(parsedHit.hostname)) {
      try {
        const direct = await fetch(parsedHit, { ...init, redirect: "manual" });
        if (direct.status === 200 || direct.status === 206) return direct;
      } catch {
        /* cached hop failed — fall back to full redirect chain */
      }
    }
    redirectCache.delete(target);
  }
  return followFresh(target, init, 0, target);
}

const pikpakHeaders = {
  Referer: "https://mypikpak.com/",
  Origin: "https://mypikpak.com",
  "User-Agent": UA,
};

/** Desktop builds only answer the local app. Other sites on the machine cannot use this as an open proxy. */
export function localMediaAllowed(request: Request) {
  if (typeof process === "undefined" || process.env.MYTHICAL_DESKTOP !== "1") return true;
  const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (!site || site === "same-origin" || site === "none") return true;
  try {
    const host = new URL(request.headers.get("referer") || "").hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost" || host === "::1";
  } catch {
    return false;
  }
}

export async function proxyMedia(target: string, range: string) {
  const headers: Record<string, string> = { ...pikpakHeaders, Accept: "*/*" };
  if (range) headers.Range = range;
  const upstream = await follow(target, { headers });
  if (!upstream.ok && upstream.status !== 206) return new Response("playback failed", { status: 502 });
  const type = upstream.headers.get("content-type") || "video/mp4";
  const out = new Headers();
  out.set("Content-Type", type.startsWith("application/octet-stream") ? "video/mp4" : type);
  out.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
  out.set("Cache-Control", "private, no-store");
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

function imageHeaders(hostname: string): Record<string, string> {
  const host = hostname.toLowerCase();
  if (host === "fourhoi.com" || host.endsWith(".fourhoi.com")) {
    return { Referer: "https://missav.ws/", Origin: "https://missav.ws", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  if (host === "jable.tv" || host.endsWith(".jable.tv")) {
    return { Referer: "https://jable.tv/", Origin: "https://jable.tv", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  if (host.endsWith(".dmm.co.jp")) {
    return { Referer: "https://www.dmm.co.jp/", Origin: "https://www.dmm.co.jp", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  if (host.endsWith(".javdatabase.com")) {
    return { Referer: "https://www.javdatabase.com/", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  if (host.endsWith(".fc2.com")) {
    return { Referer: "https://adult.contents.fc2.com/", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  if (host.endsWith(".jdbstatic.com")) {
    return { Referer: "https://javdb.com/", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  if (host.endsWith(".javarchive.com")) {
    return { Referer: "https://javarchive.com/", "User-Agent": UA, Accept: "image/avif,image/webp,image/*,*/*" };
  }
  return { ...pikpakHeaders, Accept: "image/avif,image/webp,image/*,*/*" };
}

const THUMB_DEDUPE_MS = 10 * 60 * 1000;
const THUMB_STATIC_MS = 60 * 60 * 1000;
const THUMB_BOX_MAX = 400;
const THUMB_TRIES = 2;
const UPSTREAM_THUMB_CAP = 12;

let upstreamActive = 0;
const upstreamWait: Array<() => void> = [];

function takeUpstreamSlot() {
  if (upstreamActive < UPSTREAM_THUMB_CAP) {
    upstreamActive += 1;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => upstreamWait.push(resolve));
}

function releaseUpstreamSlot() {
  const next = upstreamWait.shift();
  if (next) next();
  else upstreamActive = Math.max(0, upstreamActive - 1);
}

function isStaticCoverHost(hostname: string) {
  const host = hostname.toLowerCase();
  return host.endsWith(".dmm.co.jp")
    || host === "fourhoi.com" || host.endsWith(".fourhoi.com")
    || host === "jable.tv" || host.endsWith(".jable.tv")
    || host.endsWith(".javdatabase.com")
    || host.endsWith(".fc2.com")
    || host.endsWith(".jdbstatic.com")
    || host.endsWith(".javarchive.com");
}

function thumbCacheKey(parsed: URL) {
  const drop = /^(sign|signature|expire|expires|token|auth_key|timestamp|ts)$/i;
  const keep = [...parsed.searchParams.entries()].filter(([key]) => !drop.test(key) && !/^x-(amz|oss)-/i.test(key));
  keep.sort((a, b) => a[0].localeCompare(b[0]));
  return `${parsed.origin}${parsed.pathname}?${keep.map(([key, item]) => `${key}=${item}`).join("&")}`;
}

type ThumbBody = { ok: boolean; status: number; type: string; body: Uint8Array; maxAge: number };
type ThumbBox = { at: number; ttl: number; pending: boolean; promise: Promise<ThumbBody> };

const thumbBox = new Map<string, ThumbBox>();
let lastThumbSweep = 0;

function thumbResponse(done: ThumbBody) {
  if (!done.ok) return new Response("not an image", { status: done.status || 404 });
  const headers = new Headers();
  headers.set("Content-Type", done.type);
  headers.set("Cache-Control", `private, max-age=${done.maxAge}`);
  headers.set("Content-Length", String(done.body.byteLength));
  return new Response(done.body.slice(), { status: 200, headers });
}

function retryThumb(status: number) {
  return status === 408 || status === 429 || status >= 500;
}

async function loadThumbUpstream(target: string, hostname: string, maxAge: number): Promise<ThumbBody> {
  let last: ThumbBody = { ok: false, status: 502, type: "", body: new Uint8Array(), maxAge };
  await takeUpstreamSlot();
  try {
    for (let attempt = 0; attempt < THUMB_TRIES; attempt += 1) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** (attempt - 1)));
      try {
        const upstream = await follow(target, {
          headers: imageHeaders(hostname),
          signal: AbortSignal.timeout(15000),
        });
        const type = upstream.headers.get("content-type") ?? "";
        const image = type.startsWith("image/") || type.includes("octet-stream") || type === "" || type.startsWith("binary/");
        if (upstream.ok && image) {
          return {
            ok: true,
            status: 200,
            type: type.startsWith("image/") ? type : "image/jpeg",
            body: new Uint8Array(await upstream.arrayBuffer()),
            maxAge,
          };
        }
        last = { ok: false, status: upstream.status || 404, type: "", body: new Uint8Array(), maxAge };
        if (!retryThumb(last.status)) break;
      } catch {
        last = { ok: false, status: 502, type: "", body: new Uint8Array(), maxAge };
      }
    }
  } finally {
    releaseUpstreamSlot();
  }
  return last;
}

export async function proxyThumb(target: string) {
  const parsed = parseHttps(target);
  if (!parsed) return new Response("bad url", { status: 400 });
  const now = Date.now();
  if (now - lastThumbSweep > 60_000) {
    lastThumbSweep = now;
    for (const [key, entry] of thumbBox) {
      if (!entry.pending && now - entry.at > entry.ttl) thumbBox.delete(key);
    }
  }
  const cacheKey = thumbCacheKey(parsed);
  const live = thumbBox.get(cacheKey);
  if (live && (live.pending || now - live.at < live.ttl)) {
    // 命中刷新 LRU 順序
    thumbBox.delete(cacheKey);
    thumbBox.set(cacheKey, live);
    return thumbResponse(await live.promise);
  }
  const staticHost = isStaticCoverHost(parsed.hostname);
  const ttl = staticHost ? THUMB_STATIC_MS : THUMB_DEDUPE_MS;
  const maxAge = staticHost ? 86400 : 1800;
  const box: ThumbBox = { at: 0, ttl, pending: true, promise: loadThumbUpstream(target, parsed.hostname, maxAge) };
  thumbBox.set(cacheKey, box);
  while (thumbBox.size > THUMB_BOX_MAX) {
    const oldest = thumbBox.keys().next().value;
    if (!oldest || oldest === cacheKey) break;
    thumbBox.delete(oldest);
  }
  try {
    const done = await box.promise;
    box.at = Date.now();
    box.pending = false;
    if (!done.ok) thumbBox.delete(cacheKey);
    return thumbResponse(done);
  } catch (error) {
    thumbBox.delete(cacheKey);
    throw error;
  }
}

export async function proxyPhoto(target: string, ext: string) {
  const upstream = await follow(target, {
    headers: { ...pikpakHeaders, Accept: "image/avif,image/webp,image/*,*/*" },
  });
  if (!upstream.ok) return new Response("photo failed", { status: 502 });
  const upstreamType = upstream.headers.get("content-type") ?? "";
  const type = upstreamType.startsWith("image/") ? upstreamType : MIME[ext] || "image/jpeg";
  const out = new Headers();
  out.set("Content-Type", type);
  out.set("Cache-Control", "private, max-age=604800");
  const length = upstream.headers.get("content-length");
  if (length) out.set("Content-Length", length);
  return new Response(upstream.body, { status: 200, headers: out });
}

export async function readLocalImage(raw: string) {
  if (typeof process === "undefined" || process.env.MYTHICAL_DESKTOP !== "1") return new Response("desktop only", { status: 404 });
  const text = String(raw || "");
  if (!text || text.length > 1024 || text.includes("\0")) return new Response("bad path", { status: 400 });
  if (!/^[a-zA-Z]:[\\/]/.test(text) && !text.startsWith("\\\\")) return new Response("bad path", { status: 400 });
  const file = path.resolve(text);
  const type = MIME[path.extname(file).slice(1).toLowerCase()];
  if (!type) return new Response("not an image", { status: 415 });
  let info;
  try {
    info = await stat(file);
  } catch {
    return new Response("not found", { status: 404 });
  }
  if (!info.isFile() || info.size <= 0 || info.size > 80 * 1024 * 1024) return new Response("too large", { status: 413 });
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": type,
      "Content-Length": String(info.size),
      "Cache-Control": "private, max-age=86400",
    },
  });
}
