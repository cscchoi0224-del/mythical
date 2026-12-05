/** 把開頁不必立刻做的工作丟到空檔。沒有 requestIdleCallback 時退回短 timeout。 */
export function onIdle(run: () => void, timeout = 180) {
  const host = window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  if (host.requestIdleCallback) {
    const handle = host.requestIdleCallback(run, { timeout });
    return () => host.cancelIdleCallback?.(handle);
  }
  const handle = window.setTimeout(run, 32);
  return () => window.clearTimeout(handle);
}
