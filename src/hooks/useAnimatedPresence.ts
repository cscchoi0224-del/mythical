import { useCallback, useEffect, useRef, useState } from "react";

function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * 讓持續渲染開關（open prop）的彈窗、抽屜與懸浮工具列先播放退出動畫再卸載，
 * 避免突然消失或進場未觸發 transition。
 */
export function useAnimatedPresence(open: boolean, exitMs = 190) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      if (prefersReducedMotion()) {
        setVisible(true);
        return;
      }
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    setVisible(false);
    if (!mounted) return;
    if (prefersReducedMotion()) {
      setMounted(false);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(timer);
  }, [exitMs, mounted, open]);

  return { mounted, visible };
}

/**
 * 讓條件掛載的彈窗（掛載即開啟）在掛載時平滑進場，並在呼叫 requestClose 時先播完退場動畫再執行 onClose。
 */
export function useClosablePresence(onClose: () => void, exitMs = 175) {
  const [visible, setVisible] = useState(false);
  const closingRef = useRef(false);
  const timerRef = useRef(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (prefersReducedMotion()) {
      setVisible(true);
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setVisible(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setVisible(false);
    if (prefersReducedMotion()) {
      closeRef.current();
      return;
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = 0;
      closeRef.current();
    }, exitMs);
  }, [exitMs]);

  return { visible, requestClose };
}
