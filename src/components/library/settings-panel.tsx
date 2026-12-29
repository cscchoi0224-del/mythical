// @ts-nocheck
import { useEffect, useState } from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import { ChevronRight, LogOut } from "lucide-react";
import { clearDownloadDir, clearDownloadPath, chooseDownloadPlace, readDownloadDir, readDownloadPath } from "@/lib/download-manager";
import { quotaLabel } from "@/lib/files";
import { pikpakList } from "@/lib/pikpak/fns";
import { useShelf } from "@/lib/shelf";
import { GrokLink } from "@/components/library/grok-link";
import { AiSubtitleSetting } from "@/components/library/AiSubtitleSheet";
import { PictureSettings } from "@/components/library/PictureSettings";

function Fold({ title, open, onToggle, children }) {
	return /* @__PURE__ */ jsxs("section", {
		className: "overflow-hidden rounded-lg border border-line",
		children: [/* @__PURE__ */ jsxs("button", {
			type: "button",
			className: "flex w-full items-center gap-2 px-3 text-left",
			"aria-expanded": open,
			onClick: onToggle,
			children: [/* @__PURE__ */ jsx("span", {
				className: "min-w-0 flex-1 py-3 font-semibold text-ivory",
				children: title
			}), /* @__PURE__ */ jsx(ChevronRight, { className: `fold-chevron size-4 ${open ? "is-open" : ""}` })]
		}), /* @__PURE__ */ jsx("div", {
			className: `fold-body ${open ? "is-open" : ""}`,
			children: /* @__PURE__ */ jsx("div", {
				className: "fold-body-inner",
				children: /* @__PURE__ */ jsx("div", {
					className: "space-y-4 border-t border-line px-3 py-3",
					children
				})
			})
		})]
	});
}
function SaveFolderSetting() {
	const saveFolder = useShelf((s) => s.saveFolder);
	const setSaveFolder = useShelf((s) => s.setSaveFolder);
	const [open, setOpen] = useState(false);
	const [crumbs, setCrumbs] = useState([{ id: "", name: "雲端" }]);
	const [folders, setFolders] = useState([]);
	const [error, setError] = useState("");
	const at = crumbs[crumbs.length - 1] ?? { id: "", name: "雲端" };
	async function openAt(next) {
		setCrumbs(next);
		setOpen(true);
		setError("");
		const creds = useShelf.getState().creds;
		if (!creds) {
			setFolders([]);
			setError("請先登入。");
			return;
		}
		const result = await pikpakList({ data: {
			creds,
			parentId: next[next.length - 1]?.id ?? "",
			scope: "folder",
			onlyFolders: true,
			limit: 100,
			pages: 1,
			order: "name asc"
		} });
		if (result?.creds) useShelf.getState().setCreds(result.creds);
		if (!result?.ok) {
			setFolders([]);
			setError(result?.message || "讀不到資料夾。");
			return;
		}
		setFolders((result.files || []).filter((file) => file.kind === "drive#folder"));
	}
	return /* @__PURE__ */ jsxs("div", {
		className: "space-y-2",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "flex items-center gap-2",
				children: [
					/* @__PURE__ */ jsxs("p", {
						className: "min-w-0 flex-1 truncate text-mist",
						children: ["預設保存資料夾 ", /* @__PURE__ */ jsx("span", { className: "text-ivory", children: saveFolder?.name || "未設定" })]
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "h-9 shrink-0 rounded-lg border border-line px-3 text-ivory",
						onClick: () => void openAt(crumbs),
						children: "選擇"
					}),
					saveFolder ? /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "h-9 shrink-0 rounded-lg border border-line px-3 text-ivory",
						onClick: () => setSaveFolder(null),
						children: "清除"
					}) : null
				]
			}),
			open ? /* @__PURE__ */ jsxs("div", {
				className: "rounded-lg border border-line p-2",
				children: [
					/* @__PURE__ */ jsx("div", {
						className: "mb-2 flex flex-wrap gap-2 text-xs text-mist",
						children: crumbs.map((crumb, index) => /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "underline",
							onClick: () => void openAt(crumbs.slice(0, index + 1)),
							children: crumb.name
						}, crumb.id || "root"))
					}),
					error ? /* @__PURE__ */ jsx("p", { className: "text-xs text-danger", children: error }) : null,
					/* @__PURE__ */ jsx("div", {
						className: "max-h-48 space-y-1 overflow-y-auto",
						children: folders.length ? folders.map((folder) => /* @__PURE__ */ jsx("button", {
							type: "button",
							className: "flex h-9 w-full items-center rounded-md px-2 text-left text-ivory hover:bg-mist",
							onClick: () => void openAt([...crumbs, { id: folder.id, name: folder.name }]),
							children: folder.name
						}, folder.id)) : /* @__PURE__ */ jsx("p", { className: "px-2 py-2 text-xs text-mist", children: "沒有子資料夾。" })
					}),
					/* @__PURE__ */ jsx("button", {
						type: "button",
						className: "mt-2 h-9 w-full rounded-lg glass-select font-semibold text-brass",
						onClick: () => {
							setSaveFolder(at.id ? { id: at.id, name: at.name } : null);
							setOpen(false);
						},
						children: at.id ? `設為「${at.name}」` : "改回雲端根目錄"
					})
				]
			}) : null
		]
	});
}
export function Settings({ quota, startOpen = false, onLogout }) {
	const username = useShelf((s) => s.username);
	const theme = useShelf((s) => s.theme);
	const setTheme = useShelf((s) => s.setTheme);
	const defaultSort = useShelf((s) => s.defaultSort);
	const setDefaultSort = useShelf((s) => s.setDefaultSort);
	const openHdr = useShelf((s) => s.openHdr);
	const pictureEnabled = useShelf((s) => s.pictureEnabled !== false);
	const nvidiaHdr = useShelf((s) => s.nvidiaHdr);
	const fullscreen = useShelf((s) => s.fullscreen);
	const closeOnEnd = useShelf((s) => s.closeOnEnd);
	const autoplay = useShelf((s) => s.autoplay);
	const interpolate = useShelf((s) => s.interpolate);
	const renderer = useShelf((s) => s.renderer);
	const gpuApi = useShelf((s) => s.gpuApi);
	const set = useShelf;
	const [downloadDir, setDownloadDir] = useState("");
	const logout = useShelf((s) => s.logout);
	const [openGroups, setOpenGroups] = useState(() => startOpen ? new Set(["shelf", "picture", "play"]) : new Set());
	function toggleGroup(id) {
		setOpenGroups((current) => {
			const next = new Set(current);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}
	useEffect(() => {
		const named = readDownloadPath()?.name || "";
		readDownloadDir().then((handle) => setDownloadDir(named || handle?.name || ""));
	}, []);
	return /* @__PURE__ */ jsxs("div", {
		className: "space-y-2 text-sm",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "mb-3 space-y-1 border-b border-line pb-3",
				children: [
					/* @__PURE__ */ jsxs("p", {
						className: "text-mist",
						children: ["帳戶 ", /* @__PURE__ */ jsx("span", { className: "text-ivory", children: username || "未登入" })]
					}),
					/* @__PURE__ */ jsxs("p", {
						className: "text-mist",
						children: ["空間 ", /* @__PURE__ */ jsx("span", { className: "text-ivory", children: quotaLabel(quota) })]
					}),
					/* @__PURE__ */ jsx(GrokLink, {})
				]
			}),
			/* @__PURE__ */ jsx(Fold, {
				title: "片庫",
				open: openGroups.has("shelf"),
				onToggle: () => toggleGroup("shelf"),
				children: [
					/* @__PURE__ */ jsx(SaveFolderSetting, {}),
					/* @__PURE__ */ jsxs("label", {
						className: "block text-mist",
						children: ["外觀", /* @__PURE__ */ jsxs("select", {
							value: theme,
							onChange: (event) => setTheme(event.target.value),
							className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
							children: [/* @__PURE__ */ jsx("option", {
								value: "dark",
								children: "黑夜"
							}), /* @__PURE__ */ jsx("option", {
								value: "light",
								children: "白天"
							})]
						})]
					}),
					/* @__PURE__ */ jsxs("label", {
						className: "block text-mist",
						children: ["預設排序", /* @__PURE__ */ jsxs("select", {
							value: defaultSort,
							onChange: (event) => setDefaultSort(event.target.value),
							className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
							children: [
								/* @__PURE__ */ jsx("option", {
									value: "new",
									children: "最近更新"
								}),
								/* @__PURE__ */ jsx("option", {
									value: "name",
									children: "名稱"
								}),
								/* @__PURE__ */ jsx("option", {
									value: "size",
									children: "檔案大小"
								}),
								/* @__PURE__ */ jsx("option", {
									value: "score",
									children: "評分"
								})
							]
						})]
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "block text-mist",
						children: ["本地資料夾", /* @__PURE__ */ jsxs("div", {
							className: "mt-1 flex items-center gap-2",
							children: [
								/* @__PURE__ */ jsx("p", {
									className: "min-w-0 flex-1 truncate text-ivory",
									children: downloadDir || "尚未選擇"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-11 shrink-0 rounded-lg border border-line px-3 text-ivory",
									onClick: () => {
										chooseDownloadPlace().then((picked) => {
											if (picked?.name) setDownloadDir(picked.name);
										}).catch((error) => {
											if (error instanceof DOMException && error.name === "AbortError") return;
										});
									},
									children: downloadDir ? "更改" : "選擇"
								}),
								downloadDir ? /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-11 shrink-0 rounded-lg border border-line px-3 text-ivory",
									onClick: () => {
										clearDownloadPath();
										clearDownloadDir().then(() => setDownloadDir(""));
									},
									children: "清除"
								}) : null
							]
						})]
					})
				]
			}),
			/* @__PURE__ */ jsx(Fold, {
				title: "畫質",
				open: openGroups.has("picture"),
				onToggle: () => toggleGroup("picture"),
				children: /* @__PURE__ */ jsx(PictureSettings, {})
			}),
			/* @__PURE__ */ jsx(Fold, {
				title: "播放",
				open: openGroups.has("play"),
				onToggle: () => toggleGroup("play"),
				children: [
					/* @__PURE__ */ jsxs("div", {
						className: "space-y-1",
						children: [
							/* @__PURE__ */ jsx(Toggle, {
								label: "播放時開啟 Windows HDR",
								on: openHdr,
								set: (value) => set.getState().setOpenHdr(value)
							}),
							pictureEnabled && nvidiaHdr ? /* @__PURE__ */ jsx("p", {
								className: "text-xs text-brass",
								children: "NVIDIA HDR 已開啟，播放時會自動連動開啟 Windows HDR。"
							}) : null
						]
					}),
					/* @__PURE__ */ jsx(Toggle, {
						label: "預設全螢幕",
						on: fullscreen,
						set: (value) => set.getState().setFullscreen(value)
					}),
					/* @__PURE__ */ jsx(Toggle, {
						label: "播完關閉",
						on: closeOnEnd,
						set: (value) => set.getState().setCloseOnEnd(value)
					}),
					/* @__PURE__ */ jsx(Toggle, {
						label: "打開後自動開始播放",
						on: autoplay !== false,
						set: (value) => set.getState().setAutoplay(value)
					}),
					/* @__PURE__ */ jsx(AiSubtitleSetting, {}),
					/* @__PURE__ */ jsx(Toggle, {
						label: "補幀（SVP）",
						on: Boolean(interpolate),
						set: (value) => set.getState().setInterpolate(value)
					}),
					/* @__PURE__ */ jsx(Select, {
						label: "渲染器",
						value: renderer,
						onChange: (value) => set.getState().setRenderer(value),
						options: [["gpu-next", "gpu-next"], ["gpu", "gpu"]]
					}),
					/* @__PURE__ */ jsx(Select, {
						label: "GPU API",
						value: gpuApi || "d3d11",
						onChange: (value) => set.getState().setGpuApi(value),
						options: [
							["d3d11", "D3D11"],
							["vulkan", "Vulkan"],
							["opengl", "OpenGL"]
						]
					})
				]
			}),
			/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "inline-flex h-11 items-center gap-2 rounded-lg border border-line px-4 text-ivory",
				onClick: () => {
					logout();
					onLogout?.();
				},
				children: [/* @__PURE__ */ jsx(LogOut, { className: "size-4" }), "登出"]
			})
		]
	});
}
function Toggle({ label, on, set }) {
	return /* @__PURE__ */ jsxs("div", {
		className: "flex items-center justify-between gap-3 text-ivory",
		children: [/* @__PURE__ */ jsx("span", { children: label }), /* @__PURE__ */ jsx("button", {
			type: "button",
			role: "switch",
			"aria-checked": Boolean(on),
			"aria-label": label,
			onClick: () => set(!on),
			className: `flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${on ? "glass-select" : "border-line bg-[#26201b]"}`,
			children: /* @__PURE__ */ jsx("span", {
				className: `block size-5 rounded-full bg-[#f6f1e8] transition-transform duration-200 ${on ? "translate-x-5" : "translate-x-0"}`
			})
		})]
	});
}
function Select({ label, value, onChange, options }) {
	return /* @__PURE__ */ jsxs("label", {
		className: "block text-mist",
		children: [label, /* @__PURE__ */ jsx("select", {
			value,
			onChange: (event) => onChange(event.target.value),
			className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
			children: options.map(([id, name]) => /* @__PURE__ */ jsx("option", {
				value: id,
				children: name
			}, id))
		})]
	});
}
