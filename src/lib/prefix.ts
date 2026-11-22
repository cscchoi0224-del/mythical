import { previewPathPrefix } from "@/lib/preview-path-prefix";

export function withAppPrefix(path: string) {
  if (typeof window === "undefined") return path;
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
  if (!prefix) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (normalized === prefix || normalized.startsWith(`${prefix}/`)) return normalized;
  return `${prefix}${normalized}`;
}
