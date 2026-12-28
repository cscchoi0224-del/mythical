/** 保留呼叫介面，避免捲動時重複觸發 matchMedia 與無效 class 切換造成樣式重算。 */
export function noteScroll(_node: HTMLElement) {
  /* no-op */
}
