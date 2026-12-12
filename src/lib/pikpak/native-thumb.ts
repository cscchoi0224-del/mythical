/** PikPak 回傳的預覽圖。只要是 http 連結就用，不再拿去抽幀。 */
export function nativeThumb(value: string) {
  const url = String(value || "").trim();
  if (!/^https?:\/\//i.test(url)) return "";
  return url;
}
