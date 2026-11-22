import { createFileRoute } from "@tanstack/react-router";
import { signOss, type OssTicket } from "@/lib/oss-upload";

const MAX = 5 * 1024 * 1024;

function ticketFrom(raw: string): OssTicket | null {
  if (!raw || raw.length > 12000) return null;
  try {
    const row = JSON.parse(raw) as OssTicket;
    const endpoint = String(row.endpoint || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
    const host = endpoint.startsWith(`${row.bucket}.`) ? endpoint.slice(row.bucket.length + 1) : endpoint;
    if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/i.test(row.bucket || "")) return null;
    if (!/(\.aliyuncs\.com|\.mypikpak\.net)$/i.test(host)) return null;
    if (!row.key || row.key.length > 1024 || row.key.includes("..")) return null;
    if (!row.accessKeyId || !row.accessKeySecret || !row.securityToken) return null;
    return { ...row, endpoint: host };
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/upload/oss")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ticket = ticketFrom(request.headers.get("x-oss-ticket") ?? "");
        const method = (request.headers.get("x-oss-method") ?? "").toUpperCase();
        const query = request.headers.get("x-oss-query") ?? "";
        const contentType = request.headers.get("x-oss-type") ?? "";
        if (!ticket || !["PUT", "POST", "DELETE"].includes(method)) {
          return Response.json({ ok: false, message: "上傳參數不正確。" }, { status: 400 });
        }
        if (query && !/^[A-Za-z0-9=&%._~-]*$/.test(query)) {
          return Response.json({ ok: false, message: "分片參數不正確。" }, { status: 400 });
        }
        const body = await request.arrayBuffer();
        if (body.byteLength > MAX) {
          return Response.json({ ok: false, message: "這一片太大。" }, { status: 413 });
        }
        const date = new Date().toUTCString();
        const authorization = await signOss(ticket, method, contentType, date, query);
        const host = ticket.endpoint.startsWith(`${ticket.bucket}.`) ? ticket.endpoint : `${ticket.bucket}.${ticket.endpoint}`;
        const path = ticket.key.split("/").map(encodeURIComponent).join("/");
        const url = `https://${host}/${path}${query ? `?${query}` : ""}`;
        let upstream: Response;
        try {
          upstream = await fetch(url, {
            method,
            headers: {
              authorization,
              "x-oss-date": date,
              "x-oss-security-token": ticket.securityToken,
              ...(contentType ? { "content-type": contentType } : {}),
            },
            body: method === "DELETE" || body.byteLength === 0 ? undefined : body,
          });
        } catch {
          return Response.json({ ok: false, message: "連不到雲端儲存。" }, { status: 502 });
        }
        const payload = await upstream.arrayBuffer();
        if (!upstream.ok) {
          return Response.json({ ok: false, message: `雲端儲存拒絕了這一片（${upstream.status}）。` }, { status: 502 });
        }
        return new Response(payload, {
          status: 200,
          headers: {
            etag: upstream.headers.get("etag") ?? "",
            "cache-control": "no-store",
          },
        });
      },
    },
  },
});
