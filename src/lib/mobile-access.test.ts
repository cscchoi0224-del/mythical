import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const mobileCrypto = require("../../desktop/windows/mobile-crypto.cjs");
const mobileGateway = require("../../desktop/windows/mobile-gateway.cjs");

test("AES-256-GCM sealJson/unsealJson rejects tampering and wrong AAD", () => {
  const key = Buffer.alloc(32, 0x42);
  const sealed = mobileCrypto.sealJson(key, { sid: "abc", secret: 123 }, "mobile-session");
  assert.deepEqual(mobileCrypto.unsealJson(key, sealed, "mobile-session"), { sid: "abc", secret: 123 });
  assert.equal(mobileCrypto.unsealJson(key, sealed, "mobile-vault"), null);
  const flipped = sealed.slice(0, -2) + (sealed.endsWith("AA") ? "BB" : "AA");
  assert.equal(mobileCrypto.unsealJson(key, flipped, "mobile-session"), null);
});

test("inline pure-JS PBKDF2-SHA256 + HMAC-SHA256 in mobile-gateway matches Node crypto byte-for-byte", () => {
  const src = fs.readFileSync(path.resolve("desktop/windows/mobile-gateway.cjs"), "utf8");
  const match = /const PURE_JS_CRYPTO = `([\s\S]*?)`;/.exec(src);
  assert.ok(match, "PURE_JS_CRYPTO block should exist");
  const sandbox: Record<string, unknown> = { Uint8Array, Uint32Array, DataView, TextEncoder };
  vm.runInNewContext(match[1], sandbox);
  const { pbkdf2Sha256, hmacSha256, hexToBytes, bytesToHex, utf8Bytes } = sandbox as {
    pbkdf2Sha256: (pass: string, salt: Uint8Array, iter: number) => Uint8Array;
    hmacSha256: (key: Uint8Array, data: Uint8Array) => Uint8Array;
    hexToBytes: (hex: string) => Uint8Array;
    bytesToHex: (bytes: Uint8Array) => string;
    utf8Bytes: (s: string) => Uint8Array;
  };

  const pass = "Phoenix-測試-9876!";
  const saltHex = "0123456789abcdef0011223344556677";
  const challengeId = "ch-test-01";
  const nonce = "deadbeefcafe0123456789abcdef";

  const nodeKey = mobileCrypto.deriveClientKey(pass, saltHex, 1000).toString("hex");
  const jsKey = bytesToHex(pbkdf2Sha256(pass, hexToBytes(saltHex), 1000));
  assert.equal(jsKey, nodeKey);

  const nodeProof = mobileCrypto.computeAuthProof(nodeKey, challengeId, nonce);
  const jsProof = bytesToHex(hmacSha256(hexToBytes(jsKey), utf8Bytes(`phoenix-auth:v1:${challengeId}:${nonce}`)));
  assert.equal(jsProof, nodeProof);
});

