import { createFileRoute } from "@tanstack/react-router";
import { localMediaAllowed, readLocalImage } from "@/lib/media.server";

export const Route = createFileRoute("/api/local-image")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!localMediaAllowed(request)) return new Response("local only", { status: 403 });
        const raw = new URL(request.url).searchParams.get("p") ?? "";
        try {
          return await readLocalImage(raw);
        } catch {
          return new Response("image failed", { status: 502 });
        }
      },
    },
  },
});
