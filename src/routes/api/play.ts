import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/play")({
  server: {
    handlers: {
      POST: async () => {
        return Response.json(
          {
            ok: false,
            message: "MPV 和 SVP 4 只在 Windows 版 Mythical 裡。這個預覽可以用瀏覽器播放，或下載 Windows 版再用內建 MPV。",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