test("mobile auth store enforces challenge-response, single-use QR tickets, rate limit, and instant revocation", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "phoenix-mobile-test-"));
  try {
    const store = mobileCrypto.createMobileAuthStore(dir);
    store.setConfig({ enabled: true, passcode: "MySecret123" });

    // Challenge-response login succeeds once and prevents replay
    const ch = store.issueChallenge("192.168.1.50");
    assert.equal(ch.ok, true);
    const keyHex = mobileCrypto.deriveClientKey("MySecret123", ch.salt, ch.iterations).toString("hex");
    const proof = mobileCrypto.computeAuthProof(keyHex, ch.challengeId, ch.nonce);
    const logged = store.verifyChallengeLogin("192.168.1.50", ch.challengeId, proof, {
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1",
      ip: "192.168.1.50",
      viaTunnel: false,
    });
    assert.equal(logged.ok, true);
    assert.ok(logged.cookieValue);

    // Replay same challenge fails
    const replay = store.verifyChallengeLogin("192.168.1.50", ch.challengeId, proof, {});
    assert.equal(replay.ok, false);

    // Encrypted cookie verifies and revokes immediately
    const cookieHeader = `${mobileCrypto.COOKIE_NAME}=${logged.cookieValue}`;
    const verified = store.verifyCookieHeader(cookieHeader);
    assert.equal(verified?.device, "iPhone Safari");
    assert.equal(store.revokeSession(verified.sid), true);
    assert.equal(store.verifyCookieHeader(cookieHeader), null);

    // Single-use QR ticket works once then fails
    const issued = store.issuePairingTicket();
    const paired1 = store.redeemPairingTicket("192.168.1.51", issued.ticket, { ua: "Android Chrome", ip: "192.168.1.51", viaTunnel: true });
    assert.equal(paired1.ok, true);
    const paired2 = store.redeemPairingTicket("192.168.1.51", issued.ticket, { ua: "Android Chrome", ip: "192.168.1.51", viaTunnel: true });
    assert.equal(paired2.ok, false);

    // Brute-force lockout after 5 wrong attempts
    for (let i = 0; i < 5; i += 1) {
      const badCh = store.issueChallenge("10.0.0.99");
      const bad = store.verifyChallengeLogin("10.0.0.99", badCh.challengeId, "00".repeat(32), {});
      assert.equal(bad.ok, false);
    }
    const locked = store.issueChallenge("10.0.0.99");
    assert.equal(locked.ok, false);
    assert.equal(locked.status, 429);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("resolveInsideRoot blocks traversal, null bytes, empty roots, and symlink escapes", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "phoenix-root-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "phoenix-outside-"));
  try {
    const insideDir = path.join(root, "movies");
    fs.mkdirSync(insideDir);
    const insideFile = path.join(insideDir, "clip.mp4");
    fs.writeFileSync(insideFile, "ok");
    const secretFile = path.join(outside, "secret.txt");
    fs.writeFileSync(secretFile, "top-secret");
    const escapeLink = path.join(root, "escape.mp4");
    fs.symlinkSync(secretFile, escapeLink);

    assert.equal(mobileGateway.resolveInsideRoot("", "clip.mp4"), null);
    assert.equal(mobileGateway.resolveInsideRoot(root, "../secret.txt"), null);
    assert.equal(mobileGateway.resolveInsideRoot(root, "movies/../../secret.txt"), null);
    assert.equal(mobileGateway.resolveInsideRoot(root, "movies/clip.mp4\0.jpg"), null);
    assert.equal(mobileGateway.resolveInsideRoot(root, "escape.mp4"), null);
    assert.equal(mobileGateway.resolveInsideRoot(root, "movies/clip.mp4"), fs.realpathSync(insideFile));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});

test("mpv-stream buildCaptureArgs selects NVENC/ddagrab HLS and falls back to libx264/gdigrab cleanly", () => {
  const mpvStream = require("../../desktop/windows/mpv-stream.cjs");
  const nvHlsArgs = mpvStream.buildCaptureArgs(
    "1080p60",
    { available: true, nvenc: true, ddagrab: true, audioDevice: "Stereo Mix" },
    { format: "hls", hlsDir: "/tmp/test-hls" },
  );
  assert.ok(nvHlsArgs.includes("-init_hw_device"));
  assert.ok(nvHlsArgs.includes("d3d11va"));
  assert.ok(nvHlsArgs.includes("h264_nvenc"));
  assert.ok(nvHlsArgs.some((a: string) => a.includes("ddagrab=framerate=60:draw_mouse=0:output_fmt=bgra")));
  assert.ok(nvHlsArgs.includes("audio=Stereo Mix"));
  assert.ok(nvHlsArgs.includes("aac"));
  assert.ok(nvHlsArgs.includes("hls"));
  assert.ok(nvHlsArgs.some((a: string) => a.includes("out_color_matrix=bt709")));
  assert.ok(nvHlsArgs.includes("-colorspace"));
  assert.ok(nvHlsArgs.some((a: string) => a.includes("temp_file")));
  assert.ok(nvHlsArgs.some((a: string) => a.endsWith("index.m3u8")));

  const fbArgs = mpvStream.buildCaptureArgs("720p30", { available: true, nvenc: false, ddagrab: false, audioDevice: "" });
  assert.ok(fbArgs.includes("libx264"));
  assert.ok(fbArgs.includes("gdigrab"));
  assert.ok(fbArgs.includes("-an"));
  assert.ok(fbArgs.includes("mp4"));

  const ladder = mpvStream.buildFallbackCandidates({ available: true, nvenc: true, ddagrab: true, audioDevice: "Stereo Mix" });
  assert.equal(ladder[0].label, "ddagrab+nvenc");
  assert.equal(ladder[0].audioDevice, "Stereo Mix");
  assert.equal(ladder[ladder.length - 1].label, "gdigrab+x264");
  assert.equal(ladder[ladder.length - 1].audioDevice, "");

  const gdiLadder = mpvStream.buildFallbackCandidates(
    { available: true, nvenc: true, ddagrab: true, audioDevice: "" },
    { captureMode: "gdi" },
  );
  assert.equal(gdiLadder[0].label, "gdigrab+nvenc");
  assert.equal(gdiLadder.some((c: { ddagrab: boolean }) => c.ddagrab), false);

  const mpvMod = require("../../desktop/windows/mpv.cjs");
  assert.ok(mpvMod.cmdPaths().state.endsWith("phoenix-mpv-state.json"));
  const luaSrc = fs.readFileSync(path.resolve("desktop/windows/phoenix-cmd.lua"), "utf8");
  assert.ok(luaSrc.includes("write_state"));
  assert.ok(luaSrc.includes("time-pos"));
});
