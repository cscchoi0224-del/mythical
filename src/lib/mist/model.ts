function dayStart(ts: number) {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function clock(ts: number) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function dayLabel(ts: number, now = Date.now()) {
  const diff = Math.round((dayStart(now) - dayStart(ts)) / 86_400_000);
  if (diff <= 0) return "今天";
  if (diff === 1) return "昨天";
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function listTime(ts: number, now = Date.now()) {
  const diff = Math.round((dayStart(now) - dayStart(ts)) / 86_400_000);
  if (diff <= 0) return clock(ts);
  if (diff === 1) return "昨天";
  if (diff < 7) return `週${"日一二三四五六"[new Date(ts).getDay()]}`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
