// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { Folder, X } from "lucide-react";
import { pikpakThumb } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { useShelf } from "@/lib/shelf";
import { loadThumb, peekThumb } from "@/lib/thumb-cache";
import { onIdle } from "@/lib/library/idle";

export function SlideShow({ items, index, auto, onAuto, pace, onPace, onClose }) {
	const at = items.length ? ((index % items.length) + items.length) % items.length : 0;
	const shown = items[at];
	const [sizes, setSizes] = useState({});
	const [frame, setFrame] = useState({ w: 0, h: 0 });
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
	if (!shown) return null;
	return /* @__PURE__ */ jsxs("div", {
		className: "fixed inset-0 z-40 grid place-items-center bg-ink/40",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": "投影片",
		onClick: onClose,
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
				className: `flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${auto ? "border-brass bg-[#3a2e22]" : "border-line bg-[#26201b]"}`,
				children: /* @__PURE__ */ jsx("span", {
					className: `block size-5 rounded-full bg-[#f6f1e8] transition-transform duration-200 ${auto ? "translate-x-5" : "translate-x-0"}`
				})
			}), /* @__PURE__ */ jsx("span", {
				className: "flex rounded-full bg-[#26201b] p-0.5",
				children: [["fast", "快"], ["mid", "中"], ["slow", "慢"]].map(([id, name]) => /* @__PURE__ */ jsx("button", {
					type: "button",
					onClick: () => onPace(id),
					className: `h-7 rounded-full px-2.5 text-xs ${pace === id ? "border border-brass bg-[#3a2e22] font-semibold text-brass" : "text-mist"}`,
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
				},
				onClick: (event) => event.stopPropagation()
			}, `${itemIndex}-${item.src}`);
		}), /* @__PURE__ */ jsx("p", {
			className: "pointer-events-none absolute right-0 bottom-3 left-0 z-10 text-center text-sm text-ivory/80",
			children: `${shown.title || "圖片"} · ${at + 1} / ${items.length}`
		})]
	});
}

