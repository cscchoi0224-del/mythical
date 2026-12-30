// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { X } from "lucide-react";
import { isMobileGateway } from "@/lib/mobile-client";
import { withAppPrefix } from "@/lib/prefix";
import { loadThumb, peekThumb } from "@/lib/thumb-cache";

export function SlideShow({ items, index, auto, onAuto, pace, onPace, onClose, onStep }) {
	const at = items.length ? ((index % items.length) + items.length) % items.length : 0;
	const shown = items[at];
	const [sizes, setSizes] = useState({});
	const [frame, setFrame] = useState({ w: 0, h: 0 });
	const stage = useRef(null);
	const wheelAt = useRef(0);
	useEffect(() => {
		const measure = () => setFrame({ w: window.innerWidth, h: window.innerHeight });
		measure();
		window.addEventListener("resize", measure);
		return () => window.removeEventListener("resize", measure);
	}, []);
	useEffect(() => {
		const onKey = (event) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);
	useEffect(() => {
		const node = stage.current;
		if (!node || !onStep) return;
		const onWheel = (event) => {
			event.preventDefault();
			const now = Date.now();
			if (now - wheelAt.current < 280) return;
			const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
			if (!delta) return;
			wheelAt.current = now;
			onStep(delta > 0 ? 1 : -1);
		};
		node.addEventListener("wheel", onWheel, { passive: false });
		return () => node.removeEventListener("wheel", onWheel);
	}, [onStep]);
	if (!shown) return null;
	return /* @__PURE__ */ jsxs("div", {
		ref: stage,
		className: "fixed inset-0 z-40 grid place-items-center bg-ink/40",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "投影片",
		onClick: (event) => {
			if (event.button !== 0 || !onStep) return;
			onStep(event.clientX < window.innerWidth / 2 ? -1 : 1);
		},
		children: [/* @__PURE__ */ jsxs("div", {
			className: "absolute top-3 right-3 z-10 flex items-center gap-2",
			onClick: (event) => event.stopPropagation(),
			children: [/* @__PURE__ */ jsx("span", {
				className: "text-sm text-ivory",
				children: "自動下一張"
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				role: "switch",
				"aria-checked": auto,
				"aria-label": "自動下一張",
				onClick: () => onAuto(!auto),
				className: `flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${auto ? "glass-select" : "border-line bg-[#26201b]"}`,
				children: /* @__PURE__ */ jsx("span", {
					className: `block size-5 rounded-full bg-[#f6f1e8] transition-transform duration-200 ${auto ? "translate-x-5" : "translate-x-0"}`
				})
			}), /* @__PURE__ */ jsx("span", {
				className: "flex rounded-full bg-[#26201b] p-0.5",
				children: [["fast", "快"], ["mid", "中"], ["slow", "慢"]].map(([id, name]) => /* @__PURE__ */ jsx("button", {
					type: "button",
					onClick: () => onPace(id),
					className: `h-7 rounded-full px-2.5 text-xs ${pace === id ? "glass-select font-semibold text-brass" : "text-mist"}`,
					children: name
				}, id))
			}), /* @__PURE__ */ jsx("button", {
				type: "button",
				className: "grid size-11 place-items-center text-ivory",
				"aria-label": "關閉",
				onClick: onClose,
				children: /* @__PURE__ */ jsx(X, { className: "size-5" })
			})]
		}), items.map((item, itemIndex) => {
			const size = sizes[itemIndex];
			const box = size && frame.w && frame.h ? (() => {
				const scale = Math.min(frame.w / size.w, frame.h / size.h);
				return { width: Math.max(1, Math.floor(size.w * scale)), height: Math.max(1, Math.floor(size.h * scale)) };
			})() : { width: "100vw", height: "auto", maxHeight: "100dvh" };
			return /* @__PURE__ */ jsx("img", {
				alt: itemIndex === at ? item.title || "" : "",
				src: item.src,
				className: "col-start-1 row-start-1 object-contain",
				style: {
					...box,
					opacity: itemIndex === at ? 1 : 0,
					transition: "opacity 500ms ease",
					pointerEvents: itemIndex === at ? "auto" : "none"
				},
				onLoad: (event) => {
					const img = event.currentTarget;
					if (!img.naturalWidth || sizes[itemIndex]) return;
					setSizes((current) => current[itemIndex] ? current : { ...current, [itemIndex]: { w: img.naturalWidth, h: img.naturalHeight } });
				}
			}, `${itemIndex}-${item.src}`);
		}), /* @__PURE__ */ jsx("p", {
			className: "pointer-events-none absolute right-0 bottom-3 left-0 z-10 text-center text-sm text-ivory/80",
			children: `${shown.title || "圖片"} · ${at + 1} / ${items.length}`
		})]
	});
}

const BROWSER_IMAGE = new Set(["jpg", "jpeg", "jfif", "png", "gif", "webp", "bmp", "avif"]);

function localFullImageUrl(file) {
	if (!file?.local || !file?.localPath) return "";
	const ext = String(file.name || file.localPath).toLowerCase().match(/\.([a-z0-9]{2,8})$/)?.[1] || "";
	if (!BROWSER_IMAGE.has(ext)) return "";
	const version = `${file.size || 0}-${file.modifiedTime || ""}`;
	if (isMobileGateway()) {
		return `/api/mobile/local/image?p=${encodeURIComponent(file.localPath)}&v=${encodeURIComponent(version)}`;
	}
	return withAppPrefix(`/api/local-image?p=${encodeURIComponent(file.localPath)}&v=${encodeURIComponent(version)}`);
}

function photoRemote(file) {
	if (file?.local) {
		return localFullImageUrl(file) || file.thumbnailLink || "";
	}
	if (!file?.thumbnailLink) return "";
	return withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`);
}
export function PhotoFrame({ file }) {
	const remote = photoRemote(file);
	const initial = file?.local
		? (file.thumbnailLink || remote)
		: (peekThumb(file.id, remote) || remote);
	const [src, setSrc] = useState(initial);
	useEffect(() => {
		if (file?.local) {
			if (!remote) {
				setSrc("");
				return;
			}
			if (!file.thumbnailLink || file.thumbnailLink === remote) {
				setSrc(remote);
				return;
			}
			setSrc(file.thumbnailLink);
			let stop = false;
			const full = new Image();
			full.decoding = "async";
			full.onload = () => {
				if (!stop) setSrc(remote);
			};
			full.src = remote;
			return () => {
				stop = true;
			};
		}
		const known = peekThumb(file.id, remote);
		if (known) {
			setSrc(known);
			return;
		}
		setSrc(remote);
		if (!remote) return;
		let stop = false;
		loadThumb(file.id, remote).then((url) => {
			if (!stop && url) setSrc(url);
		});
		return () => {
			stop = true;
		};
	}, [file.id, file.local, file.thumbnailLink, remote]);
	return /* @__PURE__ */ jsx("img", {
		alt: file.name,
		src,
		decoding: "async",
		className: "max-h-[85vh] max-w-full rounded-card object-contain",
		onClick: (event) => event.stopPropagation()
	});
}
