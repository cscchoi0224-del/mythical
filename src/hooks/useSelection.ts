import { useCallback, useState } from "react";

export function toggleId(current: Set<string>, id: string) {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function selectAllIds(ids: string[]) {
  return new Set(ids);
}

/** 多選集合。toggle 身份穩定，方便檔案卡 memo 後仍能選取。 */
export function useSelection() {
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const toggle = useCallback((id: string) => {
    setPicked((current) => toggleId(current, id));
  }, []);
  return { picked, setPicked, toggle };
}
