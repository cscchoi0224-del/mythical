import type { CloudFile } from "@/lib/pikpak/types";

const VIDEO_EXT = new Set([
  "mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "ts", "m2ts", "rmvb", "rm", "mpg", "mpeg", "3gp", "ogv", "m2v", "vob",
]);
const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "bmp", "heic", "heif", "avif", "jfif", "tif", "tiff"]);

function nameExt(name: string) {
  return name.trim().toLowerCase().match(/\.([a-z0-9]{2,8})$/)?.[1] ?? "";
}

export function isImage(file: CloudFile) {
  if (file.kind !== "drive#file") return false;
  const named = nameExt(file.name);
  const field = String(file.extension || "").trim().toLowerCase().replace(/^\./, "");
  if (IMAGE_EXT.has(named) || IMAGE_EXT.has(field)) return true;
  const category = String(file.category || "").trim().toUpperCase();
  if (category === "IMAGE" || category === "PHOTO" || category === "PICTURE") return true;
  return String(file.mimeType || "").trim().toLowerCase().startsWith("image/");
}

export function isVideo(file: CloudFile) {
  if (file.kind !== "drive#file" || isImage(file)) return false;
  const named = nameExt(file.name);
  const field = String(file.extension || "").trim().toLowerCase().replace(/^\./, "");
  if (VIDEO_EXT.has(named) || VIDEO_EXT.has(field)) return true;
  if (String(file.category || "").trim().toUpperCase() === "VIDEO") return true;
  return String(file.mimeType || "").trim().toLowerCase().startsWith("video/");
}

export function formatBytes(size: number) {
  if (!Number.isFinite(size) || size <= 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = size;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

export function formatWhen(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
}

export function parseShare(raw: string) {
  const text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    const parts = url.pathname.split("/").filter(Boolean);
    const marker = parts.indexOf("s");
    if (marker >= 0 && parts[marker + 1]) {
      return {
        shareId: parts[marker + 1],
        parentId: parts[marker + 2] ?? "",
        passCode: url.searchParams.get("pass_code") ?? url.searchParams.get("pwd") ?? "",
      };
    }
  } catch {
    /* bare text */
  }
  const match = text.match(/\/s\/([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?/);
  if (!match?.[1]) return null;
  return { shareId: match[1], parentId: match[2] ?? "", passCode: "" };
}

export function quotaLabel(quota: { used: number; limit: number; unlimited: boolean } | null) {
  if (!quota) return "空間資訊讀取中";
  if (quota.unlimited) return `${formatBytes(quota.used)} · 不限`;
  if (!quota.limit) return formatBytes(quota.used);
  return `${formatBytes(quota.used)} / ${formatBytes(quota.limit)}`;
}
