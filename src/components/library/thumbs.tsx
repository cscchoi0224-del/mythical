// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { jsx } from "react/jsx-runtime";
import { Folder } from "lucide-react";
import { pikpakThumb } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { desktopBridge } from "@/lib/desktop";
import { useShelf } from "@/lib/shelf";
import { loadThumb, peekThumb } from "@/lib/thumb-cache";
import { onIdle } from "@/lib/library/idle";

const thumbWait = [];
let thumbActive = 0;
let gridSettled = false;
let settling = false;
const settleWaiters = [];

function whenGridSettled(run) {
  if (gridSettled) return onIdle(run, 120);
  settleWaiters.push(run);
  if (!settling) {
    settling = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        onIdle(() => {
          gridSettled = true;
          settling = false;
          const jobs = settleWaiters.splice(0);
          let index = 0;
          const next = () => {
            const job = jobs[index];
            index += 1;
            job?.();
            if (index < jobs.length) requestAnimationFrame(next);
          };
          next();
        }, 220);
      });
    });
  }
  return () => {
    const at = settleWaiters.indexOf(run);
    if (at >= 0) settleWaiters.splice(at, 1);
  };
}

function thumbSlot() {
  if (thumbActive < 3) {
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
function whenShown(node, run) {
  let stopLater = () => {};
  let dead = false;
  let obs = null;
  let timer = 0;
  const start = () => {
    if (dead) return;
    dead = true;
    obs?.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener("scroll", look, true);
    stopLater = whenGridSettled(run);
  };
  const look = () => {
    if (dead) return;
    const box = node.getBoundingClientRect();
    if (box.width > 0 && box.bottom > -120 && box.top < window.innerHeight + 120) start();
  };
  if (typeof IntersectionObserver === "function") {
    obs = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting || entry.intersectionRatio > 0)) return;
      start();
    }, { rootMargin: "120px" });
    obs.observe(node);
  }
  timer = window.setTimeout(look, 200);
  window.addEventListener("scroll", look, true);
  return () => {
    dead = true;
    obs?.disconnect();
    window.clearTimeout(timer);
    window.removeEventListener("scroll", look, true);
    stopLater();
  };
}
async function decodeUrl(url) {
  if (!url || (!url.startsWith("blob:") && !url.startsWith("data:"))) return;
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    if (img.decode) await img.decode();
  } catch {
    /* 解碼失敗就直接顯示 */
  }
}
export function LocalPlaceholder({ onAsk }) {
  const box = useRef(null);
  const ask = useRef(onAsk);
  ask.current = onAsk;
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    return whenShown(node, () => ask.current?.());
  }, []);
  return jsx("div", {
    ref: box,
    className: "grid h-full place-items-center text-mist",
    children: jsx(Folder, { className: "size-6" })
  });
}
export function FilmThumb({ id, remote, raw, alt, cloud, fade }) {
  const box = useRef(null);
  const [src, setSrc] = useState("");
  const tried = useRef(false);
  const framed = useRef(false);
  const streamRef = useRef("");
  const usedAlt = useRef(false);
  const played = useRef(false);
  const fadeId = useRef(id);
  if (fadeId.current !== id) {
    fadeId.current = id;
    played.current = false;
    tried.current = false;
    framed.current = false;
    usedAlt.current = false;
    streamRef.current = "";
  }
  function useAlt() {
    if (usedAlt.current || !alt || alt === raw) return false;
    usedAlt.current = true;
    const next = withAppPrefix(`/api/thumb?u=${encodeURIComponent(alt)}`);
    void loadThumb(id, next).then((url) => {
      if (url) setSrc(url);
    });
    return true;
  }
  async function fallback(stopped) {
    if (useAlt()) return;
    if (tried.current) return;
    tried.current = true;
    const creds = useShelf.getState().creds;
    if (!creds) return;
    await thumbSlot();
    let got = false;
    try {
      const result = await pikpakThumb({ data: { creds, fileId: id, skip: raw || "" } });
      if (result?.creds) useShelf.getState().setCreds(result.creds);
      if (stopped?.() || !result?.ok) {
        if (!useAlt()) setSrc("");
        return;
      }
      if (result.stream) streamRef.current = result.stream;
      if (result.thumbnailLink && result.thumbnailLink !== raw && result.thumbnailLink !== alt) {
        const next = withAppPrefix(`/api/thumb?u=${encodeURIComponent(result.thumbnailLink)}`);
        const url = await loadThumb(id, next);
        if (stopped?.()) return;
        if (url) {
          setSrc(url);
          got = true;
          return;
        }
      }
      if (stopped?.() || framed.current) return;
      const stream = result.stream || "";
      streamRef.current = stream;
    } catch {
      if (!useAlt()) setSrc("");
    } finally {
      thumbDone();
    }
    if (got || stopped?.() || framed.current || !streamRef.current) return;
    framed.current = true;
    const frame = desktopBridge()?.frame;
    if (!frame) return;
    const shot = await frame({ id, url: streamRef.current });
    if (!stopped?.() && shot?.thumbnail) setSrc(shot.thumbnail);
    else if (!useAlt()) setSrc("");
  }
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    let stop = false;
    const ctrl = new AbortController();
    tried.current = false;
    usedAlt.current = false;
    framed.current = false;
    if (remote && (remote.startsWith("data:") || remote.startsWith("blob:"))) {
      setSrc(remote);
      return () => {
        stop = true;
        ctrl.abort();
      };
    }
    setSrc("");
    const cancel = whenShown(node, () => {
      void (async () => {
        const known = peekThumb(id);
        const url = known || (remote ? await loadThumb(id, remote, ctrl.signal) : "");
        if (stop) return;
        if (!url) {
          if (cloud) await fallback(() => stop);
          return;
        }
        await decodeUrl(url);
        if (!stop) setSrc(url);
      })();
    });
    return () => {
      stop = true;
      ctrl.abort();
      cancel();
    };
  }, [id, remote, cloud]);
  return jsx("div", {
    ref: box,
    className: "h-full w-full bg-panel-2",
    children: src ? jsx("img", {
      src,
      alt: "",
      decoding: "async",
      width: 480,
      height: 270,
      draggable: false,
      fetchPriority: "low",
      className: `h-full w-full object-cover ${fade && !played.current ? "cover-in" : ""}`,
      onLoad: () => {
        played.current = true;
      },
      onError: () => {
        if (!cloud || framed.current) {
          setSrc("");
          return;
        }
        const stream = streamRef.current;
        const frame = desktopBridge()?.frame;
        if (stream && frame) {
          framed.current = true;
          setSrc("");
          void frame({ id, url: stream }).then((shot) => {
            if (shot?.thumbnail) setSrc(shot.thumbnail);
          });
          return;
        }
        setSrc("");
        void fallback();
      }
    }) : null
  });
}
export function FolderCover({ name, thumb, onFail }) {
  const remote = thumb ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(thumb)}`) : "";
  const id = thumb ? coverId(thumb) : "";
  const box = useRef(null);
  const [src, setSrc] = useState("");
  const failed = useRef(false);
  useEffect(() => {
    const node = box.current;
    failed.current = false;
    if (!remote || !node) {
      setSrc("");
      return;
    }
    let stop = false;
    const ctrl = new AbortController();
    const cancel = whenShown(node, () => {
      const known = id ? peekThumb(id) : "";
      if (known) {
        setSrc(known);
        return;
      }
      void loadThumb(id, remote, ctrl.signal).then((url) => {
        if (!stop && url) setSrc(url);
      });
    });
    return () => {
      stop = true;
      ctrl.abort();
      cancel();
    };
  }, [id, remote]);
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
      fetchPriority: "low",
      className: "cover-in absolute inset-0 h-full w-full object-cover",
      onError: () => {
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
