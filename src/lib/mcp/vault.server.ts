import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getSql } from "@/lib/db";
import type { Creds } from "@/lib/pikpak/types";

type Link = { id: string; secret: string; creds: Creds };
type Row = { secretHash: string; payload: string };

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

function desktop() {
  return typeof process !== "undefined" && process.env.MYTHICAL_DESKTOP === "1";
}

const bag = globalThis as typeof globalThis & {
  __mcpLinks__?: Map<string, Row>;
  __mcpLinksLoaded__?: boolean;
};

function linkFile() {
  const dir = process.env.MYTHICAL_DATA || process.cwd();
  return { dir, file: join(dir, "mcp-links.json") };
}

function memory() {
  bag.__mcpLinks__ ??= new Map();
  if (!bag.__mcpLinksLoaded__) {
    bag.__mcpLinksLoaded__ = true;
    try {
      const parsed = JSON.parse(readFileSync(linkFile().file, "utf8")) as Record<string, Row>;
      for (const [id, row] of Object.entries(parsed || {})) {
        if (row && typeof row.secretHash === "string" && typeof row.payload === "string") bag.__mcpLinks__.set(id, row);
      }
    } catch { /* first launch, or the file is not readable */ }
  }
  return bag.__mcpLinks__;
}

function rememberFile() {
  const map = memory();
  const body: Record<string, Row> = {};
  for (const [id, row] of map) body[id] = row;
  try {
    const { dir, file } = linkFile();
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(body));
  } catch { /* the in-memory copy still serves this process */ }
}

export async function issueLink(creds: Creds) {
  const id = randomBytes(9).toString("base64url");
  const secret = randomBytes(24).toString("base64url");
  const row = { secretHash: hashSecret(secret), payload: seal(secret, creds) };
  if (desktop()) {
    memory().set(id, row);
    rememberFile();
    return { token: `${id}.${secret}` };
  }
  const sql = await getSql();
  await sql`insert into mcp_link (id, secret_hash, payload) values (${id}, ${row.secretHash}, ${row.payload})`;
  return { token: `${id}.${secret}` };
}

export async function openLink(token: string): Promise<Link | null> {
  const parts = splitToken(token.trim());
  if (!parts) return null;
  const row = desktop()
    ? memory().get(parts.id)
    : (await (await getSql())<{ secret_hash: string; payload: string }>`select secret_hash, payload from mcp_link where id = ${parts.id}`)[0];
  const secretHash = row && ("secretHash" in row ? row.secretHash : row.secret_hash);
  const payload = row?.payload;
  if (!row || secretHash !== hashSecret(parts.secret) || !payload) return null;
  const creds = unseal(parts.secret, payload);
  if (!creds) return null;
  return { id: parts.id, secret: parts.secret, creds };
}

export async function storeLink(link: { id: string; secret: string }, creds: Creds) {
  const payload = seal(link.secret, creds);
  if (desktop()) {
    const map = memory();
    const row = map.get(link.id);
    if (!row || row.secretHash !== hashSecret(link.secret)) return;
    map.set(link.id, { secretHash: row.secretHash, payload });
    rememberFile();
    return;
  }
  const sql = await getSql();
  await sql`update mcp_link set payload = ${payload}, updated_at = now() where id = ${link.id} and secret_hash = ${hashSecret(link.secret)}`;
}

export async function revokeLink(token: string) {
  const parts = splitToken(token.trim());
  if (!parts) return false;
  if (desktop()) {
    const map = memory();
    const row = map.get(parts.id);
    if (!row || row.secretHash !== hashSecret(parts.secret)) return false;
    map.delete(parts.id);
    rememberFile();
    return true;
  }
  const sql = await getSql();
  const rows = await sql<{ id: string }>`delete from mcp_link where id = ${parts.id} and secret_hash = ${hashSecret(parts.secret)} returning id`;
  return rows.length > 0;
}
