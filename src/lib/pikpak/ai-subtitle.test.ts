import assert from "node:assert/strict";
import test from "node:test";
import { buildStartMessage, cuesToSrt, encodeAudioFrame, languageLabel, mergeCue, normalizeNodeUrl, parseServerMessage } from "./ai-subtitle.ts";

test("node url is rewritten onto mypikpak and must be subsrelay", () => {
  assert.equal(
    normalizeNodeUrl("wss://a1.subsrelay.pikpakdrive.com/v1"),
    "wss://a1.subsrelay.mypikpak.com/v1",
  );
  assert.equal(normalizeNodeUrl("https://evil.example/v1"), "");
  assert.equal(normalizeNodeUrl("ws://a1.subsrelay.mypikpak.com/v1"), "wss://a1.subsrelay.mypikpak.com/v1");
});

test("start message asks for original speech or a target language", () => {
  const raw = JSON.parse(buildStartMessage({ gcid: "ab".repeat(20), mediaId: "m", fileId: "f", targetLanguage: "zh-TW" }));
  assert.equal(raw.type, "start");
  assert.equal(raw.target_language, "zh-TW");
  assert.equal(raw.audio_format, "pcm_s16le");
  assert.equal(raw.sample_rate, 16000);
  assert.equal(raw.num_channels, 1);
  assert.equal(raw.gcid, "AB".repeat(20));
});

test("audio frame is a big-endian header plus pcm", () => {
  const frame = encodeAudioFrame(1500, Uint8Array.from([1, 2, 3, 4]));
  const headerLen = (frame[0] << 8) | frame[1];
  const header = new TextDecoder().decode(frame.slice(2, 2 + headerLen));
  assert.equal(header, '{"position_ms":1500}');
  assert.deepEqual([...frame.slice(2 + headerLen)], [1, 2, 3, 4]);
});

test("server tokens become one cue and quota stop is recognized", () => {
  const cue = parseServerMessage(
    JSON.stringify({
      type: "tokens",
      tokens: [
        { text: "Hello ", start_ms: 1000, end_ms: 1400, language: "en-US" },
        { text: "there", start_ms: 1400, end_ms: 1800 },
      ],
    }),
  );
  assert.equal(cue?.type, "cue");
  if (cue?.type === "cue") {
    assert.equal(cue.cue.text, "Hello there");
    assert.equal(cue.cue.startMs, 1000);
    assert.equal(cue.cue.endMs, 1800);
    assert.equal(cue.cue.language, "en-US");
  }
  const stop = parseServerMessage(JSON.stringify({ type: "stop", reason: "quota_exceeded" }));
  assert.equal(stop?.type, "stop");
  if (stop?.type === "stop") assert.equal(stop.quotaExceeded, true);
});

test("language labels match the PikPak sheet", () => {
  assert.equal(languageLabel("en-US"), "English (United States)");
  assert.equal(languageLabel("zh-TW"), "繁體中文");
  const cues = [] as { startMs: number; endMs: number; text: string; language: string }[];
  mergeCue(cues, { startMs: 0, endMs: 400, text: "你", language: "zh-TW" });
  mergeCue(cues, { startMs: 0, endMs: 800, text: "你好", language: "zh-TW" });
  assert.equal(cues.length, 1);
  assert.equal(cues[0]?.text, "你好");
  assert.match(cuesToSrt(cues), /你好/);
});
