import {
  buildStartMessage,
  encodeAudioFrame,
  humanizeSubsrelayError,
  isPikpakMediaUrl,
  normalizeNodeUrl,
  parseServerMessage,
  resolveTargetLanguage,
  type AiLanguage,
  type AiServerEvent,
} from "@/lib/pikpak/ai-subtitle";
import { openRelaySocket, type RelaySocket, type RelaySocketError } from "@/lib/pikpak/subsrelay-socket.server";

type Listener = (event: AiServerEvent | { type: "ping" }) => void;

export type AiSessionHandle = {
  id: string;
  emit: (event: AiServerEvent) => void;
  onClock?: (positionMs: number, paused: boolean) => void;
};

type Session = AiSessionHandle & {
  socket: RelaySocket;
  listeners: Set<Listener>;
  backlog: AiServerEvent[];
  closed: boolean;
  openedAt: number;
  stopFeed?: () => void;
};

const jar: Map<string, Session> = ((globalThis as { __mythicalAiSubs?: Map<string, Session> }).__mythicalAiSubs ??= new Map());

function tell(session: Session, event: AiServerEvent) {
  if (!session.listeners.size) {
    session.backlog.push(event);
    if (session.backlog.length > 24) session.backlog.shift();
    return;
  }
  for (const listener of session.listeners) listener(event);
}

async function drop(id: string, waitCloseMs = 0) {
  const session = jar.get(id);
  if (!session) return;
  const alreadyClosed = session.closed;
  session.closed = true;
  jar.delete(id);
  try {
    session.stopFeed?.();
  } catch {
    /* ignore */
  }
  if (!alreadyClosed) {
    try {
      session.socket.sendText(JSON.stringify({ type: "stop" }));
      session.socket.close();
    } catch {
      /* already gone */
    }
    if (waitCloseMs > 0) {
      await Promise.race([
        session.socket.closed,
        new Promise<void>((resolve) => setTimeout(resolve, waitCloseMs)),
      ]);
    }
  }
}

export async function openAiSession(input: {
  nodeUrl: string;
  accessToken: string;
  gcid: string;
  fileId: string;
  mediaId: string;
  mediaUrl?: string;
  targetLanguage: string;
  supportedLanguages?: AiLanguage[];
}) {
  const nodeUrl = normalizeNodeUrl(input.nodeUrl);
  if (!nodeUrl) return { ok: false as const, message: "AI 字幕節點不正確。" };
  if (!input.accessToken || input.accessToken.length < 10) return { ok: false as const, message: "登入已過期，請重新登入。" };
  const mediaUrl = input.mediaUrl ? isPikpakMediaUrl(input.mediaUrl) : "";
  if (input.mediaUrl && !mediaUrl) return { ok: false as const, message: "這條直鏈不能送給 PikPak 的 AI 字幕。" };

  // PikPak allows one active subsrelay session per account. Wait briefly for prior session release.
  if (jar.size) {
    await Promise.all([...jar.keys()].map((oldId) => drop(oldId, 1200)));
  }

  const targetLanguage = resolveTargetLanguage(input.targetLanguage, input.supportedLanguages);
  let lastError: RelaySocketError | null = null;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const id = crypto.randomUUID();
    const session: Session = {
      id,
      listeners: new Set(),
      backlog: [],
      closed: false,
      openedAt: Date.now(),
      emit(event) {
        tell(session, event);
      },
      socket: null as unknown as RelaySocket,
    };

    let dialed = false;
    const socket = openRelaySocket(nodeUrl, input.accessToken, {
      onText(text) {
        const parsed = parseServerMessage(text);
        if (!parsed) return;
        if (parsed.type === "error") {
          tell(session, {
            ...parsed,
            description: humanizeSubsrelayError({
              code: parsed.code,
              description: parsed.description,
              inSession: true,
            }),
          });
          return;
        }
        tell(session, parsed);
        if (parsed.type === "stop") void drop(id);
      },
      onClose() {
        if (!session.closed) {
          session.closed = true;
          try {
            session.stopFeed?.();
          } catch {
            /* ignore */
          }
          jar.delete(id);
        }
      },
      onError(error) {
        if (!dialed) return;
        tell(session, {
          type: "error",
          code: error.code || "socket",
          description: humanizeSubsrelayError({
            code: error.code,
            description: error.description,
            status: error.status,
            message: error.message,
            inSession: true,
          }),
          recoverable: false,
        });
      },
    });
    session.socket = socket;

    try {
      await socket.ready;
      dialed = true;
    } catch (error) {
      session.closed = true;
      const relayErr = (error instanceof Error ? error : new Error("連線失敗")) as RelaySocketError;
      lastError = relayErr;
      if (relayErr.code === "quota_exceeded" && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }
      return {
        ok: false as const,
        message: humanizeSubsrelayError({
          code: relayErr.code,
          description: relayErr.description,
          status: relayErr.status,
          message: relayErr.message,
          inSession: false,
        }),
      };
    }

    jar.set(id, session);
    session.socket.sendText(
      buildStartMessage({
        gcid: input.gcid,
        fileId: input.fileId,
        mediaId: input.mediaId || input.fileId,
        targetLanguage,
      }),
    );

    if (mediaUrl) {
      const { startAiFeed } = await import("@/lib/pikpak/ai-feed.server");
      if (!session.closed) session.stopFeed = startAiFeed(session, mediaUrl);
    }

    return { ok: true as const, id, targetLanguage };
  }

  return {
    ok: false as const,
    message: humanizeSubsrelayError({
      code: lastError?.code,
      description: lastError?.description,
      status: lastError?.status,
      message: lastError?.message,
      inSession: false,
    }),
  };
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
  if (type === "stop") {
    void drop(id);
    return true;
  }
  session.socket.sendText(JSON.stringify({ type }));
  return true;
}

export function pushAiClock(id: string, positionMs: number, paused: boolean) {
  const session = jar.get(id);
  if (!session || session.closed) return false;
  session.onClock?.(positionMs, paused);
  return true;
}

export function listenAiSession(id: string, listener: Listener) {
  const session = jar.get(id);
  if (!session) return null;
  session.listeners.add(listener);
  for (const item of session.backlog.splice(0)) listener(item);
  return () => session.listeners.delete(listener);
}

export function hasAiSession(id: string) {
  return jar.has(id);
}
