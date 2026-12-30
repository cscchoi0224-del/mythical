// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { jsx } from "react/jsx-runtime";
import { Folder } from "lucide-react";
import { pikpakThumb } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { desktopBridge } from "@/lib/desktop";
import { useShelf } from "@/lib/shelf";
import { loadThumb, peekThumb, dropThumb, holdThumb, releaseThumb, recallThumb, storedThumb, thumbIdentity } from "@/lib/thumb-cache";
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
function isLocalThumbUrl(url) {
  return /^http:\/\/127\.0\.0\.1:\d+\/thumb\?/i.test(String(url || ""));
}
function isDirectDisplay(url) {
  const text = String(url || "");
  return text.startsWith("data:") || text.startsWith("blob:") || isLocalThumbUrl(text);
}
function isNetwork(url) {
  const text = String(url || "");
  return /^https?:\/\//i.test(text) && !isLocalThumbUrl(text);
}
function proxyOf(source) {
  const url = httpsUrl(source);
  if (!url || isLocalThumbUrl(url)) return "";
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
  if (isDirectDisplay(url) || url.includes("/api/thumb?")) return "proxy";
  return "direct";
}
/** 直連簽名網址超過這段就改走代理，避免空白等太久。 */
const DIRECT_WAIT = 450;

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
  if (remote && isDirectDisplay(remote)) return remote;
  return "";
}
export function FilmThumb(props) {
  const { id, cacheId, name, remote, raw, alt, cloud, fade, defer = false, eager = null, blobFirst = false, paced = false, onMiss = null } = props;
  const lookup = cacheId || id;
  const ready = blobFirst ? "" : thumbReady(lookup, remote, raw);
  const initial = defer && isNetwork(ready) ? "" : ready;
  const [loaded, setLoaded] = useState(() => ({ id, url: initial }));
  const src = loaded.id === id ? loaded.url : initial;
  const box = useRef(null);
  const held = useRef("");
  const tried = useRef(false);
  const usedAlt = useRef(false);
  const played = useRef(false);
  const blobRetried = useRef(false);
  const blocked = useRef(false);
  const stage = useRef(stageOf(src));
  const showing = useRef(src);
  const seenId = useRef(id);
  if (seenId.current !== id) {
    seenId.current = id;
    played.current = false;
    tried.current = false;
    usedAlt.current = false;
    blobRetried.current = false;
    blocked.current = false;
    stage.current = stageOf(initial);
    showing.current = initial;
  }
  const setSrc = (url) => setLoaded({ id, url });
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
      const url = await loadThumb(lookup, via, undefined, Boolean(eager), true);
      if (stopped?.()) return;
      if (url) show(url, "proxy");
      else if (cloud) void fallback(stopped);
      else setSrc("");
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
      const url = via ? await loadThumb(lookup, via, undefined, Boolean(eager), true) : "";
      if (stopped?.()) return;
      if (url) {
        show(url, "proxy");
        got = true;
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
    if (remote && isDirectDisplay(remote)) {
      show(remote, "proxy");
      return () => {
        stop = true;
      };
    }
    const direct = httpsUrl(raw) || (httpsUrl(remote) && !isProxy(remote) && !isLocalThumbUrl(remote) ? remote : "");
    const miss = () => {
      if (!stop && !showing.current && onMiss) onMiss();
    };
    void (async () => {
      let known = cachedThumb(lookup, remote, raw);
      let owner = known ? lookup : "";
      if (!known) {
        try {
          const stored = await storedThumb([lookup, cacheId, id], name, raw);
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
      if (!isProxy(remote) && direct) {
        show(direct, "direct");
        return;
      }
      if (!remote) {
        if (!stop && cloud) await fallback(() => stop);
        miss();
        return;
      }
      let url = "";
      try {
        url = await loadThumb(lookup, remote, ctrl.signal, Boolean(eager), true);
      } catch {
        url = "";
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
  const revealImg = (el) => {
    if (!el) return;
    if (el.complete && el.naturalWidth > 0) {
      played.current = true;
      el.classList.add("is-ready");
    } else {
      el.classList.remove("is-ready");
    }
  };
  return jsx("div", {
    ref: box,
    className: "h-full w-full bg-panel-2",
    style: { aspectRatio: "16 / 9", contain: "layout paint" },
    children: src ? jsx("img", {
      ref: revealImg,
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
      className: `thumb-img h-full w-full object-cover ${played.current ? "is-ready" : ""}`,
      onLoad: (event) => {
        const img = event.currentTarget;
        played.current = true;
        if (typeof img.decode === "function") {
          void img.decode().catch(() => undefined).finally(() => {
            img.classList.add("is-ready");
          });
        } else {
          img.classList.add("is-ready");
        }
      },
      onError: () => {
        if (stage.current === "direct") blocked.current = true;
        if (showing.current.startsWith("blob:")) {
          dropThumb(held.current || lookup);
          if (!blobRetried.current) {
            blobRetried.current = true;
            const via = proxyOf(raw || alt) || (isNetwork(remote) ? remote : "");
            if (via) {
              void loadThumb(lookup, via, undefined, Boolean(eager), true).then((url) => {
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
  const remote = thumb ? (isDirectDisplay(thumb) ? thumb : proxyOf(thumb) || withAppPrefix(`/api/thumb?u=${encodeURIComponent(thumb)}`)) : "";
  const id = thumb ? coverId(thumb) : "";
  const box = useRef(null);
  const ready = id ? peekThumb(id, remote) : (isDirectDisplay(remote) ? remote : "");
  const [loaded, setLoaded] = useState(() => ({ id, owner: id, url: ready }));
  const src = loaded.id === id ? loaded.url : ready;
  const owner = loaded.id === id ? loaded.owner : id;
  const failed = useRef(false);
  useEffect(() => {
    if (defer) return;
    const node = box.current;
    failed.current = false;
    if (!thumb || !node) {
      setLoaded({ id, owner: id, url: "" });
      return;
    }
    if (src) return;
    if (isDirectDisplay(remote)) {
      setLoaded({ id, owner: id, url: remote });
      return;
    }
    let stop = false;
    const ctrl = new AbortController();
    const cancel = whenShown(node, () => {
      void (async () => {
        const stored = await storedThumb([id], "", thumb);
        if (stop) return;
        if (stored.url) {
          setLoaded({ id, owner: stored.id || id, url: stored.url });
          return;
        }
        const url = await loadThumb(id, remote, ctrl.signal, false, true);
        if (stop) return;
        if (url) setLoaded({ id, owner: id, url });
        else if (!failed.current) {
          failed.current = true;
          onFail?.();
        }
      })();
    });
    return () => {
      stop = true;
      ctrl.abort();
      cancel();
    };
  }, [id, remote, thumb, defer, src]);
  useEffect(() => {
    if (!owner || !src || !String(src).startsWith("blob:")) return;
    holdThumb(owner);
    return () => releaseThumb(owner);
  }, [owner, src]);
  const revealCover = (el) => {
    if (!el) return;
    if (el.complete && el.naturalWidth > 0) el.classList.add("is-ready");
    else el.classList.remove("is-ready");
  };
  return jsx("div", {
    ref: box,
    className: "relative grid h-full place-items-center bg-panel-2",
    children: src ? jsx("img", {
      ref: revealCover,
      src,
      alt: "",
      decoding: "async",
      width: 480,
      height: 270,
      draggable: false,
      referrerPolicy: "no-referrer",
      fetchPriority: "low",
      className: "thumb-img absolute inset-0 h-full w-full object-cover",
      onLoad: (event) => {
        const img = event.currentTarget;
        if (typeof img.decode === "function") {
          void img.decode().catch(() => undefined).finally(() => {
            img.classList.add("is-ready");
          });
        } else {
          img.classList.add("is-ready");
        }
      },
      onError: () => {
        if (String(src).startsWith("blob:") && owner) dropThumb(owner);
        setLoaded({ id, owner: id, url: "" });
        if (failed.current) return;
        failed.current = true;
        onFail?.();
      }
    }) : jsx(Folder, { className: "size-10 text-brass" })
  });
}
function coverId(url) {
  const ident = thumbIdentity(url);
  if (ident) return `cover:${ident}`;
  try {
    return `cover:${new URL(url).pathname}`;
  } catch {
    return `cover:${url.slice(0, 160)}`;
  }
}
