const ICON = /\/(?:img|icon|icons)\//i;
const GENERIC = /\/(?:icon|video|folder|audio|image|file|default|unknown|placeholder)[-_.][^/]*\.(?:png|jpe?g|webp|gif|svg)$/i;
const NAMED = /\/(?:video|folder|audio|image|file|default|unknown|placeholder)\.(?:png|jpe?g|webp|gif|svg)$/i;

/** 留住 PikPak 真縮圖。介面用的預設圖示不算。 */
export function nativeThumb(value: string) {
  const url = String(value || "").trim();
  if (!url.startsWith("http")) return "";
  try {
    const path = new URL(url).pathname;
    if (path.toLowerCase().endsWith(".svg")) return "";
    if (ICON.test(path) || GENERIC.test(path) || NAMED.test(path)) return "";
  } catch {
    return "";
  }
  return url;
}
