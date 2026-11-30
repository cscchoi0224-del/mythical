// @ts-nocheck
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { Check, CheckCheck, ChevronRight, ClipboardPaste, Copy, Download, Folder, FolderInput, FolderOpen, FolderPlus, Image, KeyRound, ListVideo, LogOut, Magnet, Menu, Pencil, Pin, RefreshCw, Scissors, Search, Shuffle, Star, Tags, Trash2, Upload, X } from "lucide-react";
import { FilmSheet } from "@/components/film-sheet";
import { DownloadsPage } from "@/components/downloads";
import { MagnetsPage } from "@/components/magnets";
import { enqueueDownloads, clearDownloadDir, clearDownloadPath, chooseDownloadPlace, grantDownloadDir, listLocalDirectory, readDownloadDir, readDownloadPath, resolveDownloadTarget, saveDownloadDir } from "@/lib/download-manager";
import { formatBytes, formatDuration, isImage, isVideo, parseShare, quotaLabel } from "@/lib/files";
import { mcpClose, mcpOpen } from "@/lib/mcp/fns";
import { pikpakAbout, pikpakBeginUpload, pikpakCopy, pikpakList, pikpakMkdir, pikpakMove, pikpakOriginals, pikpakRename, pikpakShareOpen, pikpakShareSave, pikpakStar, pikpakThumb, pikpakTrash } from "@/lib/pikpak/fns";
import { withAppPrefix } from "@/lib/prefix";
import { desktopBridge, desktopPlay, desktopShellUpdate } from "@/lib/desktop";
import { readCachedList, writeCachedList } from "@/lib/list-cache";
import { loadThumb, peekThumb } from "@/lib/thumb-cache";
import { picturePayload, useShelf, preferredFolder } from "@/lib/shelf";
import { gcidOf } from "@/lib/gcid";
import { putOss } from "@/lib/oss-upload";
import { createTag, createType, filmHasTag, filmsAsFiles, labelFor, namesFor, readTagBook, removeTag, removeTags, removeType, renameTag, renameType, toggleFilmTag, writeTagBook } from "@/lib/tags";
import { setPhoenixSides } from "@/lib/side-buttons";
import { RealmSwitch } from "@/components/realm-switch";
import { setMagnetFolder } from "@/lib/magnet-queue";

