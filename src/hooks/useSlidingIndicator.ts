import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type IndicatorGeometry = {
  x: number;
  width: number;
  scaleX: number;
  visible: boolean;
};

/**
 * 將目標按鈕的 offsetLeft / offsetWidth 轉成僅操作 transform (translate3d + scaleX) 的幾何參數，
 * 避免切換分頁時動畫化 width 觸發版面重排（layout reflow）。
 */
export function computeIndicatorGeometry(
  offsetLeft: number,
  offsetWidth: number,
  baseWidth: number,
): IndicatorGeometry {
  if (!Number.isFinite(offsetLeft) || !Number.isFinite(offsetWidth) || offsetWidth <= 0) {
    return { x: 0, width: Math.max(1, baseWidth || 100), scaleX: 0, visible: false };
  }
  const reference = Number.isFinite(baseWidth) && baseWidth > 0 ? baseWidth : offsetWidth;
  return {
    x: Math.round(offsetLeft * 100) / 100,
    width: Math.round(reference * 100) / 100,
    scaleX: Math.round((offsetWidth / reference) * 10000) / 10000,
    visible: true,
  };
}

export function useSlidingIndicator<E extends HTMLElement = HTMLDivElement>(
  activeKey: string | null | undefined,
  depsKey = "",
) {
  const containerRef = useRef<E | null>(null);
  const itemsRef = useRef<Map<string, HTMLElement>>(new Map());
  const baseWidthRef = useRef(0);
  const hasMeasuredRef = useRef(false);
  const [geom, setGeom] = useState<IndicatorGeometry>({
    x: 0,
    width: 100,
    scaleX: 0,
    visible: false,
  });
  const [animate, setAnimate] = useState(false);

  const registerItem = useCallback((key: string) => {
    return (node: HTMLElement | null) => {
      if (node) itemsRef.current.set(key, node);
      else itemsRef.current.delete(key);
    };
  }, []);

  const measure = useCallback(
    (resetBase = false) => {
      if (!activeKey) {
        setGeom((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const el = itemsRef.current.get(activeKey);
      if (!el || el.offsetWidth <= 0) {
        setGeom((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      if (resetBase || baseWidthRef.current <= 0) {
        baseWidthRef.current = el.offsetWidth;
      }
      const next = computeIndicatorGeometry(el.offsetLeft, el.offsetWidth, baseWidthRef.current);
      setGeom((prev) =>
        prev.x === next.x &&
        prev.width === next.width &&
        prev.scaleX === next.scaleX &&
        prev.visible === next.visible
          ? prev
          : next,
      );
      if (!hasMeasuredRef.current) {
        hasMeasuredRef.current = true;
        requestAnimationFrame(() => setAnimate(true));
      }
    },
    [activeKey],
  );

  useIsomorphicLayoutEffect(() => {
    measure(false);
  }, [measure, depsKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => measure(true));
    observer.observe(container);
    return () => observer.disconnect();
  }, [measure]);

  const indicatorStyle: CSSProperties = {
    width: `${geom.width}px`,
    transform: `translate3d(${geom.x}px, 0, 0) scaleX(${geom.visible ? geom.scaleX : 0.92})`,
  };

  const indicatorClassName = `sliding-pill${animate ? "" : " is-instant"}${geom.visible ? "" : " is-hidden"}`;

  return {
    containerRef,
    registerItem,
    indicatorStyle,
    indicatorClassName,
    visible: geom.visible,
  };
}
