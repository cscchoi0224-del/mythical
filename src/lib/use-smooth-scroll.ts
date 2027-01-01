import { useEffect, useRef, type RefObject } from "react";

/**
 * 滾輪只改目標。同一個動畫迴圈用插值去追，不在事件裡改 scrollTop。
 * ease 0.08 更柔，0.12 平衡。direct 只在快速滑動、手還在動時直接跟上。
 * 停手後不再跟手：最後約一幀留在原地，改用慢滑插值接到鬆開的位置。
 */
const TAIL_MS = 32;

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
    const samples: { at: number; y: number }[] = [];

    const mq = typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    let reduced = Boolean(mq?.matches);
    const onMq = (event: MediaQueryListEvent) => {
      reduced = event.matches;
    };
    mq?.addEventListener?.("change", onMq);

    let clientHeight = node.clientHeight;
    let maxScroll = Math.max(0, node.scrollHeight - clientHeight);
    let observedChild: Element | null = null;
    const syncBounds = () => {
      clientHeight = node.clientHeight;
      maxScroll = Math.max(0, node.scrollHeight - clientHeight);
      if (target > maxScroll) target = maxScroll;
    };
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(syncBounds);
      ro.observe(node);
      if (node.firstElementChild) {
        observedChild = node.firstElementChild;
        ro.observe(observedChild);
      }
    }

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
    const followHand = (now: number) => {
      const newest = samples[samples.length - 1];
      if (!newest || now - newest.at >= TAIL_MS) return;
      let y: number | null = null;
      let rest = 0;
      for (let i = 0; i < samples.length; i += 1) {
        if (samples[i].at > now - TAIL_MS) {
          rest = i;
          break;
        }
        y = samples[i].y;
        rest = i + 1;
      }
      if (rest) samples.splice(0, rest);
      if (y != null && Math.abs(y - current) >= 0.5) write(y);
    };
    const tick = () => {
      const now = performance.now();
      const newest = samples[samples.length - 1];
      if (directRef.current && newest && now - newest.at < TAIL_MS) {
        followHand(now);
        frame = requestAnimationFrame(tick);
        return;
      }
      samples.length = 0;
      const gap = target - current;
      if (Math.abs(gap) < 0.5) {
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
      samples.length = 0;
      stop();
    };
    const onWheel = (event: WheelEvent) => {
      if (reduced || document.documentElement.dataset.motion === "reduced" || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      if (!frame) {
        if (ro && node.firstElementChild && node.firstElementChild !== observedChild) {
          if (observedChild) ro.unobserve(observedChild);
          observedChild = node.firstElementChild;
          ro.observe(observedChild);
        }
        syncBounds();
      }
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * clientHeight : event.deltaY;
      if (!delta) return;
      const limit = maxScroll;
      const next = Math.min(limit, Math.max(0, target + delta));
      if (next === target && (next === 0 || next === limit)) return;
      event.preventDefault();
      target = next;
      const now = performance.now();
      if (directRef.current) samples.push({ at: now, y: target });
      if (!frame) frame = requestAnimationFrame(tick);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      stop();
      ro?.disconnect();
      mq?.removeEventListener?.("change", onMq);
      node.removeEventListener("wheel", onWheel);
      node.removeEventListener("scroll", onScroll);
    };
  }, [ref, ease, active]);
}
