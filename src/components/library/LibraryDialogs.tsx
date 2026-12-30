import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { MoveList } from "@/components/library/MoveList";
import { useClosablePresence } from "@/hooks/useAnimatedPresence";
import { parseShare } from "@/lib/files";
import { arrange } from "@/lib/library/present";
import type { Crumb, LibraryFile } from "@/lib/library/types";
import { pikpakList, pikpakShareOpen } from "@/lib/pikpak/fns";
import { useShelf } from "@/lib/shelf";
import type { TagBook } from "@/lib/tags";

const LIST_LIMIT = 100;

export const NewFolderForm = memo(function NewFolderForm({
  initialName,
  busy,
  onSubmit,
  onCancel,
}: {
  initialName: string;
  busy: boolean;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialName);
  useEffect(() => {
    setValue(initialName);
  }, [initialName]);

  return (
    <form
      className="tab-pane-in flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value);
      }}
    >
      <input
        autoFocus
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }}
        aria-label="資料夾名稱"
        className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm sm:max-w-xs"
      />
      <button
        type="submit"
        disabled={busy}
        className="h-10 rounded-lg glass-select px-3 text-sm font-semibold text-brass disabled:opacity-60"
      >
        建立
      </button>
      <button
        type="button"
        className="h-10 rounded-lg border border-line px-3 text-sm"
        onClick={onCancel}
      >
        取消
      </button>
    </form>
  );
});

