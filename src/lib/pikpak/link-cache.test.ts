import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import test from "node:test";
import {
  clearLinkCaches,
  getCachedCloudLinks,
  getCachedOnlineStream,
  invalidateCloudLinks,
  invalidateOnlineStream,
  prefetchCloudLink,
  prefetchOnlineLink,
  resolveCloudLink,
  resolveOnlineLink,
  setCachedCloudLinks,
} from "./link-cache.ts";

const require = createRequire(import.meta.url);
const mpv = require("../../../desktop/windows/mpv.cjs");

test("resolveCloudLink caches links per user and deduplicates concurrent in-flight requests", async () => {
  clearLinkCaches();
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const fetcher = async () => {
    calls += 1;
    await gate;
    return { ok: true, links: [{ id: "f1", url: "https://dl.mypikpak.com/download/f1", gcid: "abc" }] };
  };

  const p1 = resolveCloudLink("u1", "f1", fetcher);
  const p2 = resolveCloudLink("u1", "f1", fetcher);
  assert.equal(calls, 1);
  release();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.ok, true);
  assert.equal(r2.links?.[0]?.url, "https://dl.mypikpak.com/download/f1");

  // Subsequent hit uses cache without invoking fetcher
  const r3 = await resolveCloudLink("u1", "f1", fetcher);
  assert.equal(calls, 1);
  assert.equal(r3.links?.[0]?.url, "https://dl.mypikpak.com/download/f1");

  // Different user does not share cache
  assert.equal(getCachedCloudLinks("u2", "f1"), null);

  // Invalidation forces fresh fetch
  invalidateCloudLinks("u1", "f1");
  assert.equal(getCachedCloudLinks("u1", "f1"), null);
});

test("resolveCloudLink does not cache failed responses and expires entries after TTL", async () => {
  clearLinkCaches();
  let calls = 0;
  const fail = await resolveCloudLink("u1", "bad", async () => {
    calls += 1;
    return { ok: false, message: "err" };
  });
  assert.equal(fail.ok, false);
  assert.equal(getCachedCloudLinks("u1", "bad"), null);

  const t0 = 1_000_000;
  setCachedCloudLinks("u1", "f2", [{ id: "f2", url: "https://dl.mypikpak.com/f2" }], t0);
  assert.equal(getCachedCloudLinks("u1", "f2", t0 + 60_000)?.[0]?.url, "https://dl.mypikpak.com/f2");
  assert.equal(getCachedCloudLinks("u1", "f2", t0 + 5 * 60_000), null);
  assert.equal(calls, 1);
});

test("prefetchCloudLink respects concurrency limit and shares in-flight promise with resolveCloudLink", async () => {
  clearLinkCaches();
  const resolvers: Array<() => void> = [];
  const makeFetcher = (id: string) => () => new Promise<{ ok: boolean; links: { id: string; url: string }[] }>((resolve) => {
    resolvers.push(() => resolve({ ok: true, links: [{ id, url: `https://dl.mypikpak.com/${id}` }] }));
  });

  assert.equal(prefetchCloudLink("u1", "a", makeFetcher("a")), true);
  assert.equal(prefetchCloudLink("u1", "a", makeFetcher("a")), false); // already in-flight
  assert.equal(prefetchCloudLink("u1", "b", makeFetcher("b")), true);
  assert.equal(prefetchCloudLink("u1", "c", makeFetcher("c")), false); // capped at 2 concurrent

  const joined = resolveCloudLink("u1", "a", async () => {
    throw new Error("should reuse in-flight prefetch");
  });
  for (const fn of resolvers) fn();
  const res = await joined;
  assert.equal(res.ok, true);
  assert.equal(res.links?.[0]?.url, "https://dl.mypikpak.com/a");
});

test("resolveOnlineLink & prefetchOnlineLink cache, deduplicate, and invalidate cleanly", async () => {
  clearLinkCaches();
  let calls = 0;
  const url = "https://missav.ws/cn/abc-123";
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const started = prefetchOnlineLink(url, async () => {
    calls += 1;
    await gate;
    return { ok: true, stream: "https://surrit.com/uuid/playlist.m3u8", cover: "" };
  });
  assert.equal(started, true);

  const playPromise = resolveOnlineLink(url, async () => {
    calls += 1;
    return { ok: true, stream: "should-not-run" };
  });
  release();
  const res = await playPromise;
  assert.equal(calls, 1);
  assert.equal(res.stream, "https://surrit.com/uuid/playlist.m3u8");
  assert.equal(getCachedOnlineStream(url)?.stream, "https://surrit.com/uuid/playlist.m3u8");

  invalidateOnlineStream(url);
  assert.equal(getCachedOnlineStream(url), null);
});

