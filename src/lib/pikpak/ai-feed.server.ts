import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { AI_LEAD_MS, AUDIO_FRAME_MS, AUDIO_SAMPLE_RATE, feedDecision } from "@/lib/pikpak/ai-subtitle";
import { pushAiAudio, pushAiControl, type AiSessionHandle } from "@/lib/pikpak/ai-session.server";

const FRAME_BYTES = Math.round(AUDIO_SAMPLE_RATE * 2 * (AUDIO_FRAME_MS / 1000));
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const IDLE_RESUME_MS = 25000;
const PAUSE_DROP_MS = 4000;

export function findServerFfmpeg() {
  const envBin = String(process.env.PIANXIA_FFMPEG || process.env.FFMPEG_PATH || "").trim();
  if (envBin && existsSync(envBin)) return envBin;
  const exe = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const cwd = process.cwd();
  const candidates =
    process.platform === "win32"
      ? [
          path.join(cwd, "ffmpeg", exe),
          path.join(cwd, "mpv", exe),
          path.join(cwd, "..", "ffmpeg", exe),
          path.join(cwd, "..", "mpv", exe),
          path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", exe),
          path.join(process.env.USERPROFILE || "", "scoop", "shims", exe),
          path.join(process.env.ProgramData || "C:\\ProgramData", "chocolatey", "bin", exe),
          path.join(process.env.ProgramFiles || "C:\\Program Files", "ffmpeg", "bin", exe),
          path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "ffmpeg", "bin", exe),
          path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "SVP 4", "mpv64", exe),
          path.join(process.env.ProgramFiles || "C:\\Program Files", "SVP 4", "mpv64", exe),
        ]
      : ["/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg"];
  const found = candidates.find((item) => item && existsSync(item));
  if (found) return found;
  const pathDirs = String(process.env.PATH || "").split(path.delimiter);
  for (const dir of pathDirs) {
    if (!dir) continue;
    const full = path.join(dir, exe);
    if (existsSync(full)) return full;
  }
  return "";
}

