// @ts-nocheck
import { jsx, jsxs } from "react/jsx-runtime";
import { X } from "lucide-react";
import { withAppPrefix } from "@/lib/prefix";

export function WebPlayer({ items, index, onIndex, onClose }) {
	const item = items[index];
	if (!item) return null;
	const src = item.blob ? item.url : withAppPrefix(`/api/media?u=${encodeURIComponent(item.url)}`);
	return /* @__PURE__ */ jsxs("div", {
		className: "fixed inset-0 z-40 flex flex-col bg-ink",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": item.title || "播放",
		children: [/* @__PURE__ */ jsxs("div", {
			className: "flex items-center justify-between gap-3 px-4 py-3",
			children: [/* @__PURE__ */ jsx("p", {
				className: "min-w-0 truncate text-sm text-ivory",
				children: item.title || "影片"
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "grid size-11 shrink-0 place-items-center rounded-lg text-ivory",
				"aria-label": "關閉",
				onClick: onClose,
				children: /* @__PURE__ */ jsx(X, { className: "size-5" })
			})]
		}), /* @__PURE__ */ jsx("video", {
			key: src,
			src,
			controls: true,
			autoPlay: true,
			playsInline: true,
			className: "min-h-0 w-full flex-1 bg-black",
			onWheel: (event) => {
				const video = event.currentTarget;
				if (!video.duration || !Number.isFinite(video.duration)) return;
				event.preventDefault();
				const delta = event.deltaY || event.deltaX;
				if (!delta) return;
				const scale = Math.min(8, Math.max(0.2, Math.abs(delta) / 100));
				const step = Math.sign(delta) * 5 * scale;
				video.currentTime = Math.min(video.duration, Math.max(0, (video.currentTime || 0) + step));
			},
			onEnded: () => {
				if (index + 1 < items.length) onIndex(index + 1);
			}
		}), items.length > 1 ? /* @__PURE__ */ jsxs("div", {
			className: "flex items-center gap-2 px-4 py-3",
			children: [/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40",
				disabled: index <= 0,
				onClick: () => onIndex(index - 1),
				children: "上一支"
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40",
				disabled: index + 1 >= items.length,
				onClick: () => onIndex(index + 1),
				children: "下一支"
			}), /* @__PURE__ */ jsx("p", {
				className: "text-sm text-mist",
				children: `${index + 1} / ${items.length}`
			})]
		}) : null]
	});
}
