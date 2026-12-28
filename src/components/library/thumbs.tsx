// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { jsx } from "react/jsx-runtime";
import { Folder } from "lucide-react";
import { pikpakThumb } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { desktopBridge } from "@/lib/desktop";
import { useShelf } from "@/lib/shelf";
import { loadThumb, peekThumb, dropThumb, holdThumb, releaseThumb, recallLinkedThumb, recallThumb, storedThumb } from "@/lib/thumb-cache";
import { onIdle } from "@/lib/library/idle";

const tagRefreshWait = [];
let tagRefreshActive = 0;

function takeTagRefresh() {
  if (tagRefreshActive < 6) {
    tagRefreshActive += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => tagRefreshWait.push(resolve));
}
function doneTagRefresh() {
  const next = tagRefreshWait.shift();
  if (next) next();
  else tagRefreshActive -= 1;
}
const thumbWait = [];
let thumbActive = 0;

function thumbSlot() {
  if (thumbActive < 8) {
    thumbActive += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => thumbWait.push(resolve));
}
function thumbDone() {
  const next = thumbWait.shift();
  if (next) next();
  else thumbActive -= 1;
}
const scrollableCache = new WeakMap();
const rootObservers = new WeakMap();

function isScrollable(el) {
  const cached = scrollableCache.get(el);
  if (cached !== undefined) return cached;
  const overflow = getComputedStyle(el).overflowY;
  const ok = overflow === "auto" || overflow === "scroll" || overflow === "overlay";
  scrollableCache.set(el, ok);
  return ok;
}

function scrollParent(node) {
  let el = node.parentElement;
  while (el && el !== document.documentElement) {
    if (isScrollable(el)) return el;
    el = el.parentElement;
  }
  return null;
}

function getSharedObserver(root) {
  const key = root || document.documentElement;
  let bucket = rootObservers.get(key);
  if (bucket) return bucket;
  const handlers = new Map();
  const obs = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting && entry.intersectionRatio <= 0) continue;
      const fn = handlers.get(entry.target);
      if (fn) fn(entry);
    }
  }, { root, rootMargin: "640px 0px" });
  bucket = { obs, handlers };
  rootObservers.set(key, bucket);
  return bucket;
}

function whenShown(node, run) {
  let started = false;
  let stopLater = () => {};
  if (typeof IntersectionObserver !== "function") {
    stopLater = onIdle(() => {
      if (!started) {
        started = true;
        run(true);
      }
    }, 40);
    return () => {
      started = true;
      stopLater();
    };
  }
  const root = scrollParent(node);
  const bucket = getSharedObserver(root);
  const detach = () => {
    bucket.handlers.delete(node);
    bucket.obs.unobserve(node);
  };
  const onHit = (entry) => {
    if (started) return;
    const box = entry.boundingClientRect;
    if (box.width <= 0 || box.height <= 0) return;
    started = true;
    detach();
    if (box.bottom > 0 && box.top < window.innerHeight + 80) run(true);
    else stopLater = onIdle(() => run(false), 40);
  };
  bucket.handlers.set(node, onHit);
  bucket.obs.observe(node);
  return () => {
    started = true;
    detach();
    stopLater();
  };
}
function httpsUrl(value) {
  const url = String(value || "").trim();
  return /^https?:\/\//i.test(url) ? url : "";
}
function isNetwork(url) {
  return /^https?:\/\//i.test(String(url || ""));
}
function proxyOf(source) {
  const url = httpsUrl(source);
  if (!url) return "";
  return withAppPrefix(`/api/thumb?u=${encodeURIComponent(url)}`);
}
export function LocalPlaceholder({ onAsk, defer = false }) {
  const box = useRef(null);
  const ask = useRef(onAsk);
  ask.current = onAsk;
  useEffect(() => {
    if (defer) return;
    const node = box.current;
    if (!node) return;
    return whenShown(node, () => ask.current?.());
  }, [defer]);
  return jsx("div", {
    ref: box,
    className: "grid h-full place-items-center text-mist",
    children: jsx(Folder, { className: "size-6" })
  });
}
function isProxy(url) {
  return String(url || "").includes("/api/thumb?");
}
function stageOf(url) {
  if (!url) return "proxy";
  if (url.startsWith("blob:") || url.startsWith("data:") || url.includes("/api/thumb?")) return "proxy";
  return "direct";
}
/** 直連簽名網址超過這段就改走代理，避免空白等太久。 */
const DIRECT_WAIT = 450;
let decodeActive = 0;
const decodeWait = [];

