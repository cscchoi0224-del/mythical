import { useCallback, useEffect, useRef } from "react";

/** 滾輪距離用滑鼠原本的量，畫面用一段時間滑過去，而不是跳到終點。觸控板的小幅度仍交給系統。 */
export function useSmoothWheel() {
  const clean = useRef<(() => void) | null>(null);
  const bind = useCallback((node: HTMLElement | null) => {
    clean.current?.();
    clean.current = null;
    if (!node) return;
    let target = node.scrollTop;
    let from = node.scrollTop;
    let frame = 0;
    let writing = false;
    let started = 0;
    let duration = 180;
    const limit = () => Math.max(0, node.scrollHeight - node.clientHeight);
    const stop = () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const eased = 1 - (1 - t) ** 3;
      const next = from + (target - from) * eased;
      writing = true;
      node.scrollTop = t === 1 ? target : next;
      writing = false;
      if (t < 1) frame = requestAnimationFrame(tick);
      else frame = 0;
    };
    const onScroll = () => {
      if (writing) return;
      stop();
      target = node.scrollTop;
      from = target;
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const trackpad = event.deltaMode === 0 && Math.abs(event.deltaY) < 40;
      if (trackpad) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * node.clientHeight : event.deltaY;
      if (!delta) return;
      const next = Math.min(limit(), Math.max(0, target + delta));
      if (next === target && (next === 0 || next === limit())) return;
      event.preventDefault();
      target = next;
      from = node.scrollTop;
      const span = Math.abs(target - from);
      duration = Math.min(420, Math.max(160, span * 0.16));
      started = performance.now();
      if (!frame) frame = requestAnimationFrame(tick);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("scroll", onScroll, { passive: true });
    clean.current = () => {
      stop();
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("scroll", onScroll);
    };
  }, []);
  useEffect(() => () => clean.current?.(), []);
  return bind;
}
