import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import {
  clearPlayProgress,
  clearWatchHistory,
  countPlayProgress,
  countWatchHistory,
  formatResumeTime,
  readPlayProgress,
  readWatchHistory,
  recordWatch,
  writePlayProgress,
} from "./library/prefs.ts";
import { recommendLibrary } from "./recommend.ts";
import { sanitizePhoenixPatch } from "./settings-io.ts";

const require = createRequire(import.meta.url);

function installMockStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

test("sanitizePhoenixPatch whitelists valid preferences and strips unknown/secret fields", () => {
  const patch = sanitizePhoenixPatch({
    theme: "light",
    accent: "glacier",
    tyndallMode: "static",
    cardGlow: false,
    cardHover: false,
    smoothScroll: false,
    reduceMotion: true,
    startView: "tags",
    startHomeLane: "discover",
    railMode: "collapsed",
    clickMode: "select",
    hoverPrefetch: false,
    privacyBlurOnBlur: true,
    privacyBossKey: false,
    learnRecommend: false,
    rememberProgress: false,
    showCardDuration: false,
    showCardSize: false,
    showCardTag: false,
    showCardStar: false,
    // Invalid enum values must be ignored
    defaultSort: "invalid-sort",
    // Sensitive fields must NEVER pass through
    creds: { accessToken: "secret" },
    username: "hacker",
    deviceId: "abc",
  });

  assert.equal(patch.theme, "light");
  assert.equal(patch.accent, "glacier");
  assert.equal(patch.tyndallMode, "static");
  assert.equal(patch.cardGlow, false);
  assert.equal(patch.cardHover, false);
  assert.equal(patch.smoothScroll, false);
  assert.equal(patch.reduceMotion, true);
  assert.equal(patch.startView, "tags");
  assert.equal(patch.startHomeLane, "discover");
  assert.equal(patch.railMode, "collapsed");
  assert.equal(patch.clickMode, "select");
  assert.equal(patch.hoverPrefetch, false);
  assert.equal(patch.privacyBlurOnBlur, true);
  assert.equal(patch.privacyBossKey, false);
  assert.equal(patch.learnRecommend, false);
  assert.equal(patch.rememberProgress, false);
  assert.equal(patch.showCardDuration, false);
  assert.equal(patch.showCardSize, false);
  assert.equal(patch.showCardTag, false);
  assert.equal(patch.showCardStar, false);
  assert.equal(patch.defaultSort, undefined);
  assert.equal("creds" in patch, false);
  assert.equal("username" in patch, false);
  assert.equal("deviceId" in patch, false);
});

test("playback progress memory stores mid-video timestamp and clears near start/end", () => {
  installMockStorage();
  clearPlayProgress();
  assert.equal(countPlayProgress(), 0);

  writePlayProgress("vid-1", 3, 600);
  assert.equal(readPlayProgress("vid-1"), 0);

  writePlayProgress("vid-1", 125.4, 600);
  assert.equal(readPlayProgress("vid-1"), 125.4);
  assert.equal(countPlayProgress(), 1);
  assert.equal(formatResumeTime(125.4), "02:05");
  assert.equal(formatResumeTime(3665), "1:01:05");

  // Near end clears saved progress
  writePlayProgress("vid-1", 595, 600);
  assert.equal(readPlayProgress("vid-1"), 0);
  assert.equal(countPlayProgress(), 0);
});

test("watch history feeds recommendLibrary below starred items and clears cleanly", () => {
  installMockStorage();
  clearWatchHistory();
  recordWatch("cloud:b");
  recordWatch("cloud:b");
  assert.equal(countWatchHistory(), 1);

  const files = [
    { id: "a", key: "cloud:a" },
    { id: "b", key: "cloud:b" },
    { id: "c", key: "cloud:c", starred: true },
  ];
  const emptyBook = { version: 2 as const, types: [], tags: [], films: [] };
  const ranked = recommendLibrary(files, emptyBook, {}, {}, readWatchHistory());
  assert.equal(ranked.mode, "taste");
  assert.deepEqual(
    ranked.files.map((f) => f.id),
    ["c", "b", "a"],
  );

  clearWatchHistory();
  assert.equal(countWatchHistory(), 0);
});

test("desktop mpv.cjs honors rememberProgress flag in args, runtimeList, and runtimeSignature", () => {
  const mpv = require("../../desktop/windows/mpv.cjs");
  const onArgs: string[] = mpv.svpPlayArgs({ rememberProgress: true }, "list.m3u");
  const offArgs: string[] = mpv.svpPlayArgs({ rememberProgress: false }, "list.m3u");
  assert.ok(onArgs.includes("--save-position-on-quit=yes"));
  assert.ok(onArgs.includes("--resume-playback=yes"));
  assert.ok(onArgs.includes("--watch-later-options=start"));
  assert.ok(offArgs.includes("--save-position-on-quit=no"));
  assert.ok(offArgs.includes("--no-resume-playback"));

  const sigOn = mpv.runtimeSignature({ rememberProgress: true });
  const sigOff = mpv.runtimeSignature({ rememberProgress: false });
  assert.notEqual(sigOn, sigOff);

  const rtOff: string[][] = mpv.runtimeList({ rememberProgress: false }, false);
  assert.ok(rtOff.some((c) => c[0] === "set" && c[1] === "resume-playback" && c[2] === "no"));
  assert.ok(rtOff.some((c) => c[0] === "set" && c[1] === "save-position-on-quit" && c[2] === "no"));
});
