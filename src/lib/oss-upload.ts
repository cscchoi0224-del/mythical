import { withAppPrefix } from "@/lib/prefix";

export type OssTicket = {
  accessKeyId: string;
  accessKeySecret: string;
  securityToken: string;
  bucket: string;
  endpoint: string;
  key: string;
};

const PART = 4 * 1024 * 1024;

function ossHost(ticket: OssTicket) {
  const endpoint = ticket.endpoint.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return endpoint.startsWith(`${ticket.bucket}.`) ? endpoint : `${ticket.bucket}.${endpoint}`;
}

function objectPath(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

async function hmacSha1(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const raw = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
  let binary = "";
  for (const byte of raw) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function signOss(ticket: OssTicket, method: string, contentType: string, date: string, subresource: string) {
  const canonical = `x-oss-date:${date}\nx-oss-security-token:${ticket.securityToken}\n`;
  const resource = `/${ticket.bucket}/${ticket.key}${subresource ? `?${subresource}` : ""}`;
  const stringToSign = `${method}\n\n${contentType}\n\n${canonical}${resource}`;
  const signature = await hmacSha1(ticket.accessKeySecret, stringToSign);
  return `OSS ${ticket.accessKeyId}:${signature}`;
}

function quoted(etag: string) {
  const clean = etag.trim();
  return clean.startsWith('"') ? clean : `"${clean}"`;
}

async function ossFetch(ticket: OssTicket, method: string, subresource: string, body: BodyInit | null, contentType: string) {
  const date = new Date().toUTCString();
  const auth = await signOss(ticket, method, contentType, date, subresource);
  const headers = new Headers();
  headers.set("x-oss-method", method);
  headers.set("x-oss-query", subresource);
  headers.set("x-oss-type", contentType);
  headers.set("x-oss-ticket", JSON.stringify(ticket));
  if (contentType) headers.set("content-type", contentType);
  const query = subresource ? `?${subresource}` : "";
  const url = `https://${ossHost(ticket)}/${objectPath(ticket.key)}${query}`;
  try {
    const directHeaders = new Headers();
    directHeaders.set("authorization", auth);
    directHeaders.set("x-oss-date", date);
    directHeaders.set("x-oss-security-token", ticket.securityToken);
    if (contentType) directHeaders.set("content-type", contentType);
    const direct = await fetch(url, { method, headers: directHeaders, body: body ?? undefined });
    const needsEtag = method === "PUT" && subresource.includes("partNumber=");
    if (direct.ok && (!needsEtag || direct.headers.get("etag"))) return direct;
  } catch { /* the bucket does not allow this page, so the server forwards the part */ }
  const response = await fetch(withAppPrefix("/api/upload/oss"), {
    method: "POST",
    headers,
    body: body ?? new Uint8Array(),
  });
  if (!response.ok) {
    let message = "分片沒有送到雲端。";
    try {
      const data = await response.json() as { message?: string };
      if (data.message) message = data.message;
    } catch { /* keep the fallback */ }
    throw new Error(message);
  }
  return response;
}

export async function putOss(file: Blob, ticket: OssTicket, onProgress?: (ratio: number) => void) {
  if (file.size <= PART) {
    const response = await ossFetch(ticket, "PUT", "", file, "application/octet-stream");
    if (!response.ok) throw new Error("檔案沒有送到雲端。");
    onProgress?.(1);
    return;
  }
  const opened = await ossFetch(ticket, "POST", "uploads", null, "");
  const openedText = await opened.text();
  const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(openedText)?.[1] ?? "";
  if (!uploadId) throw new Error("雲端沒有開始分片。");
  const parts: { number: number; etag: string }[] = [];
  try {
    let number = 1;
    for (let offset = 0; offset < file.size; offset += PART) {
      const chunk = file.slice(offset, Math.min(file.size, offset + PART));
      const response = await ossFetch(ticket, "PUT", `partNumber=${number}&uploadId=${encodeURIComponent(uploadId)}`, chunk, "application/octet-stream");
      const etag = response.headers.get("etag") || response.headers.get("x-oss-etag") || "";
      if (!etag) throw new Error("分片沒有回傳校驗。");
      parts.push({ number, etag: quoted(etag) });
      number += 1;
      onProgress?.(Math.min(1, (offset + chunk.size) / file.size));
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUpload>${parts.map((part) => `<Part><PartNumber>${part.number}</PartNumber><ETag>${part.etag}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
    await ossFetch(ticket, "POST", `uploadId=${encodeURIComponent(uploadId)}`, xml, "application/xml");
  } catch (error) {
    await ossFetch(ticket, "DELETE", `uploadId=${encodeURIComponent(uploadId)}`, null, "").catch(() => undefined);
    throw error;
  }
}
