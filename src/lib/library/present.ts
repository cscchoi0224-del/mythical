import { labelFor, namesFor, type TagBook } from "@/lib/tags";
import type { ListedFile } from "@/lib/library/types";

export type CachedPage<T> = { files: T[]; done: boolean };

export function orderOf(sort: string) {
  if (sort === "name") return "name asc";
  if (sort === "size") return "size desc";
  return "modified_time desc";
}

export function arrange<T extends ListedFile>(list: T[], needle: string, sort: string): T[] {
  const filtered = list.filter((file) => {
    if (!needle) return true;
    if (file.name.toLowerCase().includes(needle)) return true;
    return String(file.tagNames || "").toLowerCase().includes(needle);
  });
  const rank = (file: T) => (file.kind === "drive#folder" ? 0 : 1);
  return filtered.slice().sort((a, b) => {
    const folder = rank(a) - rank(b);
    if (folder) return folder;
    if (sort === "name") {
      return a.name.localeCompare(b.name, "zh-Hant", { numeric: true, sensitivity: "base" });
    }
    if (sort === "size") return b.size - a.size;
    return b.modifiedTime.localeCompare(a.modifiedTime);
  });
}

export function applyHand<T extends { id: string }>(list: T[], order: string[] | undefined): T[] {
  if (!Array.isArray(order) || !order.length) return list;
  const byId = new Map(list.map((file) => [file.id, file]));
  const used = new Set<string>();
  const next: T[] = [];
  for (const id of order) {
    const file = byId.get(id);
    if (!file || used.has(id)) continue;
    used.add(id);
    next.push(file);
  }
  for (const file of list) if (!used.has(file.id)) next.push(file);
  return next;
}

export function mergeFiles<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  if (!current.length) return incoming;
  const seen = new Set(current.map((file) => file.id));
  const next = current.slice();
  for (const file of incoming) {
    if (seen.has(file.id)) continue;
    seen.add(file.id);
    next.push(file);
  }
  return next;
}

export function rowCount(size: string) {
  if (size === "sm") return 10;
  if (size === "md") return 8;
  return 6;
}

export function enrichFiles<T extends { id: string; thumbnailLink?: string; thumbAlt?: string }>(
  prevFiles: T[],
  incoming: T[],
): T[] {
  const byId = new Map(incoming.map((file) => [file.id, file]));
  const seen = new Set<string>();
  const merged = prevFiles.map((file) => {
    seen.add(file.id);
    const next = byId.get(file.id);
    if (!next) return file;
    return {
      ...file,
      ...next,
      thumbnailLink: next.thumbnailLink || file.thumbnailLink,
      thumbAlt: next.thumbAlt || file.thumbAlt,
    };
  });
  for (const file of incoming) if (!seen.has(file.id)) merged.push(file);
  return merged;
}

export function publishList<T extends { id: string; thumbnailLink?: string; thumbAlt?: string }>(
  cache: Map<string, CachedPage<T>>,
  key: string,
  incoming: T[],
  done: boolean,
): T[] {
  const prev = cache.get(key);
  const files = prev && !done && incoming.length < prev.files.length ? enrichFiles(prev.files, incoming) : incoming;
  if (!cache.has(key) && cache.size >= 48) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, {
    files,
    done: done || Boolean(prev?.done && files === prev.files),
  });
  return files;
}

export function snapKey(snap: {
  view: string;
  crumbs: { id: string }[];
  pinCrumbs: { id: string }[];
  localCrumbs?: { id: string }[];
}) {
  return `${snap.view}|${snap.crumbs.map((crumb) => crumb.id).join("/")}|${snap.pinCrumbs.map((crumb) => crumb.id).join("/")}|${(snap.localCrumbs || []).map((crumb) => crumb.id).join("/")}`;
}

export function presentFiles<T extends ListedFile>(
  list: T[],
  book: TagBook,
  view: string,
  pickedTags: string[] | null | undefined,
  query: string,
  sort: string,
): Array<T & { tagLabel: string; tagNames: string }> {
  const needle = query.trim().toLowerCase();
  const decorated = list.map((file) => ({
    ...file,
    tagLabel: labelFor(book, file),
    tagNames: namesFor(book, file),
  }));
  if (view !== "tags") return arrange(decorated, needle, sort);
  const wanted = (pickedTags || []).filter((id) => book.tags.some((tag) => tag.id === id));
  const matched = decorated.filter((file) => {
    const names = String(file.tagNames || "").toLowerCase();
    if (needle && !file.name.toLowerCase().includes(needle) && !names.includes(needle)) return false;
    const ids = file.tagIds || [];
    return !wanted.length || wanted.every((id) => ids.includes(id));
  });
  return arrange(matched, "", sort);
}

export function isStarredFile(
  file: { id: string; starred?: boolean },
  override: Record<string, boolean>,
  book: Record<string, boolean>,
  view: string,
) {
  if (file.id in override) return override[file.id];
  if (file.id in book) return book[file.id];
  return Boolean(file.starred) || view === "star";
}
