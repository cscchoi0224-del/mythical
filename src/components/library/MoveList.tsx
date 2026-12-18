import { Folder } from "lucide-react";
import { VirtualRows } from "@/components/virtual-rows";

type FolderRow = { id: string; name: string };

export function MoveList({
  className,
  folders,
  busy,
  empty,
  onOpen,
}: {
  className: string;
  folders: FolderRow[];
  busy: boolean;
  empty: string;
  onOpen: (folder: FolderRow) => void;
}) {
  if (busy || !folders.length) {
    return (
      <div className={className}>
        <p className="px-3 py-8 text-center text-sm text-mist">{busy ? "讀取中…" : empty}</p>
      </div>
    );
  }
  return (
    <VirtualRows
      className={className}
      items={folders}
      estimate={44}
      overscan={8}
      getKey={(folder) => folder.id}
      render={(folder) => (
        <button
          type="button"
          className="flex h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-panel-2"
          onClick={() => onOpen(folder)}
        >
          <Folder className="size-4 shrink-0 text-brass" />
          <span className="truncate">{folder.name}</span>
        </button>
      )}
    />
  );
}