export const MoveDialog = memo(function MoveDialog({
  ids,
  currentParentId,
  inCurrentFolder,
  defaultSort,
  noteAuth,
  onClose,
  onConfirm,
}: {
  ids: string[];
  currentParentId: string;
  inCurrentFolder: boolean;
  defaultSort: string;
  noteAuth: (result: unknown) => void;
  onClose: () => void;
  onConfirm: (parentId: string) => void;
}) {
  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: "", name: "雲端" }]);
  const [folders, setFolders] = useState<LibraryFile[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { visible, requestClose } = useClosablePresence(onClose, 180);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  useEffect(() => {
    const parent = crumbs[crumbs.length - 1]?.id ?? "";
    const ctrl = new AbortController();
    const creds = useShelf.getState().creds;
    if (!creds) return;
    setFolders([]);
    setBusy(true);
    setError("");
    void (async () => {
      let current = creds;
      let token = "";
      let rows: LibraryFile[] = [];
      try {
        for (let page = 0; page < 4 && !ctrl.signal.aborted; page += 1) {
          const result = (await pikpakList({
            data: {
              creds: current,
              parentId: parent,
              scope: "folder",
              pages: 1,
              onlyFolders: true,
              order: "name asc",
              pageToken: token || undefined,
              limit: LIST_LIMIT,
              thumb: "none",
            },
            signal: ctrl.signal,
          })) as { ok?: boolean; message?: string; creds?: typeof current; files?: LibraryFile[]; nextPageToken?: string };
          if (ctrl.signal.aborted) return;
          noteAuth(result);
          if (!result.ok) {
            if (!rows.length) setError(result.message || "讀不到資料夾。");
            break;
          }
          if (result.creds) current = result.creds;
          rows = rows.concat((result.files ?? []).filter((file) => file.kind === "drive#folder"));
          token = result.nextPageToken || "";
          if (!token) break;
        }
        if (ctrl.signal.aborted) return;
        const blocked = new Set(ids);
        setFolders(rows.filter((file) => !blocked.has(file.id)));
      } catch (err) {
        if (ctrl.signal.aborted || (err instanceof Error && err.name === "AbortError")) return;
        setFolders([]);
        setError("讀不到資料夾。");
      } finally {
        if (!ctrl.signal.aborted) setBusy(false);
      }
    })();
    return () => {
      ctrl.abort();
    };
  }, [crumbs, ids, noteAuth]);

  const shown = useMemo(
    () => arrange(folders, query.trim().toLowerCase(), defaultSort || "new"),
    [defaultSort, folders, query],
  );
  const targetId = crumbs[crumbs.length - 1]?.id ?? "";

  return (
    <div
      className={`modal-backdrop fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4${visible ? " is-on" : ""}`}
      role="dialog"
      aria-modal="true"
      onMouseDown={requestClose}
    >
      <div
        className={`modal-panel flex max-h-[min(32rem,80vh)] w-full max-w-md flex-col rounded-card border border-line bg-panel p-5${visible ? " is-on" : ""}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p>移動 {ids.length} 個項目</p>
        <div className="mt-3 flex flex-wrap items-center gap-1 text-sm">
          {crumbs.map((crumb, index) => (
            <Fragment key={`${crumb.id}:${index}`}>
              {index ? <span className="text-mist">/</span> : null}
              <button
                type="button"
                className="rounded px-1 text-left hover:text-brass"
                onClick={() => {
                  setQuery("");
                  setCrumbs((current) => current.slice(0, index + 1));
                }}
              >
                {crumb.name}
              </button>
            </Fragment>
          ))}
        </div>
        {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
        <MoveList
          className="mt-3 min-h-40 flex-1 overflow-y-auto rounded-lg border border-line"
          folders={shown}
          busy={busy && !folders.length}
          empty={query.trim() ? "沒有符合的資料夾。" : "沒有子資料夾。可以移到這裡。"}
          onOpen={(folder) => {
            setQuery("");
            setCrumbs((current) => [...current, { id: folder.id, name: folder.name }]);
          }}
        />
        <div className="mt-4 flex items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-mist" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜尋"
              aria-label="搜尋資料夾"
              className="h-11 w-full rounded-lg border border-line bg-ink pr-3 pl-9 text-sm outline-none"
            />
          </label>
          <button
            type="button"
            className="h-11 shrink-0 rounded-lg border border-line px-4 text-sm"
            onClick={requestClose}
          >
            取消
          </button>
          <button
            type="button"
            className="h-11 shrink-0 rounded-lg glass-select px-4 text-sm font-semibold text-brass disabled:opacity-40"
            disabled={busy || (inCurrentFolder && targetId === currentParentId)}
            onClick={() => onConfirm(targetId)}
          >
            移到這裡
          </button>
        </div>
      </div>
    </div>
  );
});

export const TagDetailDialog = memo(function TagDetailDialog({
  detail,
  tagBook,
  noteSlot,
  onSave,
  onDelete,
  onClose,
}: {
  detail: { kind: "type" | "tag"; id: string };
  tagBook: TagBook;
  noteSlot: ReactNode;
  onSave: (nextName: string) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const detailTag = detail.kind === "tag" ? tagBook.tags.find((tag) => tag.id === detail.id) ?? null : null;
  const detailType = detail.kind === "type"
    ? tagBook.types.find((type) => type.id === detail.id) ?? null
    : tagBook.types.find((type) => type.id === detailTag?.typeId) ?? null;

  const initialName = detailTag?.name ?? detailType?.name ?? "";
  const [value, setValue] = useState(initialName);
  const { visible, requestClose } = useClosablePresence(onClose, 180);

  useEffect(() => {
    setValue(initialName);
  }, [detail.kind, detail.id, initialName]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const filmCount = useMemo(() => {
    if (detailTag) return tagBook.films.filter((film) => film.tagIds.includes(detailTag.id)).length;
    const typeTagIds = new Set(tagBook.tags.filter((tag) => tag.typeId === detail.id).map((tag) => tag.id));
    return tagBook.films.filter((film) => film.tagIds.some((id) => typeTagIds.has(id))).length;
  }, [detail.id, detailTag, tagBook]);

  if (!detailType && !detailTag) return null;

  return (
    <div
      className={`modal-backdrop fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4${visible ? " is-on" : ""}`}
      role="dialog"
      aria-modal="true"
      onMouseDown={requestClose}
    >
      <form
        className={`modal-panel w-full max-w-sm rounded-card border border-line bg-panel p-5${visible ? " is-on" : ""}`}
        onMouseDown={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          onSave(value);
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">{detail.kind === "type" ? "類型詳情" : "標籤詳情"}</h2>
          <button
            type="button"
            className="grid size-11 place-items-center"
            aria-label="關閉"
            onClick={requestClose}
          >
            <X />
          </button>
        </div>
        {detailTag ? <p className="mb-3 text-sm text-mist">類型 {detailType?.name || ""}</p> : null}
        <input
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={detail.kind === "type" ? "類型名稱" : "標籤名稱"}
          className="h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm"
        />
        <p className="mt-3 text-sm text-mist">
          {filmCount} 部影片{detail.kind === "type" ? "。刪除類型會一併刪掉下面的標籤。" : ""}
        </p>
        {noteSlot}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            className="h-11 rounded-lg px-3 text-sm text-danger"
            onClick={onDelete}
          >
            {detail.kind === "type" ? "刪除類型" : "刪除標籤"}
          </button>
          <button
            type="submit"
            className="h-11 rounded-lg glass-select px-4 text-sm font-semibold text-brass"
          >
            儲存名稱
          </button>
        </div>
      </form>
    </div>
  );
});

type ShareSession = {
  shareId: string;
  passCodeToken: string;
  files: LibraryFile[];
};

export const ShareDrawer = memo(function ShareDrawer({
  open,
  trigger,
  noteAuth,
  onNote,
  onOpenFile,
  onSaveFiles,
  onClose,
}: {
  open: boolean;
  trigger: { raw: string; nonce: number } | null;
  noteAuth: (result: unknown) => void;
  onNote: (msg: string) => void;
  onOpenFile: (file: LibraryFile) => void;
  onSaveFiles: (shareId: string, passCodeToken: string, ids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(open);
  const [on, setOn] = useState(false);
  const [link, setLink] = useState("");
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<ShareSession | null>(null);
  const lastTrigger = useRef(0);

  useEffect(() => {
    if (!open) {
      setOn(false);
      const timer = window.setTimeout(() => setMounted(false), 290);
      return () => window.clearTimeout(timer);
    }
    setMounted(true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  useEffect(() => {
    if (!open || !mounted) return;
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setOn(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [mounted, open]);

  const openShare = useCallback(async (raw?: string) => {
    const text = typeof raw === "string" ? raw : link;
    const parsed = parseShare(text) || (/^[A-Za-z0-9_-]{8,}$/.test(text.trim()) ? {
      shareId: text.trim(),
      parentId: "",
      passCode: "",
    } : null);
    if (!parsed) {
      setError("這不是分享代碼。");
      onNote("這不是分享代碼。");
      return;
    }
    if (typeof raw === "string") setLink(text);
    const creds = useShelf.getState().creds;
    if (!creds) return;
    setBusy(true);
    setError("");
    try {
      const result = (await pikpakShareOpen({
        data: {
          creds,
          shareId: parsed.shareId,
          passCode: pass || parsed.passCode,
          parentId: parsed.parentId,
        },
      })) as { ok?: boolean; message?: string; passCodeToken?: string; files?: LibraryFile[] };
      noteAuth(result);
      if (!result.ok || !result.passCodeToken) {
        setError(result.message || "分享連結打不開。");
        return;
      }
      setSession({
        shareId: parsed.shareId,
        passCodeToken: result.passCodeToken,
        files: result.files ?? [],
      });
    } catch {
      setError("分享連結打不開。");
    } finally {
      setBusy(false);
    }
  }, [link, noteAuth, onNote, pass]);

  useEffect(() => {
    if (!trigger || trigger.nonce === lastTrigger.current) return;
    lastTrigger.current = trigger.nonce;
    void openShare(trigger.raw);
  }, [openShare, trigger]);

  if (!mounted) return null;

  return (
    <div
      className={`drawer-veil fixed inset-0 z-30 flex justify-end bg-ink/70 backdrop-blur-xs ${on ? "is-on" : ""}`}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        className="hidden flex-1 sm:block"
        aria-label="關閉"
        onClick={onClose}
      />
      <aside className={`drawer-sheet surface-highlight flex h-full w-full flex-col border-l border-line/70 bg-panel/85 shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl sm:max-w-md ${on ? "is-on" : ""}`}>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/60 px-5 py-4">
          <div>
            <h2 className="font-display text-xl tracking-wide text-ivory">分享</h2>
            <p className="mt-0.5 text-xs text-mist">貼上 PikPak 分享連結或代碼即可預覽並儲存</p>
          </div>
          <button
            type="button"
            className="grid size-9 shrink-0 place-items-center rounded-xl glass-chip text-mist hover:text-ivory"
            aria-label="關閉"
            onClick={onClose}
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div className="surface-highlight space-y-3 rounded-2xl border border-line/70 bg-panel-2/45 p-3.5">
            <textarea
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="貼上分享連結或分享代碼…"
              className="h-24 w-full resize-none rounded-xl border border-line/70 bg-ink/60 p-3 text-sm text-ivory placeholder:text-faint outline-none transition-[border-color,box-shadow,background-color] duration-200 focus:border-brass/75 focus:bg-ink/80 focus:shadow-[0_0_0_1.5px_rgba(212,161,90,0.35),0_0_18px_rgba(212,161,90,0.16)]"
            />
            <div className="flex gap-2">
              <input
                value={pass}
                onChange={(event) => setPass(event.target.value)}
                placeholder="提取碼（如有）"
                className="h-11 min-w-0 flex-1 rounded-xl border border-line/70 bg-ink/60 px-3.5 text-sm text-ivory placeholder:text-faint outline-none transition-[border-color,box-shadow,background-color] duration-200 focus:border-brass/75 focus:bg-ink/80 focus:shadow-[0_0_0_1.5px_rgba(212,161,90,0.35),0_0_18px_rgba(212,161,90,0.16)]"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void openShare()}
                className="h-11 shrink-0 rounded-xl glass-select px-5 text-sm font-semibold text-brass disabled:opacity-40"
              >
                {busy ? "打開中…" : "打開"}
              </button>
            </div>
            {error ? (
              <p className="rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-xs text-danger">
                {error}
              </p>
            ) : null}
          </div>
          {session ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs tabular-nums text-mist">
                  共 {session.files.length} 個檔案
                </span>
                <button
                  type="button"
                  className="inline-flex h-8 items-center rounded-full glass-select px-3.5 text-xs font-semibold text-brass"
                  onClick={() => void onSaveFiles(session.shareId, session.passCodeToken, session.files.map((file) => file.id))}
                >
                  全部儲存
                </button>
              </div>
              <div className="space-y-2">
                {session.files.map((file) => (
                  <div
                    key={file.id}
                    className="surface-highlight flex items-center justify-between gap-3 rounded-xl border border-line/70 bg-panel-2/45 px-3.5 py-2.5 transition-colors duration-200 hover:border-brass/45"
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm text-ivory hover:text-brass"
                      onClick={() => onOpenFile(file)}
                    >
                      {file.name}
                    </button>
                    <button
                      type="button"
                      className="h-8 shrink-0 rounded-lg glass-chip px-3 text-xs font-medium text-brass hover:border-brass/50"
                      onClick={() => void onSaveFiles(session.shareId, session.passCodeToken, [file.id])}
                    >
                      儲存
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
});
