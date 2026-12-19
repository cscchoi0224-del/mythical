// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { jsx } from "react/jsx-runtime";
import { Folder } from "lucide-react";
import { pikpakThumb } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { desktopBridge } from "@/lib/desktop";
import { useShelf } from "@/lib/shelf";
import { loadThumb, peekThumb, dropThumb, holdThumb, releaseThumb, recallLinkedThumb, recallNamedThumb, recallThumb } from "@/lib/thumb-cache";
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
function scrollParent(node) {
  let el = node.parentElement;
  while (el && el !== document.documentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if (overflow === "auto" || overflow === "scroll" || overflow === "overlay") return el;
    el = el.parentElement;
  }
  return null;
}
function whenShown(node, run) {
  let started = false;
  let obs = null;
  let stopLater = () => {};
  let frames = 0;
  let frame = 0;
  const root = scrollParent(node);
  const finish = () => {
    started = true;
    if (frame) cancelAnimationFrame(frame);
    obs?.disconnect();
    root?.removeEventListener("scroll", look);
    window.removeEventListener("scroll", look, true);
  };
  const fire = (urgent) => {
    if (started) return;
    finish();
    if (urgent) run(true);
    else stopLater = onIdle(() => run(false), 40);
  };
  const look = () => {
    if (started) return;
    const box = node.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;
    if (box.bottom > 0 && box.top < window.innerHeight + 80) fire(true);
    else if (box.bottom > -640 && box.top < window.innerHeight + 640) fire(false);
  };
  if (typeof IntersectionObserver === "function") {
    obs = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) return;
      look();
    }, { root, rootMargin: "640px 0px" });
    obs.observe(node);
  }
  const pump = () => {
    frame = 0;
    if (started) return;
    look();
    if (started) return;
    frames += 1;
    if (frames < 8) frame = requestAnimationFrame(pump);
  };
  root?.addEventListener("scroll", look, { passive: true });
  window.addEventListener("scroll", look, true);
  pump();
  return () => {
    finish();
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
  const keys = [remote, proxyOf(raw), proxyOf(remote)];
  for (const key of keys) {
    if (!key) continue;
    const known = peekThumb(id, key);
    if (known) return known;
  }
  return "";
}
function thumbReady(id, remote, raw) {
  const known = cachedThumb(id, remote, raw);
  if (known) return known;
  if (remote && (remote.startsWith("data:") || remote.startsWith("blob:"))) return remote;
  return "";
}
function cacheKeys(remote, raw) {
  return [remote, proxyOf(raw), proxyOf(remote)].filter(Boolean);
}
export function FilmThumb(props) {
  const { id, cacheId, name, remote, raw, alt, cloud, fade, defer = false, eager = null, blobFirst = false, keepBlob = false, paced = false, onMiss = null } = props;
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
    setSrc(next);
  } else if (!blobFirst && !keepBlob && src && src.startsWith("blob:") && remote && !remote.startsWith("blob:") && !remote.startsWith("data:")) {
    stage.current = "";
    showing.current = "";
    blocked.current = false;
    setSrc("");
  } else if (ready && (ready.startsWith("blob:") || ready.startsWith("data:")) && src !== ready) {
    stage.current = "proxy";
    showing.current = ready;
    setSrc(ready);
  } else if (ready && !src && !blocked.current && !(defer && isNetwork(ready))) {
    stage.current = stageOf(ready);
    showing.current = ready;
    setSrc(ready);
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
      if (!known) {
        try {
          known = await recallThumb(lookup, cacheKeys(remote, raw));
        } catch {
          known = "";
        }
      }
      if (stop) return;
      if (known) {
        show(known, "proxy");
        return;
      }
      if (!isProxy(remote) && direct) {
        show(direct, "direct");
        return;
      }
      const namedP = name ? recallNamedThumb(name).catch(() => "") : Promise.resolve("");
      const fetchP = remote ? (async () => {
        await takeDecode();
        try {
          return await loadThumb(lookup, remote, ctrl.signal, eager);
        } catch {
          return "";
        } finally {
          releaseDecode();
        }
      })() : Promise.resolve("");
      const raced = await new Promise((resolve) => {
        let pending = 2;
        let hit = "";
        const finish = (value) => {
          if (value && !hit) hit = value;
          pending -= 1;
          if (hit || pending <= 0) resolve(hit);
        };
        namedP.then(finish, () => finish(""));
        fetchP.then(finish, () => finish(""));
      });
      if (stop) return;
      if (raced) {
        show(raced, "proxy");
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
      if (!remote) {
        if (!stop && cloud) await fallback(() => stop);
        miss();
        return;
      }
      if (cloud) await fallback(() => stop);
      miss();
    })();
    return () => {
      stop = true;
      ctrl.abort();
    };
  }, [lookup, name, remote, raw, cloud, src, defer, eager, blobFirst]);
  useEffect(() => () => {
    if (held.current) releaseThumb(held.current);
    held.current = "";
  }, []);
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
          dropThumb(lookup);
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
