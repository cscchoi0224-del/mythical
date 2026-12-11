const timers = new WeakMap<HTMLElement, number>();

/** 捲動中才提升圖層，停下就拿掉，避免長列表一直佔 GPU。 */
export function noteScroll(node: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  node.classList.add("is-scrolling");
  const prev = timers.get(node);
  if (prev) window.clearTimeout(prev);
  timers.set(
    node,
    window.setTimeout(() => {
      node.classList.remove("is-scrolling");
      timers.delete(node);
    }, 140),
  );
}
