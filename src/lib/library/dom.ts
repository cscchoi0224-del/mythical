type DirReader = {
  readEntries: (success: (entries: FsEntry[]) => void, error: (reason?: unknown) => void) => void;
};

type FsEntry = {
  isFile: boolean;
  isDirectory: boolean;
  file: (success: (file: File) => void, error: (reason?: unknown) => void) => void;
  createReader: () => DirReader;
};

function readEntry(item: DataTransferItem): FsEntry | null {
  if (item.kind !== "file") return null;
  const bag = item as unknown as { webkitGetAsEntry?: () => FsEntry | null };
  return bag.webkitGetAsEntry?.() ?? null;
}

export function placeMenu(
  x: number,
  y: number,
  viewportWidth = typeof window === "undefined" ? 1280 : window.innerWidth,
  viewportHeight = typeof window === "undefined" ? 800 : window.innerHeight,
) {
  const width = 240;
  const height = 480;
  const maxX = Math.max(8, viewportWidth - width - 8);
  const maxY = Math.max(8, viewportHeight - height - 8);
  const placedX = Math.min(Math.max(8, x), maxX);
  const placedY = Math.min(Math.max(8, y), maxY);
  const originX = Math.round(Math.max(0, Math.min(width, x - placedX)));
  const originY = Math.round(Math.max(0, Math.min(height, y - placedY)));
  return {
    x: placedX,
    y: placedY,
    origin: `${originX}px ${originY}px`,
  };
}

export function isTextField(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

export function textSelected() {
  const sel = typeof window === "undefined" ? null : window.getSelection();
  return Boolean(sel && !sel.isCollapsed && sel.toString().length);
}

export function wantsTextSelection(target: EventTarget | null) {
  const el = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  if (!el) return false;
  const node = el.closest(".select-text, p, h1, h2, h3, h4, h5, h6, label, li, code, pre");
  if (!node) return false;
  if (node.closest("button, a, [role='button']")) return false;
  return true;
}

export function keepTextMenu(event: { target: EventTarget | null }) {
  return isTextField(event.target) || textSelected();
}

export async function collectDrop(data: DataTransfer | null) {
  if (!data) return [];
  const entries = Array.from(data.items ?? [])
    .map((item) => readEntry(item))
    .filter((entry): entry is FsEntry => Boolean(entry));
  if (!entries.length) return Array.from(data.files);
  const files: File[] = [];
  const walk = async (entry: FsEntry) => {
    if (files.length >= 2e3) return;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));
      files.push(file);
      return;
    }
    if (!entry.isDirectory) return;
    const reader = entry.createReader();
    while (files.length < 2e3) {
      const batch = await new Promise<FsEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) break;
      for (const child of batch) await walk(child);
    }
  };
  for (const entry of entries) await walk(entry);
  return files;
}
