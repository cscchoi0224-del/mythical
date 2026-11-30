import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const { classifyHome, isLoopback } = require("../desktop/windows/link.cjs");
const { allowedHost, privateHost, safeTarget } = require("../desktop/windows/media-proxy.cjs");

test("home rejects file paths and accepts loopback http", () => {
  assert.equal(classifyHome("C:\\films").ok, false);
  assert.equal(classifyHome("file:///C:/films").ok, false);
  assert.match(classifyHome("file:///C:/films").message, /127\.0\.0\.1/);
  const local = classifyHome("http://127.0.0.1:47821/");
  assert.equal(local.ok, true);
  assert.equal(local.mode, "local");
  assert.equal(isLoopback(local.url), true);
  const remote = classifyHome("https://mythical.example/app");
  assert.equal(remote.ok, true);
  assert.equal(remote.mode, "remote");
  assert.equal(classifyHome("https://127.0.0.1/").ok, false);
});

test("media forward keeps the pikpak allowlist and blocks private hosts", () => {
  assert.equal(allowedHost("dl.mypikpak.com"), true);
  assert.equal(allowedHost("evil.example"), false);
  assert.equal(privateHost("127.0.0.1"), true);
  assert.equal(privateHost("10.1.2.3"), true);
  assert.equal(privateHost("dl.mypikpak.com"), false);
  assert.equal(safeTarget("http://dl.mypikpak.com/a"), null);
  assert.ok(safeTarget("https://dl.mypikpak.com/a.mp4"));
  assert.equal(safeTarget("https://127.0.0.1/a"), null);
  assert.equal(safeTarget("https://192.168.1.8/a"), null);
});
