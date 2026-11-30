import { createFileRoute } from "@tanstack/react-router";
import { localMediaAllowed, proxyThumb } from "@/lib/media.server";

export const Route = createFileRoute("/api/thumb")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const raw = new URL(request.url).searchParams.get("u") ?? "";
        if (!raw || raw.length > 8000) return new Response("bad url", { status: 400 });
        if (!localMediaAllowed(request)) return new Response("local only", { status: 403 });
        try {
          return await proxyThumb(raw);
        } catch {
          return new Response("thumb failed", { status: 502 });
        }
      },
    },
  },
});
