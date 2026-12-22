import { buildStartMessage, encodeAudioFrame, normalizeNodeUrl, parseServerMessage, type AiServerEvent } from "@/lib/pikpak/ai-subtitle";
import { openRelaySocket, type RelaySocket } from "@/lib/pikpak/subsrelay-socket.server";

type Listener = (event: AiServerEvent | { type: "ping" }) => void;

type Session = {
  id: string;
  socket: RelaySocket;
  listeners: Set<Listener>;
  closed: boolean;
  openedAt: number;
};

const jar: Map<string, Session> = ((globalThis as { __mythicalAiSubs?: Map<string, Session> }).__mythicalAiSubs ??= new Map());

function tell(session: Session, event: AiServerEvent) {
  for (const listener of session.listeners) listener(event);
}

function drop(id: string) {
  const session = jar.get(id);
  if (!session || session.closed) return;
  session.closed = true;
  jar.delete(id);
  try {
    session.socket.sendText(JSON.stringify({ type: "stop" }));
    session.socket.close();
  } catch {
    /* already gone */
  }
}

export function openAiSession(input: { nodeUrl: string; accessToken: string; gcid: string; fileId: string; mediaId: string; targetLanguage: string }) {
  const nodeUrl = normalizeNodeUrl(input.nodeUrl);
  if (!nodeUrl) return { ok: false as const, message: "AI 字幕節點不正確。" };
  if (!input.accessToken || input.accessToken.length < 10) return { ok: false as const, message: "登入已過期，請重新登入。" };
  if (jar.size > 4) {
    const oldest = [...jar.values()].sort((a, b) => a.openedAt - b.openedAt)[0];
    if (oldest) drop(oldest.id);
  }
  const id = crypto.randomUUID();
  const session: Session = {
    id,
    listeners: new Set(),
    closed: false,
    openedAt: Date.now(),
    socket: openRelaySocket(nodeUrl, input.accessToken, {
      onText(text) {
        const parsed = parseServerMessage(text);
        if (!parsed) return;
        tell(session, parsed);
        if (parsed.type === "stop") drop(id);
      },
      onClose() {
        if (!session.closed) {
          session.closed = true;
          jar.delete(id);
        }
      },
      onError(error) {
        tell(session, { type: "error", code: "socket", description: error.message, recoverable: false });
      },
    }),
  };
  jar.set(id, session);
  void session.socket.ready
    .then(() => {
      if (!session.closed) session.socket.sendText(buildStartMessage(input));
    })
    .catch(() => {
      session.closed = true;
      jar.delete(id);
    });
  return { ok: true as const, id };
}

export function pushAiAudio(id: string, positionMs: number, pcm: Uint8Array) {
  const session = jar.get(id);
  if (!session || session.closed) return false;
  if (pcm.byteLength < 2 || pcm.byteLength > 64000) return false;
  session.socket.sendBinary(encodeAudioFrame(positionMs, pcm));
  return true;
}

export function pushAiControl(id: string, type: "seek" | "pause" | "resume" | "finalize" | "stop") {
  const session = jar.get(id);
  if (!session || session.closed) return false;
  session.socket.sendText(JSON.stringify({ type }));
  if (type === "stop") drop(id);
  return true;
}

export function listenAiSession(id: string, listener: Listener) {
  const session = jar.get(id);
  if (!session) return null;
  session.listeners.add(listener);
  return () => session.listeners.delete(listener);
}

export function hasAiSession(id: string) {
  return jar.has(id);
}
