import { createFileRoute } from "@tanstack/react-router";
import { canonicalGcid } from "@/lib/pikpak/ai-subtitle";
import { hasAiSession, listenAiSession, openAiSession, pushAiAudio, pushAiControl } from "@/lib/pikpak/ai-session.server";

const CONTROLS = new Set(["seek", "pause", "resume", "finalize", "stop"]);

export const Route = createFileRoute("/api/ai-subs")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const kind = url.searchParams.get("op") || "open";
        if (kind === "audio") {
          const id = url.searchParams.get("session") || "";
          const position = Number(url.searchParams.get("position") || "0");
          if (!hasAiSession(id) || !Number.isFinite(position)) return Response.json({ ok: false }, { status: 404 });
          const pcm = new Uint8Array(await request.arrayBuffer());
          return Response.json({ ok: pushAiAudio(id, position, pcm) });
        }
        let body: Record<string, unknown> = {};
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          body = {};
        }
        if (kind === "control") {
          const id = String(body.session || "");
          const type = String(body.type || "");
          if (!CONTROLS.has(type)) return Response.json({ ok: false, message: "不認識的指令。" }, { status: 400 });
          return Response.json({ ok: pushAiControl(id, type as "seek" | "pause" | "resume" | "finalize" | "stop") });
        }
        const gcid = canonicalGcid(String(body.gcid || ""));
        if (!gcid) return Response.json({ ok: false, message: "這部影片沒有 GCID。" }, { status: 400 });
        const opened = openAiSession({
          nodeUrl: String(body.nodeUrl || ""),
          accessToken: String(body.accessToken || ""),
          gcid,
          fileId: String(body.fileId || "").slice(0, 128),
          mediaId: String(body.mediaId || body.fileId || "").slice(0, 128),
          targetLanguage: String(body.targetLanguage || "").slice(0, 32),
        });
        return Response.json(opened, { status: opened.ok ? 200 : 400 });
      },
      GET: async ({ request }) => {
        const id = new URL(request.url).searchParams.get("session") || "";
        if (!hasAiSession(id)) return Response.json({ ok: false, message: "AI 字幕已經結束。" }, { status: 404 });
        const encoder = new TextEncoder();
        let stop = () => {};
        const stream = new ReadableStream({
          start(controller) {
            const send = (event: unknown) => {
              try {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
              } catch {
                /* client left */
              }
            };
            const unlisten = listenAiSession(id, send);
            if (!unlisten) {
              controller.close();
              return;
            }
            const ping = setInterval(() => send({ type: "ping" }), 15000);
            stop = () => {
              clearInterval(ping);
              unlisten();
              try {
                controller.close();
              } catch {
                /* already closed */
              }
            };
          },
          cancel() {
            stop();
          },
        });
        return new Response(stream, {
          headers: {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-store",
            connection: "keep-alive",
          },
        });
      },
    },
  },
});
