import { useEffect, useRef, type RefObject } from "react";

/**
 * 滾輪只改目標。同一個動畫迴圈用插值去追，不在事件裡改 scrollTop。
 * ease 0.08 更柔，0.12 平衡，0.2 更跟手。direct 為真時本幀直接跟上，不再插值。
 */
export function useSmoothScroll(ref: RefObject<HTMLElement | null>, ease = 0.12, active = true, direct = false) {
  const directRef = useRef(direct);
  directRef.current = direct;
  useEffect(() => {
    const node = ref.current;
    if (!node || !active) return;
    let current = node.scrollTop;
    let target = current;
    let frame = 0;
    let ignoreUntil = 0;
    const max = () => Math.max(0, node.scrollHeight - node.clientHeight);
    const stop = () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const write = (value: number) => {
      current = value;
      ignoreUntil = performance.now() + 48;
      node.scrollTop = current;
    };
    const tick = () => {
      const gap = target - current;
      if (directRef.current || Math.abs(gap) < 0.5) {
        write(target);
        frame = 0;
        return;
      }
      const gain = Math.min(0.42, ease + Math.abs(gap) / 2800);
      write(current + gap * gain);
      frame = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      if (performance.now() < ignoreUntil) return;
      if (Math.abs(node.scrollTop - current) < 1) return;
      current = node.scrollTop;
      target = current;
      stop();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * node.clientHeight : event.deltaY;
      if (!delta) return;
      const next = Math.min(max(), Math.max(0, target + delta));
      if (next === target && (next === 0 || next === max())) return;
      event.preventDefault();
      target = next;
      if (!frame) frame = requestAnimationFrame(tick);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stop();
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("scroll", onScroll);
    };
  }, [ref, ease, active]);
}