export function startAiFeed(session: AiSessionHandle, mediaUrl: string) {
  let child: ChildProcess | null = null;
  let gen = 0;
  let originMs = 0;
  let sentMs = 0;
  let playbackMs = 0;
  let budgetMs = 0;
  let paused = false;
  let pausedAt = 0;
  let lastTickAt = Date.now();
  let lastSentAt = 0;
  let stopped = false;
  let holding = false;
  let ended = false;
  let leftover = Buffer.alloc(0);

  const killChild = () => {
    const proc = child;
    child = null;
    if (!proc) return;
    try {
      proc.kill("SIGKILL");
    } catch {
      /* already exited */
    }
  };

  const fail = (message: string) => {
    if (stopped) return;
    session.emit({ type: "error", code: "feed", description: message, recoverable: false });
  };

  const drain = (activeGen: number) => {
    if (stopped || activeGen !== gen || paused) return;
    while (leftover.length >= FRAME_BYTES) {
      const nextPos = originMs + sentMs;
      if (nextPos >= budgetMs) {
        if (leftover.length >= FRAME_BYTES * 20 && !holding) {
          holding = true;
          child?.stdout?.pause();
        }
        return;
      }
      const decision = feedDecision({ playbackMs, originMs, sentMs });
      if (decision === "seek") {
        pushAiControl(session.id, "seek");
        startAt(playbackMs);
        return;
      }
      if (decision === "hold") {
        if (!holding) {
          holding = true;
          child?.stdout?.pause();
        }
        return;
      }
      if (lastSentAt > 0 && Date.now() - lastSentAt > IDLE_RESUME_MS) {
        pushAiControl(session.id, "resume");
      }
      const piece = leftover.subarray(0, FRAME_BYTES);
      leftover = leftover.subarray(FRAME_BYTES);
      if (!pushAiAudio(session.id, nextPos, new Uint8Array(piece))) return;
      sentMs += AUDIO_FRAME_MS;
      lastSentAt = Date.now();
    }
    if (holding && leftover.length < FRAME_BYTES * 10 && child?.stdout) {
      holding = false;
      child.stdout.resume();
    }
  };

  const startAt = (startMs: number) => {
    const mine = ++gen;
    killChild();
    originMs = Math.max(0, Math.round(startMs));
    sentMs = 0;
    budgetMs = originMs + AUDIO_FRAME_MS * 2;
    leftover = Buffer.alloc(0);
    holding = false;
    ended = false;
    const ffmpeg = findServerFfmpeg();
    if (!ffmpeg) {
      fail("找不到 ffmpeg，無法把影片聲音送給 PikPak（請安裝 ffmpeg 或使用已內建 ffmpeg 的環境）。");
      return;
    }
    const headers = `Referer: https://mypikpak.com/\r\nOrigin: https://mypikpak.com\r\n`;
    const args = ["-hide_banner", "-loglevel", "error", "-nostdin"];
    if (originMs > 500) args.push("-ss", (originMs / 1000).toFixed(3));
    args.push(
      "-user_agent",
      BROWSER_UA,
      "-headers",
      headers,
      "-i",
      mediaUrl,
      "-vn",
      "-ac",
      "1",
      "-ar",
      String(AUDIO_SAMPLE_RATE),
      "-f",
      "s16le",
      "-acodec",
      "pcm_s16le",
      "pipe:1",
    );
    const proc = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    child = proc;
    let errText = "";
    proc.stderr?.on("data", (chunk: Buffer) => {
      errText = `${errText}${chunk.toString("utf8")}`.slice(-400);
    });
    proc.stdout?.on("data", (chunk: Buffer) => {
      if (stopped || mine !== gen || child !== proc) return;
      leftover = leftover.length ? Buffer.concat([leftover, chunk]) : Buffer.from(chunk);
      drain(mine);
    });
    proc.once("error", () => {
      if (mine === gen && !stopped) fail("找不到 ffmpeg，無法把聲音送給 PikPak。");
    });
    proc.once("exit", (code) => {
      if (stopped || mine !== gen) return;
      if (code === 0) {
        ended = true;
        drain(mine);
        if (leftover.length < FRAME_BYTES) pushAiControl(session.id, "finalize");
        return;
      }
      if (sentMs < 1000) {
        const denied = /40[13]|Forbidden|Unauthorized/i.test(errText);
        fail(denied ? "PikPak 影片直鏈拒絕存取（401/403），請重新開啟影片。" : errText.trim() || "PikPak 影片沒有可聽寫的音軌。");
      }
    });
  };

  const ticker = setInterval(() => {
    if (stopped) return;
    const now = Date.now();
    const dt = Math.min(500, Math.max(0, now - lastTickAt));
    lastTickAt = now;
    if (paused) return;
    budgetMs = Math.min(Math.max(budgetMs + dt * 2, playbackMs), playbackMs + AI_LEAD_MS);
    drain(gen);
    if (ended && leftover.length < FRAME_BYTES) {
      ended = false;
      pushAiControl(session.id, "finalize");
    }
  }, 100);

  session.onClock = (positionMs: number, nextPaused: boolean) => {
    if (stopped) return;
    playbackMs = Math.max(0, Math.round(positionMs));
    if (nextPaused && !paused) {
      paused = true;
      pausedAt = Date.now();
      if (sentMs > 0) pushAiControl(session.id, "pause");
      return;
    }
    if (!nextPaused && paused) {
      paused = false;
      const pausedFor = pausedAt ? Date.now() - pausedAt : 0;
      pausedAt = 0;
      lastTickAt = Date.now();
      if (sentMs > 0 && pausedFor >= PAUSE_DROP_MS) {
        pushAiControl(session.id, "seek");
        startAt(playbackMs);
        return;
      }
      if (sentMs > 0) pushAiControl(session.id, "resume");
    }
    const decision = feedDecision({ playbackMs, originMs, sentMs });
    if (decision === "seek") {
      pushAiControl(session.id, "seek");
      startAt(playbackMs);
      return;
    }
    drain(gen);
  };

  startAt(0);

  return () => {
    stopped = true;
    gen += 1;
    clearInterval(ticker);
    session.onClock = undefined;
    killChild();
  };
}
