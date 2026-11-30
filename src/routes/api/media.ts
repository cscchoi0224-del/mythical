import { createFileRoute } from "@tanstack/react-router";
import { localMediaAllowed, proxyMedia } from "@/lib/media.server";

export const Route = createFileRoute("/api/media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const raw = new URL(request.url).searchParams.get("u") ?? "";
        if (!raw || raw.length > 8000) return new Response("bad url", { status: 400 });
        if (!localMediaAllowed(request)) return new Response("local only", { status: 403 });
        try {
          return await proxyMedia(raw, request.headers.get("range") ?? "");
        } catch {
          return new Response("playback failed", { status: 502 });
        }
      },
    },
  },
});