const thumbWait = [];
let thumbActive = 0;
function photoRemote(file) {
	if (!file?.thumbnailLink) return "";
	if (file.local) return file.thumbnailLink;
	return withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`);
}
export function PhotoFrame({ file }) {
	const remote = photoRemote(file);
	const [src, setSrc] = useState(() => peekThumb(file.id) || remote);
	useEffect(() => {
		const known = peekThumb(file.id);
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
	}, [file.id, remote]);
	return /* @__PURE__ */ jsx("img", {
		alt: file.name,
		src,
		decoding: "async",
		className: "max-h-[85vh] max-w-full rounded-card object-contain",
		onClick: (event) => event.stopPropagation()
	});
}
function thumbSlot() {
	if (thumbActive < 3) {
		thumbActive += 1;
		return Promise.resolve();
	}
	return new Promise((resolve) => thumbWait.push(resolve));
}
function thumbDone() {
	const next = thumbWait.shift();
	if (next) next();
	else thumbActive -= 1;
}
function thumbKey(url) {
	if (!url) return "";
	try {
		const parsed = new URL(url, "http://mythical.local");
		return parsed.searchParams.get("u") || url;
	} catch {
		return url;
	}
}
function readyThumb(url, id) {
	if (!url) return false;
	if (url.startsWith("blob:") || url.startsWith("data:")) return true;
	const known = peekThumb(id);
	return Boolean(known) && url === known;
}
function whenShown(node, run) {
	let stopIdle = () => {};
	const start = () => {
		stopIdle = onIdle(run, 280);
	};
	if (typeof IntersectionObserver !== "function") {
		start();
		return () => stopIdle();
	}
	const obs = new IntersectionObserver((entries) => {
		if (!entries.some((entry) => entry.isIntersecting)) return;
		obs.disconnect();
		start();
	}, { rootMargin: "80px" });
	obs.observe(node);
	return () => {
		obs.disconnect();
		stopIdle();
	};
}
async function decodeUrl(url) {
	if (!url || (!url.startsWith("blob:") && !url.startsWith("data:"))) return;
	try {
		const img = new Image();
		img.decoding = "async";
		img.src = url;
		if (img.decode) await img.decode();
	} catch {
		/* 解碼失敗就直接顯示 */
	}
}
export function FilmThumb({ id, remote, raw, alt, cloud, fade }) {
	const box = useRef(null);
	const [src, setSrc] = useState("");
	const tried = useRef(false);
	const usedAlt = useRef(false);
	const played = useRef(false);
	const fadeId = useRef(id);
	if (fadeId.current !== id) {
		fadeId.current = id;
		played.current = false;
	}
	function useAlt() {
		if (usedAlt.current || !alt || alt === raw) return false;
		usedAlt.current = true;
		const next = withAppPrefix(`/api/thumb?u=${encodeURIComponent(alt)}`);
		void loadThumb(id, next).then((url) => {
			if (url) setSrc(url);
		});
		return true;
	}
	async function fallback(stopped) {
		if (useAlt()) return;
		if (tried.current) return;
		tried.current = true;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		await thumbSlot();
		try {
			const result = await pikpakThumb({ data: { creds, fileId: id, skip: raw || "" } });
			if (result?.creds) useShelf.getState().setCreds(result.creds);
			if (stopped?.() || !result?.ok || !result.thumbnailLink || result.thumbnailLink === raw || result.thumbnailLink === alt) {
				if (!useAlt()) setSrc("");
				return;
			}
			const next = withAppPrefix(`/api/thumb?u=${encodeURIComponent(result.thumbnailLink)}`);
			const url = await loadThumb(id, next);
			if (!stopped?.() && url) setSrc(url);
			else if (!useAlt()) setSrc("");
		} catch {
			if (!useAlt()) setSrc("");
		} finally {
			thumbDone();
		}
	}
	useEffect(() => {
		const node = box.current;
		if (!node) return;
		let stop = false;
		const ctrl = new AbortController();
		tried.current = false;
		usedAlt.current = false;
		setSrc("");
		const cancel = whenShown(node, () => {
			void (async () => {
				const known = peekThumb(id);
				const url = known || (remote ? await loadThumb(id, remote, ctrl.signal) : "");
				if (stop) return;
				if (!url) {
					if (cloud) await fallback(() => stop);
					return;
				}
				await decodeUrl(url);
				if (!stop) setSrc(url);
			})();
		});
		return () => {
			stop = true;
			ctrl.abort();
			cancel();
		};
	}, [id, remote, cloud]);
	return /* @__PURE__ */ jsx("div", {
		ref: box,
		className: "h-full w-full bg-panel-2",
		children: src ? /* @__PURE__ */ jsx("img", {
			src,
			alt: "",
			decoding: "async",
			className: `h-full w-full object-cover ${fade && !played.current ? "cover-in" : ""}`,
			onLoad: () => {
				played.current = true;
			},
			onError: () => {
				if (!tried.current && cloud) {
					void fallback();
					return;
				}
				setSrc("");
			}
		}) : null
	});
}
export function FolderCover({ name, thumb, onFail }) {
	const remote = thumb ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(thumb)}`) : "";
	const id = thumb ? coverId(thumb) : "";
	const box = useRef(null);
	const [src, setSrc] = useState("");
	const failed = useRef(false);
	useEffect(() => {
		const node = box.current;
		failed.current = false;
		if (!remote || !node) {
			setSrc("");
			return;
		}
		let stop = false;
		const cancel = whenShown(node, () => {
			const known = id ? peekThumb(id) : "";
			if (known) {
				setSrc(known);
				return;
			}
			void loadThumb(id, remote).then((url) => {
				if (!stop && url) setSrc(url);
			});
		});
		return () => {
			stop = true;
			cancel();
		};
	}, [id, remote]);
	return /* @__PURE__ */ jsx("div", {
		ref: box,
		className: "relative grid h-full place-items-center bg-panel-2",
		children: src ? /* @__PURE__ */ jsx("img", {
			src,
			alt: "",
			decoding: "async",
			className: "cover-in absolute inset-0 h-full w-full object-cover",
			onError: () => {
				setSrc("");
				if (failed.current) return;
				failed.current = true;
				onFail?.();
			}
		}) : /* @__PURE__ */ jsx(Folder, { className: "size-10 text-brass" })
	});
}
function coverId(url) {
	try {
		return `cover:${new URL(url).pathname}`;
	} catch {
		return `cover:${url.slice(0, 160)}`;
	}
}
