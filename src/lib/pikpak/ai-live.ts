import { withAppPrefix } from "@/lib/prefix";
import { AUDIO_SAMPLE_RATE, readAiPref, type AiCue } from "@/lib/pikpak/ai-subtitle";
import { pikpakAiNode } from "@/lib/pikpak/fns";
import type { Creds } from "@/lib/pikpak/types";

type Handlers = {
  onCue: (cue: AiCue) => void;
  onDetected: (code: string) => void;
  onNote: (message: string) => void;
};

function downsample(input: Float32Array, fromRate: number) {
  const ratio = fromRate / AUDIO_SAMPLE_RATE;
  const length = Math.max(0, Math.floor(input.length / ratio));
  const out = new Int16Array(length);
  for (let i = 0; i < length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)] || 0));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

export function attachLiveAi(
  video: HTMLVideoElement,
  input: { creds?: Creds | null; gcid?: string; fileId?: string; mediaId?: string },
  handlers: Handlers,
) {
  const pref = readAiPref();
  const creds = input.creds;
  const gcid = input.gcid || "";
  const fileId = input.fileId || "";
  if (pref.mode === "off" || !creds || !gcid || !fileId) return () => {};
  let stopped = false;
  let session = "";
  let audio: AudioContext | null = null;
  let stream: EventSource | null = null;
  const cleanups: Array<() => void> = [];

  const control = (type: string) => {
    if (!session || stopped) return;
    void fetch(withAppPrefix("/api/ai-subs?op=control"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ session, type }),
    }).catch(() => {});
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    control("stop");
    stream?.close();
    for (const fn of cleanups) fn();
    try {
      void audio?.close();
    } catch {
      /* already closed */
    }
  };

  const onPause = () => control("pause");
  const onPlay = () => control("resume");
  const onSeek = () => control("seek");
  video.addEventListener("pause", onPause);
  video.addEventListener("play", onPlay);
  video.addEventListener("seeked", onSeek);
  cleanups.push(() => {
    video.removeEventListener("pause", onPause);
    video.removeEventListener("play", onPlay);
    video.removeEventListener("seeked", onSeek);
  });

  void (async () => {
    const node = await pikpakAiNode({ data: { creds, gcid } });
    if (stopped) return;
    if (!node?.ok || !node.url) {
      handlers.onNote(node?.message || "沒有打開 AI 字幕。");
      return;
    }
    if (node.sourceLanguage) handlers.onDetected(String(node.sourceLanguage));
    const opened = await fetch(withAppPrefix("/api/ai-subs?op=open"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nodeUrl: node.url,
        accessToken: node.creds?.accessToken || creds.accessToken,
        gcid,
        fileId,
        mediaId: input.mediaId || fileId,
        targetLanguage: pref.mode === "translate" ? pref.target : "",
      }),
    })
      .then((response) => response.json())
      .catch(() => null);
    if (stopped) return;
    if (!opened?.ok || !opened.id) {
      handlers.onNote(opened?.message || "AI 字幕連線沒有建立。");
      return;
    }
    session = String(opened.id);
    stream = new EventSource(withAppPrefix(`/api/ai-subs?session=${encodeURIComponent(session)}`));
    stream.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload?.type === "cue" && payload.cue?.text) {
          handlers.onCue(payload.cue as AiCue);
          if (payload.cue.language) handlers.onDetected(String(payload.cue.language));
        } else if (payload?.type === "stop" && payload.quotaExceeded) handlers.onNote("AI 字幕額度已用完。");
        else if (payload?.type === "error" && payload.recoverable === false) handlers.onNote(payload.description || "AI 字幕中斷。");
      } catch {
        /* ignore a bad event */
      }
    };
    const capture = (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream }).captureStream
      || (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
    const captured = capture?.call(video);
    if (!captured || !captured.getAudioTracks().length) {
      handlers.onNote("這個瀏覽器抓不到音軌。Windows 版會改用 ffmpeg 送音訊。");
      return;
    }
    audio = new AudioContext();
    const source = audio.createMediaStreamSource(captured);
    const processor = audio.createScriptProcessor(4096, 2, 1);
    const mute = audio.createGain();
    mute.gain.value = 0;
    source.connect(processor);
    processor.connect(mute);
    mute.connect(audio.destination);
    cleanups.push(() => {
      processor.disconnect();
      source.disconnect();
    });
    processor.onaudioprocess = (event) => {
      if (stopped || !session || video.paused) return;
      const left = event.inputBuffer.getChannelData(0);
      const right = event.inputBuffer.numberOfChannels > 1 ? event.inputBuffer.getChannelData(1) : left;
      const mixed = new Float32Array(left.length);
      for (let i = 0; i < left.length; i += 1) mixed[i] = ((left[i] || 0) + (right[i] || 0)) / 2;
      const pcm = downsample(mixed, event.inputBuffer.sampleRate);
      if (!pcm.length) return;
      const bufferMs = (event.inputBuffer.length / event.inputBuffer.sampleRate) * 1000;
      const position = Math.max(0, Math.round(video.currentTime * 1000 - bufferMs));
      const bytes = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength);
      void fetch(withAppPrefix(`/api/ai-subs?op=audio&session=${encodeURIComponent(session)}&position=${position}`), {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: bytes,
      }).catch(() => {});
    };
  })().catch(() => {
    if (!stopped) handlers.onNote("AI 字幕沒有連上。");
  });

  return stop;
}
