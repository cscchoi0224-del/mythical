import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { getSql } from "@/lib/db";
import type { Creds } from "@/lib/pikpak/types";

type Link = { id: string; secret: string; creds: Creds };

function hashSecret(secret: string) {
  return createHash("sha256").update(secret).digest("base64url");
}

function keyOf(secret: string) {
  return createHash("sha256").update(secret).digest();
}

function seal(secret: string, creds: Creds) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(creds), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function unseal(secret: string, payload: string): Creds | null {
  try {
    const raw = Buffer.from(payload, "base64url");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", keyOf(secret), iv);
    decipher.setAuthTag(tag);
    const json = Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
    const creds = JSON.parse(json) as Creds;
    if (!creds?.accessToken || !creds.refreshToken || !creds.deviceId) return null;
    return creds;
  } catch {
    return null;
  }
}

function splitToken(token: string) {
  const dot = token.indexOf(".");
  if (dot <= 0 || dot === token.length - 1) return null;
  return { id: token.slice(0, dot), secret: token.slice(dot + 1) };
}

export async function issueLink(creds: Creds) {
  const id = randomBytes(9).toString("base64url");
  const secret = randomBytes(24).toString("base64url");
  const sql = await getSql();
  await sql`insert into mcp_link (id, secret_hash, payload) values (${id}, ${hashSecret(secret)}, ${seal(secret, creds)})`;
  return { token: `${id}.${secret}` };
}

export async function openLink(token: string): Promise<Link | null> {
  const parts = splitToken(token.trim());
  if (!parts) return null;
  const sql = await getSql();
  const row = (await sql<{ secret_hash: string; payload: string }>`select secret_hash, payload from mcp_link where id = ${parts.id}`)[0];
  if (!row || row.secret_hash !== hashSecret(parts.secret)) return null;
  const creds = unseal(parts.secret, row.payload);
  if (!creds) return null;
  return { id: parts.id, secret: parts.secret, creds };
}

export async function storeLink(link: { id: string; secret: string }, creds: Creds) {
  const sql = await getSql();
  await sql`update mcp_link set payload = ${seal(link.secret, creds)}, updated_at = now() where id = ${link.id} and secret_hash = ${hashSecret(link.secret)}`;
}

export async function revokeLink(token: string) {
  const parts = splitToken(token.trim());
  if (!parts) return false;
  const sql = await getSql();
  const rows = await sql<{ id: string }>`delete from mcp_link where id = ${parts.id} and secret_hash = ${hashSecret(parts.secret)} returning id`;
  return rows.length > 0;
}