function takeDecode() {
  if (decodeActive < 8) {
    decodeActive += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => decodeWait.push(resolve));
}
function releaseDecode() {
  const next = decodeWait.shift();
  if (next) next();
  else decodeActive -= 1;
}
function cachedThumb(id, remote, raw) {
  const known = peekThumb(id);
  if (known) return known;
  const keys = [remote, proxyOf(raw), proxyOf(remote)];
  for (const key of keys) {
    if (!key) continue;
    const hit = peekThumb(id, key);
    if (hit) return hit;
  }
  return "";
}
function thumbReady(id, remote, raw) {
  const known = cachedThumb(id, remote, raw);
  if (known) return known;
  if (remote && (remote.startsWith("data:") || remote.startsWith("blob:"))) return remote;
  return "";
}
export function FilmThumb(props) {
  const { id, cacheId, name, remote, raw, alt, cloud, fade, defer = false, eager = null, blobFirst = false, paced = false, onMiss = null } = props;
  const lookup = cacheId || id;
  const ready = blobFirst ? "" : thumbReady(lookup, remote, raw);
  const heldBack = defer && isNetwork(ready);
  const [src, setSrc] = useState(heldBack ? "" : ready);
  const box = useRef(null);
  const held = useRef("");
  const tried = useRef(false);
  const usedAlt = useRef(false);
  const played = useRef(false);
  const blobRetried = useRef(false);
  const blocked = useRef(false);
  const stage = useRef(stageOf(ready));
  const showing = useRef(ready);
  const seenId = useRef(id);
  if (seenId.current !== id) {
    seenId.current = id;
    played.current = false;
    tried.current = false;
    usedAlt.current = false;
    blobRetried.current = false;
    blocked.current = false;
    const next = defer && isNetwork(ready) ? "" : ready;
    stage.current = stageOf(next);
    showing.current = next;
    if (src !== next) setSrc(next);
  }
  function show(url, nextStage) {
    showing.current = url;
    stage.current = nextStage;
    setSrc(url);
  }
  function useAlt() {
    if (usedAlt.current || !alt || alt === raw) return false;
    usedAlt.current = true;
    const direct = httpsUrl(alt);
    if (direct) {
      show(direct, "direct");
      return true;
    }
    return false;
  }
  function useProxy(stopped) {
    const via = proxyOf(showing.current || raw || alt);
    if (!via) return false;
    const known = peekThumb(lookup, via);
    if (known) {
      show(known, "proxy");
      return true;
    }
    stage.current = "proxy";
    void (async () => {
      await takeDecode();
      try {
        const url = await loadThumb(lookup, via);
        if (stopped?.()) return;
        if (url) show(url, "proxy");
        else if (cloud) void fallback(stopped);
        else setSrc("");
      } finally {
        releaseDecode();
      }
    })();
    return true;
  }
  async function fallback(stopped) {
    if (useAlt()) return;
    if (tried.current) return;
    tried.current = true;
    const creds = useShelf.getState().creds;
    if (!creds) return;
    if (paced) await takeTagRefresh();
    await thumbSlot();
    let got = false;
    try {
      const result = await pikpakThumb({ data: { creds, fileId: lookup, skip: raw || "" } });
      if (result?.creds) useShelf.getState().setCreds(result.creds);
      if (stopped?.() || !result?.ok) {
        if (!useAlt()) setSrc("");
        return;
      }
      const direct = httpsUrl(result.thumbnailLink);
      if (!direct || stopped?.()) {
        if (!useAlt()) setSrc("");
        return;
      }
      const via = proxyOf(direct);
      const known = peekThumb(lookup, via) || peekThumb(lookup, direct);
      if (known) {
        show(known, "proxy");
        got = true;
        return;
      }
      await takeDecode();
      try {
        const url = via ? await loadThumb(lookup, via) : "";
        if (stopped?.()) return;
        if (url) {
          show(url, "proxy");
          got = true;
        }
      } finally {
        releaseDecode();
      }
    } catch {
      if (!useAlt()) setSrc("");
    } finally {
      thumbDone();
      if (paced) doneTagRefresh();
    }
    if (!got && !stopped?.()) setSrc("");
  }
  useEffect(() => {
    if (defer) return;
    if (blobFirst) {
      const node = box.current;
      const thumbId = String(cacheId || "");
      if (!node || !thumbId) return;
      if (src && src.startsWith("blob:") && held.current === thumbId) return;
      let stop = false;
      const cancel = whenShown(node, () => {
        if (stop) return;
        if (held.current !== thumbId) {
          if (held.current) releaseThumb(held.current);
          held.current = thumbId;
          holdThumb(thumbId);
        }
        void recallThumb(thumbId, []).then((url) => {
          if (!stop && url) show(url, "proxy");
        });
      });
      return () => {
        stop = true;
        cancel();
        if (held.current) releaseThumb(held.current);
        held.current = "";
      };
    }
    if (src) return;
    let stop = false;
    const ctrl = new AbortController();
    tried.current = false;
    usedAlt.current = false;
    blobRetried.current = false;
    if (remote && (remote.startsWith("data:") || remote.startsWith("blob:"))) {
      show(remote, "proxy");
      return () => {
        stop = true;
      };
    }
    const direct = httpsUrl(raw) || (httpsUrl(remote) && !isProxy(remote) ? remote : "");
    const miss = () => {
      if (!stop && !showing.current && onMiss) onMiss();
    };
    void (async () => {
      let known = cachedThumb(lookup, remote, raw);
      let owner = known ? lookup : "";
      if (!known) {
        try {
          const stored = await storedThumb([lookup, cacheId, id], name);
          known = stored.url;
          owner = stored.id;
        } catch {
          known = "";
        }
      }
      if (stop) return;
      if (known) {
        if (owner) held.current = owner;
        show(known, "proxy");
        return;
      }
      if (raw) {
        try {
          known = await recallLinkedThumb(raw);
        } catch {
          known = "";
        }
        if (stop) return;
        if (known) {
          show(known, "proxy");
          return;
        }
      }
      if (!isProxy(remote) && direct) {
        show(direct, "direct");
        return;
      }
      if (!remote) {
        if (!stop && cloud) await fallback(() => stop);
        miss();
        return;
      }
      await takeDecode();
      let url = "";
      try {
        url = await loadThumb(lookup, remote, ctrl.signal, eager);
      } catch {
        url = "";
      } finally {
        releaseDecode();
      }
      if (stop) return;
      if (url) {
        show(url, "proxy");
        return;
      }
      if (cloud) await fallback(() => stop);
      miss();
    })();
    return () => {
      stop = true;
      ctrl.abort();
    };
  }, [lookup, cacheId, id, name, remote, raw, cloud, src, defer, eager, blobFirst]);
  useEffect(() => {
    if (blobFirst || !src || !String(src).startsWith("blob:")) return;
    const owner = held.current || lookup;
    if (!owner) return;
    holdThumb(owner);
    return () => releaseThumb(owner);
  }, [blobFirst, src, lookup]);
  useEffect(() => {
    if (defer || !src || stage.current !== "direct" || !isNetwork(src) || played.current) return;
    let stop = false;
    const timer = window.setTimeout(() => {
      if (stop || played.current) return;
      blocked.current = true;
      if (!useProxy(() => stop) && cloud) void fallback(() => stop);
    }, DIRECT_WAIT);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [src, defer, cloud, id]);
  return jsx("div", {
    ref: box,
    className: "h-full w-full bg-panel-2",
    style: { aspectRatio: "16 / 9", contain: "layout paint" },
    children: src ? jsx("img", {
      src,
      alt: "",
      decoding: "async",
      width: 480,
      height: 270,
      draggable: false,
      referrerPolicy: "no-referrer",
      fetchPriority: eager == null ? "auto" : eager ? "high" : "low",
      loading: eager == null ? "eager" : eager ? "eager" : "lazy",
      style: { aspectRatio: "16 / 9" },
      className: `h-full w-full object-cover ${fade && !played.current ? "cover-in" : ""}`,
      onLoad: () => {
        played.current = true;
      },
      onError: () => {
        if (stage.current === "direct") blocked.current = true;
        if (showing.current.startsWith("blob:")) {
          dropThumb(held.current || lookup);
          if (!blobRetried.current) {
            blobRetried.current = true;
            const via = proxyOf(raw || alt) || (isNetwork(remote) ? remote : "");
            if (via) {
              void loadThumb(lookup, via).then((url) => {
                if (url) show(url, "proxy");
                else if (cloud) void fallback();
                else setSrc("");
              });
              return;
            }
          }
        }
        if (stage.current === "direct") {
          if (!useProxy()) {
            if (cloud) void fallback();
            else setSrc("");
          }
          return;
        }
        if (!cloud || tried.current) {
          setSrc("");
          return;
        }
        setSrc("");
        void fallback();
      }
    }) : null
  });
}
export function FolderCover({ name, thumb, onFail, defer = false }) {
  const direct = httpsUrl(thumb);
  const remote = thumb ? proxyOf(thumb) || withAppPrefix(`/api/thumb?u=${encodeURIComponent(thumb)}`) : "";
  const id = thumb ? coverId(thumb) : "";
  const box = useRef(null);
  const [src, setSrc] = useState("");
  const failed = useRef(false);
  const proxied = useRef(false);
  useEffect(() => {
    if (defer) return;
    const node = box.current;
    failed.current = false;
    proxied.current = false;
    if (!thumb || !node) {
      setSrc("");
      return;
    }
    let stop = false;
    const ctrl = new AbortController();
    const cancel = whenShown(node, () => {
      if (direct) {
        if (!stop) setSrc(direct);
        return;
      }
      const known = id ? peekThumb(id, remote) : "";
      if (known) {
        proxied.current = true;
        setSrc(known);
        return;
      }
      void loadThumb(id, remote, ctrl.signal).then((url) => {
        if (!stop && url) {
          proxied.current = true;
          setSrc(url);
        }
      });
    });
    return () => {
      stop = true;
      ctrl.abort();
      cancel();
    };
  }, [id, remote, direct, defer]);
  return jsx("div", {
    ref: box,
    className: "relative grid h-full place-items-center bg-panel-2",
    children: src ? jsx("img", {
      src,
      alt: "",
      decoding: "async",
      width: 480,
      height: 270,
      draggable: false,
      referrerPolicy: "no-referrer",
      fetchPriority: "low",
      className: "cover-in absolute inset-0 h-full w-full object-cover",
      onError: () => {
        if (!proxied.current && remote) {
          proxied.current = true;
          void loadThumb(id, remote).then((url) => {
            if (url) setSrc(url);
            else {
              setSrc("");
              if (failed.current) return;
              failed.current = true;
              onFail?.();
            }
          });
          return;
        }
        setSrc("");
        if (failed.current) return;
        failed.current = true;
        onFail?.();
      }
    }) : jsx(Folder, { className: "size-10 text-brass" })
  });
}
function coverId(url) {
  try {
    return `cover:${new URL(url).pathname}`;
  } catch {
    return `cover:${url.slice(0, 160)}`;
  }
}
