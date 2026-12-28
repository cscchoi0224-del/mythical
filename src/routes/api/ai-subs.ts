import { createFileRoute } from "@tanstack/react-router";
import { canonicalGcid, type AiLanguage } from "@/lib/pikpak/ai-subtitle";
import {
  hasAiSession,
  listenAiSession,
  openAiSession,
  pushAiAudio,
  pushAiClock,
  pushAiControl,
} from "@/lib/pikpak/ai-session.server";

const CONTROLS = new Set(["seek", "pause", "resume", "finalize", "stop", "clock"]);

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
          if (type === "clock") {
            const position = Number(body.position || 0);
            const paused = body.paused === true;
            return Response.json({ ok: Number.isFinite(position) ? pushAiClock(id, position, paused) : false });
          }
          return Response.json({ ok: pushAiControl(id, type as "seek" | "pause" | "resume" | "finalize" | "stop") });
        }
        const gcid = canonicalGcid(String(body.gcid || ""));
        if (!gcid) return Response.json({ ok: false, message: "這部影片沒有 GCID。" }, { status: 400 });
        const supportedLanguages = Array.isArray(body.supportedLanguages)
          ? (body.supportedLanguages as AiLanguage[]).slice(0, 80)
          : undefined;
        const opened = await openAiSession({
          nodeUrl: String(body.nodeUrl || ""),
          accessToken: String(body.accessToken || ""),
          gcid,
          fileId: String(body.fileId || "").slice(0, 128),
          mediaId: String(body.mediaId || body.fileId || "").slice(0, 128),
          mediaUrl: body.mediaUrl ? String(body.mediaUrl) : undefined,
          targetLanguage: String(body.targetLanguage || "").slice(0, 32),
          supportedLanguages,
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
