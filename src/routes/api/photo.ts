import { createFileRoute } from "@tanstack/react-router";
import { proxyPhoto } from "@/lib/media.server";

export const Route = createFileRoute("/api/photo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const raw = url.searchParams.get("u") ?? "";
        const ext = (url.searchParams.get("e") ?? "").toLowerCase().replace(/^\./, "");
        if (!raw || raw.length > 8000) return new Response("bad url", { status: 400 });
        try {
          return await proxyPhoto(raw, ext);
        } catch {
          return new Response("photo failed", { status: 502 });
        }
      },
    },
  },
});
