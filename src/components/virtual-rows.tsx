import { useRef, type ReactNode } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

/** 直向清單只畫視窗裡的列。捲動容器自己要有固定高度。 */
export function VirtualRows<T>({
  items,
  estimate,
  getKey,
  render,
  className,
  gap = 0,
  overscan = 6,
  onScroll,
}: {
  items: T[];
  estimate: number;
  getKey: (item: T, index: number) => string | number;
  render: (item: T, index: number) => ReactNode;
  className?: string;
  gap?: number;
  overscan?: number;
  onScroll?: (node: HTMLDivElement) => void;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => estimate,
    overscan,
    gap,
    getItemKey: (index) => getKey(items[index], index),
  });
  const rows = virtualizer.getVirtualItems();
  return (
    <div
      ref={parentRef}
      className={className}
      onScroll={onScroll ? (event) => onScroll(event.currentTarget) : undefined}
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {rows.map((row) => (
          <div
            key={row.key}
            data-index={row.index}
            className="absolute top-0 left-0 w-full"
            style={{ transform: `translateY(${row.start}px)` }}
          >
            {render(items[row.index], row.index)}
          </div>
        ))}
      </div>
    </div>
  );
}
