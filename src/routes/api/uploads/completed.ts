import { createFileRoute } from "@tanstack/react-router";
import { openLink, storeLink } from "@/lib/mcp/vault.server";
import { listCompleted } from "@/lib/pikpak/wire.server";
import type { Creds } from "@/lib/pikpak/types";

function tokenFrom(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(\S+)/i.exec(header);
  if (bearer) return bearer[1];
  const url = new URL(request.url);
  return url.searchParams.get("token") ?? "";
}

function credsFrom(request: Request): Creds | null {
  const raw = request.headers.get("x-creds");
  if (!raw || raw.length > 40000) return null;
  try {
    const row = JSON.parse(raw) as Creds;
    if (!row.accessToken || !row.refreshToken || !row.userId) return null;
    return row;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/uploads/completed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const limit = Number(url.searchParams.get("limit") ?? "50");
        const pageToken = url.searchParams.get("pageToken") ?? "";
        const token = tokenFrom(request);
        let creds = credsFrom(request);
        let link: { id: string; secret: string; creds: Creds } | null = null;
        if (!creds && token) {
          try {
            link = await openLink(token);
          } catch {
            link = null;
          }
          creds = link?.creds ?? null;
        }
        if (!creds) {
          return Response.json({ ok: false, message: "需要通行碼。請在 Phoenix 設定的「AI 助理」裡產生，再用 Authorization: Bearer 帶上。" }, { status: 401, headers: { "Cache-Control": "no-store" } });
        }
        const result = await listCompleted(creds, pageToken, limit);
        if (link && result.creds) {
          try {
            await storeLink(link, result.creds);
          } catch {
            /* the list is still usable */
          }
        }
        if (!result.ok) {
          return Response.json({ ok: false, message: result.message || "讀不到已完成的上傳。" }, { status: result.code === "auth" ? 401 : 502, headers: { "Cache-Control": "no-store" } });
        }
        return Response.json({
          ok: true,
          count: result.items.length,
          nextPageToken: result.nextPageToken || "",
          items: result.items,
        }, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