var WINDOWS_PAGE = "https://github.com/cscchoi0224-del/mythical/releases/download/v2.0/Mythical-Windows-2.0.zip";
var COVER_KEY = "pianxia-covers";
var STAR_KEY = "phoenix-stars";
function samePath(a, b) {
	const left = String(a || "").replace(/[\\/]+/g, "/").toLowerCase();
	const right = String(b || "").replace(/[\\/]+/g, "/").toLowerCase();
	return Boolean(left) && left === right;
}
function readCovers() {
	try {
		const raw = localStorage.getItem(COVER_KEY);
		const parsed = raw ? JSON.parse(raw) : {};
		return parsed && typeof parsed === "object" ? parsed : {};
	} catch {
		return {};
	}
}
function writeCover(id, url) {
	const all = readCovers();
	all[id] = url;
	localStorage.setItem(COVER_KEY, JSON.stringify(all));
}
function forgetCover(id) {
	const all = readCovers();
	if (!all[id]) return;
	delete all[id];
	localStorage.setItem(COVER_KEY, JSON.stringify(all));
}
function readStars() {
	try {
		const raw = localStorage.getItem(STAR_KEY);
		const parsed = raw ? JSON.parse(raw) : {};
		return parsed && typeof parsed === "object" ? parsed : {};
	} catch {
		return {};
	}
}
function writeStars(all) {
	const keys = Object.keys(all);
	if (keys.length > 4e3) for (const key of keys.slice(0, keys.length - 4e3)) delete all[key];
	localStorage.setItem(STAR_KEY, JSON.stringify(all));
}
function toPin(file) {
	return {
		id: file.id,
		name: file.name,
		kind: file.kind,
		category: file.category,
		mimeType: file.mimeType,
		extension: file.extension
	};
}
function pinAsFile(pin) {
	return {
		id: pin.id,
		name: pin.name,
		kind: pin.kind,
		size: 0,
		modifiedTime: "",
		thumbnailLink: "",
		category: pin.category,
		mimeType: pin.mimeType,
		extension: pin.extension,
		duration: 0,
		width: 0,
		height: 0,
		starred: false
	};
}
function orderOf(sort) {
	if (sort === "name") return "name asc";
	if (sort === "size") return "size desc";
	return "modified_time desc";
}
function arrange(list, needle, sort) {
	const filtered = list.filter((file) => {
		if (!needle) return true;
		if (file.name.toLowerCase().includes(needle)) return true;
		return String(file.tagNames || "").toLowerCase().includes(needle);
	});
	const rank = (file) => file.kind === "drive#folder" ? 0 : 1;
	return filtered.slice().sort((a, b) => {
		const folder = rank(a) - rank(b);
		if (folder) return folder;
		if (sort === "name") return a.name.localeCompare(b.name, "zh-Hant", {
			numeric: true,
			sensitivity: "base"
		});
		if (sort === "size") return b.size - a.size;
		return b.modifiedTime.localeCompare(a.modifiedTime);
	});
}
function applyHand(list, order) {
	if (!Array.isArray(order) || !order.length) return list;
	const byId = new Map(list.map((file) => [file.id, file]));
	const used = new Set();
	const next = [];
	for (const id of order) {
		const file = byId.get(id);
		if (!file || used.has(id)) continue;
		used.add(id);
		next.push(file);
	}
	for (const file of list) if (!used.has(file.id)) next.push(file);
	return next;
}
const SLIDE_KEY = "mythical-slide";
function readSlidePref() {
	try {
		const raw = JSON.parse(localStorage.getItem(SLIDE_KEY) || "");
		const pace = raw?.pace === "mid" || raw?.pace === "slow" ? raw.pace : "fast";
		return { auto: raw?.auto !== false, pace };
	} catch {
		return { auto: true, pace: "fast" };
	}
}
function writeSlidePref(auto, pace) {
	localStorage.setItem(SLIDE_KEY, JSON.stringify({ auto: Boolean(auto), pace: pace === "mid" || pace === "slow" ? pace : "fast" }));
}
const HAND_KEY = "mythical-hand-order";
function readHand() {
	try {
		const data = JSON.parse(localStorage.getItem(HAND_KEY) || "{}");
		return data && typeof data === "object" ? data : {};
	} catch {
		return {};
	}
}
function writeHand(next) {
	const slim = {};
	for (const key of Object.keys(next).slice(-40)) {
		const ids = next[key];
		if (Array.isArray(ids) && ids.length) slim[key] = ids.slice(0, 2000);
	}
	localStorage.setItem(HAND_KEY, JSON.stringify(slim));
	return slim;
}
function mergeFiles(current, incoming) {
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
function rowCount(size) {
	if (size === "sm") return 10;
	if (size === "md") return 8;
	return 6;
}
function enrichFiles(prevFiles, incoming) {
	const byId = new Map(incoming.map((file) => [file.id, file]));
	const seen = new Set();
	const merged = prevFiles.map((file) => {
		seen.add(file.id);
		const next = byId.get(file.id);
		if (!next) return file;
		return {
			...file,
			...next,
			thumbnailLink: next.thumbnailLink || file.thumbnailLink,
			thumbAlt: next.thumbAlt || file.thumbAlt
		};
	});
	for (const file of incoming) if (!seen.has(file.id)) merged.push(file);
	return merged;
}
function publishList(cache, key, incoming, done) {
	const prev = cache.get(key);
	const files = prev && !done && incoming.length < prev.files.length ? enrichFiles(prev.files, incoming) : incoming;
	if (!cache.has(key) && cache.size >= 48) {
		const oldest = cache.keys().next().value;
		if (oldest) cache.delete(oldest);
	}
	cache.set(key, {
		files,
		done: done || Boolean(prev?.done && files === prev.files)
	});
	return files;
}
function snapKey(snap) {
	return `${snap.view}|${snap.crumbs.map((crumb) => crumb.id).join("/")}|${snap.pinCrumbs.map((crumb) => crumb.id).join("/")}|${(snap.localCrumbs || []).map((crumb) => crumb.id).join("/")}`;
}
function placeMenu(x, y) {
	const width = 240;
	const height = 480;
	const maxX = Math.max(8, window.innerWidth - width - 8);
	const maxY = Math.max(8, window.innerHeight - height - 8);
	return {
		x: Math.min(Math.max(8, x), maxX),
		y: Math.min(Math.max(8, y), maxY)
	};
}
function presentFiles(list, book, view, pickedTags, query, sort) {
	const needle = query.trim().toLowerCase();
	const decorated = list.map((file) => ({
		...file,
		tagLabel: labelFor(book, file),
		tagNames: namesFor(book, file)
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
function isTextField(target) {
	return target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}
function textSelected() {
	const sel = typeof window === "undefined" ? null : window.getSelection();
	return Boolean(sel && !sel.isCollapsed && sel.toString().length);
}
function keepTextMenu(event) {
	return isTextField(event.target) || textSelected();
}
async function collectDrop(data) {
	if (!data) return [];
	const entries = Array.from(data.items ?? []).map((item) => item.kind === "file" ? item.webkitGetAsEntry?.() ?? null : null).filter((entry) => Boolean(entry));
	if (!entries.length) return Array.from(data.files);
	const files = [];
	const walk = async (entry) => {
		if (files.length >= 2e3) return;
		if (entry.isFile) {
			const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
			files.push(file);
			return;
		}
		if (!entry.isDirectory) return;
		const reader = entry.createReader();
		while (files.length < 2e3) {
			const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
			if (!batch.length) break;
			for (const child of batch) await walk(child);
		}
	};
	for (const entry of entries) await walk(entry);
	return files;
}
function Library() {
	const expire = useShelf((s) => s.expire);
	const setCreds = useShelf((s) => s.setCreds);
	const sorts = useShelf((s) => s.sorts);
	const setFolderSort = useShelf((s) => s.setFolderSort);
	const defaultSort = useShelf((s) => s.defaultSort);
	const cardSize = useShelf((s) => s.cardSize);
	const setCardSize = useShelf((s) => s.setCardSize);
	const pins = useShelf((s) => s.pins);
	const addPins = useShelf((s) => s.addPins);
	const removePin = useShelf((s) => s.removePin);
	const theme = useShelf((s) => s.theme);
	useShelf((s) => s.setTheme);
	useShelf((s) => s.setDefaultSort);
	const [crumbs, setCrumbs] = useState([{
		id: "",
		name: "雲端"
	}]);
	const [pinCrumbs, setPinCrumbs] = useState([{
		id: "",
		name: "常用"
	}]);
	const [files, setFiles] = useState([]);
	const [quota, setQuota] = useState(null);
	const [query, setQuery] = useState("");
	const [view, setView] = useState("folder");
	const [settled, setSettled] = useState(false);
	const [error, setError] = useState("");
	const [captchaUrl, setCaptchaUrl] = useState("");
	const [open, setOpen] = useState(null);
	const [webPlay, setWebPlay] = useState(null);
	const [slides, setSlides] = useState(null);
	const [slideAt, setSlideAt] = useState(0);
	const [slideAuto, setSlideAuto] = useState(() => readSlidePref().auto);
	const [slidePace, setSlidePace] = useState(() => readSlidePref().pace);
	const [photo, setPhoto] = useState(null);
	const photoStage = useRef(null);
	const photoWheel = useRef(0);
	const [menu, setMenu] = useState(null);
	const [drawer, setDrawer] = useState(null);
	const [drawerOn, setDrawerOn] = useState(false);
	const [shareLink, setShareLink] = useState("");
	const [sharePass, setSharePass] = useState("");
	const [shareError, setShareError] = useState("");
	const [shareBusy, setShareBusy] = useState(false);
	const [shareSession, setShareSession] = useState(null);
	const [note, setNote] = useState("");
	const [busy, setBusy] = useState(false);
	const [mcpToken, setMcpToken] = useState("");
	const [starredOverride, setStarredOverride] = useState({});
	const [starBook, setStarBook] = useState(() => readStars());
	const [picked, setPicked] = useState(/* @__PURE__ */ new Set());
	const [clip, setClip] = useState(null);
	const [naming, setNaming] = useState(null);
	const [draft, setDraft] = useState("");
	const [folderDraft, setFolderDraft] = useState(null);
	const [tagBook, setTagBook] = useState(() => readTagBook());
	const [tagTypeId, setTagTypeId] = useState("");
	const [pickedTags, setPickedTags] = useState([]);
	const [focusTag, setFocusTag] = useState("");
	const [tagPanel, setTagPanel] = useState(null);
	const [tagDetail, setTagDetail] = useState(null);
	const [typeName, setTypeName] = useState("");
	const [newTagName, setNewTagName] = useState("");
	const [renameValue, setRenameValue] = useState("");
	const [renaming, setRenaming] = useState("");
	const [deleteAsk, setDeleteAsk] = useState(false);
	const [tagWipe, setTagWipe] = useState("");
	const [menuOpen, setMenuOpen] = useState(false);
	const [navOpen, setNavOpen] = useState(true);
	const [desktop, setDesktop] = useState(false);
	const [held, setHeld] = useState([]);
	const [shownView, setShownView] = useState("folder");
	const [shownPlace, setShownPlace] = useState("");
	const [trailTick, setTrailTick] = useState(0);
	const [fileMenu, setFileMenu] = useState(null);
	const [band, setBand] = useState(null);
	const [carry, setCarry] = useState(null);
	const [handOrder, setHandOrder] = useState(readHand);
	const [moveOpen, setMoveOpen] = useState(false);
	const [moveCrumbs, setMoveCrumbs] = useState([{ id: "", name: "雲端" }]);
	const [moveFolders, setMoveFolders] = useState([]);
	const [moveQuery, setMoveQuery] = useState("");
	const [moveBusy, setMoveBusy] = useState(false);
	const [moveError, setMoveError] = useState("");
	const uploadRef = useRef(null);
	const uploadLock = useRef(false);
	const dragDepth = useRef(0);
	const [dragOver, setDragOver] = useState(false);
	const [downloadsOpen, setDownloadsOpen] = useState(false);
	const [magnetsOpen, setMagnetsOpen] = useState(false);
	const [localCrumbs, setLocalCrumbs] = useState([{ id: "local-root", name: "本地" }]);
	const [localNeedsGrant, setLocalNeedsGrant] = useState(false);
	const localRootRef = useRef(null);
	const localDirRef = useRef(/* @__PURE__ */ new Map());
	const requestId = useRef(0);
	const filesRef = useRef([]);
	const viewRef = useRef("folder");
	const navKeyRef = useRef("");
	const readyRef = useRef("");
	const placeReady = useRef(false);
	const pageShot = useRef({ query: "", sort: "new", tags: [] });
	const thumbStop = useRef(null);
	const historyRef = useRef([{
		view: "folder",
		crumbs: [{
			id: "",
			name: "雲端"
		}],
		pinCrumbs: [{
			id: "",
			name: "常用"
		}],
		localCrumbs: [{
			id: "local-root",
			name: "本地"
		}]
	}]);
	const historyAt = useRef(0);
	const applyingNav = useRef(null);
	const actionRef = useRef({
		back: () => {},
		forward: () => {},
		copy: () => {},
		cut: () => {},
		paste: () => {},
		selectAll: () => {},
		dismiss: () => {}
	});
	const layerRef = useRef({
		file: false,
		ask: false,
		photo: false,
		film: false,
		panel: false
	});
	const listCache = useRef(/* @__PURE__ */ new Map());
	const prefetched = useRef(/* @__PURE__ */ new Map());
	const prefetching = useRef(/* @__PURE__ */ new Set());
	const coverBusy = useRef(/* @__PURE__ */ new Set());
	const coverTries = useRef(/* @__PURE__ */ new Map());
	const coverPool = useRef(/* @__PURE__ */ new Map());
	const quotaRef = useRef(null);
	const clickTimer = useRef(null);
	const skipOpen = useRef(false);
	const marqueeMoved = useRef(false);
	const moveIds = useRef([]);
	const scrollerRef = useRef(null);
	const [readyKey, setReadyKey] = useState("");
	const [covers, setCovers] = useState(() => readCovers());
	const [coverTick, setCoverTick] = useState(0);
	const [trackKey, setTrackKey] = useState("");
	const parentId = crumbs[crumbs.length - 1]?.id ?? "";
	const pinAt = pinCrumbs[pinCrumbs.length - 1]?.id ?? "";
	const inPinsFolder = view === "pins" && pinAt !== "";
	const localAt = localCrumbs[localCrumbs.length - 1]?.id ?? "local-root";
	const sortKey = view === "local" ? `local:${localAt}` : view === "folder" || inPinsFolder ? `folder:${view === "folder" ? parentId : pinAt}` : view;
	const sort = sorts[sortKey] ?? defaultSort ?? "new";
	const navKey = view === "local" ? `local:${localAt}:${sort}` : view === "tags" ? `tags:${sort}` : `${view}:${view === "folder" ? parentId : inPinsFolder ? pinAt : view}:${sort}`;
	const placeKey = view === "local" ? `local:${localCrumbs.map((crumb) => crumb.id).join("/")}` : view === "pins" ? `pins:${pinCrumbs.map((crumb) => crumb.id).join("/")}` : view === "folder" ? `folder:${crumbs.map((crumb) => crumb.id).join("/")}` : view === "tags" ? `tags:${trailTick}` : view;
	filesRef.current = files;
	viewRef.current = view;
	navKeyRef.current = navKey;
	readyRef.current = readyKey;
	const cardSizeRef = useRef(cardSize);
	cardSizeRef.current = cardSize;
	const noteAuth = useCallback((result) => {
		if (result.creds) setCreds(result.creds);
		if (result.code === "auth") expire();
		if (result.code === "captcha" && result.captchaUrl) setCaptchaUrl(result.captchaUrl);
	}, [expire, setCreds]);
	const load = useCallback(async () => {
		if (view === "tags") {
			++requestId.current;
			setError("");
			setFiles(filmsAsFiles(readTagBook()));
			setSettled(true);
			setReadyKey(navKey);
			return;
		}
		if (view === "local") {
			const id = ++requestId.current;
			setError("");
			const saved = readDownloadPath();
			const listDir = desktopBridge()?.listDir;
			if (saved && listDir) {
				const relative = localAt === "local-root" ? "" : localAt.slice("local-root/".length);
				try {
					const listed = await listDir({ directory: saved.path, relative });
					if (id !== requestId.current) return;
					setLocalNeedsGrant(false);
					setFiles(listed.map((file) => {
						const child = relative ? `${relative}/${file.name}` : file.name;
						return {
							id: `local-root/${child}`,
							name: file.name,
							kind: file.kind,
							size: file.size,
							modifiedTime: file.modifiedTime,
							thumbnailLink: "",
							category: "",
							mimeType: "",
							extension: file.name.includes(".") ? file.name.split(".").pop() : "",
							duration: 0,
							width: 0,
							height: 0,
							starred: false,
							local: true,
							localPath: file.kind === "drive#file" ? file.path || "" : ""
						};
					}));
					setSettled(true);
					setReadyKey(navKey);
					thumbStop.current?.();
					const videos = listed.filter((file) => file.kind === "drive#file" && file.path && isVideo({
						kind: "drive#file",
						name: file.name,
						extension: file.name.includes(".") ? file.name.split(".").pop() : "",
						category: "",
						mimeType: ""
					}));
					if (videos.length && desktopBridge()?.thumbs) {
						thumbStop.current = desktopBridge()?.onThumb?.((payload) => {
							if (id !== requestId.current || !payload?.thumbnail) return;
							setFiles((current) => current.map((file) => samePath(file.localPath, payload.path) ? {
								...file,
								thumbnailLink: payload.thumbnail
							} : file));
						}) ?? null;
						const done = await desktopBridge()?.thumbs?.({
							directory: saved.path,
							files: videos.map((file) => ({
								path: file.path,
								size: file.size,
								modifiedTime: file.modifiedTime
							}))
						});
						if (id !== requestId.current || !done?.items?.length) return;
						setFiles((current) => current.map((file) => {
							const hit = done.items.find((item) => samePath(file.localPath, item.path));
							return hit ? { ...file, thumbnailLink: hit.thumbnail } : file;
						}));
					}
				} catch {
					if (id !== requestId.current) return;
					setError("讀取本地資料夾失敗。");
					setSettled(true);
					setReadyKey(navKey);
				}
				return;
			}
			const root = localRootRef.current ?? await readDownloadDir();
			const currentId = localAt;
			const handle = currentId === "local-root" ? root : localDirRef.current.get(currentId);
			if (!root || !handle) {
				setFiles([]);
				setSettled(true);
				setReadyKey(navKey);
				setLocalNeedsGrant(true);
				return;
			}
			const permitted = await grantDownloadDir(false);
			if (!permitted) {
				setFiles([]);
				setSettled(true);
				setReadyKey(navKey);
				setLocalNeedsGrant(true);
				return;
			}
			localRootRef.current = permitted;
			if (currentId === "local-root") localDirRef.current.set("local-root", permitted);
			try {
				const listed = await listLocalDirectory(currentId === "local-root" ? permitted : handle, currentId);
				if (id !== requestId.current) return;
				for (const file of listed) {
					if (file.handle) localDirRef.current.set(file.id, file.handle);
				}
				setLocalNeedsGrant(false);
				setFiles(listed.map((file) => ({
					id: file.id,
					name: file.name,
					kind: file.kind,
					size: file.size,
					modifiedTime: file.modifiedTime,
					thumbnailLink: file.thumbnailLink,
					category: "",
					mimeType: file.mimeType,
					extension: file.extension,
					duration: 0,
					width: 0,
					height: 0,
					starred: false,
					local: true,
					localFile: file.localFile ?? null
				})));
				setSettled(true);
				setReadyKey(navKey);
			} catch {
				if (id !== requestId.current) return;
				setError("讀取本地資料夾失敗。");
				setSettled(true);
				setReadyKey(navKey);
			}
			return;
		}
		if (view === "pins" && !pinAt) {
			++requestId.current;
			const pinned = useShelf.getState().pins.map(pinAsFile);
			setFiles(pinned);
			setSettled(true);
			setError("");
			setReadyKey(navKey);
			return;
		}
		const id = ++requestId.current;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		const cached = listCache.current.get(navKey) || prefetched.current.get(navKey);
		if (cached && !listCache.current.has(navKey)) listCache.current.set(navKey, cached);
		if (cached) {
			setFiles(cached.files);
			setSettled(true);
			setReadyKey(navKey);
		} else {
			setError("");
			setSettled(false);
		}
		const bulk = Boolean(desktopBridge());
		if (bulk && !cached) {
			void readCachedList(navKey).then((disk) => {
				if (id !== requestId.current || !disk?.files.length || listCache.current.has(navKey)) return;
				listCache.current.set(navKey, disk);
				setFiles(disk.files);
				setSettled(true);
				setReadyKey(navKey);
			});
		}
		const parent = view === "folder" ? parentId : inPinsFolder ? pinAt : "";
		const scope = view === "all" || view === "star" ? view : "folder";
		let current = creds;
		let token = "";
		let all = [];
		try {
			for (let page = 0; page < 40; page += 1) {
				const result = await pikpakList({ data: {
					creds: current,
					parentId: parent,
					scope,
					pages: all.length ? view === "folder" || inPinsFolder ? 10 : 6 : 1,
					pageToken: token || void 0,
					order: orderOf(sort),
					limit: 100,
					thumb: "large"
				} });
				if (id !== requestId.current) return;
				noteAuth(result);
				if (!result.ok) {
					const needsCaptcha = result.code === "captcha" && result.captchaUrl;
					if (needsCaptcha) setError("");
					else if (!all.length && !listCache.current.get(navKey)?.files.length) {
						setError(result.message || "讀取片庫失敗。");
						setSettled(true);
						setReadyKey(navKey);
					}
					if (needsCaptcha) {
						setSettled(true);
						setReadyKey(navKey);
					}
					return;
				}
				if (result.creds) current = result.creds;
				all = mergeFiles(all, result.files ?? []);
				token = result.nextPageToken ?? "";
				const shown = publishList(listCache.current, navKey, all, !token);
				if (id !== requestId.current) return;
				setFiles(shown);
				setSettled(true);
				setReadyKey(navKey);
				if (!token) break;
			}
			if (bulk && id === requestId.current) {
				const shown = listCache.current.get(navKey);
				if (shown) void writeCachedList(navKey, shown);
			}
			if (id !== requestId.current || quotaRef.current) return;
			const about = await pikpakAbout({ data: current });
			if (id !== requestId.current) return;
			noteAuth(about);
			if (about.ok && about.quota) {
				quotaRef.current = about.quota;
				setQuota(about.quota);
			}
		} catch {
			if (id === requestId.current) {
				setError("讀取片庫失敗。");
				setSettled(true);
				setReadyKey(navKey);
			}
		}
	}, [
		inPinsFolder,
		navKey,
		noteAuth,
		parentId,
		pinAt,
		sort,
		view
	]);
	useEffect(() => {
		if (!menu) {
			setDrawerOn(false);
			const timer = window.setTimeout(() => setDrawer(null), 340);
			return () => window.clearTimeout(timer);
		}
		setDrawer(menu);
	}, [menu]);
	useEffect(() => {
		if (!menu || !drawer) return;
		let inner = 0;
		const outer = requestAnimationFrame(() => {
			inner = requestAnimationFrame(() => setDrawerOn(true));
		});
		return () => {
			cancelAnimationFrame(outer);
			cancelAnimationFrame(inner);
		};
	}, [drawer, menu]);
	useEffect(() => {
		if (!note || note.startsWith("正在")) return;
		const timer = window.setTimeout(() => setNote(""), 5000);
		return () => window.clearTimeout(timer);
	}, [note]);
	useEffect(() => {
		if (!files.length) return;
		const known = readStars();
		const ids = files.filter((file) => file.kind === "drive#file" && (file.starred || view === "star") && known[file.id] === void 0).map((file) => file.id);
		if (!ids.length) return;
		const next = { ...known };
		for (const id of ids) next[id] = true;
		writeStars(next);
		setStarBook(next);
	}, [files, view]);
	useEffect(() => {
		writeSlidePref(slideAuto, slidePace);
	}, [slideAuto, slidePace]);
	useEffect(() => {
		if (!slides || slides.length < 2 || !slideAuto) return;
		const total = slides.length;
		const wait = slidePace === "slow" ? 4000 : slidePace === "mid" ? 3000 : 2000;
		const timer = window.setInterval(() => {
			setSlideAt((value) => (value + 1) % total);
		}, wait);
		return () => window.clearInterval(timer);
	}, [slides, slideAuto, slidePace]);
	useEffect(() => {
		setPicked(/* @__PURE__ */ new Set());
		setNaming(null);
		load();
	}, [load]);
	useEffect(() => {
		const refresh = () => {
			void load();
		};
		window.addEventListener("mythical-folder-refresh", refresh);
		return () => window.removeEventListener("mythical-folder-refresh", refresh);
	}, [load]);
	useEffect(() => {
		setDesktop(Boolean(desktopBridge()));
	}, []);
	useEffect(() => {
		let cancel = false;
		const commit = () => {
			if (cancel) return;
			setHeld(filesRef.current);
			setShownView(viewRef.current);
			setShownPlace(placeKey);
			scrollerRef.current?.scrollTo({ top: 0 });
		};
		if (!placeReady.current) {
			placeReady.current = true;
			if (shownPlace !== placeKey) commit();
			return;
		}
		if (shownPlace === placeKey) return;
		const started = Date.now();
		let timer = 0;
		const wait = () => {
			if (cancel) return;
			const elapsed = Date.now() - started;
			const ready = readyRef.current === navKeyRef.current && readyRef.current !== "";
			if (elapsed >= 200 && ready || elapsed >= 1500) {
				commit();
				return;
			}
			timer = window.setTimeout(wait, elapsed >= 200 ? 30 : 200 - elapsed);
		};
		timer = window.setTimeout(wait, 200);
		return () => {
			cancel = true;
			window.clearTimeout(timer);
		};
	}, [placeKey]);
	useEffect(() => {
		if (shownPlace === placeKey) setHeld(files);
	}, [files, shownPlace, placeKey]);
	useEffect(() => {
		if (!picked.size) return;
		function onDown(event) {
			if (event.button !== 0 || event.ctrlKey || event.metaKey) return;
			const target = event.target;
			if (!(target instanceof Element)) return;
			if (target.closest("[data-selection-keep], [role='menu'], [role='dialog']")) return;
			skipOpen.current = false;
			setPicked(/* @__PURE__ */ new Set());
		}
		document.addEventListener("pointerdown", onDown);
		return () => document.removeEventListener("pointerdown", onDown);
	}, [picked.size]);
	useEffect(() => {
		if (!moveOpen) return;
		const parent = moveCrumbs[moveCrumbs.length - 1]?.id ?? "";
		let cancel = false;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		setMoveFolders([]);
		setMoveBusy(true);
		setMoveError("");
		pikpakList({ data: {
			creds,
			parentId: parent,
			scope: "folder",
			pages: 8,
			onlyFolders: true,
			order: "name asc",
			limit: 100
		} }).then((result) => {
			if (cancel) return;
			noteAuth(result);
			if (!result.ok) {
				setMoveFolders([]);
				setMoveError(result.message || "讀不到資料夾。");
				return;
			}
			const blocked = new Set(moveIds.current);
			setMoveFolders((result.files ?? []).filter((file) => file.kind === "drive#folder" && !blocked.has(file.id)));
		}).catch(() => {
			if (!cancel) {
				setMoveFolders([]);
				setMoveError("讀不到資料夾。");
			}
		}).finally(() => {
			if (!cancel) setMoveBusy(false);
		});
		return () => {
			cancel = true;
		};
	}, [moveCrumbs, moveOpen, noteAuth]);
	useEffect(() => {
		if (view === "pins" && !pinAt) setFiles(pins.map(pinAsFile));
	}, [
		pinAt,
		pins,
		view
	]);
	useEffect(() => {
		const snap = {
			view,
			crumbs: crumbs.map((crumb) => ({ ...crumb })),
			pinCrumbs: pinCrumbs.map((crumb) => ({ ...crumb })),
			localCrumbs: localCrumbs.map((crumb) => ({ ...crumb }))
		};
		const key = snapKey(snap);
		if (applyingNav.current) {
			const pending = applyingNav.current;
			applyingNav.current = null;
			if (pending === key) return;
		}
		const stack = historyRef.current;
		const at = historyAt.current;
		if (stack[at] && snapKey(stack[at]) === key) return;
		const next = stack.slice(0, at + 1);
		next.push(snap);
		if (next.length > 80) next.splice(0, next.length - 80);
		historyRef.current = next;
		historyAt.current = next.length - 1;
	}, [
		crumbs,
		pinCrumbs,
		localCrumbs,
		view
	]);
	const stepHistory = useCallback((dir) => {
		const nextAt = historyAt.current + dir;
		const snap = historyRef.current[nextAt];
		if (!snap) return;
		historyAt.current = nextAt;
		applyingNav.current = snapKey(snap);
		setView(snap.view);
		setCrumbs(snap.crumbs.map((crumb) => ({ ...crumb })));
		setPinCrumbs(snap.pinCrumbs.map((crumb) => ({ ...crumb })));
		if (snap.localCrumbs) setLocalCrumbs(snap.localCrumbs.map((crumb) => ({ ...crumb })));
	}, []);
	useEffect(() => {
		function typingTarget(target) {
			return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
		}
		function onKey(event) {
			if (event.key === "Escape") {
				actionRef.current.dismiss();
				return;
			}
			if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
			if (typingTarget(event.target) || textSelected()) return;
			const key = event.key.toLowerCase();
			if (key === "a") {
				event.preventDefault();
				actionRef.current.selectAll();
			} else if (key === "c") {
				event.preventDefault();
				actionRef.current.copy();
			} else if (key === "x") {
				event.preventDefault();
				actionRef.current.cut();
			} else if (key === "v") {
				event.preventDefault();
				actionRef.current.paste();
			}
		}
		setPhoenixSides({
			back: () => actionRef.current.back(),
			forward: () => actionRef.current.forward(),
		});
		window.addEventListener("keydown", onKey);
		return () => {
			setPhoenixSides(null);
			window.removeEventListener("keydown", onKey);
		};
	}, []);
	const prefetchFolder = useCallback((folderId) => {
		if (!folderId || String(folderId).startsWith("local-")) return;
		const sortName = useShelf.getState().sorts[`folder:${folderId}`] ?? useShelf.getState().defaultSort ?? "new";
		const key = `folder:${folderId}:${sortName}`;
		if (listCache.current.has(key) || prefetched.current.has(key) || prefetching.current.has(key)) return;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		prefetching.current.add(key);
		void pikpakList({ data: {
			creds,
			parentId: folderId,
			scope: "folder",
			pages: 4,
			order: orderOf(sortName),
			limit: 100,
			thumb: "large"
		} }).then((result) => {
			noteAuth(result);
			if (!result?.ok) {
				prefetching.current.delete(key);
				return;
			}
			if (prefetched.current.size >= 24) {
				const oldest = prefetched.current.keys().next().value;
				if (oldest) {
					prefetched.current.delete(oldest);
					prefetching.current.delete(oldest);
				}
			}
			prefetched.current.set(key, {
				files: result.files ?? [],
				done: !result.nextPageToken
			});
		}).catch(() => {
			prefetching.current.delete(key);
		});
	}, [noteAuth]);
	const visible = useMemo(() => applyHand(presentFiles(files, tagBook, view, pickedTags, query, sort), handOrder[sortKey]), [
		files,
		handOrder,
		pickedTags,
		query,
		sort,
		sortKey,
		tagBook,
		view
	]);
	const moveShown = useMemo(() => arrange(moveFolders, moveQuery.trim().toLowerCase(), defaultSort || "new"), [defaultSort, moveFolders, moveQuery]);
	const pageLeaving = placeReady.current && shownPlace !== placeKey;
	if (!pageLeaving) pageShot.current = { query, sort, tags: pickedTags };
	const frameView = pageLeaving ? shownView : view;
	const gridFiles = pageLeaving ? presentFiles(held, tagBook, shownView, pageShot.current.tags, pageShot.current.query, pageShot.current.sort) : visible;
	useEffect(() => {
		const node = photoStage.current;
		if (!node || !photo) return;
		const onWheel = (event) => {
			event.preventDefault();
			if (Math.abs(event.deltaY) < 8) return;
			const now = Date.now();
			if (now - photoWheel.current < 90) return;
			const list = gridFiles.filter((file) => isImage(file));
			const index = list.findIndex((file) => file.id === photo.id);
			if (index < 0) return;
			const next = event.deltaY > 0 ? list[index + 1] : list[index - 1];
			if (!next) return;
			photoWheel.current = now;
			setPhoto(next);
		};
		node.addEventListener("wheel", onWheel, { passive: false });
		return () => node.removeEventListener("wheel", onWheel);
	}, [photo, gridFiles]);
	useEffect(() => {
		if (!photo) return;
		const list = gridFiles.filter((file) => isImage(file));
		const index = list.findIndex((file) => file.id === photo.id);
		if (index < 0) return;
		for (let step = 1; step <= 3; step += 1) {
			for (const file of [list[index + step], list[index - step]]) {
				if (!file || peekThumb(file.id)) continue;
				const remote = photoRemote(file);
				if (remote) void loadThumb(file.id, remote);
			}
		}
	}, [photo, gridFiles]);
	useEffect(() => {
		if (view === "local" || view === "tags") return;
		const missing = [];
		const drop = [];
		for (const file of files) {
			if (file.kind !== "drive#folder" || file.local) continue;
			const saved = readCovers()[file.id];
			if (saved && saved !== file.thumbnailLink) continue;
			if (saved && saved === file.thumbnailLink) {
				forgetCover(file.id);
				drop.push(file.id);
			}
			if (!coverBusy.current.has(file.id)) missing.push(file.id);
		}
		if (drop.length) setCovers((current) => {
			const next = { ...current };
			for (const id of drop) delete next[id];
			return next;
		});
		const queue = missing.slice();
		const order = orderOf(sort);
		const width = Math.min(3, queue.length);
		async function take(folderId) {
			coverBusy.current.add(folderId);
			const creds = useShelf.getState().creds;
			if (!creds) {
				coverBusy.current.delete(folderId);
				return;
			}
			try {
				const urls = [];
				let current = creds;
				async function gather(parentId, depth) {
					if (urls.length >= 6 || depth > 2) return;
					const result = await pikpakList({ data: {
						creds: current,
						parentId,
						scope: "folder",
						pages: 1,
						sample: true,
						order,
						limit: 40,
						thumb: "large"
					} });
					noteAuth(result);
					if (result?.creds) current = result.creds;
					const rows = result?.ok ? result.files ?? [] : [];
					for (const row of rows) {
						if (row.kind === "drive#file" && row.thumbnailLink && !urls.includes(row.thumbnailLink)) urls.push(row.thumbnailLink);
					}
					if (urls.length >= 4) return;
					const nested = rows.filter((row) => row.kind === "drive#folder").slice(0, depth === 0 ? 6 : 2);
					for (const row of nested) {
						if (urls.length >= 4) break;
						await gather(row.id, depth + 1);
					}
				}
				await gather(folderId, 0);
				coverPool.current.set(folderId, urls);
				const url = urls[0] || "";
				if (!url) {
					coverBusy.current.delete(folderId);
					return;
				}
				writeCover(folderId, url);
				setCovers((currentCovers) => currentCovers[folderId] === url ? currentCovers : { ...currentCovers, [folderId]: url });
			} catch {
				coverBusy.current.delete(folderId);
			}
		}
		void Promise.all(Array.from({ length: width }, async () => {
			while (queue.length) {
				const folderId = queue.shift();
				if (!folderId || coverBusy.current.has(folderId) || readCovers()[folderId]) continue;
				await take(folderId);
			}
		}));
	}, [
		files,
		noteAuth,
		sort,
		view,
		coverTick
	]);
	if (trackKey !== navKey) {
		setTrackKey(navKey);
		const cached = view === "tags" || view === "pins" && !pinAt ? null : listCache.current.get(navKey) || prefetched.current.get(navKey);
		if (view === "tags") {
			setFiles(filmsAsFiles(readTagBook()));
			setSettled(true);
			setReadyKey(navKey);
			setError("");
		} else if (view === "pins" && !pinAt) {
			setFiles(pins.map(pinAsFile));
			setSettled(true);
			setReadyKey(navKey);
			setError("");
		} else if (cached) {
			if (!listCache.current.has(navKey)) listCache.current.set(navKey, cached);
			setFiles(cached.files);
			setSettled(true);
			setReadyKey(navKey);
			setError("");
		} else if (!desktopBridge()) {
			setFiles([]);
			setSettled(false);
			setReadyKey("");
			setError("");
		} else {
			setSettled(false);
			setReadyKey("");
			setError("");
		}
	}
	const selected = gridFiles.filter((file) => picked.has(file.id));
	const here = view === "folder" ? parentId : inPinsFolder ? pinAt : "";
	useEffect(() => {
		setMagnetFolder(here);
	}, [here]);
	const canMakeFolder = view === "folder" || inPinsFolder || view === "local" && !localNeedsGrant;
	const canPaste = Boolean(clip && (view === "folder" || inPinsFolder));
	async function uploadFiles(list) {
		if (!list.length) return;
		if (uploadLock.current) {
			setNote("還在上傳。");
			return;
		}
		uploadLock.current = true;
		setBusy(true);
		const total = list.length;
		let done = 0;
		let failed = 0;
		let lastError = "";
		try {
			for (let index = 0; index < list.length; index += 1) {
				const file = list[index];
				const mark = total > 1 ? `（${index + 1}/${total}）` : "";
				setNote(`正在計算 GCID：${file.name}${mark}`);
				const gcid = (await gcidOf(file, (ratio) => setNote(`正在計算 GCID：${file.name}${mark} ${Math.round(ratio * 100)}%`))).toUpperCase();
				const creds = useShelf.getState().creds;
				if (!creds) return;
				const started = await pikpakBeginUpload({ data: {
					creds,
					parentId: preferredFolder(here),
					name: file.name,
					size: file.size,
					gcid
				} });
				noteAuth(started);
				if (!started.ok) {
					failed += 1;
					lastError = started.message || "PikPak 沒有接受這個上傳。";
					continue;
				}
				if (started.instant) {
					done += 1;
					setNote(`秒傳成功：${file.name}${mark}`);
					continue;
				}
				if (!started.oss) {
					failed += 1;
					lastError = "PikPak 沒有給出分片上傳位址。";
					continue;
				}
				setNote(`正在上傳：${file.name}${mark}`);
				try {
					await putOss(file, started.oss, (ratio) => setNote(`正在上傳：${file.name}${mark} ${Math.round(ratio * 100)}%`));
					done += 1;
				} catch (error) {
					failed += 1;
					lastError = error instanceof Error ? error.message : "上傳沒有完成。";
				}
			}
			await load();
			if (!failed) setNote(total > 1 ? `已上傳 ${done} 個。` : "");
			else setNote(`已上傳 ${done} 個，${failed} 個沒有完成。${lastError}`);
		} catch (error) {
			setNote(error instanceof Error ? error.message : "上傳沒有完成。");
		} finally {
			uploadLock.current = false;
			setBusy(false);
		}
	}
	async function enterLocal() {
		setMenuOpen(false);
		setDownloadsOpen(false);
		setMagnetsOpen(false);
		setQuery("");
		try {
			let saved = readDownloadPath();
			if (!saved && desktopBridge()?.pickFolder) {
				const picked = await chooseDownloadPlace();
				if (!picked?.path) return;
				saved = picked;
			}
			if (saved && desktopBridge()?.listDir) {
				setLocalNeedsGrant(false);
				setLocalCrumbs([{
					id: "local-root",
					name: saved.name || "本地"
				}]);
				setView("local");
				return;
			}
			const handle = await grantDownloadDir(true);
			if (!handle) {
				setLocalNeedsGrant(true);
				setLocalCrumbs([{
					id: "local-root",
					name: "本地"
				}]);
				setView("local");
				return;
			}
			localRootRef.current = handle;
			localDirRef.current.set("local-root", handle);
			setLocalNeedsGrant(false);
			setLocalCrumbs([{
				id: "local-root",
				name: handle.name || "本地"
			}]);
			setView("local");
		} catch (error) {
			if (error instanceof DOMException && error.name === "AbortError") return;
			setNote("沒有選擇本地資料夾。");
		}
	}
	function dragHasFiles(event) {
		return Array.from(event.dataTransfer?.types ?? []).includes("Files");
	}
	async function startDownloads(list) {
		const files = list.filter((file) => file.kind === "drive#file" && !file.local);
		if (!files.length) {
			setNote("沒有可下載的檔案。");
			return;
		}
		const creds = useShelf.getState().creds;
		if (!creds) return;
		try {
			const target = await resolveDownloadTarget(files.map((file) => file.name));
			enqueueDownloads(files.map((file) => ({
				id: file.id,
				name: file.name,
				size: file.size
			})), creds, target);
			setDownloadsOpen(true);
			setNote("");
		} catch (error) {
			if (error instanceof DOMException && error.name === "AbortError") return;
			setNote("沒有選擇儲存位置。");
		}
	}
	function beginMarquee(event, additive) {
		if (event.button !== 0 || downloadsOpen || magnetsOpen) return;
		if (event.pointerType && event.pointerType !== "mouse") return;
		const startX = event.clientX;
		const startY = event.clientY;
		const base = additive ? new Set(picked) : null;
		let moved = false;
		function onMove(ev) {
			const dx = ev.clientX - startX;
			const dy = ev.clientY - startY;
			if (!moved && dx * dx + dy * dy < 25) return;
			if (!moved) window.getSelection()?.removeAllRanges();
			moved = true;
			marqueeMoved.current = true;
			ev.preventDefault();
			const left = Math.min(startX, ev.clientX);
			const top = Math.min(startY, ev.clientY);
			const width = Math.abs(dx);
			const height = Math.abs(dy);
			setBand({ left, top, width, height });
			const hits = new Set(base ?? []);
			const root = scrollerRef.current;
			if (!root) return;
			for (const node of root.querySelectorAll("[data-file-card]")) {
				const rect = node.getBoundingClientRect();
				if (rect.right < left || rect.left > left + width || rect.bottom < top || rect.top > top + height) continue;
				const id = node.getAttribute("data-file-id");
				if (id) hits.add(id);
			}
			setPicked(hits);
		}
		function onUp() {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			window.removeEventListener("dragstart", onDrag);
			setBand(null);
			if (moved) window.setTimeout(() => {
				marqueeMoved.current = false;
			}, 0);
		}
		function onDrag(ev) {
			ev.preventDefault();
		}
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onUp);
		window.addEventListener("dragstart", onDrag);
	}
	function rememberOrder(key, ids) {
		setHandOrder((current) => writeHand({ ...current, [key]: ids }));
	}
	function beginCarry(event, file) {
		if (event.button !== 0 || downloadsOpen || magnetsOpen || naming === file.id) return;
		if (event.pointerType && event.pointerType !== "mouse") return;
		const startX = event.clientX;
		const startY = event.clientY;
		const startAt = Date.now();
		const ids = picked.has(file.id) ? [...picked] : [file.id];
		let armed = false;
		let latest = null;
		const timer = window.setTimeout(() => {
			armed = true;
			skipOpen.current = true;
		}, 280);
		function hitAt(x, y) {
			const crumbNodes = document.querySelectorAll("[data-crumb]");
			for (const node of crumbNodes) {
				const rect = node.getBoundingClientRect();
				if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
				return {
					overId: node.getAttribute("data-crumb-id") || "",
					overMode: "crumb",
					overIndex: Number(node.getAttribute("data-crumb-index")),
					overName: node.getAttribute("data-crumb-name") || ""
				};
			}
			const cards = document.querySelectorAll("[data-file-card]");
			for (const card of cards) {
				const rect = card.getBoundingClientRect();
				if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
				const id = card.getAttribute("data-file-id") || "";
				if (!id || ids.includes(id)) return { overId: "", overMode: "", overIndex: -1, overName: "" };
				const bar = card.querySelector("[data-namebar]");
				const barRect = bar instanceof Element ? bar.getBoundingClientRect() : null;
				const onName = Boolean(barRect && x >= barRect.left && x <= barRect.right && y >= barRect.top - 6 && y <= barRect.bottom + 4);
				if (onName) return { overId: id, overMode: "place", overIndex: -1, overName: "" };
				if (card.getAttribute("data-file-kind") === "drive#folder") return { overId: id, overMode: "into", overIndex: -1, overName: "" };
				return { overId: id, overMode: "place", overIndex: -1, overName: "" };
			}
			return { overId: "", overMode: "", overIndex: -1, overName: "" };
		}
		function onMove(ev) {
			const dx = ev.clientX - startX;
			const dy = ev.clientY - startY;
			if (!armed) {
				if (dx * dx + dy * dy < 36 || Date.now() - startAt < 140) return;
				armed = true;
				skipOpen.current = true;
				window.clearTimeout(timer);
			}
			ev.preventDefault();
			marqueeMoved.current = true;
			window.getSelection()?.removeAllRanges();
			latest = { ids, x: ev.clientX, y: ev.clientY, ...hitAt(ev.clientX, ev.clientY) };
			setCarry(latest);
		}
		function onUp() {
			window.clearTimeout(timer);
			cleanup();
			const done = latest;
			setCarry(null);
			if (done && (done.overMode === "crumb" || done.overId)) void finishCarry(done);
		}
		function cleanup() {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
		}
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onUp);
	}
	async function finishCarry(current) {
		const dragging = current.ids.filter((id) => gridFiles.some((file) => file.id === id));
		if (!dragging.length) return;
		if (current.overMode === "crumb") {
			if (view !== "folder") {
				setNote("這裡不能移入資料夾。");
				return;
			}
			const parentId = current.overId || "";
			const here = crumbs[crumbs.length - 1]?.id ?? "";
			if (parentId === here) {
				setNote("已經在這個資料夾。");
				return;
			}
			const ids = dragging.filter((id) => {
				const file = gridFiles.find((item) => item.id === id);
				return file && !file.local && id !== parentId;
			}).slice(0, 100);
			if (!ids.length) {
				setNote("這裡不能移入資料夾。");
				return;
			}
			await mutate((creds) => pikpakMove({ data: {
				creds,
				fileIds: ids,
				parentId
			} }), parentId ? `已移到「${current.overName || "資料夾"}」。` : "已移到雲端。");
			return;
		}
		if (!current.overId) return;
		if (current.overMode === "into") {
			const ids = dragging.filter((id) => {
				const file = gridFiles.find((item) => item.id === id);
				return file && !file.local && id !== current.overId;
			}).slice(0, 100);
			if (!ids.length || view === "local") {
				setNote("這裡不能移入資料夾。");
				return;
			}
			await mutate((creds) => pikpakMove({ data: {
				creds,
				fileIds: ids,
				parentId: current.overId
			} }), "已移入資料夾。");
			return;
		}
		const moving = new Set(dragging);
		const order = gridFiles.map((file) => file.id);
		const from = dragging.map((id) => order.indexOf(id)).filter((index) => index >= 0);
		const targetIndex = order.indexOf(current.overId);
		if (!from.length || targetIndex < 0) return;
		const rest = order.filter((id) => !moving.has(id));
		let at = rest.indexOf(current.overId);
		if (at < 0) return;
		if (Math.min(...from) < targetIndex) at += 1;
		rest.splice(at, 0, ...dragging);
		rememberOrder(sortKey, rest);
	}
	function openMove() {
		const ids = (selected.length ? selected : menuTarget ? [menuTarget] : []).filter((file) => !file.local).map((file) => file.id);
		if (!ids.length || view === "local") {
			setNote("這裡不能移動。");
			return;
		}
		moveIds.current = ids.slice(0, 100);
		setMoveCrumbs([{ id: "", name: "雲端" }]);
		setMoveFolders([]);
		setMoveQuery("");
		setMoveError("");
		setMoveOpen(true);
		setFileMenu(null);
	}
	async function confirmMove() {
		const parentId = moveCrumbs[moveCrumbs.length - 1]?.id ?? "";
		const ids = moveIds.current.filter((id) => id !== parentId);
		if (!ids.length || parentId && ids.includes(parentId)) return;
		setMoveOpen(false);
		await mutate((creds) => pikpakMove({ data: {
			creds,
			fileIds: ids,
			parentId
		} }), "已移動。");
	}
	function copySelection() {
		if (!selected.length) {
			setNote("先選取檔案。");
			return;
		}
		setClip({
			mode: "copy",
			files: selected
		});
		setNote("");
	}
	function cutSelection() {
		if (!selected.length) {
			setNote("先選取檔案。");
			return;
		}
		setClip({
			mode: "cut",
			files: selected
		});
		setNote("");
	}
	function selectAll() {
		setPicked(new Set(gridFiles.map((file) => file.id)));
		setNote("");
	}
	function openFileMenu(file, x, y) {
		setPicked((current) => current.has(file.id) ? current : /* @__PURE__ */ new Set([file.id]));
		setFileMenu({
			...placeMenu(x, y),
			fileId: file.id
		});
	}
	function toggle(id) {
		setPicked((current) => {
			const next = new Set(current);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}
	function rememberStars(ids, starred) {
		if (!ids.length) return;
		setStarBook((current) => {
			const next = { ...current };
			for (const id of ids) next[id] = starred;
			writeStars(next);
			return next;
		});
	}
	function isStarred(file) {
		if (file.id in starredOverride) return starredOverride[file.id];
		if (file.id in starBook) return starBook[file.id];
		return file.starred || view === "star";
	}
	async function toggleStar(file) {
		const next = !isStarred(file);
		const previous = starBook[file.id];
		setStarredOverride((current) => ({
			...current,
			[file.id]: next
		}));
		rememberStars([file.id], next);
		const creds = useShelf.getState().creds;
		if (!creds) return;
		const undo = () => {
			setStarredOverride((current) => {
				const copy = { ...current };
				delete copy[file.id];
				return copy;
			});
			setStarBook((current) => {
				const copy = { ...current };
				if (previous === void 0) delete copy[file.id];
				else copy[file.id] = previous;
				writeStars(copy);
				return copy;
			});
		};
		try {
			const result = await pikpakStar({ data: {
				creds,
				fileId: file.id,
				starred: next
			} });
			noteAuth(result);
			if (!result.ok) {
				undo();
				setNote(result.message || "沒有完成。");
			}
		} catch {
			undo();
			setNote("沒有完成。");
		}
	}
	async function starMany(list, starred) {
		const creds = useShelf.getState().creds;
		if (!creds || !list.length) return;
		const ids = list.map((file) => file.id);
		const previous = starBook;
		setStarredOverride((current) => {
			const next = { ...current };
			for (const id of ids) next[id] = starred;
			return next;
		});
		rememberStars(ids, starred);
		const undo = (chunk) => {
			setStarredOverride((current) => {
				const next = { ...current };
				for (const id of chunk) delete next[id];
				return next;
			});
			setStarBook((current) => {
				const next = { ...current };
				for (const id of chunk) if (previous[id] === void 0) delete next[id];
				else next[id] = previous[id];
				writeStars(next);
				return next;
			});
		};
		for (let index = 0; index < ids.length; index += 100) {
			const chunk = ids.slice(index, index + 100);
			try {
				const result = await pikpakStar({ data: {
					creds,
					fileIds: chunk,
					starred
				} });
				noteAuth(result);
				if (!result.ok) {
					undo(chunk);
					setNote(result.message || "沒有完成。");
					return;
				}
			} catch {
				undo(chunk);
				setNote("沒有完成。");
				return;
			}
		}
		if (view === "star") await load();
	}
	function openItem(file) {
		if (file.kind === "drive#folder") {
			if (file.local || view === "local") {
				setLocalCrumbs((stack) => [...stack, {
					id: file.id,
					name: file.name
				}]);
				setQuery("");
				return;
			}
			if (view === "pins" && !pinAt) setPinCrumbs((stack) => [...stack, {
				id: file.id,
				name: file.name
			}]);
			else if (view === "pins") setPinCrumbs((stack) => [...stack, {
				id: file.id,
				name: file.name
			}]);
			else setCrumbs((stack) => [...stack, {
				id: file.id,
				name: file.name
			}]);
			setQuery("");
			return;
		}
		if (isImage(file)) setPhoto(file);
		else setOpen(file);
	}
	async function mutate(run, okNote) {
		const creds = useShelf.getState().creds;
		if (!creds) return;
		setBusy(true);
		setNote("");
		try {
			const result = await run(creds);
			noteAuth(result);
			if (!result.ok) {
				setNote(result.message || "沒有完成。");
				return;
			}
			setNote(okNote || "");
			setPicked(/* @__PURE__ */ new Set());
			await load();
		} catch {
			setNote("沒有完成。");
		} finally {
			setBusy(false);
		}
	}
	async function paste() {
		if (!clip || !canPaste) {
			setNote("請進入資料夾再貼上。");
			return;
		}
		const ids = clip.files.map((file) => file.id).slice(0, 100);
		await mutate((creds) => clip.mode === "cut" ? pikpakMove({ data: {
			creds,
			fileIds: ids,
			parentId: here
		} }) : pikpakCopy({ data: {
			creds,
			fileIds: ids,
			parentId: here
		} }), clip.mode === "cut" ? "已移動。" : "已複製。");
		if (clip.mode === "cut") setClip(null);
	}
	async function commitName(file) {
		const name = draft.trim();
		setNaming(null);
		if (!name || name === file.name) return;
		await mutate(async (creds) => {
			const result = await pikpakRename({ data: {
				creds,
				fileId: file.id,
				name
			} });
			if (result.ok) useShelf.getState().renamePin(file.id, name);
			return result;
		}, "已重新命名。");
	}
	function beginFolder() {
		const taken = new Set(gridFiles.map((file) => file.name));
		let name = "新資料夾";
		if (taken.has(name)) {
			for (let index = 2; index < 100; index += 1) {
				const next = `新資料夾 (${index})`;
				if (!taken.has(next)) {
					name = next;
					break;
				}
			}
		}
		setFileMenu(null);
		setFolderDraft(name);
	}
	async function makeLocalFolder(name) {
		const saved = readDownloadPath();
		const mkdir = desktopBridge()?.mkdir;
		if (saved?.path && mkdir) {
			const relative = localAt === "local-root" ? name : `${localAt.slice("local-root/".length)}/${name}`;
			setBusy(true);
			setNote("");
			try {
				const result = await mkdir({
					directory: saved.path,
					relative
				});
				setNote(result?.ok ? "已建立資料夾。" : result?.message || "沒有建立資料夾。");
				if (result?.ok) await load();
			} catch {
				setNote("沒有建立資料夾。");
			} finally {
				setBusy(false);
			}
			return;
		}
		const root = localRootRef.current ?? await grantDownloadDir(true);
		const handle = localAt === "local-root" ? root : localDirRef.current.get(localAt);
		if (!handle?.getDirectoryHandle) {
			setNote(desktopBridge()?.desktop ? "請先更新 Windows 版，才能在本地建立資料夾。" : "請先選擇本地資料夾。");
			return;
		}
		setBusy(true);
		setNote("");
		try {
			try {
				await handle.getDirectoryHandle(name);
				setNote("已經有這個名稱。");
				return;
			} catch (error) {
				if (!error || error.name !== "NotFoundError") throw error;
			}
			await handle.getDirectoryHandle(name, { create: true });
			setNote("已建立資料夾。");
			await load();
		} catch {
			setNote("沒有建立資料夾。");
		} finally {
			setBusy(false);
		}
	}
	async function commitFolder() {
		const raw = String(folderDraft ?? "").trim();
		setFolderDraft(null);
		if (!raw || raw.length > 255 || /[\\/]/.test(raw) || view === "local" && (/[<>:"|?*\u0000-\u001f]/.test(raw) || /[. ]$/.test(raw) || raw === "." || raw === "..")) {
			setNote("這個名稱不能用。");
			return;
		}
		if (view === "local") {
			await makeLocalFolder(raw);
			return;
		}
		if (view !== "folder" && !inPinsFolder) {
			setNote("請先進入雲端資料夾。");
			return;
		}
		await mutate((creds) => pikpakMkdir({ data: {
			creds,
			parentId: here,
			name: raw
		} }), "已建立資料夾。");
	}
	function saveTags(next) {
		writeTagBook(next);
		setTagBook(next);
		if (view === "tags") setFiles(filmsAsFiles(next));
	}
	function openTagPanel(targets) {
		const videos = targets.filter((file) => isVideo(file));
		if (!videos.length) {
			setNote("請選影片再加標籤。");
			return;
		}
		setFileMenu(null);
		setTagPanel(videos);
		setTypeName("");
		setNewTagName("");
	}
	function addTypeNamed(name) {
		const names = String(name || "").split("、").map((part) => part.trim()).filter(Boolean);
		if (!names.length) {
			setNote("這個名稱不能用。");
			return "";
		}
		let book = tagBook;
		let lastId = "";
		const failed = [];
		for (const item of names) {
			const result = createType(book, item);
			if (!result.ok) {
				failed.push(item);
				continue;
			}
			book = result.book;
			lastId = result.id;
		}
		if (!lastId) {
			setNote("這些名稱不能用，或已經有了。");
			return "";
		}
		saveTags(book);
		setTagTypeId(lastId);
		setTypeName("");
		setRenaming("");
		setNote(failed.length ? `已新增。這幾個沒有加上：${failed.join("、")}` : "");
		return lastId;
	}
	function addTagNamed(typeId, name, files) {
		const names = String(name || "").split("、").map((part) => part.trim()).filter(Boolean);
		if (!names.length) {
			setNote("這個名稱不能用。");
			return false;
		}
		let book = tagBook;
		let lastId = "";
		const made = [];
		const failed = [];
		for (const item of names) {
			const result = createTag(book, typeId, item);
			if (!result.ok) {
				if (!book.types.some((type) => type.id === typeId)) {
					setNote(result.message);
					return false;
				}
				failed.push(item);
				continue;
			}
			book = result.book;
			lastId = result.id;
			made.push(result.id);
		}
		if (!made.length) {
			setNote("這些名稱不能用，或這個類型下已經有了。");
			return false;
		}
		for (const id of made) {
			for (const file of files || []) book = toggleFilmTag(book, file, id, true);
		}
		saveTags(book);
		setFocusTag(lastId);
		setNewTagName("");
		setRenaming("");
		setNote(failed.length ? `已新增。這幾個沒有加上：${failed.join("、")}` : "");
		return true;
	}
	function openTagDetail(kind, item) {
		setTagDetail({ kind, id: item.id });
		setRenameValue(item.name);
		setNote("");
	}
	function saveTagDetail() {
		if (!tagDetail) return;
		const result = tagDetail.kind === "type" ? renameType(tagBook, tagDetail.id, renameValue) : renameTag(tagBook, tagDetail.id, renameValue);
		if (!result.ok) {
			setNote(result.message);
			return;
		}
		saveTags(result.book);
		setNote("");
		setTagDetail(null);
	}
	function deleteTagDetail() {
		if (!tagDetail) return;
		if (tagDetail.kind === "type") {
			const gone = new Set(tagBook.tags.filter((tag) => tag.typeId === tagDetail.id).map((tag) => tag.id));
			saveTags(removeType(tagBook, tagDetail.id));
			setPickedTags((current) => current.filter((id) => !gone.has(id)));
			if (gone.has(focusTag)) setFocusTag("");
			if (tagTypeId === tagDetail.id) setTagTypeId("");
			setNote("已刪除類型。");
		} else {
			saveTags(removeTag(tagBook, tagDetail.id));
			setPickedTags((current) => current.filter((id) => id !== tagDetail.id));
			if (focusTag === tagDetail.id) setFocusTag("");
			setNote("已刪除標籤。");
		}
		setTagDetail(null);
		setRenaming("");
	}
	function confirmTagWipe() {
		if (tagWipe === "all") {
			saveTags({ types: [], tags: [], films: [] });
			setPickedTags([]);
			setFocusTag("");
			setTagTypeId("");
			setTagDetail(null);
			setNote("已刪除全部標籤。");
		} else if (tagWipe === "picked") {
			const ids = pickedTags.slice();
			saveTags(removeTags(tagBook, ids));
			setPickedTags([]);
			if (ids.includes(focusTag)) setFocusTag("");
			if (tagDetail?.kind === "tag" && ids.includes(tagDetail.id)) setTagDetail(null);
			setNote(`已刪除 ${ids.length} 個標籤。`);
		}
		setTagWipe("");
	}
	function flipTag(tagId) {
		if (!tagPanel?.length) return;
		const on = !tagPanel.every((file) => filmHasTag(tagBook, file, tagId));
		let book = tagBook;
		for (const file of tagPanel) book = toggleFilmTag(book, file, tagId, on);
		saveTags(book);
	}
	async function openShare() {
		const parsed = parseShare(shareLink);
		if (!parsed) {
			setShareError("請貼上 PikPak 分享連結。");
			return;
		}
		const creds = useShelf.getState().creds;
		if (!creds) return;
		setShareBusy(true);
		setShareError("");
		try {
			const result = await pikpakShareOpen({ data: {
				creds,
				shareId: parsed.shareId,
				passCode: sharePass || parsed.passCode,
				parentId: parsed.parentId
			} });
			noteAuth(result);
			if (!result.ok || !result.passCodeToken) {
				setShareError(result.message || "分享連結打不開。");
				return;
			}
			setShareSession({
				shareId: parsed.shareId,
				passCodeToken: result.passCodeToken,
				files: result.files ?? []
			});
		} catch {
			setShareError("分享連結打不開。");
		} finally {
			setShareBusy(false);
		}
	}
	async function saveShare(ids) {
		if (!shareSession) return;
		await mutate((creds) => pikpakShareSave({ data: {
			creds,
			shareId: shareSession.shareId,
			passCodeToken: shareSession.passCodeToken,
			fileIds: ids,
			parentId: preferredFolder("")
		} }), "已儲存");
	}
	async function playFile(file) {
		if (file.localPath && desktopBridge()?.play) {
			setNote("正在打開…");
			const local = await desktopPlay({
				urls: [file.localPath],
				titles: [file.name],
				theme,
				...picturePayload()
			});
			setNote(local?.ok ? [local.dlss, local.hdr].filter(Boolean).join(" ") : local?.message || "沒有打開。");
			return;
		}
		if (file.localFile) {
			setOpen({
				...file,
				localPlay: URL.createObjectURL(file.localFile)
			});
			setNote("");
			return;
		}
		const creds = useShelf.getState().creds;
		if (!creds) return;
		setNote("正在打開…");
		const result = await pikpakOriginals({ data: {
			creds,
			fileIds: [file.id]
		} });
		noteAuth(result);
		if (!result.ok || !result.links?.length) {
			setNote(result.message || "沒有拿到原檔直鏈。");
			return;
		}
		const payload = {
			urls: result.links.map((link) => link.url),
			titles: result.links.map(() => file.name),
			theme,
			...picturePayload()
		};
		const local = await desktopPlay(payload);
		if (local) {
			setNote(local.ok ? [local.dlss, local.hdr].filter(Boolean).join(" ") : local.message || "沒有打開。");
			return;
		}
		setWebPlay({
			items: result.links.map((link) => ({ url: link.url, title: file.name, blob: false })),
			index: 0
		});
		setNote("");
	}
	function clickCard(file) {
		if (file.kind === "drive#folder" || !isVideo(file)) {
			openItem(file);
			return;
		}
		if (clickTimer.current) {
			window.clearTimeout(clickTimer.current);
			clickTimer.current = null;
			setOpen(file);
			return;
		}
		clickTimer.current = window.setTimeout(() => {
			clickTimer.current = null;
			playFile(file);
		}, 120);
	}
	function doubleCard(file) {
		if (clickTimer.current) {
			window.clearTimeout(clickTimer.current);
			clickTimer.current = null;
		}
		if (file.kind === "drive#folder") return;
		if (file.localPath && isVideo(file)) {
			playFile(file);
			return;
		}
		if (isImage(file)) setPhoto(file);
		else setOpen(file);
	}
	function closeSlides() {
		setSlides((current) => {
			if (current) for (const item of current) if (item.blob) URL.revokeObjectURL(item.src);
			return null;
		});
	}
	async function playSlides(queue) {
		const cloud = queue.filter((file) => !file.localFile && !file.localPath);
		const links = new Map();
		if (cloud.length) {
			const creds = useShelf.getState().creds;
			if (!creds) {
				setNote("請先登入。");
				return;
			}
			setBusy(true);
			setNote("正在取得圖片…");
			try {
				for (let start = 0; start < cloud.length; start += 40) {
					const result = await pikpakOriginals({ data: {
						creds: useShelf.getState().creds ?? creds,
						fileIds: cloud.slice(start, start + 40).map((file) => file.id)
					} });
					noteAuth(result);
					if (!result.ok) break;
					for (const link of result.links ?? []) if (link?.id && link.url) links.set(link.id, link.url);
				}
			} finally {
				setBusy(false);
			}
		}
		const items = [];
		for (const file of queue) {
			if (file.localFile) {
				items.push({ src: URL.createObjectURL(file.localFile), title: file.name, blob: true });
				continue;
			}
			if (file.localPath) {
				const reader = desktopBridge()?.image;
				if (!reader) continue;
				const result = await reader({ path: file.localPath });
				if (result?.url) items.push({ src: result.url, title: file.name, blob: false });
				continue;
			}
			const thumb = file.thumbnailLink
				? file.local
					? file.thumbnailLink
					: withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`)
				: "";
			const url = links.get(file.id);
			let src = thumb;
			if (!src && url) {
				const ext = String(file.extension || file.name || "").toLowerCase().match(/([a-z0-9]{2,8})$/)?.[1] || "jpg";
				src = withAppPrefix(`/api/photo?u=${encodeURIComponent(url)}&e=${encodeURIComponent(ext)}`);
			}
			if (!src) continue;
			items.push({ src, title: file.name, blob: false });
		}
		if (!items.length) {
			setNote(queue.some((file) => file.localPath) ? "這個 Windows 版還不能放本地圖片。請先完全退出後換上新版。" : "沒有可播放的圖片。");
			return;
		}
		setSlideAt(0);
		setSlides(items);
		setNote("");
	}
	async function playList(mode) {
		const videos = gridFiles.filter(isVideo);
		const images = gridFiles.filter((file) => file.kind === "drive#file" && !isVideo(file) && (isImage(file) || file.thumbnailLink || file.localFile));
		if (!videos.length) {
			if (!images.length) {
				setNote("沒有可播放的影片或圖片。");
				return;
			}
			await playSlides(mode === "shuffle" ? images.slice().sort(() => Math.random() - .5) : images.slice());
			return;
		}
		const queue = mode === "shuffle" ? videos.slice().sort(() => Math.random() - .5) : videos;
		if (view === "local" || queue[0]?.localPath || queue[0]?.localFile) {
			if (desktopBridge()?.play) {
				const urls = queue.map((file) => file.localPath).filter(Boolean);
				if (!urls.length) {
					setNote("沒有可播放的本地影片。");
					return;
				}
				setNote("正在打開…");
				const local = await desktopPlay({
					urls,
					titles: queue.map((file) => file.name),
					theme,
					...picturePayload()
				});
				setNote(local?.ok ? [local.dlss, local.hdr].filter(Boolean).join(" ") : local?.message || "沒有打開。");
				return;
			}
			const files = queue.filter((file) => file.localFile);
			if (!files.length) {
				setNote("沒有可播放的本地影片。");
				return;
			}
			setWebPlay({
				items: files.map((file) => ({ url: URL.createObjectURL(file.localFile), title: file.name, blob: true })),
				index: 0
			});
			setNote("");
			return;
		}
		const creds = useShelf.getState().creds;
		if (!creds) return;
		const ids = queue.slice(0, 40).map((file) => file.id);
		setBusy(true);
		setNote("正在取得直鏈…");
		const result = await pikpakOriginals({ data: {
			creds,
			fileIds: ids
		} });
		noteAuth(result);
		setBusy(false);
		if (!result.ok || !result.links?.length) {
			setNote(result.message || "沒有拿到任何原檔直鏈。");
			return;
		}
		const titleOf = (link) => queue.find((file) => file.id === link.id)?.name ?? "影片";
		const payload = {
			urls: result.links.map((link) => link.url),
			titles: result.links.map(titleOf),
			theme,
			...picturePayload()
		};
		const local = await desktopPlay(payload);
		if (local) {
			setNote(local.ok ? [local.dlss, local.hdr].filter(Boolean).join(" ") : local.message || "清單直鏈取得失敗。");
			return;
		}
		setWebPlay({
			items: result.links.map((link) => ({
				url: link.url,
				title: titleOf(link),
				blob: false
			})),
			index: 0
		});
		setNote("");
	}
	async function makeMcp() {
		const creds = useShelf.getState().creds;
		if (!creds) return;
		setBusy(true);
		try {
			const result = await mcpOpen({ data: { creds } });
			setMcpToken(result.token ?? "");
			if (!result.token) setNote("沒有產生通行碼。");
		} catch {
			setNote("沒有產生通行碼。");
		} finally {
			setBusy(false);
		}
	}
	const origin = typeof window === "undefined" ? "" : window.location.origin;
	const mcpUrl = `${origin}/mcp`;
	const mcpWithToken = mcpToken ? `${origin}/mcp/${encodeURIComponent(mcpToken)}` : "";
	const pickedTagRows = tagBook.tags.filter((tag) => pickedTags.includes(tag.id));
	const trail = view === "tags" ? [
		{ id: "tags", name: "標籤" },
		...pickedTagRows.map((tag) => ({ id: tag.id, name: tag.name }))
	] : view === "local" ? localCrumbs : view === "pins" ? pinCrumbs : view === "folder" ? crumbs : [{
		id: view,
		name: view === "all" ? "全部" : view === "star" ? "收藏" : "常用"
	}];
	const menuTarget = fileMenu?.fileId ? files.find((file) => file.id === fileMenu.fileId) ?? null : null;
	layerRef.current = {
		file: Boolean(fileMenu),
		ask: deleteAsk,
		photo: Boolean(photo),
		film: Boolean(open),
		panel: Boolean(menu)
	};
	actionRef.current = {
		back: () => {
			if (slides) {
				closeSlides();
				return;
			}
			if (webPlay) {
				setWebPlay((play) => play && play.index > 0 ? { ...play, index: play.index - 1 } : play);
				return;
			}
			if (tagWipe) {
				setTagWipe("");
				return;
			}
			if (moveOpen) {
				setMoveOpen(false);
				return;
			}
			const layer = layerRef.current;
			if (layer.file) {
				setFileMenu(null);
				return;
			}
			if (layer.ask) {
				setDeleteAsk(false);
				return;
			}
			if (layer.photo) {
				setPhoto(null);
				return;
			}
			if (layer.film) {
				setOpen(null);
				return;
			}
			if (layer.panel) {
				setMenu(null);
				return;
			}
			if (tagDetail) {
				setTagDetail(null);
				return;
			}
			stepHistory(-1);
		},
		forward: () => {
			if (webPlay) {
				setWebPlay((play) => play && play.index + 1 < play.items.length ? { ...play, index: play.index + 1 } : play);
				return;
			}
			stepHistory(1);
		},
		copy: copySelection,
		cut: cutSelection,
		paste: () => {
			paste();
		},
		selectAll,
		dismiss: () => {
			if (slides) {
				closeSlides();
				return;
			}
			if (tagWipe) {
				setTagWipe("");
				return;
			}
			if (tagDetail) {
				setTagDetail(null);
				return;
			}
			if (tagPanel) {
				setTagPanel(null);
				return;
			}
			if (folderDraft != null) {
				setFolderDraft(null);
				return;
			}
			if (moveOpen) {
				setMoveOpen(false);
				return;
			}
			setFileMenu(null);
		}
	};
	return /* @__PURE__ */ jsxs("div", {
		className: `shelf-app relative flex h-dvh max-h-dvh flex-col bg-ink text-ivory ${desktop ? "is-desktop" : ""}`,
		onDragEnter: (event) => {
			if (!dragHasFiles(event)) return;
			event.preventDefault();
			dragDepth.current += 1;
			setDragOver(true);
		},
		onDragOver: (event) => {
			if (!dragHasFiles(event)) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
		},
		onDragLeave: () => {
			dragDepth.current = Math.max(0, dragDepth.current - 1);
			if (!dragDepth.current) setDragOver(false);
		},
		onDrop: (event) => {
			if (!dragHasFiles(event)) return;
			event.preventDefault();
			dragDepth.current = 0;
			setDragOver(false);
			collectDrop(event.dataTransfer).then((files) => {
				if (!files.length) setNote("沒有可上傳的檔案。");
				else uploadFiles(files);
			});
		},
		children: [
			dragOver ? /* @__PURE__ */ jsx("div", {
				className: "pointer-events-none absolute inset-0 z-40 grid place-items-center bg-ink/75",
				children: /* @__PURE__ */ jsx("p", {
					className: "rounded-xl border border-line bg-panel px-6 py-4 text-sm",
					children: "放開即可上傳到這個資料夾"
				})
			}) : null,
			/* @__PURE__ */ jsx("header", {
				className: "relative z-20 shrink-0 border-b border-line bg-ink/95 backdrop-blur",
				children: /* @__PURE__ */ jsxs("div", {
					className: "flex items-center gap-2 px-3 py-3 sm:px-5",
					children: [
						/* @__PURE__ */ jsx(RealmSwitch, {}),
						/* @__PURE__ */ jsxs("div", {
							className: "ml-auto flex items-center gap-1",
							children: [/* @__PURE__ */ jsx("button", {
								type: "button",
								className: "grid size-11 place-items-center rounded-lg lg:hidden",
								"aria-label": "選單",
								onClick: () => setMenuOpen((v) => !v),
								children: /* @__PURE__ */ jsx(Menu, { className: "size-5" })
							}), /* @__PURE__ */ jsx("div", {
								className: `nav-clip ${navOpen ? "is-open" : ""}`,
								children: /* @__PURE__ */ jsxs("nav", {
								className: `${menuOpen ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-b border-line bg-panel p-2 lg:static lg:flex lg:flex-row lg:border-0 lg:bg-transparent lg:p-0`,
								children: [/* @__PURE__ */ jsx("button", {
									type: "button",
									onClick: () => void enterLocal(),
									className: `h-10 rounded-lg border px-3 text-sm ${view === "local" ? "border-brass bg-[#3a2e22] text-brass" : "border-line text-ivory"}`,
									children: "本地"
								}), /* @__PURE__ */ jsx("button", {
									type: "button",
									onClick: () => {
										setView("tags");
										setMenuOpen(false);
										setQuery("");
									},
									className: `h-10 rounded-lg border px-3 text-sm ${view === "tags" ? "border-brass bg-[#3a2e22] text-brass" : "border-line text-ivory"}`,
									children: "標籤"
								}), [
										["folder", "雲端"],
										["all", "全部"],
										["star", "收藏"],
										["pins", "常用"]
									].map(([id, label]) => /* @__PURE__ */ jsx("button", {
										type: "button",
										onClick: () => {
											setView(id);
											setMenuOpen(false);
											setQuery("");
										},
										className: `h-10 rounded-lg border px-3 text-sm ${view === id ? "border-brass bg-[#3a2e22] text-brass" : "border-line text-ivory"}`,
										children: label
									}, id)),
									/* @__PURE__ */ jsx("button", {
										type: "button",
										className: "h-10 rounded-lg border border-line px-3 text-sm",
										onClick: () => {
											setMenu("share");
											setMenuOpen(false);
										},
										children: "分享"
									}),
									/* @__PURE__ */ jsx("button", {
										type: "button",
										className: "h-10 rounded-lg border border-line px-3 text-sm",
										onClick: () => {
											setMenu("mcp");
											setMenuOpen(false);
										},
										children: "連接 Grok"
									})
								]
							})
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "hidden size-10 place-items-center rounded-lg border border-line lg:grid",
								"aria-label": navOpen ? "收合選單" : "打開選單",
								"aria-expanded": navOpen,
								onClick: () => setNavOpen((open) => !open),
								children: /* @__PURE__ */ jsx(ChevronRight, { className: `nav-chevron size-4 ${navOpen ? "is-open" : ""}` })
							})]
						})
					]
				})
			}),
			/* @__PURE__ */ jsx("div", {
				className: "z-10 shrink-0 border-b border-line bg-ink/95 backdrop-blur",
				children: /* @__PURE__ */ jsxs("div", {
					className: "flex w-full flex-col gap-3 px-3 py-3 sm:px-4",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "shelf-tools flex flex-wrap items-center gap-2",
							children: [
								/* @__PURE__ */ jsx("div", {
									className: "flex min-w-0 basis-full items-center gap-1 text-sm sm:basis-auto sm:flex-1",
									children: trail.map((crumb, index) => /* @__PURE__ */ jsxs("button", {
										type: "button",
										className: `max-w-40 truncate rounded-md px-1 ${carry?.overMode === "crumb" && carry.overIndex === index ? "bg-brass/40 text-ivory" : "text-mist"}`,
										"data-crumb": view === "folder" ? "" : void 0,
										"data-crumb-id": crumb.id,
										"data-crumb-index": index,
										"data-crumb-name": crumb.name,
										onClick: () => {
											if (view === "tags") {
												if (index === 0) setPickedTags([]);
												else setPickedTags((current) => current.filter((id) => id !== crumb.id));
												setTrailTick((tick) => tick + 1);
												return;
											}
											if (view === "local") setLocalCrumbs(localCrumbs.slice(0, index + 1));
											else if (view === "pins") setPinCrumbs(pinCrumbs.slice(0, index + 1));
											else if (view === "folder") setCrumbs(crumbs.slice(0, index + 1));
										},
										children: [index ? " / " : "", crumb.name]
									}, `${crumb.id}-${index}`))
								}),
								/* @__PURE__ */ jsxs("label", {
									className: "shelf-search relative min-w-0 flex-1 sm:max-w-xs",
									children: [/* @__PURE__ */ jsx(Search, { className: "pointer-events-none absolute top-3 left-3 size-4 text-mist" }), /* @__PURE__ */ jsx("input", {
										value: query,
										onChange: (event) => setQuery(event.target.value),
										placeholder: view === "tags" ? "搜尋標籤或影片" : view === "local" ? "搜尋本地" : view === "star" ? "搜尋收藏" : view === "pins" ? "搜尋常用" : view === "all" ? "搜尋全部影片" : "搜尋這個資料夾",
										className: "h-10 w-full rounded-lg border border-line bg-panel pr-3 pl-10 text-sm"
									})]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									className: "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line px-3 text-sm",
									"aria-label": "清單播放",
									onClick: () => void playList("order"),
									children: [/* @__PURE__ */ jsx(ListVideo, { className: "size-4" }), /* @__PURE__ */ jsx("span", {
										className: "max-lg:sr-only",
										children: "清單播放"
									})]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									className: "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line px-3 text-sm",
									"aria-label": "隨機播放",
									onClick: () => void playList("shuffle"),
									children: [/* @__PURE__ */ jsx(Shuffle, { className: "size-4" }), /* @__PURE__ */ jsx("span", {
										className: "max-lg:sr-only",
										children: "隨機播放"
									})]
								}),
								/* @__PURE__ */ jsxs("select", {
									value: sort,
									onChange: (event) => {
										setFolderSort(sortKey, event.target.value);
										setHandOrder((current) => {
											if (!current[sortKey]) return current;
											const next = { ...current };
											delete next[sortKey];
											return writeHand(next);
										});
									},
									"aria-label": "排序",
									className: "h-10 min-w-0 rounded-lg border border-line bg-panel px-2 text-sm max-lg:flex-1",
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
										})
									]
								}),
								/* @__PURE__ */ jsxs("select", {
									value: cardSize,
									onChange: (event) => setCardSize(event.target.value),
									"aria-label": "卡片大小",
									className: "h-10 min-w-0 rounded-lg border border-line bg-panel px-2 text-sm max-lg:flex-1",
									children: [
										/* @__PURE__ */ jsx("option", {
											value: "sm",
											children: "小 · 10"
										}),
										/* @__PURE__ */ jsx("option", {
											value: "md",
											children: "中 · 8"
										}),
										/* @__PURE__ */ jsx("option", {
											value: "lg",
											children: "大 · 6"
										})
									]
								}),
								canMakeFolder ? /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "建立資料夾",
									title: "建立資料夾",
									disabled: busy,
									onClick: beginFolder,
									children: /* @__PURE__ */ jsx(FolderPlus, { className: "size-4" })
								}) : null,
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "上傳",
									disabled: busy,
									onClick: () => uploadRef.current?.click(),
									children: /* @__PURE__ */ jsx(Upload, { className: "size-4" })
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "下載",
									"aria-pressed": downloadsOpen,
									onClick: () => {
										setMagnetsOpen(false);
										setDownloadsOpen((open) => !open);
									},
									children: /* @__PURE__ */ jsx(Download, { className: `size-4 ${downloadsOpen ? "text-brass" : ""}` })
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "磁力",
									"aria-pressed": magnetsOpen,
									onClick: () => {
										setDownloadsOpen(false);
										setMagnetsOpen((open) => !open);
									},
									children: /* @__PURE__ */ jsx(Magnet, { className: `size-4 ${magnetsOpen ? "text-brass" : ""}` })
								}),
								/* @__PURE__ */ jsx("input", {
									ref: uploadRef,
									type: "file",
									multiple: true,
									className: "hidden",
									onChange: (event) => {
										const list = Array.from(event.target.files ?? []);
										event.target.value = "";
										uploadFiles(list);
									}
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "重新整理",
									onClick: () => void load(),
									children: /* @__PURE__ */ jsx(RefreshCw, { className: "size-4" })
								})
							]
						}),
						captchaUrl ? /* @__PURE__ */ jsxs("p", {
							className: "text-sm text-brass",
							children: [
								"需要驗證。",
								/* @__PURE__ */ jsx("a", {
									className: "underline underline-offset-4",
									href: captchaUrl,
									target: "_blank",
									rel: "noreferrer",
									children: "打開驗證頁"
								}),
								"，完成後按重新整理。"
							]
						}) : null,
						error ? /* @__PURE__ */ jsx("p", {
							className: "text-sm text-danger",
							children: error
						}) : null,
						note ? /* @__PURE__ */ jsx("p", {
							className: "text-sm text-mist",
							children: note
						}) : null,
						folderDraft != null ? /* @__PURE__ */ jsxs("form", {
							className: "flex flex-wrap items-center gap-2",
							onSubmit: (event) => {
								event.preventDefault();
								void commitFolder();
							},
							children: [/* @__PURE__ */ jsx("input", {
								autoFocus: true,
								value: folderDraft,
								onChange: (event) => setFolderDraft(event.target.value),
								onKeyDown: (event) => {
									if (event.key !== "Escape") return;
									event.preventDefault();
									event.stopPropagation();
									setFolderDraft(null);
								},
								"aria-label": "資料夾名稱",
								className: "h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm sm:max-w-xs"
							}), /* @__PURE__ */ jsx("button", {
								type: "submit",
								disabled: busy,
								className: "h-10 rounded-lg border border-brass bg-[#3a2e22] px-3 text-sm font-semibold text-brass disabled:opacity-60",
								children: "建立"
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-10 rounded-lg border border-line px-3 text-sm",
								onClick: () => setFolderDraft(null),
								children: "取消"
							})]
						}) : null,
						selected.length || clip ? /* @__PURE__ */ jsxs("div", {
							"data-selection-keep": "",
							className: "flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-sm",
							children: [
								/* @__PURE__ */ jsxs("span", { children: [selected.length, " 個"] }),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.length,
									onClick: copySelection,
									children: "複製"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.length,
									onClick: cutSelection,
									children: "剪下"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !canPaste || busy,
									onClick: () => void paste(),
									children: "貼上"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.length || view === "local" || busy,
									onClick: openMove,
									children: "移動"
								}),
								selected.some((file) => file.kind === "drive#file") ? /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									onClick: () => {
										const filesOnly = selected.filter((file) => file.kind === "drive#file");
										starMany(filesOnly, !filesOnly.every((file) => isStarred(file)));
									},
									children: selected.filter((file) => file.kind === "drive#file").every((file) => isStarred(file)) ? "取消收藏" : "加入收藏"
								}) : null,
								selected.some((file) => file.kind === "drive#folder") ? /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									onClick: () => addPins(selected.filter((file) => file.kind === "drive#folder").map(toPin)),
									children: "加入常用"
								}) : null,
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: view === "local" || !selected.some((file) => file.kind === "drive#file" && !file.local),
									onClick: () => {
										startDownloads(selected);
									},
									children: "下載"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.some((file) => isVideo(file)),
									onClick: () => openTagPanel(selected),
									children: "標籤"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-9 px-2 text-danger",
									disabled: !selected.length || view === "local",
									onClick: () => setDeleteAsk(true),
									children: "刪除"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "ml-auto h-9 px-2",
									onClick: () => setPicked(/* @__PURE__ */ new Set()),
									children: "取消選取"
								})
							]
						}) : null
					]
				})
			}),
			/* @__PURE__ */ jsx("div", {
				ref: scrollerRef,
				className: "min-h-0 flex-1 overflow-y-auto overscroll-contain",
				onPointerDown: (event) => {
					if (event.button !== 0) return;
					const target = event.target;
					if (!(target instanceof Element)) return;
					if (target.closest("button, a, input, textarea, select, [data-file-card], [data-tag-browser]")) return;
					beginMarquee(event, event.ctrlKey || event.metaKey || event.shiftKey);
				},
				onContextMenu: (event) => {
					if (downloadsOpen || magnetsOpen || keepTextMenu(event)) return;
					event.preventDefault();
					setFileMenu({
						...placeMenu(event.clientX, event.clientY),
						fileId: null
					});
				},
				children: downloadsOpen ? /* @__PURE__ */ jsx(DownloadsPage, {}) : magnetsOpen ? /* @__PURE__ */ jsx(MagnetsPage, {
					parentId: preferredFolder(here),
					onAuthLost: expire,
					onCaptcha: setCaptchaUrl
				}) : /* @__PURE__ */ jsxs("div", {
					className: `shelf-pane flex w-full flex-col gap-4 px-3 py-4 sm:px-4 ${pageLeaving ? "is-out" : "is-in"}`,
					children: [frameView === "tags" ? /* @__PURE__ */ jsxs("div", {
						"data-tag-browser": "",
						className: "space-y-3",
						children: [/* @__PURE__ */ jsxs("div", {
							className: "flex flex-wrap items-center gap-2",
							children: [/* @__PURE__ */ jsxs("form", {
								className: "flex items-center gap-2",
								onSubmit: (event) => {
									event.preventDefault();
									addTypeNamed(typeName);
								},
								children: [/* @__PURE__ */ jsx("input", {
									value: typeName,
									onChange: (event) => setTypeName(event.target.value),
									placeholder: "類型名稱，用、分開",
									"aria-label": "類型名稱",
									className: "h-9 w-36 rounded-lg border border-line bg-ink px-2 text-sm"
								}), /* @__PURE__ */ jsx("button", {
									type: "submit",
									className: "h-9 rounded-lg border border-line px-3 text-sm",
									children: "新增類型"
								})]
							}), pickedTags.length ? /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-9 px-2 text-sm text-danger",
								onClick: () => setTagWipe("picked"),
								children: "刪除已選"
							}) : null, pickedTags.length ? /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-9 px-2 text-sm text-mist",
								onClick: () => setPickedTags([]),
								children: "清除篩選"
							}) : null, tagBook.tags.length || tagBook.types.length ? /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-9 px-2 text-sm text-danger",
								onClick: () => setTagWipe("all"),
								children: "全部刪除"
							}) : null, /* @__PURE__ */ jsx("span", {
								className: "text-xs text-mist",
								children: "可同時選不同類型的標籤，影片要全部符合。"
							})]
						}), tagBook.types.map((type) => {
							const tags = tagBook.tags.filter((tag) => tag.typeId === type.id);
							return /* @__PURE__ */ jsxs("div", {
								className: "space-y-2",
								children: [/* @__PURE__ */ jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [/* @__PURE__ */ jsx("span", {
										className: "text-sm",
										onContextMenu: (event) => {
											event.preventDefault();
											event.stopPropagation();
											openTagDetail("type", type);
										},
										children: type.name
									}), /* @__PURE__ */ jsxs("form", {
										className: "flex items-center gap-2",
										onSubmit: (event) => {
											event.preventDefault();
											const input = event.currentTarget.elements.namedItem("tag");
											if (addTagNamed(type.id, input.value)) input.value = "";
										},
										children: [/* @__PURE__ */ jsx("input", {
											name: "tag",
											placeholder: "標籤名稱，用、分開",
											"aria-label": `${type.name}的標籤名稱`,
											className: "h-9 w-36 rounded-lg border border-line bg-ink px-2 text-sm"
										}), /* @__PURE__ */ jsx("button", {
											type: "submit",
											className: "h-9 rounded-lg border border-line px-3 text-sm",
											children: "新增標籤"
										})]
									})]
								}), tags.length ? /* @__PURE__ */ jsx("div", {
									className: "flex flex-wrap items-center gap-2 pl-3",
									children: tags.map((tag) => /* @__PURE__ */ jsx("button", {
										type: "button",
										onClick: () => {
											setPickedTags((current) => current.includes(tag.id) ? current.filter((id) => id !== tag.id) : current.concat(tag.id));
										},
										onContextMenu: (event) => {
											event.preventDefault();
											event.stopPropagation();
											openTagDetail("tag", tag);
										},
										className: `h-9 rounded-lg border px-3 text-sm ${pickedTags.includes(tag.id) ? "border-brass bg-[#3a2e22] text-brass" : "border-line"}`,
										children: tag.name
									}, tag.id))
								}) : null]
							}, type.id);
						})]
					}) : null, !pageLeaving && settled && readyKey === navKey && !gridFiles.length ? /* @__PURE__ */ jsx("p", {
						className: "py-16 text-center text-sm text-mist",
						children: frameView === "tags" ? tagBook.types.length ? pickedTags.length ? "沒有同時符合這些標籤的影片。" : "點選不同類型的標籤來篩選，或在影片上按右鍵加上標籤。" : "還沒有標籤。先新增類型，再在類型下面新增標籤。" : frameView === "local" ? localNeedsGrant ? "還沒有本地資料夾。按一下選擇，之後下載也會放在這裡。" : "這個資料夾是空的。" : frameView === "star" ? "還沒有收藏。" : frameView === "pins" && !pinAt ? "還沒有常用。在項目上點選，再按「加入常用」。" : "這裡還沒有影片。"
					}) : null, frameView === "local" && localNeedsGrant ? /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "mx-auto h-10 rounded-lg border border-line px-4 text-sm",
						onClick: () => void enterLocal(),
						children: "選擇本地資料夾"
					}) : null, /* @__PURE__ */ jsx("div", {
						className: "shelf-grid",
						"data-size": cardSize,
						style: { "--cols": String(rowCount(cardSize)) },
						children: gridFiles.map((file) => {
							const hot = picked.has(file.id);
							const heldCard = carry?.ids.includes(file.id);
							const intoHere = carry?.overMode === "into" && carry.overId === file.id;
							const placeHere = carry?.overMode === "place" && carry.overId === file.id;
							const thumb = file.thumbnailLink ? file.local ? file.thumbnailLink : withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`) : "";
							return /* @__PURE__ */ jsxs("article", {
								className: `group relative overflow-hidden rounded-card border border-line bg-panel ${file.kind === "drive#folder" ? "folder-card" : "film-card"} ${hot ? "is-hot ring-2 ring-brass" : ""} ${intoHere ? "ring-2 ring-brass" : ""} ${heldCard ? "opacity-40" : ""}`,
								"data-file-card": "",
								"data-file-id": file.id,
								"data-file-kind": file.kind,
								"data-selection-keep": hot ? "" : void 0,
								onContextMenu: (event) => {
									if (keepTextMenu(event)) return;
									event.preventDefault();
									event.stopPropagation();
									openFileMenu(file, event.clientX, event.clientY);
								},
								children: [
									/* @__PURE__ */ jsxs("button", {
										type: "button",
										className: "block w-full text-left",
										"data-drop": file.kind === "drive#folder" ? "into" : "place",
										onDragStart: (event) => event.preventDefault(),
										onPointerDown: (event) => {
											if (event.button !== 0 || event.ctrlKey || event.metaKey) return;
											beginCarry(event, file);
											if (picked.size && !hot) {
												skipOpen.current = true;
												return;
											}
											skipOpen.current = false;
										},
										onClick: (event) => {
											if (marqueeMoved.current) {
												marqueeMoved.current = false;
												event.preventDefault();
												return;
											}
											if (textSelected()) return;
											if (event.ctrlKey || event.metaKey) {
												event.preventDefault();
												toggle(file.id);
												return;
											}
											if (skipOpen.current) {
												const clear = picked.size && !hot;
												skipOpen.current = false;
												if (clear) setPicked(/* @__PURE__ */ new Set());
												return;
											}
											if (picked.size && !hot) {
												setPicked(/* @__PURE__ */ new Set());
												return;
											}
											clickCard(file);
										},
										onDoubleClick: (event) => {
											if (event.ctrlKey || event.metaKey) return;
											doubleCard(file);
										},
										onMouseEnter: () => {
											if (file.kind === "drive#folder" && !file.local) prefetchFolder(file.id);
										},
										onFocus: () => {
											if (file.kind === "drive#folder" && !file.local) prefetchFolder(file.id);
										},
										children: [/* @__PURE__ */ jsxs("div", {
											className: "relative aspect-video bg-panel-2",
											children: [file.kind === "drive#folder" ? /* @__PURE__ */ jsx(FolderCover, {
												name: file.name,
												thumb: covers[file.id] && covers[file.id] !== file.thumbnailLink ? covers[file.id] : "",
												onFail: () => {
													const pool = (coverPool.current.get(file.id) ?? []).filter((url) => url && url !== covers[file.id]);
													coverPool.current.set(file.id, pool);
													if (pool[0]) {
														writeCover(file.id, pool[0]);
														setCovers((current) => ({ ...current, [file.id]: pool[0] }));
														return;
													}
													const tries = coverTries.current.get(file.id) ?? 0;
													if (tries >= 1) return;
													coverTries.current.set(file.id, tries + 1);
													forgetCover(file.id);
													coverBusy.current.delete(file.id);
													setCovers((current) => {
														if (!current[file.id]) return current;
														const next = { ...current };
														delete next[file.id];
														return next;
													});
													setCoverTick((value) => value + 1);
												}
											}) : file.local && !thumb ? /* @__PURE__ */ jsx("div", {
												className: "grid h-full place-items-center text-mist",
												children: /* @__PURE__ */ jsx(Folder, { className: "size-6" })
											}) : /* @__PURE__ */ jsx(FilmThumb, {
												id: file.id,
												remote: thumb,
												raw: file.thumbnailLink || "",
												alt: file.thumbAlt || "",
												cloud: !file.local,
												fade: desktop
											}), formatDuration(file.duration) ? /* @__PURE__ */ jsx("span", {
												className: "absolute right-2 bottom-12 rounded-md bg-ink/75 px-2 py-1 text-xs tabular-nums",
												children: formatDuration(file.duration)
											}) : null]
										})]
									}),
									/* @__PURE__ */ jsxs("div", {
										className: `space-y-1 p-3 ${placeHere ? "is-drop-place" : ""}`,
										"data-drop": "place",
										"data-namebar": "",
										onPointerDown: (event) => {
											event.stopPropagation();
											if (naming === file.id) return;
											beginCarry(event, file);
										},
										onContextMenu: (event) => {
											if (keepTextMenu(event)) event.stopPropagation();
										},
										onClick: (event) => {
											if (marqueeMoved.current) {
												marqueeMoved.current = false;
												return;
											}
											if (textSelected() || isTextField(event.target)) return;
											if (event.ctrlKey || event.metaKey) {
												event.preventDefault();
												toggle(file.id);
												return;
											}
											setPicked(/* @__PURE__ */ new Set([file.id]));
										},
										children: [naming === file.id ? /* @__PURE__ */ jsx("input", {
											autoFocus: true,
											value: draft,
											onClick: (event) => event.stopPropagation(),
											onChange: (event) => setDraft(event.target.value),
											onBlur: () => void commitName(file),
											onKeyDown: (event) => {
												if (event.key === "Enter") commitName(file);
												if (event.key === "Escape") setNaming(null);
											},
											className: "h-8 w-full rounded-md border border-line bg-ink px-2 text-sm"
										}) : file.kind === "drive#folder" ? /* @__PURE__ */ jsxs("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ jsx(Folder, { className: "size-4 shrink-0 text-brass" }), /* @__PURE__ */ jsx("h2", {
												className: "min-w-0 flex-1 truncate text-sm select-text",
												children: file.name
											}), /* @__PURE__ */ jsx("span", {
												className: "shrink-0 text-xs text-mist",
												children: "資料夾"
											})]
										}) : /* @__PURE__ */ jsxs("div", {
											className: "flex items-center gap-2",
											children: [/* @__PURE__ */ jsx("h2", {
												className: "min-w-0 flex-1 truncate cursor-text text-sm select-text",
												children: file.name
											}), /* @__PURE__ */ jsx("span", {
												className: "shrink-0 cursor-text text-xs text-mist tabular-nums select-text",
												children: formatBytes(file.size)
											})]
										}), file.tagLabel ? /* @__PURE__ */ jsx("p", {
											className: "truncate text-xs text-brass",
											children: file.tagLabel
										}) : null]
									}),
									file.kind === "drive#file" && !file.local ? /* @__PURE__ */ jsx("button", {
										type: "button",
										"aria-label": isStarred(file) ? "已收藏" : "未收藏",
										title: isStarred(file) ? "已收藏" : "未收藏",
										className: "absolute top-2 left-2 z-20 grid size-8 place-items-center rounded-full bg-ink/70",
										onPointerDown: (event) => event.stopPropagation(),
										onClick: (event) => {
											event.preventDefault();
											event.stopPropagation();
											toggleStar(file);
										},
										children: /* @__PURE__ */ jsx(Star, {
											className: `size-3.5 ${isStarred(file) ? "fill-brass text-brass" : "fill-none text-white/45"}`,
											strokeWidth: 1.75
										})
									}) : null,
									/* @__PURE__ */ jsxs("div", {
										className: `pointer-events-none absolute top-2 right-2 flex flex-wrap justify-end gap-1 opacity-100 max-lg:left-auto lg:opacity-0 lg:group-hover:opacity-100 ${file.kind === "drive#file" ? "lg:left-10" : "lg:left-2"}`,
										children: [
											/* @__PURE__ */ jsx("button", {
												type: "button",
												"aria-label": "選單",
												title: "選單",
												className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
												onClick: (event) => {
													event.stopPropagation();
													const rect = event.currentTarget.getBoundingClientRect();
													openFileMenu(file, rect.left, rect.bottom + 6);
												},
												children: /* @__PURE__ */ jsx(Menu, { className: "size-4" })
											}),
											/* @__PURE__ */ jsx("button", {
												type: "button",
												"aria-label": "選取",
												title: "選取",
												className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
												onClick: (event) => {
													event.stopPropagation();
													toggle(file.id);
												},
												children: /* @__PURE__ */ jsx(Check, { className: `size-4 ${hot ? "text-brass" : ""}` })
											}),
											view !== "local" ? /* @__PURE__ */ jsx("button", {
												type: "button",
												"aria-label": "重新命名",
												title: "重新命名",
												className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
												onClick: (event) => {
													event.stopPropagation();
													setNaming(file.id);
													setDraft(file.name);
												},
												children: /* @__PURE__ */ jsx(Pencil, { className: "size-4" })
											}) : null,
											view === "pins" && !pinAt ? /* @__PURE__ */ jsx("button", {
												type: "button",
												"aria-label": "移出常用",
												className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
												onClick: (event) => {
													event.stopPropagation();
													removePin(file.id);
												},
												children: /* @__PURE__ */ jsx(X, { className: "size-4" })
											}) : null
										]
									})
								]
							}, file.id);
						})
					})]
				})
			}),
			fileMenu ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50",
				onMouseDown: () => setFileMenu(null),
				onContextMenu: (event) => {
					event.preventDefault();
					setFileMenu(null);
				},
				children: /* @__PURE__ */ jsxs("div", {
					role: "menu",
					className: "file-menu rise-in absolute w-60 overflow-y-auto rounded-xl border border-line bg-panel p-1 shadow-lg",
					style: {
						left: fileMenu.x,
						top: fileMenu.y,
						maxHeight: `calc(100vh - ${fileMenu.y}px - 8px)`
					},
					onMouseDown: (event) => event.stopPropagation(),
					children: [
						menuTarget ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								openItem(menuTarget);
							},
							children: [/* @__PURE__ */ jsx(FolderOpen, { className: "size-4 text-brass" }), "開啟"]
						}) : null,
						menuTarget && isVideo(menuTarget) || selected.some((file) => isVideo(file)) ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => openTagPanel(menuTarget && isVideo(menuTarget) ? selected.some((file) => file.id === menuTarget.id) ? selected : [menuTarget] : selected),
							children: [/* @__PURE__ */ jsx(Tags, { className: "size-4" }), "標籤"]
						}) : null,
						canMakeFolder ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: beginFolder,
							children: [/* @__PURE__ */ jsx(FolderPlus, { className: "size-4" }), "建立資料夾"]
						}) : null,
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								copySelection();
							},
							children: [
								/* @__PURE__ */ jsx(Copy, { className: "size-4" }),
								"複製",
								/* @__PURE__ */ jsx("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+C"
								})
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								cutSelection();
							},
							children: [
								/* @__PURE__ */ jsx(Scissors, { className: "size-4" }),
								"剪下",
								/* @__PURE__ */ jsx("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+X"
								})
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !canPaste || busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								paste();
							},
							children: [
								/* @__PURE__ */ jsx(ClipboardPaste, { className: "size-4" }),
								"貼上",
								/* @__PURE__ */ jsx("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+V"
								})
							]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length || view === "local" || busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: openMove,
							children: [/* @__PURE__ */ jsx(FolderInput, { className: "size-4" }), "移動到…"]
						}),
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								selectAll();
							},
							children: [
								/* @__PURE__ */ jsx(CheckCheck, { className: "size-4" }),
								"全選",
								/* @__PURE__ */ jsx("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+A"
								})
							]
						}),
						menuTarget && !menuTarget.local ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								setNaming(menuTarget.id);
								setDraft(menuTarget.name);
							},
							children: [/* @__PURE__ */ jsx(Pencil, { className: "size-4" }), "重新命名"]
						}) : null,
						menuTarget?.kind === "drive#file" && !menuTarget.local ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								startDownloads([menuTarget]);
							},
							children: [/* @__PURE__ */ jsx(Download, { className: "size-4" }), "下載"]
						}) : null,
						menuTarget?.kind === "drive#file" && !menuTarget.local ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								toggleStar(menuTarget);
							},
							children: [/* @__PURE__ */ jsx(Star, { className: `size-4 ${isStarred(menuTarget) ? "fill-brass text-brass" : "fill-none text-mist"}` }), isStarred(menuTarget) ? "取消收藏" : "加入收藏"]
						}) : null,
						menuTarget?.kind === "drive#file" && here && menuTarget.thumbnailLink && !menuTarget.local ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								writeCover(here, menuTarget.thumbnailLink);
								setCovers((current) => ({
									...current,
									[here]: menuTarget.thumbnailLink
								}));
							},
							children: [/* @__PURE__ */ jsx(Image, { className: "size-4" }), "設為資料夾封面"]
						}) : null,
						menuTarget?.kind === "drive#folder" && !menuTarget.local ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								addPins([toPin(menuTarget)]);
							},
							children: [/* @__PURE__ */ jsx(Pin, { className: "size-4" }), "加入常用"]
						}) : null,
						menuTarget && view === "pins" && !pinAt ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								removePin(menuTarget.id);
							},
							children: [/* @__PURE__ */ jsx(X, { className: "size-4" }), "移出常用"]
						}) : null,
						!menuTarget ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								load();
							},
							children: [/* @__PURE__ */ jsx(RefreshCw, { className: "size-4" }), "重新整理"]
						}) : null,
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length || view === "local",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-danger disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								setDeleteAsk(true);
							},
							children: [/* @__PURE__ */ jsx(Trash2, { className: "size-4" }), "刪除"]
						})
					]
				})
			}) : null,
			slides ? /* @__PURE__ */ jsx(SlideShow, {
				items: slides,
				index: slideAt,
				auto: slideAuto,
				onAuto: setSlideAuto,
				pace: slidePace,
				onPace: setSlidePace,
				onClose: closeSlides
			}) : null,
			webPlay ? /* @__PURE__ */ jsx(WebPlayer, {
				items: webPlay.items,
				index: webPlay.index,
				onIndex: (index) => setWebPlay({ ...webPlay, index }),
				onClose: () => {
					for (const item of webPlay.items) if (item.blob) URL.revokeObjectURL(item.url);
					setWebPlay(null);
				}
			}) : null,
			band ? /* @__PURE__ */ jsx("div", {
				className: "pointer-events-none fixed z-40 border border-brass bg-brass/25",
				style: {
					left: band.left,
					top: band.top,
					width: band.width,
					height: band.height
				}
			}) : null,
			carry ? /* @__PURE__ */ jsx("div", {
				className: "pointer-events-none fixed z-50 rounded-lg border border-brass bg-panel px-3 py-2 text-sm text-ivory shadow-lg",
				style: { left: carry.x + 14, top: carry.y + 14 },
				children: carry.overMode === "crumb" ? `移到 ${carry.overName || "資料夾"} · ${carry.ids.length}` : carry.overMode === "into" ? `移入資料夾 · ${carry.ids.length}` : carry.overMode === "place" ? `移到這個位置 · ${carry.ids.length}` : `移動 ${carry.ids.length} 個`
			}) : null,
			moveOpen ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				onMouseDown: () => setMoveOpen(false),
				children: /* @__PURE__ */ jsxs("div", {
					className: "flex max-h-[min(32rem,80vh)] w-full max-w-md flex-col rounded-card border border-line bg-panel p-5",
					onMouseDown: (event) => event.stopPropagation(),
					children: [
						/* @__PURE__ */ jsxs("p", { children: [
							"移動 ",
							moveIds.current.length,
							" 個項目"
						] }),
						/* @__PURE__ */ jsx("div", {
							className: "mt-3 flex flex-wrap items-center gap-1 text-sm",
							children: moveCrumbs.map((crumb, index) => /* @__PURE__ */ jsxs(Fragment, {
								children: [
									index ? /* @__PURE__ */ jsx("span", {
										className: "text-mist",
										children: "/"
									}) : null,
									/* @__PURE__ */ jsx("button", {
										type: "button",
										className: "rounded px-1 text-left hover:text-brass",
										onClick: () => {
											setMoveQuery("");
											setMoveCrumbs((current) => current.slice(0, index + 1));
										},
										children: crumb.name
									})
								]
							}, `${crumb.id}:${index}`))
						}),
						moveError ? /* @__PURE__ */ jsx("p", {
							className: "mt-2 text-sm text-danger",
							children: moveError
						}) : null,
						/* @__PURE__ */ jsx("div", {
							className: "mt-3 min-h-40 flex-1 overflow-y-auto rounded-lg border border-line",
							children: moveBusy && !moveFolders.length ? /* @__PURE__ */ jsx("p", {
								className: "px-3 py-8 text-center text-sm text-mist",
								children: "讀取中…"
							}) : moveShown.length ? moveShown.map((folder) => /* @__PURE__ */ jsxs("button", {
								type: "button",
								className: "flex h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-panel-2",
								onClick: () => {
									setMoveQuery("");
									setMoveCrumbs((current) => [...current, {
										id: folder.id,
										name: folder.name
									}]);
								},
								children: [
									/* @__PURE__ */ jsx(Folder, { className: "size-4 shrink-0 text-brass" }),
									/* @__PURE__ */ jsx("span", { className: "truncate", children: folder.name })
								]
							}, folder.id)) : /* @__PURE__ */ jsx("p", {
								className: "px-3 py-8 text-center text-sm text-mist",
								children: moveQuery.trim() ? "沒有符合的資料夾。" : "沒有子資料夾。可以移到這裡。"
							})
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "mt-4 flex items-center gap-2",
							children: [
								/* @__PURE__ */ jsxs("label", {
									className: "relative min-w-0 flex-1",
									children: [/* @__PURE__ */ jsx(Search, { className: "pointer-events-none absolute top-3.5 left-3 size-4 text-mist" }), /* @__PURE__ */ jsx("input", {
										value: moveQuery,
										onChange: (event) => setMoveQuery(event.target.value),
										placeholder: "搜尋",
										"aria-label": "搜尋資料夾",
										className: "h-11 w-full rounded-lg border border-line bg-ink pr-3 pl-9 text-sm outline-none"
									})]
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-11 shrink-0 rounded-lg border border-line px-4 text-sm",
									onClick: () => setMoveOpen(false),
									children: "取消"
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-11 shrink-0 rounded-lg border border-brass bg-[#3a2e22] px-4 text-sm font-semibold text-brass disabled:opacity-40",
									disabled: moveBusy || ((view === "folder" || inPinsFolder) && (moveCrumbs[moveCrumbs.length - 1]?.id ?? "") === here),
									onClick: () => void confirmMove(),
									children: "移到這裡"
								})
							]
						})
					]
				})
			}) : null,
			open?.localPlay ? /* @__PURE__ */ jsxs("div", {
				className: "fixed inset-0 z-40 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "absolute top-3 right-3 grid size-11 place-items-center",
					"aria-label": "關閉",
					onClick: () => {
						URL.revokeObjectURL(open.localPlay);
						setOpen(null);
					},
					children: /* @__PURE__ */ jsx(X, {})
				}), /* @__PURE__ */ jsx("video", {
					src: open.localPlay,
					controls: true,
					autoPlay: true,
					className: "max-h-[85vh] max-w-full rounded-card"
				})]
			}) : open ? /* @__PURE__ */ jsx(FilmSheet, {
				file: open,
				onClose: () => setOpen(null),
				onAuthLost: expire,
				onCaptcha: setCaptchaUrl
			}) : null,
			photo ? /* @__PURE__ */ jsxs("div", {
				ref: photoStage,
				className: "fixed inset-0 z-40 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				onClick: (event) => {
					if (event.target === event.currentTarget) setPhoto(null);
				},
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "absolute top-3 right-3 grid size-11 place-items-center",
					"aria-label": "關閉",
					onClick: () => setPhoto(null),
					children: /* @__PURE__ */ jsx(X, {})
				}), /* @__PURE__ */ jsx(PhotoFrame, { file: photo })]
			}) : null,
			tagDetail ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: (() => {
					const detailTag = tagDetail.kind === "tag" ? tagBook.tags.find((tag) => tag.id === tagDetail.id) : null;
					const detailType = tagDetail.kind === "type" ? tagBook.types.find((type) => type.id === tagDetail.id) : tagBook.types.find((type) => type.id === detailTag?.typeId);
					if (!detailType && !detailTag) return null;
					const filmCount = detailTag ? tagBook.films.filter((film) => film.tagIds.includes(detailTag.id)).length : tagBook.films.filter((film) => film.tagIds.some((id) => tagBook.tags.some((tag) => tag.id === id && tag.typeId === tagDetail.id))).length;
					return /* @__PURE__ */ jsxs("form", {
						className: "w-full max-w-sm rounded-card border border-line bg-panel p-5",
						onSubmit: (event) => {
							event.preventDefault();
							saveTagDetail();
						},
						children: [
							/* @__PURE__ */ jsxs("div", {
								className: "mb-3 flex items-center justify-between gap-3",
								children: [/* @__PURE__ */ jsx("h2", {
									className: "font-display text-2xl",
									children: tagDetail.kind === "type" ? "類型詳情" : "標籤詳情"
								}), /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-11 place-items-center",
									"aria-label": "關閉",
									onClick: () => setTagDetail(null),
									children: /* @__PURE__ */ jsx(X, {})
								})]
							}),
							detailTag ? /* @__PURE__ */ jsxs("p", {
								className: "mb-3 text-sm text-mist",
								children: ["類型 ", detailType?.name || ""]
							}) : null,
							/* @__PURE__ */ jsx("input", {
								autoFocus: true,
								value: renameValue,
								onChange: (event) => setRenameValue(event.target.value),
								"aria-label": tagDetail.kind === "type" ? "類型名稱" : "標籤名稱",
								className: "h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm"
							}),
							/* @__PURE__ */ jsxs("p", {
								className: "mt-3 text-sm text-mist",
								children: [filmCount, " 部影片", tagDetail.kind === "type" ? "。刪除類型會一併刪掉下面的標籤。" : ""]
							}),
							note ? /* @__PURE__ */ jsx("p", {
								className: "mt-2 text-sm text-danger",
								children: note
							}) : null,
							/* @__PURE__ */ jsxs("div", {
								className: "mt-4 flex justify-end gap-2",
								children: [/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-11 rounded-lg px-3 text-sm text-danger",
									onClick: deleteTagDetail,
									children: tagDetail.kind === "type" ? "刪除類型" : "刪除標籤"
								}), /* @__PURE__ */ jsx("button", {
									type: "submit",
									className: "h-11 rounded-lg border border-brass bg-[#3a2e22] px-4 text-sm font-semibold text-brass",
									children: "儲存名稱"
								})]
							})
						]
					});
				})()
			}) : null,
			tagPanel ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ jsxs("div", {
					className: "flex max-h-[85vh] w-full max-w-lg flex-col overflow-y-auto rounded-card border border-line bg-panel p-5",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "mb-3 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ jsxs("h2", {
								className: "font-display text-2xl",
								children: ["標籤", /* @__PURE__ */ jsxs("span", {
									className: "ml-2 text-sm text-mist",
									children: [tagPanel.length, " 部影片"]
								})]
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "grid size-11 place-items-center",
								"aria-label": "關閉",
								onClick: () => setTagPanel(null),
								children: /* @__PURE__ */ jsx(X, {})
							})]
						}),
						/* @__PURE__ */ jsxs("form", {
							className: "mb-4 flex gap-2",
							onSubmit: (event) => {
								event.preventDefault();
								const input = event.currentTarget.elements.namedItem("type");
								const id = addTypeNamed(input.value);
								if (id) input.value = "";
							},
							children: [/* @__PURE__ */ jsx("input", {
								name: "type",
								placeholder: "類型名稱，用、分開",
								"aria-label": "類型名稱",
								className: "h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm"
							}), /* @__PURE__ */ jsx("button", {
								type: "submit",
								className: "h-10 shrink-0 rounded-lg border border-line px-3 text-sm",
								children: "新增類型"
							})]
						}),
						tagBook.types.length ? tagBook.types.map((type) => {
							const tags = tagBook.tags.filter((tag) => tag.typeId === type.id);
							return /* @__PURE__ */ jsxs("section", {
								className: "mb-4",
								children: [/* @__PURE__ */ jsxs("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [/* @__PURE__ */ jsx("p", {
										className: "text-sm",
										children: type.name
									}), /* @__PURE__ */ jsxs("form", {
										className: "flex min-w-0 flex-1 gap-2",
										onSubmit: (event) => {
											event.preventDefault();
											const input = event.currentTarget.elements.namedItem("tag");
											if (addTagNamed(type.id, input.value, tagPanel)) input.value = "";
										},
										children: [/* @__PURE__ */ jsx("input", {
											name: "tag",
											placeholder: "標籤名稱，用、分開",
											"aria-label": `${type.name}的標籤名稱`,
											className: "h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm"
										}), /* @__PURE__ */ jsx("button", {
											type: "submit",
											className: "h-10 shrink-0 rounded-lg border border-line px-3 text-sm",
											children: "新增標籤"
										})]
									})]
								}), tags.length ? /* @__PURE__ */ jsx("div", {
									className: "mt-2 flex flex-wrap gap-2 pl-3",
									children: tags.map((tag) => {
										const on = tagPanel.every((file) => filmHasTag(tagBook, file, tag.id));
										return /* @__PURE__ */ jsx("button", {
											type: "button",
											onClick: () => flipTag(tag.id),
											className: `h-9 rounded-lg border px-3 text-sm ${on ? "border-brass bg-[#3a2e22] text-brass" : "border-line"}`,
											children: tag.name
										}, tag.id);
									})
								}) : null]
							}, type.id);
						}) : /* @__PURE__ */ jsx("p", {
							className: "text-sm text-mist",
							children: "先新增類型，標籤會排在類型下面。"
						}),
						/* @__PURE__ */ jsx("div", {
							className: "mt-2 flex justify-end",
							children: /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-11 rounded-lg border border-brass bg-[#3a2e22] px-4 text-sm font-semibold text-brass",
								onClick: () => setTagPanel(null),
								children: "完成"
							})
						})
					]
				})
			}) : null,
			tagWipe ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ jsxs("div", {
					className: "w-full max-w-sm rounded-card border border-line bg-panel p-5",
					children: [
						/* @__PURE__ */ jsx("p", {
							children: tagWipe === "all" ? "刪除全部標籤和類型？" : `刪除已選的 ${pickedTags.length} 個標籤？`
						}),
						/* @__PURE__ */ jsx("p", {
							className: "mt-2 text-sm text-mist",
							children: "只會清掉這台裝置上的標籤，影片不會刪。"
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "mt-4 flex justify-end gap-2",
							children: [/* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-11 px-3",
								onClick: () => setTagWipe(""),
								children: "取消"
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-11 rounded-lg bg-danger px-4 text-ink",
								onClick: confirmTagWipe,
								children: "刪除"
							})]
						})
					]
				})
			}) : null,
			deleteAsk ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ jsxs("div", {
					className: "w-full max-w-sm rounded-card border border-line bg-panel p-5",
					children: [
						/* @__PURE__ */ jsxs("p", { children: [
							"刪除 ",
							selected.length,
							" 個項目？"
						] }),
						/* @__PURE__ */ jsx("p", {
							className: "mt-2 text-sm text-mist",
							children: "會移到 PikPak 回收站。"
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "mt-4 flex justify-end gap-2",
							children: [/* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-11 px-3",
								onClick: () => setDeleteAsk(false),
								children: "取消"
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "h-11 rounded-lg bg-danger px-4 text-ink",
								onClick: () => {
									setDeleteAsk(false);
									mutate((creds) => pikpakTrash({ data: {
										creds,
										fileIds: selected.map((file) => file.id)
									} }), "已刪除。");
								},
								children: "刪除"
							})]
						})
					]
				})
			}) : null,
			drawer ? /* @__PURE__ */ jsxs("div", {
				className: `drawer-veil fixed inset-0 z-30 flex justify-end bg-ink/70 ${drawerOn ? "is-on" : ""}`,
				role: "dialog",
				"aria-modal": "true",
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: "hidden flex-1 sm:block",
					"aria-label": "關閉",
					onClick: () => setMenu(null)
				}), /* @__PURE__ */ jsxs("aside", {
					className: `drawer-sheet h-full w-full overflow-y-auto border-l border-line bg-panel p-5 sm:max-w-md ${drawerOn ? "is-on" : ""}`,
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "mb-4 flex items-center justify-between",
							children: [/* @__PURE__ */ jsx("h2", {
								className: "font-display text-2xl",
								children: drawer === "share" ? "分享" : "連接 Grok"
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "grid size-11 place-items-center",
								"aria-label": "關閉",
								onClick: () => setMenu(null),
								children: /* @__PURE__ */ jsx(X, {})
							})]
						}),
						drawer === "share" ? /* @__PURE__ */ jsxs("div", {
							className: "space-y-3",
							children: [
								/* @__PURE__ */ jsx("textarea", {
									value: shareLink,
									onChange: (event) => setShareLink(event.target.value),
									placeholder: "貼上分享連結",
									className: "h-24 w-full rounded-lg border border-line bg-ink p-3 text-sm"
								}),
								/* @__PURE__ */ jsx("input", {
									value: sharePass,
									onChange: (event) => setSharePass(event.target.value),
									placeholder: "提取碼（如有）",
									className: "h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm"
								}),
								shareError ? /* @__PURE__ */ jsx("p", {
									className: "text-sm text-danger",
									children: shareError
								}) : null,
								/* @__PURE__ */ jsx("button", {
									type: "button",
									disabled: shareBusy,
									onClick: () => void openShare(),
									className: "h-11 rounded-lg border border-brass bg-[#3a2e22] px-4 font-semibold text-brass",
									children: shareBusy ? "打開中" : "打開"
								}),
								shareSession ? /* @__PURE__ */ jsxs("div", {
									className: "space-y-3",
									children: [/* @__PURE__ */ jsx("button", {
										type: "button",
										className: "text-sm text-brass",
										onClick: () => void saveShare(shareSession.files.map((file) => file.id)),
										children: "全部儲存"
									}), shareSession.files.map((file) => /* @__PURE__ */ jsxs("div", {
										className: "flex items-center justify-between gap-2 border-t border-line py-2",
										children: [/* @__PURE__ */ jsx("button", {
											type: "button",
											className: "min-w-0 truncate text-left text-sm",
											onClick: () => setOpen(file),
											children: file.name
										}), /* @__PURE__ */ jsx("button", {
											type: "button",
											className: "h-9 shrink-0 text-sm text-brass",
											onClick: () => void saveShare([file.id]),
											children: "儲存"
										})]
									}, file.id))]
								}) : null
							]
						}) : null,
						drawer === "mcp" ? /* @__PURE__ */ jsxs("div", {
							className: "space-y-3 text-sm leading-normal text-mist",
							children: [
								/* @__PURE__ */ jsx("a", {
									href: "https://grok.com",
									target: "_blank",
									rel: "noreferrer",
									className: "inline-flex h-11 items-center rounded-lg border border-brass bg-[#3a2e22] px-4 font-semibold text-brass",
									children: "打開 Grok"
								}),
								/* @__PURE__ */ jsx("p", { children: "把 Phoenix 接到 Grok。Grok 可以列出、搜尋這個網盤，改名、移動、複製、建資料夾或丟進垃圾桶前會先問你。" }),
								/* @__PURE__ */ jsx("p", { children: "在 Grok 新增連接器，選自訂。網址填 MCP 網址，授權欄貼通行碼。如果只讓你填一個網址，就貼含通行碼的那一條。" }),
								/* @__PURE__ */ jsx("p", { children: "請先發布 Phoenix。在發布後的網頁登入，再產生通行碼。這裡的預覽不是公開網址，Grok 連不到。" }),
								/* @__PURE__ */ jsx("p", {
									className: "text-ivory",
									children: "MCP 網址"
								}),
								/* @__PURE__ */ jsx("code", {
									className: "block break-all rounded-lg bg-ink p-3 text-ivory",
									children: mcpUrl
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "h-10 text-brass",
									onClick: () => void navigator.clipboard.writeText(mcpUrl),
									children: "複製網址"
								}),
								mcpToken ? /* @__PURE__ */ jsxs(Fragment, { children: [
									/* @__PURE__ */ jsx("p", {
										className: "text-ivory",
										children: "通行碼"
									}),
									/* @__PURE__ */ jsx("code", {
										className: "block break-all rounded-lg bg-ink p-3 text-ivory",
										children: mcpToken
									}),
									/* @__PURE__ */ jsx("p", { children: "這條網址就是鑰匙。不要貼到公開地方。不用時按停用。" }),
									/* @__PURE__ */ jsx("code", {
										className: "block break-all rounded-lg bg-ink p-3 text-ivory",
										children: mcpWithToken
									}),
									/* @__PURE__ */ jsxs("div", {
										className: "flex flex-wrap gap-3",
										children: [
											/* @__PURE__ */ jsx("button", {
												type: "button",
												className: "h-10 text-brass",
												onClick: () => void navigator.clipboard.writeText(mcpToken),
												children: "複製通行碼"
											}),
											/* @__PURE__ */ jsx("button", {
												type: "button",
												className: "h-10 text-brass",
												onClick: () => void navigator.clipboard.writeText(mcpWithToken),
												children: "複製含通行碼的網址"
											}),
											/* @__PURE__ */ jsx("button", {
												type: "button",
												className: "h-10",
												onClick: () => {
													mcpClose({ data: { token: mcpToken } });
													setMcpToken("");
													setNote("");
												},
												children: "停用"
											})
										]
									})
								] }) : /* @__PURE__ */ jsxs("button", {
									type: "button",
									disabled: busy,
									onClick: () => void makeMcp(),
									className: "inline-flex h-11 items-center gap-2 rounded-lg border border-brass bg-[#3a2e22] px-4 font-semibold text-brass",
									children: [/* @__PURE__ */ jsx(KeyRound, { className: "size-4" }), busy ? "正在產生" : "產生通行碼"]
								})
							]
						}) : null
					]
				})]
			}) : null
		]
	});
}
function SlideShow({ items, index, auto, onAuto, pace, onPace, onClose }) {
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
function WebPlayer({ items, index, onIndex, onClose }) {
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
const thumbWait = [];
let thumbActive = 0;
function photoRemote(file) {
	if (!file?.thumbnailLink) return "";
	if (file.local) return file.thumbnailLink;
	return withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`);
}
function PhotoFrame({ file }) {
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
function FilmThumb({ id, remote, raw, alt, cloud, fade }) {
	const [chosen, setChosen] = useState(remote);
	const [src, setSrc] = useState(() => peekThumb(id) || remote);
	const tried = useRef(false);
	const usedAlt = useRef(false);
	useEffect(() => {
		usedAlt.current = false;
		tried.current = false;
		setChosen(remote);
		const known = peekThumb(id);
		setSrc(known || remote);
		if (known || remote || !cloud) return;
		let stop = false;
		void fallback(() => stop);
		return () => {
			stop = true;
		};
	}, [id, remote, cloud]);
	function useAlt() {
		if (usedAlt.current || !alt || alt === raw) return false;
		usedAlt.current = true;
		const next = withAppPrefix(`/api/thumb?u=${encodeURIComponent(alt)}`);
		setChosen(next);
		setSrc(next);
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
			setChosen(next);
			setSrc(next);
		} catch {
			if (!useAlt()) setSrc("");
		} finally {
			thumbDone();
		}
	}
	useEffect(() => {
		if (!chosen) return;
		const known = peekThumb(id);
		if (known) {
			setSrc(known);
			return;
		}
		let stop = false;
		loadThumb(id, chosen).then((url) => {
			if (!stop && url) setSrc(url);
		});
		return () => {
			stop = true;
		};
	}, [id, chosen]);
	if (!src) return null;
	return /* @__PURE__ */ jsx("img", {
		src,
		alt: "",
		decoding: "async",
		className: `h-full w-full object-cover ${fade ? "cover-in" : ""}`,
		onError: () => {
			if (!tried.current && cloud) {
				void fallback();
				return;
			}
			setSrc((current) => current === chosen ? "" : current);
		}
	});
}
function FolderCover({ name, thumb, onFail }) {
	const remote = thumb ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(thumb)}`) : "";
	const id = thumb ? coverId(thumb) : "";
	const [src, setSrc] = useState(() => id && peekThumb(id) || remote);
	const failed = useRef(false);
	useEffect(() => {
		failed.current = false;
		if (!remote) {
			setSrc("");
			return;
		}
		const known = id ? peekThumb(id) : "";
		setSrc(known || remote);
		if (known) return;
		let stop = false;
		loadThumb(id, remote).then((url) => {
			if (!stop && url) setSrc(url);
		});
		return () => {
			stop = true;
		};
	}, [id, remote]);
	return /* @__PURE__ */ jsx("div", {
		className: "relative grid h-full place-items-center bg-panel-2",
		children: src ? /* @__PURE__ */ jsx("img", {
			src,
			alt: "",
			decoding: "async",
			className: "cover-in absolute inset-0 h-full w-full object-cover",
			onError: () => {
				setSrc((current) => current === remote ? "" : current);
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
						className: "mt-2 h-9 w-full rounded-lg border border-brass bg-[#3a2e22] font-semibold text-brass",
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
	const fullscreen = useShelf((s) => s.fullscreen);
	const closeOnEnd = useShelf((s) => s.closeOnEnd);
	const autoplay = useShelf((s) => s.autoplay);
	const interpolate = useShelf((s) => s.interpolate);
	const renderer = useShelf((s) => s.renderer);
	const gpuApi = useShelf((s) => s.gpuApi);
	const set = useShelf;
	const [downloadDir, setDownloadDir] = useState("");
	const logout = useShelf((s) => s.logout);
	const [openGroups, setOpenGroups] = useState(() => startOpen ? new Set(["shelf", "play"]) : new Set());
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
					})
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
				title: "播放",
				open: openGroups.has("play"),
				onToggle: () => toggleGroup("play"),
				children: [
					/* @__PURE__ */ jsx(Toggle, {
						label: "播放時開啟 HDR",
						on: openHdr,
						set: (value) => set.getState().setOpenHdr(value)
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
			className: `flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${on ? "border-brass bg-[#3a2e22]" : "border-line bg-[#26201b]"}`,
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
//#endregion
export { Library };