test("mpv ipcBatch pipelines commands over a single socket, ignores optional errors, and rejects required errors", async () => {
  const sockPath = path.join(os.tmpdir(), `mythical-ipc-test-${process.pid}-${Date.now()}.sock`);
  try { fs.unlinkSync(sockPath); } catch { /* clean */ }
  let connections = 0;
  const received: Array<{ command: unknown[]; request_id: number }> = [];
  const server = net.createServer((socket) => {
    connections += 1;
    let buf = "";
    socket.on("data", (chunk) => {
      buf += chunk.toString();
      let idx = buf.indexOf("\n");
      while (idx >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        idx = buf.indexOf("\n");
        if (!line) continue;
        const msg = JSON.parse(line) as { command: unknown[]; request_id: number };
        received.push(msg);
        if (msg.command[0] === "bad_opt") {
          socket.write(`${JSON.stringify({ request_id: msg.request_id, error: "property unavailable" })}\n`);
        } else if (msg.command[0] === "bad_req") {
          socket.write(`${JSON.stringify({ request_id: msg.request_id, error: "fatal error" })}\n`);
        } else {
          socket.write(`${JSON.stringify({ request_id: msg.request_id, error: "success", data: `ok:${msg.command[0]}` })}\n`);
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(sockPath, resolve));
  try {
    const out = await mpv.ipcBatch([
      { command: ["set_property", "scale", "lanczos"], optional: true },
      { command: ["bad_opt", "ignored"], optional: true },
      ["loadlist", "/tmp/a.m3u", "replace"],
      { command: ["set_property", "volume", 85], optional: true },
    ], 1500, sockPath);
    assert.equal(connections, 1, "all commands should pipeline over a single socket");
    assert.equal(received.length, 4);
    assert.equal(out[0], "ok:set_property");
    assert.equal(out[1], undefined);
    assert.equal(out[2], "ok:loadlist");
    assert.equal(out[3], "ok:set_property");

    await assert.rejects(
      mpv.ipcBatch([["bad_req"]], 1500, sockPath),
      /fatal error/,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try { fs.unlinkSync(sockPath); } catch { /* clean */ }
  }
});

test("mpv processKey and runtimeSignature stay stable for identical settings and change when picture settings change", () => {
  const defaultBody = {
    pictureRev: 2,
    nvidiaSr: true,
    superResolution: true,
    hdr: false,
    openHdr: false,
    interpolate: true,
    renderer: "gpu-next",
    gpuApi: "d3d11",
    deband: "mid",
    scale: "sharp",
    shader: "off",
    fullscreen: true,
    autoplay: true,
    closeOnEnd: false,
    theme: "dark",
  };
  assert.equal(mpv.processKey(defaultBody), mpv.processKey({ ...defaultBody, urls: ["https://dl.mypikpak.com/a.mp4"] }));
  assert.notEqual(mpv.processKey(defaultBody), mpv.processKey({ ...defaultBody, hdr: true }));
  assert.equal(mpv.runtimeSignature(defaultBody), mpv.runtimeSignature({ ...defaultBody, urls: ["https://dl.mypikpak.com/b.mp4"] }));
  assert.notEqual(mpv.runtimeSignature(defaultBody), mpv.runtimeSignature({ ...defaultBody, scale: "bilinear" }));
  assert.notEqual(
    mpv.headerSignature({ urls: ["https://dl.mypikpak.com/a.mp4"], referrer: "https://mypikpak.com/" }),
    mpv.headerSignature({ urls: ["https://surrit.com/x/playlist.m3u8"], referrer: "https://missav.ws/cn/abc" }),
  );
});

test("mpv svpPlayArgs and svpIdleArgs emit low-latency SVP4-compatible hwdec, prefetch, backward cache, and seek flags", () => {
  const body = { pictureRev: 2, interpolate: true, superResolution: true, fullscreen: true, autoplay: true, theme: "dark" };
  const playArgs: string[] = mpv.svpPlayArgs(body, "/tmp/test.m3u");
  const idleArgs: string[] = mpv.svpIdleArgs(body);
  for (const args of [playArgs, idleArgs]) {
    assert.ok(args.includes("--hwdec=d3d11va-copy"), "SVP must use d3d11va-copy so VapourSynth doesn't stall or fall back to CPU decode");
    assert.ok(args.includes("--vd-lavc-dr=no"), "SVP must disable vd-lavc-dr for VapourSynth compatibility");
    assert.ok(args.includes("--framedrop=vo"), "SVP must allow VO framedrop so UI/controls never wedge on frame spikes");
    assert.ok(args.includes("--gpu-shader-cache=yes"));
    assert.ok(args.includes("--prefetch-playlist=yes"), "SVP should prefetch next playlist item to overlap network open with playback");
    assert.ok(args.includes("--demuxer-seekable-cache=yes"), "SVP should keep demuxer cache seekable for fast timeline jumps");
    assert.ok(args.includes("--demuxer-max-back-bytes=256MiB"), "SVP should keep backward cache to avoid network refetches on rewind");
    assert.ok(args.includes("--hr-seek=no"), "SVP should default to keyframe seeks instead of pushing whole GOPs through VapourSynth");
    assert.ok(args.some((arg) => arg.startsWith("--script-opts=") && arg.includes("phoenix-osc-svp=yes")), "OSC script should know SVP mode is active");
  }
  const svpRuntime: string[][] = mpv.runtimeList(body, true);
  assert.ok(!svpRuntime.some((cmd) => cmd[0] === "change-list" && cmd[1] === "glsl-shaders"), "SVP runtimeList should not flush/rebuild static GLSL shaders on every video switch");
  assert.ok(svpRuntime.some((cmd) => cmd[0] === "set" && cmd[1] === "prefetch-playlist" && cmd[2] === "yes"));
  assert.ok(svpRuntime.some((cmd) => cmd[0] === "set" && cmd[1] === "demuxer-seekable-cache" && cmd[2] === "yes"));
  assert.ok(svpRuntime.some((cmd) => cmd[0] === "set" && cmd[1] === "demuxer-max-back-bytes" && cmd[2] === "256MiB"));
  assert.ok(svpRuntime.some((cmd) => cmd[0] === "set" && cmd[1] === "hr-seek" && cmd[2] === "no"));
  const nonSvpArgs: string[] = mpv.buildArgs({ ...body, interpolate: false }, "/tmp/test.m3u", false);
  assert.ok(nonSvpArgs.includes("--hwdec=d3d11va"));
  assert.ok(nonSvpArgs.includes("--vd-lavc-dr=yes"));
  assert.ok(nonSvpArgs.includes("--prefetch-playlist=yes"));
  assert.ok(nonSvpArgs.includes("--demuxer-max-back-bytes=256MiB"));
});

test("mpv sendCmds serializes concurrent command batches without clobbering cmd/ack files", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mythical-cmd-test-"));
  const paths = {
    file: path.join(dir, "phoenix-cmd.json"),
    ack: path.join(dir, "phoenix-cmd-ack.txt"),
    ready: path.join(dir, "phoenix-mpv-ready.txt"),
  };
  const observed: { id: string; first: string }[] = [];
  let active = true;
  const poller = setInterval(() => {
    if (!active || !fs.existsSync(paths.file)) return;
    try {
      const raw = fs.readFileSync(paths.file, "utf8");
      fs.unlinkSync(paths.file);
      const parsed = JSON.parse(raw);
      observed.push({ id: String(parsed.id), first: String(parsed.list?.[0]?.[0] || "") });
      setTimeout(() => {
        if (active) fs.writeFileSync(paths.ack, String(parsed.id));
      }, 25);
    } catch { /* race with unlink */ }
  }, 10);

  try {
    const [id1, id2, id3] = await Promise.all([
      mpv.sendCmds([["loadlist", "/tmp/a.m3u", "replace"]], { paths, timeoutMs: 2000, proc: null }),
      mpv.sendCmds([["loadlist", "/tmp/b.m3u", "append"]], { paths, timeoutMs: 2000, proc: null }),
      mpv.sendCmds([["set", "volume", "85"]], { paths, timeoutMs: 2000, proc: null }),
    ]);
    assert.deepEqual(observed.map((entry) => entry.id), [id1, id2, id3]);
    assert.deepEqual(observed.map((entry) => entry.first), ["loadlist", "loadlist", "set"]);
  } finally {
    active = false;
    clearInterval(poller);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("mpv SVP + NVIDIA HDR emits target-colorspace-hint=auto, decouples SR from HDR, and respects pictureEnabled and shader controls", async () => {
  const { picturePayloadFrom } = await import("../shelf.ts");
  const baseState = {
    pictureEnabled: true,
    nvidiaSr: true,
    nvidiaHdr: true,
    openHdr: false,
    dlss5: false,
    dlaa: true,
    dlssNeural: true,
    dlssScale: "100" as const,
    dlssPasses: "1" as const,
    dlssStrength: "mid" as const,
    dlssNetwork: "a" as const,
    dlssMask: false,
    fullscreen: true,
    sharpen: "off" as const,
    sharpenLevel: "mid" as const,
    denoise: "off" as const,
    denoiseLevel: "mid" as const,
    deband: "mid" as const,
    closeOnEnd: false,
    autoplay: true,
    interpolate: true,
    renderer: "gpu-next" as const,
    gpuApi: "d3d11" as const,
    scale: "sharp" as const,
    shader: "off" as const,
  };

  // Both NVIDIA SR + NVIDIA HDR enabled with SVP
  const hdrPayload = picturePayloadFrom(baseState);
  assert.equal(hdrPayload.superResolution, true);
  assert.equal(hdrPayload.hdr, true);
  assert.equal(mpv.nvidiaChain(hdrPayload), "d3d11vpp=scaling-mode=nvidia:nvidia-true-hdr=yes");
  const svpHdrArgs: string[] = mpv.svpPlayArgs(hdrPayload, "/tmp/test.m3u");
  const svpHdrIdleArgs: string[] = mpv.svpIdleArgs(hdrPayload);
  for (const args of [svpHdrArgs, svpHdrIdleArgs]) {
    assert.ok(args.includes("--target-colorspace-hint=auto"), "SVP + NVIDIA HDR must enable target-colorspace-hint=auto");
    assert.ok(args.includes("--inverse-tone-mapping=no"), "SVP + NVIDIA HDR must disable libplacebo inverse-tone-mapping");
    assert.ok(args.some((arg) => arg.startsWith("--script-opts=") && arg.includes("phoenix-sr-on=yes") && arg.includes("phoenix-sr-hdr=yes") && arg.includes("phoenix-sr-hold=yes")));
    assert.ok(!args.some((arg) => arg.startsWith("--glsl-shader=")), "NVIDIA HDR should skip SDR-clamping GLSL shaders");
  }
  const svpHdrRuntime: string[][] = mpv.runtimeList(hdrPayload, true);
  assert.ok(svpHdrRuntime.some((cmd) => cmd[0] === "set" && cmd[1] === "target-colorspace-hint" && cmd[2] === "auto"));
  assert.ok(svpHdrRuntime.some((cmd) => cmd[0] === "set" && cmd[1] === "inverse-tone-mapping" && cmd[2] === "no"));
  assert.ok(svpHdrRuntime.some((cmd) => cmd[0] === "script-message" && cmd[1] === "phoenix-sr" && cmd[2] === "yes" && cmd[3] === "yes" && cmd[4] === "yes"));

  // HDR-only (NVIDIA SR disabled) must NOT force phoenix-sr-on=yes or scaling-mode=nvidia
  const hdrOnly = picturePayloadFrom({ ...baseState, nvidiaSr: false, nvidiaHdr: true });
  assert.equal(mpv.wantNvidiaSr(hdrOnly), false);
  assert.equal(mpv.wantNvidiaHdr(hdrOnly), true);
  assert.equal(mpv.nvidiaChain(hdrOnly), "d3d11vpp=nvidia-true-hdr=yes");
  const svpHdrOnlyArgs: string[] = mpv.svpPlayArgs(hdrOnly, "/tmp/test.m3u");
  assert.ok(svpHdrOnlyArgs.some((arg) => arg.startsWith("--script-opts=") && !arg.includes("phoenix-sr-on=yes") && arg.includes("phoenix-sr-hdr=yes")));
  const svpHdrOnlyRuntime: string[][] = mpv.runtimeList(hdrOnly, true);
  assert.ok(svpHdrOnlyRuntime.some((cmd) => cmd[0] === "script-message" && cmd[1] === "phoenix-sr" && cmd[2] === "no" && cmd[3] === "yes" && cmd[4] === "yes"));

  // Master switch OFF disables SR, HDR, deband, sharpen, denoise, and shaders while keeping SVP independent
  const rawPayload = picturePayloadFrom({ ...baseState, pictureEnabled: false, shader: "artcnn", sharpen: "adaptive-sharpen" });
  assert.equal(rawPayload.pictureEnabled, false);
  assert.equal(rawPayload.superResolution, false);
  assert.equal(rawPayload.hdr, false);
  assert.equal(rawPayload.interpolate, true);
  assert.equal(mpv.nvidiaChain(rawPayload), "");
  assert.deepEqual(mpv.svpShaderFiles(rawPayload), []);
  const svpRawArgs: string[] = mpv.svpPlayArgs(rawPayload, "/tmp/test.m3u");
  assert.ok(svpRawArgs.includes("--target-colorspace-hint=no"));
  assert.ok(!svpRawArgs.some((arg) => arg.startsWith("--glsl-shader=")));

  // Custom SVP shaders (with NVIDIA HDR off): deband=mid includes hdeband; deband=off + artcnn + adaptive-sharpen loads custom shaders
  const sdrState = { ...baseState, nvidiaHdr: false };
  const sdrDebandArgs: string[] = mpv.svpPlayArgs(picturePayloadFrom(sdrState), "/tmp/test.m3u");
  assert.ok(sdrDebandArgs.some((arg) => arg.includes("hdeband.glsl")), "deband=mid should include hdeband.glsl in SDR SVP mode");
  const artShaders: string[] = mpv.svpShaderFiles({ ...sdrState, deband: "off", shader: "artcnn", sharpen: "adaptive-sharpen" });
  assert.ok(!artShaders.some((file) => file.endsWith("hdeband.glsl")));
  assert.ok(artShaders.some((file) => file.endsWith("ArtCNN_C4F16.glsl")));
  assert.ok(artShaders.some((file) => file.includes("adaptive")));

  // HDR-safe MAIN upscalers: ArtCNN loads ArtCNN_C4F16_MAIN.glsl; ArtCNN DS + CAS loads ArtCNN_C4F32_DS_MAIN + CAS; Anime4K omits Clamp_Highlights
  const hdrArtShaders: string[] = mpv.svpShaderFiles({ ...baseState, nvidiaSr: false, nvidiaHdr: true, shader: "artcnn", sharpen: "adaptive-sharpen" });
  assert.deepEqual(hdrArtShaders.map((f) => f.split("/").pop()), ["ArtCNN_C4F16_MAIN.glsl"]);
  const hdrDsCasShaders: string[] = mpv.svpShaderFiles({ ...baseState, nvidiaSr: false, nvidiaHdr: true, shader: "artcnn-ds", sharpen: "cas", sharpenLevel: "high" });
  assert.ok(hdrDsCasShaders.some((file) => file.endsWith("ArtCNN_C4F16_DS_MAIN.glsl")));
  assert.ok(hdrDsCasShaders.some((file) => file.includes("phoenix-cas-0.80.glsl") || file.endsWith("cas-hdr.glsl")));
  const hdrDs32Shaders: string[] = mpv.svpShaderFiles({ ...baseState, nvidiaSr: false, nvidiaHdr: true, shader: "artcnn-ds-32" });
  assert.ok(hdrDs32Shaders.some((file) => file.endsWith("ArtCNN_C4F32_DS_MAIN.glsl")));
  const hdrAnimeShaders: string[] = mpv.svpShaderFiles({ ...baseState, nvidiaSr: false, nvidiaHdr: true, shader: "anime4k" });
  assert.ok(!hdrAnimeShaders.some((file) => file.includes("Clamp_Highlights")));
  assert.ok(hdrAnimeShaders.some((file) => file.endsWith("Anime4K_Upscale_CNN_x2_M.glsl")));
});



