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

async function follow(target: string, init: RequestInit, hops = 0): Promise<Response> {
  if (hops > 3) return new Response("too many redirects", { status: 502 });
  const parsed = parseHttps(target);
  if (!parsed || privateHost(parsed.hostname)) return new Response("host not allowed", { status: 400 });
  if (hops === 0 && !allowed(parsed.hostname)) return new Response("host not allowed", { status: 400 });
  const upstream = await fetch(parsed, { ...init, redirect: "manual" });
  if (upstream.status >= 300 && upstream.status < 400) {
    const next = upstream.headers.get("location");
    if (!next) return new Response("bad redirect", { status: 502 });
    return follow(new URL(next, parsed).toString(), init, hops + 1);
  }
  return upstream;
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

const THUMB_TTL = 10 * 60 * 1000;
const THUMB_MAX = 80;
const THUMB_BYTES = 24 * 1024 * 1024;
const thumbMemo = new Map<string, { at: number; type: string; body: ArrayBuffer }>();
let thumbBytes = 0;

function cachedThumb(target: string) {
  const hit = thumbMemo.get(target);
  if (!hit) return null;
  if (Date.now() - hit.at > THUMB_TTL) {
    thumbBytes -= hit.body.byteLength;
    thumbMemo.delete(target);
    return null;
  }
  thumbMemo.delete(target);
  thumbMemo.set(target, hit);
  return hit;
}

function storeThumb(target: string, type: string, body: ArrayBuffer) {
  if (body.byteLength <= 0 || body.byteLength > 1_500_000) return;
  const prev = thumbMemo.get(target);
  if (prev) {
    thumbBytes -= prev.body.byteLength;
    thumbMemo.delete(target);
  }
  thumbMemo.set(target, { at: Date.now(), type, body });
  thumbBytes += body.byteLength;
  while (thumbMemo.size > THUMB_MAX || thumbBytes > THUMB_BYTES) {
    const oldest = thumbMemo.keys().next().value;
    if (!oldest) break;
    const row = thumbMemo.get(oldest);
    thumbMemo.delete(oldest);
    if (row) thumbBytes -= row.body.byteLength;
  }
}

export async function proxyThumb(target: string) {
  const cached = cachedThumb(target);
  if (cached) {
    return new Response(cached.body.slice(0), {
      status: 200,
      headers: {
        "Content-Type": cached.type,
        "Cache-Control": "private, max-age=600",
      },
    });
  }
  const parsed = parseHttps(target);
  const upstream = await follow(target, {
    headers: imageHeaders(parsed?.hostname || ""),
    signal: AbortSignal.timeout(15000),
  });
  const type = upstream.headers.get("content-type") ?? "";
  if (!upstream.ok) return new Response("not an image", { status: upstream.status || 404 });
  const image = type.startsWith("image/") || type.includes("octet-stream") || type === "" || type.startsWith("binary/");
  if (!image) return new Response("not an image", { status: 404 });
  const body = await upstream.arrayBuffer();
  const contentType = type.startsWith("image/") ? type : "image/jpeg";
  storeThumb(target, contentType, body);
  return new Response(body.slice(0), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=600"
    },
  });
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
