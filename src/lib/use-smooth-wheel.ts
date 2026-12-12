import { useCallback, useEffect, useRef } from "react";

/** 滑鼠滾輪的一格改成靠近目標，不改元素自己的 scroll 事件。觸控板的小幅度仍交給系統。 */
export function useSmoothWheel(smooth = 0.62) {
  const clean = useRef<(() => void) | null>(null);
  const factor = useRef(smooth);
  factor.current = smooth;
  const bind = useCallback((node: HTMLElement | null) => {
    clean.current?.();
    clean.current = null;
    if (!node) return;
    let target = node.scrollTop;
    let frame = 0;
    let writing = false;
    const limit = () => Math.max(0, node.scrollHeight - node.clientHeight);
    const stop = () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const tick = () => {
      const gap = target - node.scrollTop;
      const distance = Math.abs(gap);
      if (distance < 0.6) {
        writing = true;
        node.scrollTop = target;
        writing = false;
        frame = 0;
        return;
      }
      const gain = Math.min(0.94, factor.current + distance / 700);
      writing = true;
      node.scrollTop += gap * gain;
      writing = false;
      frame = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      if (!writing) target = node.scrollTop;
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
