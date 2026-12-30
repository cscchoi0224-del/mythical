import { useRef } from "react";
import { useAnimatedPresence } from "@/hooks/useAnimatedPresence";

type SelectionBarProps = {
  open?: boolean;
  count: number;
  copyDisabled: boolean;
  cutDisabled: boolean;
  pasteDisabled: boolean;
  moveDisabled: boolean;
  starLabel: string;
  showPin: boolean;
  downloadDisabled: boolean;
  tagDisabled: boolean;
  deleteDisabled: boolean;
  deleteLabel?: string;
  restoreLabel?: string;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onMove: () => void;
  onStar: () => void;
  onPin: () => void;
  onDownload: () => void;
  onTag: () => void;
  onDelete: () => void;
  onRestore?: () => void;
  onClear: () => void;
};

export function SelectionBar({
  open = true,
  count,
  copyDisabled,
  cutDisabled,
  pasteDisabled,
  moveDisabled,
  starLabel,
  showPin,
  downloadDisabled,
  tagDisabled,
  deleteDisabled,
  deleteLabel = "刪除",
  restoreLabel = "",
  onCopy,
  onCut,
  onPaste,
  onMove,
  onStar,
  onPin,
  onDownload,
  onTag,
  onDelete,
  onRestore,
  onClear,
}: SelectionBarProps) {
  const { mounted, visible } = useAnimatedPresence(open, 180);
  const lastCountRef = useRef(count);
  if (count > 0 || open) lastCountRef.current = count;
  const shownCount = open ? count : lastCountRef.current;

  if (!mounted) return null;

  return (
    <div className={`selection-dock-wrap pointer-events-none flex justify-center${visible ? " is-on" : ""}`}>
      <div data-selection-keep="" className="selection-dock">
        <span className="inline-flex items-center px-1.5 font-medium text-brass">
          <span key={shownCount} className="selection-count-pop">
            {shownCount}
          </span>
          <span className="ml-1 text-ivory">個</span>
        </span>
        <button type="button" className="h-9 px-2" disabled={copyDisabled} onClick={onCopy}>
          複製
        </button>
        <button type="button" className="h-9 px-2" disabled={cutDisabled} onClick={onCut}>
          剪下
        </button>
        <button type="button" className="h-9 px-2" disabled={pasteDisabled} onClick={onPaste}>
          貼上
        </button>
        <button type="button" className="h-9 px-2" disabled={moveDisabled} onClick={onMove}>
          移動
        </button>
        {starLabel ? (
          <button type="button" className="h-9 px-2" onClick={onStar}>
            {starLabel}
          </button>
        ) : null}
        {showPin ? (
          <button type="button" className="h-9 px-2" onClick={onPin}>
            加入常用
          </button>
        ) : null}
        <button type="button" className="h-9 px-2" disabled={downloadDisabled} onClick={onDownload}>
          下載
        </button>
        <button type="button" className="h-9 px-2" disabled={tagDisabled} onClick={onTag}>
          標籤
        </button>
        {restoreLabel ? (
          <button type="button" className="h-9 px-2" onClick={onRestore}>
            {restoreLabel}
          </button>
        ) : null}
        <button type="button" className="h-9 px-2 text-danger" disabled={deleteDisabled} onClick={onDelete}>
          {deleteLabel}
        </button>
        <button type="button" className="ml-auto h-9 px-2" onClick={onClear}>
          取消選取
        </button>
      </div>
    </div>
  );
}
