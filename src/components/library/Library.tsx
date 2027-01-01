// @ts-nocheck
import { lazy, Suspense, startTransition, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { Database, ArrowDownWideNarrow, CaseSensitive, CheckCheck, ClipboardPaste, Clock, Cloud, Copy, Download, Film, Filter, FolderInput, FolderOpen, FolderPlus, Grid2x2, Grid3x3, HardDrive, House, Image, LayoutGrid, ListVideo, Magnet, PanelLeft, Pencil, Pin, RefreshCw, Scissors, Search, Settings as SettingsIcon, Share2, Shuffle, Square, Star, Tags, Trash2, Undo2, Upload, X } from "lucide-react";

const noteListeners = new Set();
let noteValue = "";
let noteTimer = 0;
function setNoteValue(next) {
	const val = typeof next === "function" ? next(noteValue) : next;
	const text = String(val || "");
	if (noteTimer && typeof window !== "undefined") {
		window.clearTimeout(noteTimer);
		noteTimer = 0;
	}
	if (text && !text.startsWith("正在") && typeof window !== "undefined") {
		const hold = text.includes("直鏈") ? 12000 : 5000;
		noteTimer = window.setTimeout(() => {
			noteTimer = 0;
			if (noteValue === text) setNoteValue("");
		}, hold);
	}
	if (noteValue === text) return;
	noteValue = text;
	for (const fn of noteListeners) fn();
}
function subscribeNote(fn) {
	noteListeners.add(fn);
	return () => noteListeners.delete(fn);
}
function getNoteSnapshot() {
	return noteValue;
}
function LibraryNote({ filtered = false, className = "text-sm text-mist" }) {
	const note = useSyncExternalStore(subscribeNote, getNoteSnapshot, () => "");
	if (!note) return null;
	if (filtered && /AV 標籤|放進標籤頁|正在打開|正在取得直鏈|正在讀取影片|分類為/.test(note)) return null;
	return /* @__PURE__ */ jsx("p", { className, children: note });
}

const bandListeners = new Set();
let bandValue = null;
function setBandValue(next) {
	const val = typeof next === "function" ? next(bandValue) : next;
	if (bandValue === val) return;
	bandValue = val;
	for (const fn of bandListeners) fn();
}
function subscribeBand(fn) {
	bandListeners.add(fn);
	return () => bandListeners.delete(fn);
}
function getBandSnapshot() {
	return bandValue;
}
function SelectionBand() {
	const band = useSyncExternalStore(subscribeBand, getBandSnapshot, () => null);
	if (!band) return null;
	return /* @__PURE__ */ jsx("div", {
		className: "pointer-events-none fixed z-40 border border-brass bg-brass/25",
		style: {
			left: band.left,
			top: band.top,
			width: band.width,
			height: band.height
		}
	});
}

const EMPTY_LIST = [];
const carryListeners = new Set();
let carryLabel = "";
let carryEl = null;
let carryX = 0;
let carryY = 0;
let carryRaf = 0;
function paintCarryPos() {
	carryRaf = 0;
	if (!carryEl) return;
	carryEl.style.transform = `translate3d(${carryX + 14}px, ${carryY + 14}px, 0)`;
}
function setCarryVisual(label, x, y) {
	carryX = x;
	carryY = y;
	const text = String(label || "");
	if (carryLabel !== text) {
		carryLabel = text;
		for (const fn of carryListeners) fn();
	}
	if (!text) {
		if (carryRaf && typeof window !== "undefined") {
			cancelAnimationFrame(carryRaf);
			carryRaf = 0;
		}
		return;
	}
	if (!carryRaf && typeof window !== "undefined") {
		carryRaf = requestAnimationFrame(paintCarryPos);
	}
}
function subscribeCarry(fn) {
	carryListeners.add(fn);
	return () => carryListeners.delete(fn);
}
function getCarrySnapshot() {
	return carryLabel;
}
function CarryBadge() {
	const label = useSyncExternalStore(subscribeCarry, getCarrySnapshot, () => "");
	const bind = useCallback((node) => {
		carryEl = node;
		if (node) node.style.transform = `translate3d(${carryX + 14}px, ${carryY + 14}px, 0)`;
	}, []);
	if (!label) return null;
	return /* @__PURE__ */ jsx("div", {
		ref: bind,
		className: "pointer-events-none fixed top-0 left-0 z-50 rounded-lg border border-brass bg-panel px-3 py-2 text-sm text-ivory shadow-lg will-change-transform",
		children: label
	});
}
const SORT_CHOICES = [
	["new", "最近更新", Clock],
	["name", "名稱", CaseSensitive],
	["size", "檔案大小", ArrowDownWideNarrow],
	["score", "評分", Star]
];
const KIND_CHOICES = [
	["all", "全部", LayoutGrid],
	["video", "影片", Film],
	["image", "圖片", Image]
];
const SIZE_CHOICES = [
	["sm", "小 · 10", Grid3x3],
	["md", "中 · 8", Grid2x2],
	["lg", "大 · 6", Square]
];
function nextChoice(list, value) {
	const at = list.findIndex((item) => item[0] === value);
	return list[(at + 1) % list.length];
}
const loadDownloadsPage = () => import("@/components/downloads");
const loadMagnetsPage = () => import("@/components/magnets");
const loadInitPage = () => import("@/components/library/InitPage");
const loadDiscoverPage = () => import("@/components/library/DiscoverPage");
const loadTagFilter = () => import("@/components/library/TagFilter");
const DownloadsPage = lazy(() => loadDownloadsPage().then((mod) => ({ default: mod.DownloadsPage })));
const MagnetsPage = lazy(() => loadMagnetsPage().then((mod) => ({ default: mod.MagnetsPage })));
const FilmSheet = lazy(() => import("@/components/film-sheet").then((mod) => ({ default: mod.FilmSheet })));
const WebPlayer = lazy(() => import("@/components/library/VideoPlayer").then((mod) => ({ default: mod.WebPlayer })));
const SlideShow = lazy(() => import("@/components/library/PhotoViewer").then((mod) => ({ default: mod.SlideShow })));
const PhotoFrame = lazy(() => import("@/components/library/PhotoViewer").then((mod) => ({ default: mod.PhotoFrame })));
const InitPage = lazy(() => loadInitPage().then((mod) => ({ default: mod.InitPage })));
const InitDock = lazy(() => loadInitPage().then((mod) => ({ default: mod.InitDock })));
const DiscoverPage = lazy(() => loadDiscoverPage().then((mod) => ({ default: mod.DiscoverPage })));
const WorkLookupSheet = lazy(() => loadDiscoverPage().then((mod) => ({ default: mod.WorkLookupSheet })));
const TagFilter = lazy(() => loadTagFilter().then((mod) => ({ default: mod.TagFilter })));
const TagFilterSheet = lazy(() => loadTagFilter().then((mod) => ({ default: mod.TagFilterSheet })));
import { isImage, isVideo, parseShare } from "@/lib/files";
import { withAppPrefix } from "@/lib/prefix";
import { pikpakAbout, pikpakBeginUpload, pikpakCopy, pikpakList, pikpakMkdir, pikpakMove, pikpakOriginals, pikpakPurge, pikpakRename, pikpakShareSave, pikpakStar, pikpakThumb, pikpakTrash, pikpakUntrash } from "@/lib/pikpak/fns";
import { forgetThumb, keepCloudThumbs, loadThumb, peekThumb, recallThumb, rememberThumbNames, reviveThumb, storeThumbData, thumbIdForName, thumbRevived } from "@/lib/thumb-cache";
import { patchCachedName, readCachedCloudFiles, readCachedListAhead, readLocalList, writeCachedList, writeLocalList } from "@/lib/list-cache";
import { bindPlayerDock, desktopBridge, desktopPlay, desktopPlayMore, desktopShellUpdate, desktopWarm } from "@/lib/desktop";
import { isMobileGateway, mobileLocalBridge, pushMobileTagSync, subscribeMobileGateway, syncDesktopVaultToMobile } from "@/lib/mobile-client";
import { loadAiPlay } from "@/lib/pikpak/ai-play";
import { clearLinkCaches, invalidateCloudLinks, invalidateOnlineStream, prefetchCloudLink, prefetchOnlineLink, resolveCloudLink, resolveOnlineLink, setCachedCloudLinks } from "@/lib/pikpak/link-cache";
import { isReducedMotion } from "@/lib/appearance";
import { picturePayload, useShelf, preferredFolder } from "@/lib/shelf";
import { applyAvWork, applyTypedTags, avReady, createTag, createType, filmHasTag, filmKey, filmShelf, filmsAsFiles, readTagBook, removeTag, removeTags, removeType, renameTag, renameType, setFilmShelf, SHELVES, toggleFilmTag, writeTagBook } from "@/lib/tags";
import { setPhoenixSides } from "@/lib/side-buttons";
import { RealmSwitch } from "@/components/realm-switch";
import { setMagnetFolder } from "@/lib/magnet-queue";
import { Breadcrumbs } from "@/components/library/Breadcrumbs";
import { FileGrid } from "@/components/library/FileGrid";
import { MoveDialog, NewFolderForm, ShareDrawer, TagDetailDialog } from "@/components/library/LibraryDialogs";
import { codeInName } from "@/lib/discover/kind";
import { SearchBox, readSearchHistory, writeSearchHistory } from "@/components/library/SearchBox";
import { SelectionBar } from "@/components/library/SelectionBar";
import { usePresentedFiles } from "@/hooks/useLibraryFiles";
import { useSelection } from "@/hooks/useSelection";
import { collectDrop, isTextField, keepTextMenu, placeMenu, textSelected, wantsTextSelection } from "@/lib/library/dom";
import { attachProgressMemory, forgetCover, pinAsFile, readCovers, readHand, readRating, readRatings, readSlidePref, readStars, readWatchHistory, recordWatch, samePath, toPin, writeCover, writeHand, writeRatings, writeSlidePref, writeStars } from "@/lib/library/prefs";
import { isStarredFile, keepKind, mergeFiles, orderOf, publishList, snapKey } from "@/lib/library/present";
import { recommendLibrary } from "@/lib/recommend";
import { onIdle } from "@/lib/library/idle";

const LOCAL_PAGE = 400;
const LIST_LIMIT = 100;
const ALL_PAGE_LIMIT = 400;
const ALL_COMMIT_INTERVAL_MS = 500;

function loadDownloads() {
	return import("@/lib/download-manager");
}

function asLocalPage(listed) {
	if (Array.isArray(listed)) return { items: listed, total: listed.length, done: true };
	const items = Array.isArray(listed?.items) ? listed.items : [];
	const total = Number(listed?.total);
	return { items, total: Number.isFinite(total) ? total : items.length, done: Boolean(listed?.done) };
}

function normPath(value) {
	return String(value || "").replace(/[\\/]+/g, "/").toLowerCase();
}

function cloudFileId(file) {
	const id = String(file?.id || "");
	if (!id || file?.online || id.startsWith("local-") || id.startsWith("online:") || /[\\/]/.test(id)) return "";
	return id;
}

/** 讀 AV 標籤會重畫清單。已經對到的封面、blob 和雲端 id 留著，不要退回標籤簿裡的空連結。 */
function reuseThumbs(fresh, sources) {
	const byId = new Map();
	for (const file of sources || []) {
		if (file?.id) byId.set(file.id, file);
	}
	return fresh.map((file) => {
		const prev = byId.get(file?.id);
		if (!prev) return file;
		const prevLink = String(prev.thumbnailLink || "");
		const nextLink = String(file.thumbnailLink || "");
		const kept = /^https?:\/\//i.test(prevLink) || prevLink.startsWith("blob:") || prevLink.startsWith("data:");
		const link = /^https?:\/\//i.test(nextLink) ? nextLink : (kept ? prevLink : nextLink);
		const thumbId = file.thumbId || prev.thumbId || "";
		if (link === nextLink && thumbId === (file.thumbId || "")) return file;
		return { ...file, thumbnailLink: link, thumbId };
	});
}

function coverGuess(href) {
	let last = "";
	try { last = new URL(String(href || "")).pathname.split("/").filter(Boolean).pop() || ""; } catch { last = ""; }
	if (!/^[a-z0-9][a-z0-9-]{2,80}$/i.test(last)) return "";
	return `https://fourhoi.com/${last.toLowerCase()}/cover-t.jpg`;
}

function onlineFile(card) {
	const slug = String(card.href || "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 80);
	const rawCover = String(card.cover || "");
	const cover = rawCover.startsWith("data:") || /fourhoi/i.test(rawCover) ? rawCover : coverGuess(card.href);
	return {
		id: `online:${card.source}:${slug || card.title}`,
		name: String(card.title || "影片").slice(0, 180),
		kind: "drive#file",
		size: 0,
		modifiedTime: "",
		thumbnailLink: cover,
		category: "VIDEO",
		mimeType: "video/mp4",
		extension: "mp4",
		duration: 0,
		width: 0,
		height: 0,
		starred: false,
		online: true,
		pageUrl: String(card.href || ""),
		stream: String(card.stream || ""),
		source: card.source === "jable" ? "jable" : "missav"
	};
}

function onlineFilesFrom(cards) {
	const seen = new Set();
	return (Array.isArray(cards) ? cards : []).map(onlineFile).filter((file) => {
		if (!file.pageUrl || seen.has(file.id)) return false;
		seen.add(file.id);
		return true;
	});
}

function fileExt(file) {
	const named = String(file?.name || "").toLowerCase().match(/\.([a-z0-9]{2,8})$/)?.[1] || "";
	const field = String(file?.extension || "").toLowerCase().replace(/^\./, "");
	return named || field;
}

function parentDir(filePath) {
	const text = String(filePath || "");
	const cut = Math.max(text.lastIndexOf("/"), text.lastIndexOf("\\"));
	if (cut < 0) return "";
	if (cut <= 2 && /^[a-zA-Z]:/.test(text)) return text.slice(0, cut + 1);
	return text.slice(0, cut);
}

function localBridge() {
	return desktopBridge() ?? mobileLocalBridge();
}

function savedLocalRoot(downloads) {
	const saved = downloads?.readDownloadPath?.();
	if (saved?.path) return saved;
	const remote = mobileLocalBridge();
	if (remote) return { path: "__mobile_local__", name: remote.localFolderName || "電腦本地" };
	return null;
}

function localImageUrl(file) {
	const version = `${file?.size || 0}-${file?.modifiedTime || ""}`;
	if (isMobileGateway()) {
		return `/api/mobile/local/image?p=${encodeURIComponent(file.localPath)}&v=${encodeURIComponent(version)}`;
	}
	return withAppPrefix(`/api/local-image?p=${encodeURIComponent(file.localPath)}&v=${encodeURIComponent(version)}`);
}

const BROWSER_IMAGE = new Set(["jpg", "jpeg", "jfif", "png", "gif", "webp", "bmp", "avif"]);

function localFileFrom(file, relative) {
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
}


function cloudPlace(view, crumbs) {
	if (view !== "folder" && view !== "pins") return "";
	const names = (crumbs || []).map((crumb) => crumb?.name).filter(Boolean);
	return names.length > 1 ? names.join(" / ") : "";
}

function cardThumb(file, localThumbs) {
	const localHit = file?.local && file?.localPath && localThumbs ? localThumbs[normPath(file.localPath)] || "" : "";
	const link = localHit || file?.thumbnailLink || "";
	if (!link) return "";
	if (link.startsWith("data:") || link.startsWith("blob:") || link.startsWith("/") || file.local) return link;
	return withAppPrefix(`/api/thumb?u=${encodeURIComponent(link)}`);
}

const LINK_KIND = { originFast: "原檔直鏈", loose: "原檔", fast: "直鏈", any: "備援" };

function cloudLinkNote(links) {
	const rows = (links || []).filter((link) => link?.url);
	if (!rows.length) return "";
	let fast = 0;
	const hosts = new Set();
	const kinds = new Set();
	for (const link of rows) {
		if (link.fast) fast += 1;
		const host = String(link.host || "");
		if (host) hosts.add(host);
		const label = LINK_KIND[link.kind];
		if (label) kinds.add(label);
	}
	const slow = rows.length - fast;
	const host = hosts.size <= 1 ? ([...hosts][0] || "") : `${hosts.size} 個主機`;
	const speed = slow === 0 ? `直鏈 ${rows.length}` : fast === 0 ? `非直鏈 ${rows.length}` : `直鏈 ${fast}／非直鏈 ${slow}`;
	return [speed, [...kinds].join("/"), host].filter(Boolean).join(" · ");
}

export function Library() {
	const expire = useShelf((s) => s.expire);
	const setCreds = useShelf((s) => s.setCreds);
	const sorts = useShelf((s) => s.sorts);
	const setFolderSort = useShelf((s) => s.setFolderSort);
	const defaultSort = useShelf((s) => s.defaultSort);
	const cardSize = useShelf((s) => s.cardSize);
	const setCardSize = useShelf((s) => s.setCardSize);
	const fileKind = useShelf((s) => s.fileKind);
	const credsUser = useShelf((s) => s.creds?.userId || "");
	const setFileKind = useShelf((s) => s.setFileKind);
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
	const [initialStartView] = useState(() => {
		const s = useShelf.getState().startView;
		return s === "local" || s === "folder" || s === "tags" || s === "star" || s === "pins" ? s : "home";
	});
	const [homeLane, setHomeLane] = useState(() => {
		const l = useShelf.getState().startHomeLane;
		return l === "all" || l === "cloud" || l === "local" || l === "discover" ? l : "rec";
	});
	const [homeLocal, setHomeLocal] = useState([]);
	const [homeLocalDone, setHomeLocalDone] = useState(true);
	const [cloudOpen, setCloudOpen] = useState(false);
	const [recSnapshot, setRecSnapshot] = useState([]);
	const [recReady, setRecReady] = useState(false);
	const [recHint, setRecHint] = useState("");
	const [rateRev, setRateRev] = useState(0);
	const [homeOnline, setHomeOnline] = useState([]);
	const homeGen = useRef(0);
	const onlineGen = useRef(0);
	const onlinePaging = useRef(false);
	const [quota, setQuota] = useState(null);
	const [query, setQuery] = useState("");
	const [searchFilter, setSearchFilter] = useState("");
	const [searchInFolder, setSearchInFolder] = useState(false);
	const [searchOpen, setSearchOpen] = useState(false);
	const [searchHits, setSearchHits] = useState([]);
	const [searchBusy, setSearchBusy] = useState(false);
	const [searchHistory, setSearchHistory] = useState([]);
	const [view, setView] = useState(initialStartView);
	const [initVisited, setInitVisited] = useState(false);
	useEffect(() => {
		if (view === "init") setInitVisited(true);
	}, [view]);
	const [workQuery, setWorkQuery] = useState("");
	const [workFile, setWorkFile] = useState(null);
	const [settled, setSettled] = useState(false);
	const [error, setError] = useState("");
	const [captchaUrl, setCaptchaUrl] = useState("");
	const [open, setOpen] = useState(null);
	const [webPlay, setWebPlay] = useState(null);
	const [slides, setSlides] = useState(null);
	const [slideAt, setSlideAt] = useState(0);
	const [initialSlide] = useState(() => readSlidePref());
	const [slideAuto, setSlideAuto] = useState(initialSlide.auto);
	const [slidePace, setSlidePace] = useState(initialSlide.pace);
	const [photo, setPhoto] = useState(null);
	const photoStage = useRef(null);
	const photoWheel = useRef(0);
	const [menu, setMenu] = useState(null);
	const [shareTrigger, setShareTrigger] = useState(null);
	const shareSeq = useRef(0);
	const setNote = setNoteValue;
	const [dockTitle, setDockTitle] = useState("");
	const [dockSrc, setDockSrc] = useState("");
	const [dockAi, setDockAi] = useState(null);
	const dockRef = useRef(null);
	const pageHold = useRef(false);
	useEffect(() => {
		return desktopBridge()?.onEmbedEnd?.(() => {
			if (pageHold.current) return;
			setDockTitle("");
			setDockSrc((current) => {
				if (current) URL.revokeObjectURL(current);
				return "";
			});
		});
	}, []);
	useEffect(() => {
		const unbind = bindPlayerDock(async (title) => {
			setDockTitle(title || "影片");
			for (let attempt = 0; attempt < 8; attempt += 1) {
				await new Promise((resolve) => requestAnimationFrame(resolve));
				const box = dockRef.current?.getBoundingClientRect();
				if (box && box.width >= 80 && box.height >= 45) return { x: box.x, y: box.y, width: box.width, height: box.height };
			}
			return null;
		}, () => setDockTitle(""));
		return () => {
			unbind();
			void desktopBridge()?.closeEmbed?.();
		};
	}, []);
	useEffect(() => {
		if (!dockTitle || dockSrc) return;
		const node = dockRef.current;
		if (!node) return;
		let frame = 0;
		let last = "";
		const send = () => {
			frame = 0;
			const box = node.getBoundingClientRect();
			if (box.width < 80 || box.height < 45) return;
			const stamp = `${Math.round(box.x)}:${Math.round(box.y)}:${Math.round(box.width)}:${Math.round(box.height)}`;
			if (stamp === last) return;
			last = stamp;
			void desktopBridge()?.placeEmbed?.({ x: box.x, y: box.y, width: box.width, height: box.height });
		};
		const schedule = () => {
			if (frame) return;
			frame = requestAnimationFrame(send);
		};
		schedule();
		const observer = new ResizeObserver(schedule);
		observer.observe(node);
		window.addEventListener("resize", schedule);
		window.addEventListener("scroll", schedule, true);
		return () => {
			if (frame) cancelAnimationFrame(frame);
			observer.disconnect();
			window.removeEventListener("resize", schedule);
			window.removeEventListener("scroll", schedule, true);
		};
	}, [dockTitle, dockSrc]);
	useEffect(() => {
		if (!dockSrc) return;
		const onKey = (event) => {
			const target = event.target;
			const tag = target?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
			const video = dockRef.current?.querySelector("video");
			if (!video) return;
			if (event.key === "ArrowRight") { event.preventDefault(); video.currentTime += 5; }
			else if (event.key === "ArrowLeft") { event.preventDefault(); video.currentTime = Math.max(0, video.currentTime - 5); }
			else if (event.key === "ArrowUp") { event.preventDefault(); video.currentTime += 60; }
			else if (event.key === "ArrowDown") { event.preventDefault(); video.currentTime = Math.max(0, video.currentTime - 60); }
			else if (event.key === " ") { event.preventDefault(); if (video.paused) void video.play(); else video.pause(); }
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [dockSrc]);
	const [busy, setBusy] = useState(false);
	const [starredOverride, setStarredOverride] = useState({});
	const [starBook, setStarBook] = useState(() => readStars());
	const [starFiles, setStarFiles] = useState([]);
	const [starReady, setStarReady] = useState(false);
	const { picked, setPicked, toggle } = useSelection();
	const [clip, setClip] = useState(null);
	const [naming, setNaming] = useState(null);
	const [draft, setDraft] = useState("");
	const [folderDraft, setFolderDraft] = useState(null);
	const [tagBook, setTagBook] = useState(() => readTagBook());
	useEffect(() => {
		const onTagsSynced = () => setTagBook(readTagBook());
		window.addEventListener("phoenix:tags-synced", onTagsSynced);
		const unsub = subscribeMobileGateway(() => {
			setTagBook(readTagBook());
		});
		return () => {
			window.removeEventListener("phoenix:tags-synced", onTagsSynced);
			unsub();
		};
	}, []);
	const [pullingAv, setPullingAv] = useState(false);
	const [tagTypeId, setTagTypeId] = useState("");
	const [pickedTags, setPickedTags] = useState([]);
	const [tagShelf, setTagShelf] = useState("AV");
	const [scoreFilter, setScoreFilter] = useState(null);
	const [filterOpen, setFilterOpen] = useState(false);
	const [focusTag, setFocusTag] = useState("");
	const [tagPanel, setTagPanel] = useState(null);
	const [typePick, setTypePick] = useState(null);
	const [tagDetail, setTagDetail] = useState(null);
	const [typeName, setTypeName] = useState("");
	const [newTagName, setNewTagName] = useState("");
	const [renaming, setRenaming] = useState("");
	const [deleteAsk, setDeleteAsk] = useState(false);
	const [tagWipe, setTagWipe] = useState("");
	const [navOpen, setNavOpenRaw] = useState(() => {
		if (typeof window === "undefined") return true;
		if (window.matchMedia("(max-width: 1023px)").matches) return false;
		const { railMode, railOpen } = useShelf.getState();
		if (railMode === "open") return true;
		if (railMode === "collapsed") return false;
		return railOpen !== false;
	});
	const navOpenRef = useRef(navOpen);
	navOpenRef.current = navOpen;
	const appRef = useRef(null);
	const railPanelRef = useRef(null);
	const stageRef = useRef(null);
	const railFlipRef = useRef(null);
	const setNavOpen = useCallback((next) => {
		const prev = navOpenRef.current;
		const target = typeof next === "function" ? Boolean(next(prev)) : Boolean(next);
		if (target === prev) return;
		if (typeof window !== "undefined") {
			if (!window.matchMedia("(max-width: 1023px)").matches) {
				useShelf.getState().setRailOpen(target);
			}
			const prevFlip = railFlipRef.current;
			if (prevFlip) {
				prevFlip.railAnim?.cancel();
				prevFlip.stageAnim?.cancel();
				prevFlip.cleanup?.();
			}
			const stageEl = stageRef.current;
			const stageWidth = stageEl ? stageEl.getBoundingClientRect().width : 0;
			railFlipRef.current = { stageWidth, toOpen: target, railAnim: null, stageAnim: null, cleanup: null };
		}
		navOpenRef.current = target;
		setNavOpenRaw(target);
	}, []);
	useEffect(() => {
		document.documentElement.style.setProperty("--phoenix-rail", navOpen ? "15.5rem" : "4.75rem");
		return () => document.documentElement.style.removeProperty("--phoenix-rail");
	}, [navOpen]);
	(typeof window !== "undefined" ? useLayoutEffect : useEffect)(() => {
		const flip = railFlipRef.current;
		if (!flip) return;
		if (typeof window === "undefined" || isReducedMotion()) {
			railFlipRef.current = null;
			return;
		}
		const appEl = appRef.current;
		const railPanelEl = railPanelRef.current;
		const stageEl = stageRef.current;
		if (!appEl || !railPanelEl || !stageEl || typeof railPanelEl.animate !== "function") {
			railFlipRef.current = null;
			return;
		}
		const newStageWidth = stageEl.getBoundingClientRect().width;
		const oldStageWidth = flip.stageWidth;
		const duration = 240;
		const easing = "cubic-bezier(0.16, 1, 0.3, 1)";
		let done = false;
		const cleanup = () => {
			if (done) return;
			done = true;
			railPanelEl.classList.remove("is-animating");
			appEl.classList.remove("is-rail-animating");
			stageEl.style.transformOrigin = "";
			if (railFlipRef.current === flip) railFlipRef.current = null;
		};
		flip.cleanup = cleanup;
		appEl.classList.add("is-rail-animating");
		railPanelEl.classList.add("is-animating");
		const fromClip = flip.toOpen ? "inset(0 10.75rem 0 0 round 1.35rem)" : "inset(0 0rem 0 0 round 1.35rem)";
		const toClip = flip.toOpen ? "inset(0 0rem 0 0 round 1.35rem)" : "inset(0 10.75rem 0 0 round 1.35rem)";
		const railAnim = railPanelEl.animate(
			[{ clipPath: fromClip }, { clipPath: toClip }],
			{ duration, easing }
		);
		flip.railAnim = railAnim;
		if (oldStageWidth > 0 && newStageWidth > 0 && Math.abs(oldStageWidth - newStageWidth) > 4) {
			const sx = oldStageWidth / newStageWidth;
			stageEl.style.transformOrigin = "right top";
			const stageAnim = stageEl.animate(
				[{ transform: `scaleX(${sx})` }, { transform: "scaleX(1)" }],
				{ duration, easing }
			);
			flip.stageAnim = stageAnim;
		}
		railAnim.onfinish = cleanup;
		railAnim.oncancel = cleanup;
		return () => {
			railAnim.cancel();
			flip.stageAnim?.cancel();
			cleanup();
		};
	}, [navOpen]);
	const [desktop] = useState(() => Boolean(desktopBridge()));
	const [shownView, setShownView] = useState(initialStartView);
	const [shownPlace, setShownPlace] = useState("");
	const [trailTick, setTrailTick] = useState(0);
	const [fileMenu, setFileMenu] = useState(null);
	const setBand = setBandValue;
	const [handOrder, setHandOrder] = useState(() => readHand());
	const [moveOpen, setMoveOpen] = useState(false);
	const [moveIds, setMoveIds] = useState(EMPTY_LIST);
	const uploadRef = useRef(null);
	const uploadLock = useRef(false);
	const dragDepth = useRef(0);
	const [dragOver, setDragOver] = useState(false);
	const [downloadsOpen, setDownloadsOpen] = useState(false);
	const [magnetsOpen, setMagnetsOpen] = useState(false);
	const [panelPhase, setPanelPhase] = useState("in");
	const panelToken = useRef(0);
	const [localCrumbs, setLocalCrumbs] = useState([{ id: "local-root", name: "本地" }]);
	const [localNeedsGrant, setLocalNeedsGrant] = useState(false);
	const localRootRef = useRef(null);
	const localDirRef = useRef(/* @__PURE__ */ new Map());
	const requestId = useRef(0);
	const listAbort = useRef(null);
	const searchAbort = useRef(null);
	const prefetchAbort = useRef(null);
	const searchSeq = useRef(0);
	const searchPage = useRef(null);
	const searchLive = useRef(false);
	const filesRef = useRef([]);
	const listedKeyRef = useRef("");
	const viewRef = useRef(initialStartView);
	const navKeyRef = useRef("");
	const readyRef = useRef("");
	const placeReady = useRef(false);
	const pageShot = useRef({ query: "", sort: "new", tags: [] });
	const thumbStop = useRef(null);
	const historyRef = useRef([{
		view: initialStartView,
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
	const savedFiles = useRef([]);
	const lastLibraryFilesRef = useRef([]);
	const homeLocalRef = useRef([]);
	const savedFilesStamp = useRef({ files: null, homeLocal: null, cacheSize: -1 });
	const collectSavedFiles = useCallback(() => {
		const stamp = savedFilesStamp.current;
		if (
			stamp.files === lastLibraryFilesRef.current
			&& stamp.homeLocal === homeLocalRef.current
			&& stamp.cacheSize === listCache.current.size
			&& savedFiles.current.length
		) {
			return savedFiles.current;
		}
		const pool = [];
		const seen = new Set();
		const pushList = (list) => {
			for (const file of list || []) {
				if (!file || file.kind === "drive#folder" || !file.id || seen.has(file.id)) continue;
				seen.add(file.id);
				pool.push(file);
			}
		};
		pushList(lastLibraryFilesRef.current);
		pushList(homeLocalRef.current);
		for (const entry of listCache.current.values()) pushList(entry?.files);
		stamp.files = lastLibraryFilesRef.current;
		stamp.homeLocal = homeLocalRef.current;
		stamp.cacheSize = listCache.current.size;
		if (pool.length) savedFiles.current = pool;
		return savedFiles.current;
	}, []);
	const avPulling = useRef(false);
	const prefetched = useRef(/* @__PURE__ */ new Map());
	const prefetching = useRef(/* @__PURE__ */ new Set());
	const coverBusy = useRef(/* @__PURE__ */ new Set());
	const coverTries = useRef(/* @__PURE__ */ new Map());
	const coverPool = useRef(/* @__PURE__ */ new Map());
	const quotaRef = useRef(null);
	const clickTimer = useRef(null);
	const clickTarget = useRef("");
	const hoverLinkTimer = useRef(null);
	const detailPlayAt = useRef(0);
	useEffect(() => {
		clearLinkCaches();
	}, [credsUser]);
	useEffect(() => {
		if (!desktopBridge()?.warm) return;
		const payloadOf = () => ({ ...picturePayload(), theme: useShelf.getState().theme });
		let lastSig = JSON.stringify(payloadOf());
		void desktopWarm(payloadOf());
		let timer = 0;
		const unsub = useShelf.subscribe(() => {
			const next = payloadOf();
			const sig = JSON.stringify(next);
			if (sig === lastSig) return;
			lastSig = sig;
			if (timer) window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				timer = 0;
				void desktopWarm(payloadOf());
			}, 350);
		});
		return () => {
			if (timer) window.clearTimeout(timer);
			unsub();
		};
	}, []);
	useEffect(() => () => {
		if (hoverLinkTimer.current) {
			window.clearTimeout(hoverLinkTimer.current);
			hoverLinkTimer.current = null;
		}
	}, []);
	const skipOpen = useRef(false);
	const marqueeMoved = useRef(false);
	const scrollerRef = useRef(null);
	const localPage = useRef(null);
	const localRootPath = useRef("");
	const localThumbQueue = useRef([]);
	const localThumbActive = useRef(0);
	const localThumbFlight = useRef(new Set());
	const localThumbBatchTimer = useRef(0);
	const localThumbFlushTimer = useRef(0);
	const localThumbPending = useRef(new Map());
	const [localThumbMap, setLocalThumbMap] = useState(() => ({}));
	const localThumbMapRef = useRef(localThumbMap);
	localThumbMapRef.current = localThumbMap;
	const queueLocalThumbMerge = useCallback((items) => {
		if (!items?.length) return;
		let added = false;
		for (const item of items) {
			const path = String(item?.path || "");
			const thumbnail = String(item?.thumbnail || "");
			if (!path || !thumbnail) continue;
			const key = normPath(path);
			if (localThumbMapRef.current[key] === thumbnail) continue;
			if (localThumbPending.current.get(key)?.thumbnail === thumbnail) continue;
			localThumbPending.current.set(key, { path, thumbnail });
			added = true;
		}
		if (!added || localThumbFlushTimer.current) return;
		localThumbFlushTimer.current = window.setTimeout(() => {
			localThumbFlushTimer.current = 0;
			const batch = [...localThumbPending.current.values()];
			localThumbPending.current.clear();
			if (!batch.length) return;
			setLocalThumbMap((current) => {
				let next = null;
				for (const item of batch) {
					const key = normPath(item.path);
					if (!key || !item.thumbnail || current[key] === item.thumbnail) continue;
					if (!next) next = { ...current };
					next[key] = item.thumbnail;
				}
				if (!next) return current;
				const keys = Object.keys(next);
				if (keys.length > 2500) {
					const drop = keys.length - 2000;
					for (let i = 0; i < drop; i += 1) delete next[keys[i]];
				}
				return next;
			});
		}, 60);
	}, []);
	const cloudPage = useRef(null);
	const clearCloudPage = useCallback(() => {
		const prev = cloudPage.current;
		if (prev?.commitTimer) {
			window.clearTimeout(prev.commitTimer);
			prev.commitTimer = 0;
		}
		cloudPage.current = null;
	}, []);
	useEffect(() => () => {
		if (localThumbBatchTimer.current) window.clearTimeout(localThumbBatchTimer.current);
		if (localThumbFlushTimer.current) window.clearTimeout(localThumbFlushTimer.current);
		if (cloudPage.current?.commitTimer) {
			window.clearTimeout(cloudPage.current.commitTimer);
			cloudPage.current.commitTimer = 0;
		}
	}, []);
	const replaceList = useRef(false);
	const starredOverrideRef = useRef({});
	const starSync = useRef(0);
	starredOverrideRef.current = starredOverride;
	function rememberName(id, name) {
		if (!id || !name) return;
		const patchList = (list) => {
			if (!list?.length) return list;
			let changed = false;
			const next = list.map((file) => {
				if (file.id !== id || file.name === name) return file;
				changed = true;
				return { ...file, name };
			});
			return changed ? next : list;
		};
		for (const entry of listCache.current.values()) {
			const files = patchList(entry.files);
			if (files !== entry.files) entry.files = files;
		}
		for (const entry of prefetched.current.values()) {
			const files = patchList(entry.files);
			if (files !== entry.files) entry.files = files;
		}
		setFiles((current) => patchList(current));
		void patchCachedName(id, name);
	}
	const [localPaging, setLocalPaging] = useState(false);
	const cardBridge = useRef(null);
	const [readyKey, setReadyKey] = useState("");
	const [covers, setCovers] = useState(() => readCovers());
	const [prefsReady] = useState(true);
	const [coverTick, setCoverTick] = useState(0);
	const parentId = crumbs[crumbs.length - 1]?.id ?? "";
	const pinAt = pinCrumbs[pinCrumbs.length - 1]?.id ?? "";
	const inPinsFolder = view === "pins" && pinAt !== "";
	const localAt = localCrumbs[localCrumbs.length - 1]?.id ?? "local-root";
	const sortKey = view === "local" ? `local:${localAt}` : view === "folder" || inPinsFolder ? `folder:${view === "folder" ? parentId : pinAt}` : view;
	const sort = sorts[sortKey] ?? defaultSort ?? "new";
	const navKey = view === "local" ? `local:${localAt}:${sort}` : view === "tags" ? `tags:${sort}` : `${view}:${view === "folder" ? parentId : inPinsFolder ? pinAt : view}:${sort}`;
	const placeKey = view === "local" ? `local:${localCrumbs.map((crumb) => crumb.id).join("/")}` : view === "pins" ? `pins:${pinCrumbs.map((crumb) => crumb.id).join("/")}` : view === "folder" ? `folder:${crumbs.map((crumb) => crumb.id).join("/")}` : view === "tags" ? `tags:${trailTick}` : view;
	const [trackKey, setTrackKey] = useState(navKey);
	filesRef.current = files;
	viewRef.current = view;
	navKeyRef.current = navKey;
	readyRef.current = readyKey;
	const cardSizeRef = useRef(cardSize);
	cardSizeRef.current = cardSize;
	const moreLocal = useCallback(async () => {
		const page = localPage.current;
		const listDir = localBridge()?.listDir;
		if (!page || page.done || page.busy || !listDir) return;
		page.busy = true;
		let chained = false;
		try {
			const next = asLocalPage(await listDir({
				directory: page.directory,
				relative: page.relative,
				limit: LOCAL_PAGE,
				offset: page.offset,
				sort: page.sort
			}));
			if (localPage.current !== page || page.id !== requestId.current) return;
			const mapped = next.items.map((file) => localFileFrom(file, page.relative));
			page.offset += next.items.length;
			page.done = next.done || next.items.length === 0;
			if (!page.fresh) page.fresh = [];
			if (!page.freshIds) page.freshIds = new Set(page.fresh.map((f) => f.id));
			for (const file of mapped) {
				if (!page.freshIds.has(file.id)) {
					page.freshIds.add(file.id);
					page.fresh.push(file);
				}
			}
			if (page.done) {
				const finalFiles = page.fresh;
				startTransition(() => {
					setFiles(finalFiles);
				});
				void writeLocalList(page.key, {
					files: finalFiles,
					total: next.total || finalFiles.length,
					done: true,
					at: Date.now()
				});
			} else {
				const added = !page.hadCache || mapped.some((file) => !page.shownIds?.has(file.id));
				if (added) {
					if (page.shownIds) for (const file of mapped) page.shownIds.add(file.id);
					startTransition(() => {
						setFiles((current) => {
							const seen = new Set(current.map((file) => file.id));
							return current.concat(mapped.filter((file) => !seen.has(file.id)));
						});
					});
				}
				chained = true;
				page.busy = false;
				window.setTimeout(() => {
					if (localPage.current === page && page.id === requestId.current) void moreLocal();
				}, 16);
			}
		} finally {
			if (!chained && localPage.current === page) page.busy = false;
			if (!chained) setLocalPaging(false);
		}
	}, []);
	const fillHomeLocal = useCallback(async (gen) => {
		try {
			const downloads = await loadDownloads();
			const saved = savedLocalRoot(downloads);
			if (saved?.path) localRootPath.current = saved.path;
			const listDir = localBridge()?.listDir;
			if (saved && listDir) {
				const queue = [""];
				const seen = new Set();
				const found = [];
				let paint = 0;
				const show = (force) => {
					if (homeGen.current !== gen) return;
					const now = Date.now();
					if (!force && now - paint < 500) return;
					paint = now;
					setHomeLocal(found.slice());
				};
				while (queue.length && homeGen.current === gen) {
					const relative = queue.shift();
					let offset = 0;
					let done = false;
					while (!done && homeGen.current === gen) {
						const page = asLocalPage(await listDir({
							directory: saved.path,
							relative,
							limit: LOCAL_PAGE,
							offset,
							sort: "name"
						}));
						const batch = [];
						for (const item of page.items) {
							if (item.kind === "drive#folder") {
								const child = relative ? `${relative}/${item.name}` : item.name;
								if (!seen.has(child)) {
									seen.add(child);
									queue.push(child);
								}
							} else batch.push(localFileFrom(item, relative));
						}
						if (batch.length && homeGen.current === gen) {
							found.push(...batch);
							show(false);
						}
						offset += page.items.length;
						done = page.done || !page.items.length;
					}
				}
				show(true);
				return;
			}
			const root = localRootRef.current ?? await downloads.readDownloadDir();
			const permitted = root ? await downloads.grantDownloadDir(false) : null;
			if (!permitted || homeGen.current !== gen) {
				if (homeGen.current === gen) setHomeLocal([]);
				return;
			}
			const found = [];
			let paint = 0;
			const show = (force) => {
				if (homeGen.current !== gen) return;
				const now = Date.now();
				if (!force && now - paint < 500) return;
				paint = now;
				setHomeLocal(found.slice());
			};
			const walk = async (handle, prefix) => {
				if (homeGen.current !== gen) return;
				const listed = await downloads.listLocalDirectory(handle, prefix);
				const batch = [];
				const dirs = [];
				for (const file of listed) {
					if (file.kind === "drive#folder" && file.handle) dirs.push(file);
					else if (file.kind === "drive#file") batch.push({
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
					});
				}
				if (batch.length && homeGen.current === gen) {
					found.push(...batch);
					show(false);
				}
				for (const dir of dirs) await walk(dir.handle, dir.id);
			};
			await walk(permitted, "local-root");
			show(true);
		} catch {
			if (homeGen.current === gen) setHomeLocal([]);
		} finally {
			if (homeGen.current === gen) setHomeLocalDone(true);
		}
	}, []);
	useEffect(() => {
		if (view !== "home") return;
		const gen = ++homeGen.current;
		setHomeLocalDone(false);
		void fillHomeLocal(gen);
		return () => {
			homeGen.current += 1;
		};
	}, [view, fillHomeLocal]);
	useEffect(() => {
		if (view === "home") scrollerRef.current?.scrollTo({ top: 0 });
	}, [view, homeLane]);
	const fillHomeOnline = useCallback(async (gen) => {
		const bridge = desktopBridge();
		const stop = bridge?.onOnline?.((cards) => {
			if (onlineGen.current !== gen) return;
			const incoming = onlineFilesFrom(cards);
			setHomeOnline((current) => {
				const seen = new Set(incoming.map((file) => file.pageUrl));
				return incoming.concat(current.filter((file) => file.pageUrl && !seen.has(file.pageUrl)));
			});
		}) || (() => {});
		try {
			let cards = [];
			if (bridge?.onlineCatalog) {
				const result = await bridge.onlineCatalog();
				cards = result?.files || [];
			}
			if (!cards.length) {
				const { onlineCatalog } = await import("@/lib/online/fns");
				const result = await onlineCatalog();
				cards = result?.files || [];
			}
			if (onlineGen.current !== gen) return;
			const incoming = onlineFilesFrom(cards);
			setHomeOnline((current) => {
				const seen = new Set(incoming.map((file) => file.pageUrl));
				return incoming.concat(current.filter((file) => file.pageUrl && !seen.has(file.pageUrl)));
			});
		} catch {
			if (onlineGen.current === gen) setHomeOnline([]);
		} finally {
			stop();
		}
	}, []);
	const moreOnline = useCallback(async () => {
		if (onlinePaging.current) return;
		const bridge = desktopBridge();
		if (!bridge?.onlineMore) return;
		if (view !== "home" || homeLane !== "online") return;
		onlinePaging.current = true;
		try {
			const result = await bridge.onlineMore();
			const incoming = onlineFilesFrom(result?.files || []);
			if (!incoming.length) return;
			setHomeOnline((current) => {
				const seen = new Set(current.map((file) => file.pageUrl));
				return current.concat(incoming.filter((file) => file.pageUrl && !seen.has(file.pageUrl)));
			});
		} catch { /* 下一頁這次沒讀到 */ }
		finally { onlinePaging.current = false; }
	}, [view, homeLane]);
	const noteAuth = useCallback((result) => {
		if (result.creds) setCreds(result.creds);
		if (result.code === "auth") expire();
		if (result.code === "captcha" && result.captchaUrl) setCaptchaUrl(result.captchaUrl);
	}, [expire, setCreds]);
	const moreCloud = useCallback(async () => {
		if (searchLive.current) {
			const hunt = searchPage.current;
			if (!hunt?.token || hunt.busy) return;
			hunt.busy = true;
			let chained = false;
			try {
				const result = await pikpakList({
					data: {
						creds: hunt.creds,
						parentId: hunt.parent,
						scope: "all",
						pages: 1,
						pageToken: hunt.token,
						nameMatch: hunt.word || void 0,
						searchFilter: hunt.filter || void 0,
						inFolder: hunt.inFolder,
						limit: ALL_PAGE_LIMIT,
						thumb: "medium"
					},
					signal: searchAbort.current?.signal
				});
				if (searchPage.current !== hunt) return;
				noteAuth(result);
				if (!result.ok) return;
				if (result.creds) hunt.creds = result.creds;
				const previous = hunt.token;
				hunt.token = result.nextPageToken || "";
				const found = result.files ?? [];
				if (!found.length && hunt.token.startsWith("walk:")) {
					if (hunt.token === previous) hunt.emptyRuns = (hunt.emptyRuns || 0) + 1;
					else hunt.emptyRuns = 0;
					if ((hunt.emptyRuns || 0) < 40) {
						chained = true;
						hunt.busy = false;
						window.setTimeout(() => {
							if (searchPage.current === hunt) void moreCloud();
						}, 60);
						return;
					}
				}
				if (found.length) {
					startTransition(() => {
						setSearchHits((current) => mergeFiles(current, found));
					});
				}
				if (!hunt.token) {
					searchPage.current = null;
				} else {
					hunt.walks = (hunt.walks || 0) + 1;
					if (hunt.walks < 40) {
						chained = true;
						hunt.busy = false;
						window.setTimeout(() => {
							if (searchPage.current === hunt) void moreCloud();
						}, 60);
						return;
					}
				}
			} catch (error) {
				if (searchAbort.current?.signal.aborted || error?.name === "AbortError") return;
			} finally {
				if (!chained && searchPage.current === hunt) hunt.busy = false;
				if (!chained) setLocalPaging(false);
			}
			return;
		}
		const page = cloudPage.current;
		if (!page || page.done || page.busy || page.hold || !page.token || page.id !== requestId.current) return;
		const flushAllBatch = (target) => {
			if (target.commitTimer) {
				window.clearTimeout(target.commitTimer);
				target.commitTimer = 0;
			}
			if (cloudPage.current !== target || target.id !== requestId.current || target.done) return;
			if (!target.fresh?.length || target.fresh.length <= (target.committedLen || 0)) return;
			const snap = target.fresh.slice();
			target.committedLen = snap.length;
			target.lastCommitAt = performance.now();
			publishList(listCache.current, target.navKey, snap, false);
			startTransition(() => {
				setFiles(snap);
			});
		};
		page.busy = true;
		let chained = false;
		try {
			const result = await pikpakList({
				data: {
					creds: page.creds,
					parentId: page.parent,
					scope: page.scope,
					pages: page.scope === "all" ? 1 : 2,
					pageToken: page.token,
					order: orderOf(page.sort),
					limit: page.scope === "all" ? ALL_PAGE_LIMIT : LIST_LIMIT,
					thumb: "medium"
				},
				signal: listAbort.current?.signal
			});
			if (cloudPage.current !== page || page.id !== requestId.current) return;
			noteAuth(result);
			if (!result.ok) {
				if (page.scope === "all" && !page.hadCache) flushAllBatch(page);
				else if (page.commitTimer) {
					window.clearTimeout(page.commitTimer);
					page.commitTimer = 0;
				}
				setCloudOpen(false);
				return;
			}
			if (result.creds) page.creds = result.creds;
			const found = result.files ?? [];
			rememberThumbNames(found);
			if (!page.fresh) page.fresh = [];
			if (!page.freshIds) page.freshIds = new Set(page.fresh.map((file) => file.id));
			const newlyCrawled = [];
			for (const file of found) {
				if (!file?.id || page.freshIds.has(file.id)) continue;
				page.freshIds.add(file.id);
				page.fresh.push(file);
				newlyCrawled.push(file);
			}
			keepCloudThumbs(newlyCrawled.filter((file) => thumbRevived(file.id)));
			const token = result.nextPageToken || "";
			if (!newlyCrawled.length && token.startsWith("walk:")) {
				if (token === page.token) page.emptyRuns = (page.emptyRuns || 0) + 1;
				else page.emptyRuns = 0;
				if (!page.hold && (page.emptyRuns || 0) < 48) {
					if (token !== "walk:1") page.token = token;
					chained = true;
					page.busy = false;
					window.setTimeout(() => {
						if (cloudPage.current === page && page.id === requestId.current) void moreCloud();
					}, 100);
					return;
				}
			}
			page.emptyRuns = 0;
			page.token = token;
			page.done = !page.token;
			if (page.done) {
				if (page.commitTimer) {
					window.clearTimeout(page.commitTimer);
					page.commitTimer = 0;
				}
				const finalFiles = page.fresh.length ? page.fresh.slice() : filesRef.current;
				listCache.current.set(page.navKey, { files: finalFiles, done: true });
				startTransition(() => {
					setFiles(finalFiles);
				});
				cloudPage.current = null;
				setCloudOpen(false);
				if (desktopBridge()) {
					const navToSave = page.navKey;
					onIdle(() => {
						const shown = listCache.current.get(navToSave);
						if (shown?.files?.length) void writeCachedList(navToSave, shown);
					}, 500);
				}
			} else {
				if (page.scope === "all") {
					// 有快取時於背景靜默累積，撈完才一次合併；首次無快取時每 500ms 批次增量提交。
					if (!page.hadCache && page.fresh.length > (page.committedLen || 0)) {
						const elapsed = performance.now() - (page.lastCommitAt || 0);
						if (elapsed >= ALL_COMMIT_INTERVAL_MS) {
							flushAllBatch(page);
						} else if (!page.commitTimer) {
							page.commitTimer = window.setTimeout(() => {
								page.commitTimer = 0;
								flushAllBatch(page);
							}, Math.max(16, Math.round(ALL_COMMIT_INTERVAL_MS - elapsed)));
						}
					}
				} else {
					const hasNewOnScreen = !page.hadCache || found.some((file) => file?.id && !page.shownIds?.has(file.id));
					if (hasNewOnScreen) {
						if (page.shownIds) {
							for (const file of found) if (file?.id) page.shownIds.add(file.id);
						}
						startTransition(() => {
							setFiles((current) => {
								const next = mergeFiles(current, found);
								publishList(listCache.current, page.navKey, next, false);
								return next;
							});
						});
					}
				}
				page.walks = (page.walks || 0) + 1;
				if (!page.hold && token && page.walks < 8000) {
					chained = true;
					page.busy = false;
					window.setTimeout(() => {
						if (cloudPage.current === page && page.id === requestId.current) void moreCloud();
					}, page.scope === "all" ? 30 : 70);
					return;
				}
				if (page.scope === "all" && !page.hadCache) flushAllBatch(page);
			}
		} catch (error) {
			if (listAbort.current?.signal.aborted || error?.name === "AbortError") return;
		} finally {
			if (!chained && cloudPage.current === page) page.busy = false;
			if (!chained) setLocalPaging(false);
		}
	}, [noteAuth]);
	useEffect(() => {
		setSearchHistory(readSearchHistory());
	}, []);
	useEffect(() => {
		const word = query.trim();
		const cloud = view !== "local" && view !== "tags" && view !== "home" && view !== "init";
		searchLive.current = cloud && Boolean(word || searchFilter);
		searchAbort.current?.abort();
		if (!cloud || (!word && !searchFilter)) {
			searchPage.current = null;
			searchAbort.current = null;
			setSearchHits([]);
			setSearchBusy(false);
			return;
		}
		const seq = ++searchSeq.current;
		const ctrl = new AbortController();
		searchAbort.current = ctrl;
		const parent = view === "folder" ? parentId : inPinsFolder ? pinAt : "";
		const inFolder = Boolean(searchInFolder && parent);
		searchPage.current = null;
		setSearchBusy(true);
		const timer = window.setTimeout(() => {
			const creds = useShelf.getState().creds;
			if (!creds || seq !== searchSeq.current) return;
			void (async () => {
				let credsNow = creds;
				let token = "";
				let all = [];
				try {
					for (let round = 0; round < 40 && seq === searchSeq.current; round += 1) {
						const result = await pikpakList({
							data: {
								creds: credsNow,
								parentId: parent,
								scope: "all",
								pages: 1,
								pageToken: token || void 0,
								nameMatch: word || void 0,
								searchFilter: searchFilter || void 0,
								inFolder,
								limit: ALL_PAGE_LIMIT,
								thumb: "medium"
							},
							signal: ctrl.signal
						});
						if (seq !== searchSeq.current) return;
						noteAuth(result);
						if (!result.ok) {
							setSearchHits(all);
							setSearchBusy(false);
							searchPage.current = null;
							setNote(result.message || "搜索失敗。");
							return;
						}
						credsNow = result.creds || credsNow;
						all = mergeFiles(all, result.files ?? []);
						token = result.nextPageToken || "";
						if (all.length || !token.startsWith("walk:")) break;
					}
					if (seq !== searchSeq.current) return;
					setSearchHits(all);
					setSearchBusy(false);
					searchPage.current = token.startsWith("walk:") ? {
						token,
						creds: credsNow,
						parent,
						word,
						filter: searchFilter,
						inFolder,
						walks: 0,
						busy: false
					} : null;
					if (searchPage.current) void moreCloud();
					if (word && useShelf.getState().learnRecommend !== false) setSearchHistory((current) => {
						const next = [word, ...current.filter((item) => item !== word)].slice(0, 12);
						writeSearchHistory(next);
						return next;
					});
				} catch (error) {
					if (seq !== searchSeq.current || ctrl.signal.aborted || error?.name === "AbortError") return;
					setSearchBusy(false);
					setNote("搜索失敗。");
				}
			})();
		}, 280);
		return () => {
			window.clearTimeout(timer);
			ctrl.abort();
		};
	}, [inPinsFolder, noteAuth, parentId, pinAt, query, searchFilter, searchInFolder, view]);
	const load = useCallback(async () => {
		const replace = replaceList.current;
		replaceList.current = false;
		if (view !== "local") localPage.current = null;
		const prevCloud = cloudPage.current;
		if (prevCloud && prevCloud.scope === "all" && !prevCloud.hadCache && !prevCloud.done && prevCloud.fresh?.length && desktopBridge()) {
			const partial = { files: prevCloud.fresh.slice(), done: false };
			listCache.current.set(prevCloud.navKey, partial);
			void writeCachedList(prevCloud.navKey, partial);
		}
		clearCloudPage();
		if (view === "init") {
			++requestId.current;
			setError("");
			setSettled(true);
			setReadyKey(navKey);
			return;
		}
		if (view === "tags") {
			++requestId.current;
			thumbStop.current?.();
			thumbStop.current = null;
			setError("");
			setFiles((current) => reuseThumbs(filmsAsFiles(readTagBook(), tagShelf), current));
			setSettled(true);
			setReadyKey(navKey);
			return;
		}
		if (view === "local") {
			const id = ++requestId.current;
			localThumbQueue.current = [];
			localThumbFlight.current = new Set();
			localThumbPending.current.clear();
			if (localThumbBatchTimer.current) {
				window.clearTimeout(localThumbBatchTimer.current);
				localThumbBatchTimer.current = 0;
			}
			if (localThumbFlushTimer.current) {
				window.clearTimeout(localThumbFlushTimer.current);
				localThumbFlushTimer.current = 0;
			}
			setError("");
			const downloads = await loadDownloads();
			const saved = savedLocalRoot(downloads);
			if (saved?.path) localRootPath.current = saved.path;
			const listDir = localBridge()?.listDir;
			if (saved && listDir) {
				const relative = localAt === "local-root" ? "" : localAt.slice("local-root/".length);
				const cacheKey = `disk:${saved.path}:${relative}:${sort}`;
				try {
					const cached = await readLocalList(cacheKey);
					if (id !== requestId.current) return;
					if (cached?.files?.length) {
						setLocalNeedsGrant(false);
						setFiles(cached.files);
						setSettled(true);
						setReadyKey(navKey);
					}
					const page = asLocalPage(await listDir({
						directory: saved.path,
						relative,
						limit: LOCAL_PAGE,
						offset: 0,
						sort
					}));
					if (id !== requestId.current) return;
					const mapped = page.items.map((file) => localFileFrom(file, relative));
					const hadCache = !page.done && Boolean(cached?.files?.length && cached.files.length > mapped.length);
					const shown = hadCache ? mergeFiles(mapped, cached.files) : mapped;
					setLocalNeedsGrant(false);
					setFiles(shown);
					setSettled(true);
					setReadyKey(navKey);
					localPage.current = {
						id,
						key: cacheKey,
						directory: saved.path,
						relative,
						sort,
						offset: mapped.length,
						done: page.done,
						total: page.total,
						fresh: mapped.slice(),
						freshIds: new Set(mapped.map((file) => file.id)),
						shownIds: new Set(shown.map((file) => file.id)),
						hadCache,
						busy: false
					};
					if (page.done) {
						void writeLocalList(cacheKey, {
							files: mapped,
							total: page.total,
							done: true,
							at: Date.now()
						});
					} else {
						void moreLocal();
					}
					window.setTimeout(() => {
						if (id !== requestId.current) return;
						for (const file of mapped.slice(0, 48)) {
							if (isImage(file) || isVideo(file)) cardBridge.current?.onLocalThumb?.(file);
						}
					}, 60);
					thumbStop.current?.();
					if (desktopBridge()?.thumbs) {
						thumbStop.current = desktopBridge()?.onThumb?.((payload) => {
							if (id !== requestId.current || !payload?.thumbnail) return;
							queueLocalThumbMerge([{ path: payload.path, thumbnail: payload.thumbnail }]);
						}) ?? null;
					}
				} catch {
					if (id !== requestId.current) return;
					setError("讀取本地資料夾失敗。");
					setSettled(true);
					setReadyKey(navKey);
				}
				return;
			}
			const root = localRootRef.current ?? await downloads.readDownloadDir();
			const currentId = localAt;
			const handle = currentId === "local-root" ? root : localDirRef.current.get(currentId);
			if (!root || !handle) {
				setFiles([]);
				setSettled(true);
				setReadyKey(navKey);
				setLocalNeedsGrant(true);
				return;
			}
			const permitted = await downloads.grantDownloadDir(false);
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
				const listed = await downloads.listLocalDirectory(currentId === "local-root" ? permitted : handle, currentId);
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
		listAbort.current?.abort();
		prefetchAbort.current?.abort();
		const ctrl = new AbortController();
		listAbort.current = ctrl;
		const creds = useShelf.getState().creds;
		if (!creds) {
			setCloudOpen(false);
			return;
		}
		setCloudOpen(true);
		const cached = replace ? null : listCache.current.get(navKey) || prefetched.current.get(navKey);
		let seedFiles = cached?.files?.length ? cached.files : null;
		let liveArrived = false;
		if (cached) {
			setFiles(cached.files);
			setSettled(true);
			setReadyKey(navKey);
		} else {
			setError("");
			setSettled(false);
		}
		const bulk = Boolean(desktopBridge());
		if (bulk && !cached && !replace) {
			const stopCache = readCachedListAhead(navKey, (head) => {
				if (id !== requestId.current || liveArrived || !head.length) return;
				if (!seedFiles) seedFiles = head;
				setFiles(head);
				setSettled(true);
				setReadyKey(navKey);
			}, (disk) => {
				if (id !== requestId.current || liveArrived || !disk?.files?.length) return;
				seedFiles = disk.files;
				listCache.current.set(navKey, disk);
				startTransition(() => {
					setFiles(disk.files);
				});
				setSettled(true);
				setReadyKey(navKey);
			}, false);
			ctrl.signal.addEventListener("abort", stopCache, { once: true });
		}
		const parent = view === "folder" ? parentId : inPinsFolder ? pinAt : "";
		const scope = view === "home" ? "all" : view === "all" || view === "star" || view === "trash" ? view : "folder";
		const folderKey = navKey;
		const baseline = listedKeyRef.current === folderKey ? filesRef.current.slice() : null;
		if (view === "home") setRecReady(false);
		let current = creds;
		let token = "";
		const remember = (done, freshList = [], shownList = [], hadCache = false) => {
			if (done) {
				clearCloudPage();
				setCloudOpen(false);
				return;
			}
			clearCloudPage();
			cloudPage.current = {
				id,
				token,
				creds: current,
				parent,
				scope,
				sort,
				navKey,
				done: false,
				busy: false,
				walks: 0,
				fresh: freshList.slice(),
				freshIds: new Set(freshList.map((file) => file?.id).filter(Boolean)),
				shownIds: new Set(shownList.map((file) => file?.id).filter(Boolean)),
				hadCache,
				committedLen: freshList.length,
				lastCommitAt: performance.now(),
				commitTimer: 0
			};
			setCloudOpen(true);
		};
		try {
			const result = await pikpakList({
				data: {
					creds: current,
					parentId: parent,
					scope,
					pages: 1,
					order: orderOf(sort),
					limit: scope === "all" ? 200 : LIST_LIMIT,
					thumb: "medium"
				},
				signal: ctrl.signal
			});
			if (id !== requestId.current || ctrl.signal.aborted) return;
			liveArrived = true;
			noteAuth(result);
			if (!result.ok) {
				const needsCaptcha = result.code === "captcha" && result.captchaUrl;
				if (needsCaptcha) setError("");
				else if (!listCache.current.get(navKey)?.files.length) {
					setError(result.message || "讀取片庫失敗。");
					setSettled(true);
					setReadyKey(navKey);
				}
				if (needsCaptcha) {
					setSettled(true);
					setReadyKey(navKey);
				}
				setCloudOpen(false);
				return;
			}
			if (result.creds) current = result.creds;
			const incoming = result.files ?? [];
			rememberThumbNames(incoming);
			token = result.nextPageToken ?? "";
			if (baseline) {
				const prevIds = new Set(baseline.map((file) => file?.id).filter(Boolean));
				keepCloudThumbs(incoming.filter((file) => file?.id && (!prevIds.has(file.id) || thumbRevived(file.id))));
			} else {
				keepCloudThumbs(incoming.filter((file) => file?.id && thumbRevived(file.id)));
			}
			listedKeyRef.current = folderKey;
			if (!incoming.length) {
				const cachedNow = seedFiles || listCache.current.get(navKey)?.files || [];
				if (!token || !cachedNow.length) setFiles([]);
				setSettled(true);
				setReadyKey(navKey);
				remember(!token, [], cachedNow, Boolean(token && cachedNow.length));
				if (token) void moreCloud();
				return;
			}
			const hadCache = Boolean(token) && !replace && Boolean(seedFiles && seedFiles.length > incoming.length);
			const shown = hadCache ? mergeFiles(incoming, seedFiles) : incoming;
			listCache.current.set(navKey, { files: shown, done: !token });
			setFiles(shown);
			setSettled(true);
			setReadyKey(navKey);
			remember(!token, incoming, shown, hadCache);
			if (token) void moreCloud();
			if (bulk && id === requestId.current && !token) {
				const entry = listCache.current.get(navKey);
				if (entry?.files.length) onIdle(() => {
					if (id !== requestId.current) return;
					void writeCachedList(navKey, entry);
				}, 600);
			}
			if (id !== requestId.current || quotaRef.current) return;
			const about = await pikpakAbout({ data: current });
			if (id !== requestId.current || ctrl.signal.aborted) return;
			noteAuth(about);
			if (about.ok && about.quota) {
				quotaRef.current = about.quota;
				setQuota(about.quota);
			}
		} catch (error) {
			if (id !== requestId.current || ctrl.signal.aborted || error?.name === "AbortError") return;
			setError("讀取片庫失敗。");
			setSettled(true);
			setReadyKey(navKey);
			setCloudOpen(false);
		}
	}, [
		clearCloudPage,
		inPinsFolder,
		moreCloud,
		moreLocal,
		navKey,
		noteAuth,
		parentId,
		pinAt,
		sort,
		view,
		tagShelf
	]);
	useEffect(() => () => {
		setNoteValue("");
		setBandValue(null);
		setCarryVisual("", 0, 0);
	}, []);
	useEffect(() => {
		if (!prefsReady || !credsUser) {
			if (prefsReady) setStarReady(true);
			return;
		}
		const creds = useShelf.getState().creds;
		if (!creds) return;
		const run = ++starSync.current;
		const ctrl = new AbortController();
		const timer = window.setTimeout(() => {
			void (async () => {
				let credsNow = creds;
				let token = "";
				const collected = [];
				const seen = new Set();
				try {
					for (let round = 0; round < 25; round += 1) {
						if (ctrl.signal.aborted || starSync.current !== run) return;
						const result = await pikpakList({
							data: {
								creds: credsNow,
								parentId: "",
								scope: "star",
								pageToken: token,
								pages: 4,
								limit: 100,
								thumb: "small"
							},
							signal: ctrl.signal
						});
						if (ctrl.signal.aborted || starSync.current !== run) return;
						noteAuth(result);
						if (!result?.ok) break;
						if (result.creds) credsNow = result.creds;
						for (const file of result.files || []) {
							if (!file?.id || file.kind === "drive#folder" || seen.has(file.id)) continue;
							seen.add(file.id);
							collected.push({ ...file, starred: true });
						}
						setStarFiles(collected.slice());
						const nextToken = result.nextPageToken || "";
						if (!nextToken || nextToken === token) break;
						token = nextToken;
					}
				} catch {
					if (ctrl.signal.aborted || starSync.current !== run) return;
				}
				if (ctrl.signal.aborted || starSync.current !== run) return;
				setStarBook((current) => {
					const next = { ...(current || {}) };
					for (const file of collected) {
						next[file.id] = true;
						next[`cloud:${file.id}`] = true;
					}
					const override = starredOverrideRef.current || {};
					for (const id of Object.keys(override)) next[id] = override[id];
					writeStars(next);
					return next;
				});
				setStarReady(true);
			})();
		}, 800);
		return () => {
			ctrl.abort();
			window.clearTimeout(timer);
		};
	}, [credsUser, noteAuth, prefsReady]);
	const slidePrefMounted = useRef(false);
	useEffect(() => {
		if (!slidePrefMounted.current) {
			slidePrefMounted.current = true;
			return;
		}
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
		return () => {
			const ctrl = listAbort.current;
			queueMicrotask(() => {
				if (ctrl && listAbort.current === ctrl) ctrl.abort();
			});
		};
	}, [load]);
	useEffect(() => {
		const refresh = () => {
			void load();
		};
		window.addEventListener("mythical-folder-refresh", refresh);
		return () => window.removeEventListener("mythical-folder-refresh", refresh);
	}, [load]);
	useEffect(() => {
		let alive = true;
		const stop = onIdle(() => {
			const raw = readTagBook();
			if (!raw.tags.length) return;
			void import("@/lib/discover/catalog").then(({ localizeTagBook }) => {
				if (!alive) return;
				const latest = readTagBook();
				const book = localizeTagBook(latest);
				if (book !== latest) {
					writeTagBook(book);
					setTagBook(book);
					if (desktopBridge()) void syncDesktopVaultToMobile();
					else if (isMobileGateway()) void pushMobileTagSync(book);
				}
			}).catch(() => undefined);
		}, 1500);
		return () => {
			alive = false;
			stop();
		};
	}, []);
	useEffect(() => {
		const bump = () => setRateRev((value) => value + 1);
		window.addEventListener("mythical-ratings", bump);
		window.addEventListener("mythical-watch", bump);
		return () => {
			window.removeEventListener("mythical-ratings", bump);
			window.removeEventListener("mythical-watch", bump);
		};
	}, []);
	useEffect(() => {
		const onCacheCleared = (event) => {
			const scope = event?.detail?.scope;
			if (scope === "lists") {
				listCache.current.clear();
				prefetched.current.clear();
				prefetching.current.clear();
				replaceList.current = true;
				void load();
			} else if (scope === "thumbs") {
				setCovers({});
			}
		};
		window.addEventListener("mythical-cache-cleared", onCacheCleared);
		return () => window.removeEventListener("mythical-cache-cleared", onCacheCleared);
	}, [load]);
	useEffect(() => {
		if (initialStartView === "home" && homeLane === "discover") {
			void loadDiscoverPage();
		}
		if (initialStartView !== "local") return;
		let alive = true;
		void (async () => {
			try {
				const downloads = await loadDownloads();
				const saved = savedLocalRoot(downloads);
				if (saved && localBridge()?.listDir) {
					if (!alive) return;
					setLocalNeedsGrant(false);
					setLocalCrumbs([{ id: "local-root", name: saved.name || "本地" }]);
					return;
				}
				const handle = await downloads.grantDownloadDir(false);
				if (!alive) return;
				if (!handle) {
					setLocalNeedsGrant(true);
					return;
				}
				localRootRef.current = handle;
				localDirRef.current.set("local-root", handle);
				setLocalNeedsGrant(false);
				setLocalCrumbs([{ id: "local-root", name: handle.name || "本地" }]);
			} catch {
				if (alive) setLocalNeedsGrant(true);
			}
		})();
		return () => { alive = false; };
	}, []);
	useEffect(() => {
		let cancel = false;
		const commit = () => {
			if (cancel) return;
			setShownView(viewRef.current);
			setShownPlace(placeKey);
			scrollerRef.current?.scrollTo({ top: 0 });
		};
		if (viewRef.current === "tags") void loadTagFilter();
		else if (viewRef.current === "init") void loadInitPage();
		if (!placeReady.current) {
			placeReady.current = true;
			if (shownPlace !== placeKey) commit();
			return;
		}
		if (shownPlace === placeKey) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			commit();
			return;
		}
		const timer = window.setTimeout(commit, 220);
		return () => {
			cancel = true;
			window.clearTimeout(timer);
		};
	}, [placeKey]);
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
		if (listCache.current.has(key) || prefetched.current.has(key) || prefetching.current.size) return;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		prefetchAbort.current?.abort();
		const ctrl = new AbortController();
		prefetchAbort.current = ctrl;
		prefetching.current.add(key);
		void pikpakList({
			data: {
				creds,
				parentId: folderId,
				scope: "folder",
				pages: 1,
				order: orderOf(sortName),
				limit: LIST_LIMIT,
				thumb: "none"
			},
			signal: ctrl.signal
		}).then((result) => {
			noteAuth(result);
			prefetching.current.delete(key);
			if (ctrl.signal.aborted || !result?.ok) return;
			if (prefetched.current.size >= 4) {
				const oldest = prefetched.current.keys().next().value;
				if (oldest) prefetched.current.delete(oldest);
			}
			prefetched.current.set(key, {
				files: (result.files ?? []).slice(0, LIST_LIMIT),
				done: !result.nextPageToken
			});
		}).catch(() => {
			prefetching.current.delete(key);
		});
	}, [noteAuth]);
	const deferredQuery = useDeferredValue(query);
	const cloudSearch = view !== "local" && view !== "tags" && view !== "home" && Boolean(query.trim() || searchFilter);
	const contentLane = homeLane;
	const showingRec = view === "home" && contentLane === "rec";
	const orderKey = cloudSearch ? "keep" : sort;
	const shelfFiles = useMemo(() => (
		view !== "home"
			? files
			: contentLane === "local"
				? homeLocal
				: contentLane === "cloud" || contentLane === "discover"
					? files
					: contentLane === "online"
						? homeOnline
						: files.concat(homeLocal)
	), [view, contentLane, files, homeLocal, homeOnline]);
	const hideFolders = view === "all" || (view === "home" && (contentLane === "all" || contentLane === "cloud"));
	const listing = showingRec ? [] : cloudSearch ? searchHits : shelfFiles;
	const presentedFiles = useMemo(() => hideFolders ? listing.filter((file) => file.kind !== "drive#folder") : listing, [hideFolders, listing]);
	const scopeKey = view === "home" ? `home:${contentLane}` : navKey;
	const visible = usePresentedFiles(presentedFiles, tagBook, view, pickedTags, cloudSearch ? "" : deferredQuery, orderKey, handOrder, sortKey, cloudSearch ? "all" : fileKind, scoreFilter, sort === "score" || scoreFilter != null ? rateRev : 0, scopeKey);
	const shownGrid = useRef(visible);
	const recFiles = useMemo(() => recSnapshot.filter((file) => file.kind !== "drive#folder"), [recSnapshot]);
	const gridSource = showingRec ? recFiles : visible;
	const nearEndRef = useRef(() => {});
	const handleNearEnd = useCallback(() => {
		nearEndRef.current();
	}, []);
	const ownedNames = useMemo(() => (view === "home" && contentLane === "discover" ? files.concat(homeLocal).map((file) => file?.name || "") : []), [view, contentLane, files, homeLocal]);
	const pageLeaving = placeReady.current && shownPlace !== placeKey;
	if (!pageLeaving) pageShot.current = { query, sort, tags: pickedTags };
	const frameView = pageLeaving ? shownView : view;
	const gridFiles = pageLeaving ? shownGrid.current : gridSource;
	if (!pageLeaving) shownGrid.current = gridSource;
	const recModel = useMemo(() => {
		if (view !== "home" || homeLane !== "rec") return null;
		const byId = new Map();
		for (const file of files.concat(homeLocal)) {
			if (!file || file.kind === "drive#folder" || !keepKind(file, fileKind)) continue;
			byId.set(file.id, file);
		}
		for (const film of filmsAsFiles(tagBook)) {
			if (!film?.id || byId.has(film.id) || film.kind === "drive#folder" || !keepKind(film, fileKind)) continue;
			byId.set(film.id, film);
		}
		for (const file of starFiles) {
			if (!file?.id || file.kind === "drive#folder" || !keepKind(file, fileKind)) continue;
			const prev = byId.get(file.id);
			byId.set(file.id, prev ? { ...prev, starred: true } : file);
		}
		const pool = [...byId.values()];
		if (!pool.length) return { files: [], mode: "keep" };
		const picked = recommendLibrary(pool, tagBook, starBook, readRatings(), readWatchHistory());
		return { files: picked.files, mode: picked.mode };
	}, [view, homeLane, files, homeLocal, fileKind, tagBook, starBook, starFiles, rateRev]);
	useEffect(() => {
		if (view !== "home" || !settled || !recModel) return;
		if (homeLane !== "rec" && recReady) return;
		let cancel = false;
		const wait = cloudOpen && files.length > 180 ? 280 : 0;
		const timer = window.setTimeout(() => {
			if (cancel) return;
			if (!recModel.files.length) {
				if (!cloudOpen && homeLocalDone && starReady) {
					setRecSnapshot([]);
					setRecReady(true);
					setRecHint("");
				} else if (!starReady) setRecHint("正在讀取收藏…");
				return;
			}
			const next = recModel.files;
			const mode = recModel.mode;
			const learning = useShelf.getState().learnRecommend !== false;
			startTransition(() => {
				setRecSnapshot(next);
				setRecReady(true);
				setRecHint(!starReady ? "正在讀取收藏…" : mode === "keep" ? (learning ? "還沒有收藏、評分或觀看紀錄，先照原順序顯示全部。" : "無痕瀏覽中（暫停推介學習），先照原順序顯示全部。") : (learning ? "" : "無痕瀏覽中 · 已暫停記錄新的觀看偏好"));
			});
		}, wait);
		return () => {
			cancel = true;
			window.clearTimeout(timer);
		};
	}, [view, settled, cloudOpen, homeLocalDone, files.length, homeLane, recReady, starReady, recModel]);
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
	const tagThumbRef = useRef({ files: [] });
	tagThumbRef.current = { files };
	useEffect(() => {
		if (view !== "tags") return;
		let cancel = false;
		const timer = window.setTimeout(() => {
			const byName = new Map();
			const addCloud = (file) => {
				if (!file || file.kind === "drive#folder" || file.local || file.online) return;
				const id = cloudFileId(file);
				const name = String(file.name || "").trim().toLowerCase();
				const link = String(file.thumbnailLink || "");
				if (!id || !name) return;
				const prev = byName.get(name);
				if (prev && /^https?:\/\//i.test(prev.link) && !/^https?:\/\//i.test(link)) return;
				byName.set(name, { id, link });
			};
			for (const file of collectSavedFiles()) addCloud(file);
			for (const entry of listCache.current.values()) {
				for (const file of entry?.files || []) addCloud(file);
			}
			void (async () => {
				try {
					const stored = await readCachedCloudFiles();
					if (!cancel) for (const file of stored || []) addCloud(file);
				} catch {
					/* 沒翻過的資料夾就用檔名對到的 id */
				}
				if (cancel) return;
				const jobs = [];
				for (const file of tagThumbRef.current.files) {
					if (!file || file.kind === "drive#folder") continue;
					const named = byName.get(String(file.name || "").trim().toLowerCase());
					const fromKey = String(file.key || "").startsWith("cloud:") ? String(file.key).slice("cloud:".length) : "";
					jobs.push({ id: file.id, name: file.name, named, keyId: fromKey && !/[\\/]/.test(fromKey) ? fromKey : "" });
				}
				const found = [];
				let cursor = 0;
				const flush = () => {
					if (cancel || !found.length) return;
					const batch = found.splice(0, found.length);
					const byId = new Map(batch.map((item) => [item.id, item]));
					setFiles((current) => {
						let changed = false;
						const next = current.map((file) => {
							const hit = byId.get(file.id);
							if (!hit) return file;
							const own = String(file.thumbnailLink || "");
							const link = /^https?:\/\//i.test(own) ? own : (/^https?:\/\//i.test(hit.link) ? hit.link : (own.startsWith("blob:") ? "" : own));
							if (file.thumbId === hit.thumbId && link === own) return file;
							changed = true;
							return { ...file, thumbId: hit.thumbId, thumbnailLink: link };
						});
						return changed ? next : current;
					});
				};
				const worker = async () => {
					while (!cancel) {
						const job = jobs[cursor];
						cursor += 1;
						if (!job) return;
						let thumbId = job.named?.id || job.keyId || "";
						if (!thumbId && job.name) {
							try {
								thumbId = await thumbIdForName(job.name);
							} catch {
								thumbId = "";
							}
						}
						if (!thumbId) continue;
						found.push({ id: job.id, thumbId, link: job.named?.link || "" });
						if (found.length >= 40) flush();
					}
				};
				await Promise.all([worker(), worker(), worker(), worker()]);
				if (!cancel) flush();
			})();
		}, 60);
		return () => {
			cancel = true;
			window.clearTimeout(timer);
		};
	}, [view, tagShelf, tagBook, collectSavedFiles]);
	useEffect(() => {
		if (!photo) return;
		const list = gridFiles.filter((file) => isImage(file));
		const index = list.findIndex((file) => file.id === photo.id);
		if (index < 0) return;
		for (let step = 1; step <= 3; step += 1) {
			for (const file of [list[index + step], list[index - step]]) {
				const remote = cardThumb(file, localThumbMapRef.current);
				if (!file || (remote && peekThumb(file.id, remote))) continue;
				if (remote) void loadThumb(file.id, remote);
			}
		}
	}, [photo, gridFiles]);
	useEffect(() => {
		if (!prefsReady || hideFolders || view === "home" || view === "init" || view === "local" || view === "tags" || view === "trash") return;
		const ctrl = new AbortController();
		let cancel = false;
		const stop = onIdle(() => {
			if (cancel) return;
			const missing = [];
			const drop = [];
			for (const file of files) {
				if (file.kind !== "drive#folder" || file.local) continue;
				const saved = covers[file.id];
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
				if (cancel) return;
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
						if (cancel || urls.length >= 6 || depth > 2) return;
						const result = await pikpakList({
							data: {
								creds: current,
								parentId,
								scope: "folder",
								pages: 1,
								sample: true,
								order,
								limit: LIST_LIMIT,
								thumb: "small"
							},
							signal: ctrl.signal
						});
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
					if (cancel) {
						coverBusy.current.delete(folderId);
						return;
					}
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
				while (queue.length && !cancel) {
					const folderId = queue.shift();
					if (!folderId || coverBusy.current.has(folderId) || covers[folderId]) continue;
					await take(folderId);
				}
			}));
		}, 360);
		return () => {
			cancel = true;
			ctrl.abort();
			stop();
		};
	}, [
		covers,
		files,
		hideFolders,
		noteAuth,
		prefsReady,
		sort,
		view,
		coverTick
	]);
	if (trackKey !== navKey) {
		setTrackKey(navKey);
		const cached = view === "tags" || view === "pins" && !pinAt ? null : listCache.current.get(navKey) || prefetched.current.get(navKey);
		if (view === "tags") {
			setFiles((current) => reuseThumbs(filmsAsFiles(readTagBook(), tagShelf), current));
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
	const selected = useMemo(() => (picked.size ? gridFiles.filter((file) => picked.has(file.id)) : EMPTY_LIST), [gridFiles, picked]);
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
		const { gcidOf } = await import("@/lib/gcid");
		const { putOss } = await import("@/lib/oss-upload");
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
					if (started.fileId) warmCloudFile(started.fileId);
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
					if (started.fileId) warmCloudFile(started.fileId);
				} catch (error) {
					failed += 1;
					lastError = error instanceof Error ? error.message : "上傳沒有完成。";
				}
			}
			forgetFolderCache();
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
	function showPanel(next) {
		const current = downloadsOpen ? "downloads" : magnetsOpen ? "magnets" : "";
		if (current === next && panelPhase === "in") return;
		if (next === "downloads") void loadDownloadsPage();
		else if (next === "magnets") void loadMagnetsPage();
		const token = ++panelToken.current;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setDownloadsOpen(next === "downloads");
			setMagnetsOpen(next === "magnets");
			setPanelPhase("in");
			return;
		}
		setPanelPhase("out");
		window.setTimeout(() => {
			if (token !== panelToken.current) return;
			setDownloadsOpen(next === "downloads");
			setMagnetsOpen(next === "magnets");
			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					if (token !== panelToken.current) return;
					setPanelPhase("in");
				});
			});
		}, 180);
	}
	async function enterLocal() {
		showPanel("");
		setQuery("");
		if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
		try {
			const downloads = await loadDownloads();
			let saved = savedLocalRoot(downloads);
			if (!saved && desktopBridge()?.pickFolder) {
				const picked = await downloads.chooseDownloadPlace();
				if (!picked?.path) return;
				saved = picked;
			}
			if (saved && localBridge()?.listDir) {
				setLocalNeedsGrant(false);
				setLocalCrumbs([{
					id: "local-root",
					name: saved.name || "本地"
				}]);
				setView("local");
				return;
			}
			const handle = await downloads.grantDownloadDir(true);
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
			const downloads = await loadDownloads();
			const target = await downloads.resolveDownloadTarget(files.map((file) => file.name));
			downloads.enqueueDownloads(files.map((file) => ({
				id: file.id,
				name: file.name,
				size: file.size
			})), creds, target);
			showPanel("downloads");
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
		const idSet = new Set(ids);
		let armed = false;
		let markedHeld = false;
		let latest = null;
		const heldNodes = [];
		let activeDrop = { mode: "", el: null };
		const timer = window.setTimeout(() => {
			armed = true;
			skipOpen.current = true;
		}, 280);
		function markHeld() {
			if (markedHeld) return;
			markedHeld = true;
			for (const id of ids) {
				const node = document.querySelector(`[data-file-card][data-file-id="${CSS.escape(id)}"]`);
				if (!node) continue;
				node.classList.add("opacity-40");
				heldNodes.push(node);
			}
		}
		function applyDrop(mode, el) {
			if (activeDrop.mode === mode && activeDrop.el === el) return;
			if (activeDrop.el) {
				if (activeDrop.mode === "crumb") activeDrop.el.classList.remove("is-drop");
				else if (activeDrop.mode === "into") activeDrop.el.classList.remove("ring-2", "ring-brass");
				else if (activeDrop.mode === "place") activeDrop.el.classList.remove("is-drop-place");
			}
			activeDrop = { mode: el ? mode : "", el: el || null };
			if (el) {
				if (mode === "crumb") el.classList.add("is-drop");
				else if (mode === "into") el.classList.add("ring-2", "ring-brass");
				else if (mode === "place") el.classList.add("is-drop-place");
			}
		}
		function hitAt(x, y) {
			const stack = document.elementsFromPoint(x, y);
			for (const el of stack) {
				const crumb = el.closest?.("[data-crumb]");
				if (crumb) {
					return {
						overId: crumb.getAttribute("data-crumb-id") || "",
						overMode: "crumb",
						overIndex: Number(crumb.getAttribute("data-crumb-index")),
						overName: crumb.getAttribute("data-crumb-name") || "",
						targetEl: crumb
					};
				}
			}
			for (const el of stack) {
				const card = el.closest?.("[data-file-card]");
				if (!card) continue;
				const id = card.getAttribute("data-file-id") || "";
				if (!id || idSet.has(id)) return { overId: "", overMode: "", overIndex: -1, overName: "", targetEl: null };
				const bar = card.querySelector("[data-namebar]");
				let onName = Boolean(el.closest?.("[data-namebar]"));
				if (!onName && card.getAttribute("data-file-kind") === "drive#folder" && bar instanceof Element) {
					const barRect = bar.getBoundingClientRect();
					onName = x >= barRect.left && x <= barRect.right && y >= barRect.top - 6 && y <= barRect.bottom + 4;
				}
				if (onName || card.getAttribute("data-file-kind") !== "drive#folder") {
					return { overId: id, overMode: "place", overIndex: -1, overName: "", targetEl: bar || card };
				}
				return { overId: id, overMode: "into", overIndex: -1, overName: "", targetEl: card.querySelector(".card-lift") || card };
			}
			return { overId: "", overMode: "", overIndex: -1, overName: "", targetEl: null };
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
			markHeld();
			const hit = hitAt(ev.clientX, ev.clientY);
			applyDrop(hit.overMode, hit.targetEl);
			latest = { ids, x: ev.clientX, y: ev.clientY, overId: hit.overId, overMode: hit.overMode, overIndex: hit.overIndex, overName: hit.overName };
			const label = hit.overMode === "crumb"
				? `移到 ${hit.overName || "資料夾"} · ${ids.length}`
				: hit.overMode === "into"
					? `移入資料夾 · ${ids.length}`
					: hit.overMode === "place"
						? `移到這個位置 · ${ids.length}`
						: `移動 ${ids.length} 個`;
			setCarryVisual(label, ev.clientX, ev.clientY);
		}
		function onUp() {
			window.clearTimeout(timer);
			cleanup();
			const done = latest;
			if (done && (done.overMode === "crumb" || done.overId)) void finishCarry(done);
		}
		function cleanup() {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onUp);
			applyDrop("", null);
			for (const node of heldNodes) node.classList.remove("opacity-40");
			heldNodes.length = 0;
			setCarryVisual("", 0, 0);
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
		setMoveIds(ids.slice(0, 100));
		setMoveOpen(true);
		setFileMenu(null);
	}
	async function confirmMove(parentId) {
		const ids = moveIds.filter((id) => id !== parentId);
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
		return isStarredFile(file, starredOverride, starBook, view);
	}
	async function toggleStar(file) {
		const next = !isStarred(file);
		const previous = starBook[file.id];
		setStarredOverride((current) => ({
			...current,
			[file.id]: next
		}));
		rememberStars([file.id], next);
		if (file.local || !useShelf.getState().creds) return;
		const creds = useShelf.getState().creds;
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
				return;
			}
			if (view === "star") {
				forgetFolderCache();
				await load();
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
		if (view === "star") {
			forgetFolderCache();
			await load();
		}
	}
	async function openItem(file) {
		if (view === "trash" && file.kind === "drive#folder") {
			setNote("請先還原，再打開這個資料夾。");
			return;
		}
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
		if (file.online) {
			await playOnline(file);
			return;
		}
		if (isImage(file)) setPhoto(file);
		else setOpen(file);
	}
	function forgetFolderCache() {
		listCache.current.delete(navKeyRef.current);
		prefetched.current.delete(navKeyRef.current);
		prefetching.current.delete(navKeyRef.current);
		replaceList.current = true;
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
			forgetFolderCache();
			await load();
		} catch {
			setNote("沒有完成。");
		} finally {
			setBusy(false);
		}
	}
	function warmCloudFile(fileId) {
		const pull = async () => {
			const creds = useShelf.getState().creds;
			if (!creds || !fileId) return;
			const result = await pikpakThumb({ data: { creds, fileId } });
			noteAuth(result);
			if (!result?.ok || !result.thumbnailLink) return;
			keepCloudThumbs([{ id: fileId, kind: "drive#file", thumbnailLink: result.thumbnailLink }]);
		};
		void pull();
		window.setTimeout(() => void pull(), 4000);
	}
	async function runChunks(call, ids, okNote, onOk) {
		const list = ids.filter(Boolean).slice(0, 2000);
		if (!list.length) return;
		await mutate(async (creds) => {
			let current = creds;
			for (let index = 0; index < list.length; index += 100) {
				const result = await call(current, list.slice(index, index + 100));
				if (!result?.ok) return result;
				if (result.creds) current = result.creds;
			}
			onOk?.();
			return { ok: true, creds: current };
		}, okNote);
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
			if (result.ok) {
				useShelf.getState().renamePin(file.id, name);
				rememberName(file.id, name);
			}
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
		const downloads = await loadDownloads();
		const saved = savedLocalRoot(downloads);
		const mkdir = localBridge()?.mkdir;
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
		const root = localRootRef.current ?? await downloads.grantDownloadDir(true);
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
	async function commitFolder(name) {
		const raw = String(name ?? folderDraft ?? "").trim();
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
		if (desktopBridge()) void syncDesktopVaultToMobile();
		else if (isMobileGateway()) void pushMobileTagSync(next);
		if (view === "tags") setFiles((current) => reuseThumbs(filmsAsFiles(next, tagShelf), current));
	}
	function avTagNames(tags, labelOf) {
		const seen = new Set();
		const names = [];
		for (const tag of tags || []) {
			for (const part of String(tag).split(/[/、,，]/)) {
				const name = labelOf(part.trim());
				if (!name || seen.has(name)) continue;
				seen.add(name);
				names.push(name);
			}
		}
		return names;
	}
	function rememberShelf(file, shelf) {
		if (!file || !shelf) return;
		const book = readTagBook();
		const next = setFilmShelf(book, file, shelf);
		if (next !== book) saveTags(next);
	}
	async function rememberAvWork(file, work, labelOf) {
		if (!file || !work) return;
		const resolveLabel = labelOf || (await import("@/lib/discover/catalog")).genreLabel;
		const studio = String(work.studio || "").split(/[/、,，]/).map((part) => part.trim()).filter(Boolean);
		const book = readTagBook();
		const next = applyAvWork(book, file, {
			tags: avTagNames(work.tags, resolveLabel),
			actresses: Array.isArray(work.actresses) ? work.actresses : [],
			studio
		});
		if (next !== book) saveTags(next);
	}
	async function pullSavedAv() {
		if (avPulling.current) return;
		const book = readTagBook();
		const seen = new Set();
		const jobs = [];
		for (const file of collectSavedFiles()) {
			if (!file || file.kind === "drive#folder") continue;
			const code = codeInName(file.name);
			const key = filmKey(file);
			if (!code || !key || seen.has(key)) continue;
			const shelf = filmShelf(book, file);
			if (shelf && shelf !== "AV") continue;
			if (shelf === "AV" && avReady(book, file)) continue;
			seen.add(key);
			jobs.push({ file, code });
			if (jobs.length >= 60) break;
		}
		if (!jobs.length) return;
		avPulling.current = true;
		setPullingAv(true);
		try {
			const [{ discoverLookup }, { genreLabel }] = await Promise.all([
				import("@/lib/discover/fns"),
				import("@/lib/discover/catalog")
			]);
			for (let index = 0; index < jobs.length; index += 2) {
				const slice = jobs.slice(index, index + 2);
				const pending = slice.filter((job) => !avReady(readTagBook(), job.file));
				const done = await Promise.all(pending.map(async (job) => {
					try {
						const loaded = await discoverLookup({ data: { query: job.code } });
						return { file: job.file, work: loaded?.work };
					} catch {
						return null;
					}
				}));
				for (const item of done) {
					if (!item?.work?.verified) continue;
					await rememberAvWork(item.file, item.work, genreLabel);
				}
			}
		} finally {
			avPulling.current = false;
			setPullingAv(false);
		}
	}
	useEffect(() => {
		if (view !== "tags") return;
		void pullSavedAv();
	}, [view]);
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
	function dedupeFilms(list) {
		const out = [];
		const seen = new Set();
		for (const file of list) {
			const key = filmKey(file) || file?.id;
			if (!file || !key || seen.has(key)) continue;
			seen.add(key);
			out.push(file);
		}
		return out;
	}
	async function videosInside(folder) {
		const out = [];
		const seen = new Set();
		const push = (file) => {
			if (!file || file.kind === "drive#folder" || !isVideo(file) || out.length >= 800) return;
			const key = filmKey(file) || file.id;
			if (!key || seen.has(key)) return;
			seen.add(key);
			out.push(file);
		};
		if (folder?.local || String(folder?.id || "").startsWith("local-root")) await walkLocal(folder, 0);
		else await walkCloud(folder?.id, 0);
		return out;
		async function walkCloud(parentId, depth) {
			if (!parentId || depth > 8 || out.length >= 800) return;
			const creds = useShelf.getState().creds;
			if (!creds) return;
			let token = "";
			const nested = [];
			for (let page = 0; page < 40 && out.length < 800; page += 1) {
				const result = await pikpakList({
					data: {
						creds,
						parentId,
						scope: "folder",
						pages: 1,
						pageToken: token || void 0,
						limit: 100,
						thumb: "none"
					}
				});
				noteAuth(result);
				if (!result?.ok) break;
				for (const file of result.files || []) {
					if (file.kind === "drive#folder") nested.push(file);
					else push(file);
				}
				token = result.nextPageToken || "";
				if (!token) break;
			}
			for (const child of nested) {
				if (out.length >= 800) break;
				await walkCloud(child.id, depth + 1);
			}
		}
		async function walkLocal(dir, depth) {
			if (depth > 8 || out.length >= 800) return;
			const downloads = await loadDownloads();
			const listDir = localBridge()?.listDir;
			const saved = localRootPath.current || savedLocalRoot(downloads)?.path || "";
			if (listDir && saved) {
				const relative = !dir?.id || dir.id === "local-root" ? "" : String(dir.id).replace(/^local-root\//, "");
				let offset = 0;
				const nested = [];
				for (let page = 0; page < 40 && out.length < 800; page += 1) {
					const listed = asLocalPage(await listDir({
						directory: saved,
						relative,
						limit: LOCAL_PAGE,
						offset,
						sort: "name"
					}));
					for (const item of listed.items) {
						const file = localFileFrom(item, relative);
						if (file.kind === "drive#folder") nested.push(file);
						else push(file);
					}
					offset += listed.items.length;
					if (listed.done || !listed.items.length) break;
				}
				for (const child of nested) {
					if (out.length >= 800) break;
					await walkLocal(child, depth + 1);
				}
				return;
			}
			let handle = dir?.handle || null;
			if (!handle && dir?.id) handle = dir.id === "local-root" ? localRootRef.current : localDirRef.current.get(dir.id);
			if (!handle && (!dir?.id || dir.id === "local-root")) handle = localRootRef.current ?? await downloads.readDownloadDir();
			if (!handle) return;
			const prefix = dir?.id || "local-root";
			const listed = await downloads.listLocalDirectory(handle, prefix);
			const nested = [];
			for (const file of listed) {
				if (file.handle) localDirRef.current.set(file.id, file.handle);
				const row = {
					...file,
					local: true,
					starred: false,
					category: String(file.mimeType || "").startsWith("video/") ? "VIDEO" : "",
					duration: 0,
					width: 0,
					height: 0
				};
				if (row.kind === "drive#folder") nested.push(row);
				else push(row);
			}
			for (const child of nested) {
				if (out.length >= 800) break;
				await walkLocal(child, depth + 1);
			}
		}
	}
	async function openTypeClassify(targets) {
		const list = Array.isArray(targets) ? targets : [];
		const direct = [];
		const folders = [];
		const seen = new Set();
		for (const file of list) {
			if (!file?.id || seen.has(file.id)) continue;
			seen.add(file.id);
			if (file.kind === "drive#folder") folders.push(file);
			else if (isVideo(file)) direct.push(file);
		}
		setFileMenu(null);
		if (!direct.length && !folders.length) {
			setNote("請先選取影片或資料夾。");
			return;
		}
		if (!folders.length) {
			setTypePick({ files: dedupeFilms(direct), busy: false });
			return;
		}
		setTypePick({ files: dedupeFilms(direct), busy: true });
		setNote("");
		try {
			const found = [];
			for (const folder of folders) found.push(...await videosInside(folder));
			const merged = dedupeFilms(direct.concat(found));
			if (!merged.length) {
				setTypePick(null);
				setNote("這些資料夾裡沒有影片。");
				return;
			}
			setTypePick({ files: merged, busy: false });
		} catch {
			setTypePick((current) => current?.files?.length ? { ...current, busy: false } : null);
			setNote("沒有讀到資料夾裡的檔案。");
		}
	}
	function applyShelfType(name) {
		const files = typePick?.files || [];
		if (!name || !files.length || typePick?.busy) return;
		let book = readTagBook();
		for (const file of files) book = setFilmShelf(book, file, name);
		saveTags(book);
		setTypePick(null);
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
		setNote("");
	}
	function saveTagDetail(nextName) {
		if (!tagDetail) return;
		const result = tagDetail.kind === "type" ? renameType(tagBook, tagDetail.id, nextName) : renameTag(tagBook, tagDetail.id, nextName);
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
	function openShare(raw) {
		const text = String(raw ?? "");
		const parsed = parseShare(text) || (/^[A-Za-z0-9_-]{8,}$/.test(text.trim()) ? {
			shareId: text.trim(),
			parentId: "",
			passCode: ""
		} : null);
		if (!parsed) {
			setNote("這不是分享代碼。");
			return;
		}
		shareSeq.current += 1;
		setShareTrigger({ raw: text, nonce: shareSeq.current });
		setMenu("share");
	}
	const mutateRef = useRef(mutate);
	mutateRef.current = mutate;
	const saveShareFiles = useCallback(async (shareId, passCodeToken, ids) => {
		await mutateRef.current((creds) => pikpakShareSave({ data: {
			creds,
			shareId,
			passCodeToken,
			fileIds: ids,
			parentId: preferredFolder("")
		} }), "已儲存");
	}, []);
	const closeShare = useCallback(() => setMenu(null), []);
	const openShareFile = useCallback((file) => setOpen(file), []);
	const closeMove = useCallback(() => setMoveOpen(false), []);
	const closeTagDetail = useCallback(() => setTagDetail(null), []);
	const cancelFolder = useCallback(() => setFolderDraft(null), []);
	const handleDiscoverOpenLibrary = useCallback((code) => {
		setQuery(code);
		setHomeLane("all");
	}, []);
	function fetchCloudOriginals(fileId, interactive) {
		const creds = useShelf.getState().creds;
		if (!creds || !fileId) return Promise.resolve({ ok: false, links: [] });
		return resolveCloudLink(creds.userId || "", fileId, async () => {
			const latest = useShelf.getState().creds ?? creds;
			const result = await pikpakOriginals({ data: {
				creds: latest,
				fileIds: [fileId]
			} });
			if (interactive) noteAuth(result);
			else if (result?.ok && result.creds) setCreds(result.creds);
			return result;
		});
	}
	function warmVideoLink(file) {
		if (!file || file.kind === "drive#folder") return;
		if (file.online) {
			if (file.stream || !file.pageUrl || !desktopBridge()?.onlineResolve) return;
			prefetchOnlineLink(file.pageUrl, () => desktopBridge().onlineResolve(file.pageUrl));
			return;
		}
		if (file.local || file.localPath || file.localFile || !isVideo(file)) return;
		const creds = useShelf.getState().creds;
		if (!creds || !file.id) return;
		prefetchCloudLink(creds.userId || "", file.id, async () => {
			const latest = useShelf.getState().creds ?? creds;
			const result = await pikpakOriginals({ data: {
				creds: latest,
				fileIds: [file.id]
			} });
			if (result?.ok && result.creds) setCreds(result.creds);
			return result;
		});
	}
	async function playOnline(file, where = "window") {
		let stream = file.stream || "";
		let cover = "";
		if (!stream && file.pageUrl && desktopBridge()?.onlineResolve) {
			const result = await resolveOnlineLink(file.pageUrl, () => desktopBridge().onlineResolve(file.pageUrl));
			stream = result?.stream || "";
			cover = result?.cover || "";
			if (!stream) invalidateOnlineStream(file.pageUrl);
		}
		if (stream || cover) {
			setHomeOnline((current) => current.map((item) => item.id === file.id ? { ...item, stream: stream || item.stream, thumbnailLink: cover || item.thumbnailLink } : item));
		}
		if (!stream) {
			setNote("這部線上影片還沒有拿到直鏈。");
			return;
		}
		if (where === "page") {
			showPagePlayer(file, stream);
			return;
		}
		const local = await desktopPlay({
			urls: [stream],
			titles: [file.name],
			referrer: file.pageUrl,
			theme,
			...picturePayload()
		});
		setNote(local?.ok ? "" : local?.message || "沒有打開。");
	}
	function rememberDockSrc(next) {
		setDockSrc((current) => {
			if (current && current !== next) URL.revokeObjectURL(current);
			return next || "";
		});
	}
	function closeDetail() {
		pageHold.current = false;
		setWorkQuery("");
		setWorkFile(null);
		setDockTitle("");
		setDockAi(null);
		rememberDockSrc("");
		void desktopBridge()?.closeEmbed?.();
	}
	function showPagePlayer(file, url, aiMeta = null) {
		pageHold.current = true;
		setDockTitle(file?.name || "影片");
		setDockAi(aiMeta);
		rememberDockSrc(url);
		void desktopBridge()?.closeEmbed?.();
		setNote("");
	}
	async function playFile(file, where = "window") {
		if (useShelf.getState().learnRecommend !== false && file && file.kind !== "drive#folder") {
			recordWatch(filmKey(file));
		}
		if (where === "page") openLibraryDetail(file);
		if (file.online) {
			await playOnline(file, where);
			return;
		}
		const play = desktopPlay;
		if (file.localPath && desktopBridge()?.play) {
			if (where === "page") {
				const opened = await desktopBridge()?.localPlayUrl?.(file.localPath);
				if (!opened?.ok || !opened.url) {
					setNote(opened?.message || "沒有用內建播放器打開。");
					return;
				}
				showPagePlayer(file, opened.url);
				return;
			}
			const local = await play({
				urls: [file.localPath],
				titles: [file.name],
				theme,
				...picturePayload()
			});
			setNote(local?.ok ? "" : local?.message || "沒有打開。");
			return;
		}
		if (file.localPath && mobileLocalBridge()) {
			const opened = await mobileLocalBridge().localPlayUrl(file.localPath);
			if (!opened?.ok || !opened.url) {
				setNote("沒有打開這支電腦本地影片。");
				return;
			}
			if (where === "page") {
				showPagePlayer(file, opened.url);
				return;
			}
			setWebPlay({
				items: [{ url: opened.url, title: file.name, blob: false }],
				index: 0
			});
			setNote("");
			return;
		}
		if (file.localFile) {
			if (where === "page") {
				showPagePlayer(file, URL.createObjectURL(file.localFile));
				return;
			}
			setOpen({
				...file,
				localPlay: URL.createObjectURL(file.localFile)
			});
			setNote("");
			return;
		}
		const creds = useShelf.getState().creds;
		if (!creds) return;
		const result = await fetchCloudOriginals(file.id, true);
		if (!result.ok || !result.links?.length) {
			invalidateCloudLinks(creds.userId || "", file.id);
			setNote(result.message || "沒有拿到原檔直鏈。");
			return;
		}
		const stamp = cloudLinkNote(result.links);
		const pageAi = {
			fileId: file.id,
			gcid: result.links[0]?.gcid || file.hash || "",
			mediaId: result.links[0]?.mediaId || "",
			url: result.links[0]?.url || ""
		};
		if (where === "page") {
			showPagePlayer(file, result.links[0].url, pageAi);
			return;
		}
		const payload = {
			urls: result.links.map((link) => link.url),
			titles: result.links.map(() => file.name),
			theme,
			...picturePayload(),
			referrer: "https://mypikpak.com/",
			ai: await loadAiPlay({
				creds: useShelf.getState().creds,
				...pageAi
			})
		};
		const local = await play(payload);
		if (local?.ok) {
			setNote("");
			return;
		}
		if (where === "page") {
			setNote(local?.message || "沒有在詳情頁打開。");
			return;
		}
		setWebPlay({
			items: result.links.map((link) => ({
				url: link.url,
				title: file.name,
				blob: false,
				fileId: file.id,
				gcid: link.gcid || file.hash || "",
				mediaId: link.mediaId || ""
			})),
			index: 0
		});
		setNote(local?.message || "");
	}
	function openInDetail(file) {
		if (file.kind === "drive#folder") return;
		const now = Date.now();
		if (now - detailPlayAt.current < 500) return;
		detailPlayAt.current = now;
		if (isVideo(file) || file.online) {
			void playFile(file, "page");
			return;
		}
		openLibraryDetail(file);
	}
	function clickCard(file) {
		if (file.kind === "drive#folder") {
			openItem(file);
			return;
		}
		if (clickTimer.current && clickTarget.current === file.id) {
			window.clearTimeout(clickTimer.current);
			clickTimer.current = null;
			clickTarget.current = "";
			openInDetail(file);
			return;
		}
		if (clickTimer.current) {
			window.clearTimeout(clickTimer.current);
			clickTimer.current = null;
		}
		clickTarget.current = file.id;
		// Start resolving video stream link immediately during the short double-click window so single-click play & double-click detail both benefit.
		if (isVideo(file) || file.online) warmVideoLink(file);
		clickTimer.current = window.setTimeout(() => {
			clickTimer.current = null;
			clickTarget.current = "";
			if (isImage(file)) setPhoto(file);
			else if (isVideo(file) || file.online) playFile(file);
			else openItem(file);
		}, 220);
	}
	function tagsOn(file) {
		const key = filmKey(file);
		const film = tagBook.films.find((item) => item.key === key);
		if (!film) return [];
		return film.tagIds.map((id) => {
			const tag = tagBook.tags.find((item) => item.id === id);
			if (!tag) return null;
			const type = tagBook.types.find((item) => item.id === tag.typeId);
			return { id, name: tag.name, type: type?.name || "" };
		}).filter(Boolean);
	}
	function openLibraryDetail(file) {
		setWorkFile(file);
		setWorkQuery(codeInName(String(file?.name || "")));
	}
	function openTagFilter(tag) {
		const name = String(tag?.name || "").trim();
		let id = String(tag?.id || "");
		if (!id && name) {
			let book = readTagBook();
			const typeName = tag?.type === "AV" || !tag?.type ? "內容" : tag.type;
			const type = book.types.find((item) => item.name === typeName);
			id = book.tags.find((item) => item.typeId === type?.id && item.name === name)?.id || "";
			if (!id && detailFile && (typeName === "內容" || typeName === "女優" || typeName === "片商")) {
				const next = applyTypedTags(book, detailFile, typeName, [name], typeName === "內容" ? "AV" : "");
				if (next !== book) saveTags(next);
				book = readTagBook();
				const made = book.types.find((item) => item.name === typeName);
				id = book.tags.find((item) => item.typeId === made?.id && item.name === name)?.id || "";
			}
		}
		if (!id) return;
		closeDetail();
		setQuery("");
		showPanel("");
		setPickedTags([id]);
		setTagShelf(filmShelf(readTagBook(), detailFile) || tag?.type || "AV");
		setView("tags");
	}
	function doubleCard(file) {
		if (clickTimer.current) {
			window.clearTimeout(clickTimer.current);
			clickTimer.current = null;
			clickTarget.current = "";
		}
		if (file.kind === "drive#folder") return;
		openInDetail(file);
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
				if (isImage(file)) {
					items.push({ src: localImageUrl(file), title: file.name, blob: false });
				}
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
		const pool = gridFiles;
		const videos = pool.filter(isVideo);
		const images = pool.filter((file) => file.kind === "drive#file" && !isVideo(file) && (isImage(file) || file.thumbnailLink || file.localFile));
		if (!videos.length) {
			if (!images.length) {
				setNote("沒有可播放的影片或圖片。");
				return;
			}
			await playSlides(mode === "shuffle" ? images.slice().sort(() => Math.random() - .5) : images.slice());
			return;
		}
		const queue = mode === "shuffle" ? videos.slice().sort(() => Math.random() - .5).slice(0, 80) : videos;
		if (queue[0]?.online) {
			const batch = queue.slice(0, 12);
			let firstReady = null;
			let firstIndex = -1;
			for (let i = 0; i < batch.length; i += 1) {
				const file = batch[i];
				if (file.stream) {
					firstReady = file;
					firstIndex = i;
					break;
				}
				if (!file.pageUrl || !desktopBridge()?.onlineResolve) continue;
				const result = await resolveOnlineLink(file.pageUrl, () => desktopBridge().onlineResolve(file.pageUrl));
				if (result?.stream) {
					firstReady = { ...file, stream: result.stream };
					firstIndex = i;
					break;
				}
			}
			if (!firstReady) {
				setNote("這部線上影片還沒有拿到直鏈。");
				return;
			}
			const pic = picturePayload();
			const local = await desktopPlay({
				urls: [firstReady.stream],
				titles: [firstReady.name],
				referrer: firstReady.pageUrl,
				theme,
				...pic
			});
			setNote(local?.ok ? "" : local?.message || "沒有打開。");
			if (!local?.ok) return;
			for (let i = firstIndex + 1; i < batch.length; i += 1) {
				const file = batch[i];
				let stream = file.stream || "";
				if (!stream && file.pageUrl && desktopBridge()?.onlineResolve) {
					const result = await resolveOnlineLink(file.pageUrl, () => desktopBridge().onlineResolve(file.pageUrl));
					stream = result?.stream || "";
				}
				if (!stream) continue;
				await desktopPlayMore({
					urls: [stream],
					titles: [file.name],
					referrer: file.pageUrl,
					...pic
				});
			}
			return;
		}
		if (view === "local" || queue[0]?.localPath || queue[0]?.localFile) {
			if (desktopBridge()?.play) {
				const urls = queue.map((file) => file.localPath).filter(Boolean);
				if (!urls.length) {
					setNote("沒有可播放的本地影片。");
					return;
				}
				const local = await desktopPlay({
					urls,
					titles: queue.map((file) => file.name),
					theme,
					...picturePayload()
				});
				setNote(local?.ok ? "" : local?.message || "沒有打開。");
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
		const ids = queue.filter((file) => !file.local && !file.online).map((file) => file.id);
		if (!ids.length) {
			setNote(queue.some((file) => file.online) ? "線上影片請點開單部。" : "沒有可播放的雲端影片。");
			return;
		}
		const titleOf = (link) => queue.find((file) => file.id === link.id)?.name ?? "影片";
		const pullLinks = async (fileIds) => {
			if (!fileIds.length) return { ok: true, message: "", links: [] };
			const result = await pikpakOriginals({ data: {
				creds: useShelf.getState().creds ?? creds,
				fileIds
			} });
			noteAuth(result);
			if (!result.ok) return { ok: false, message: result.message || "沒有拿到任何原檔直鏈。", links: [] };
			const valid = (result.links ?? []).filter((link) => link?.id && link.url);
			const uid = (useShelf.getState().creds ?? creds)?.userId || "";
			for (const link of valid) setCachedCloudLinks(uid, link.id, [link]);
			return { ok: true, message: "", links: valid };
		};
		const orderOfIds = (fileIds, links) => fileIds.map((id) => links.find((link) => link.id === id)).filter(Boolean);
		// Resolve the first track immediately (reusing hover/client cache if warm) so playback starts without waiting for 8 tracks.
		const headResult = await fetchCloudOriginals(ids[0], true);
		let opened = headResult.ok && headResult.links?.length ? [headResult.links[0]] : [];
		let restStart = 1;
		if (!opened.length) {
			const fallbackBatch = await pullLinks(ids.slice(1, 8));
			opened = orderOfIds(ids.slice(1, 8), fallbackBatch.links);
			restStart = 8;
			if (!opened.length) {
				setNote(fallbackBatch.message || headResult.message || "沒有拿到任何原檔直鏈。");
				return;
			}
		}
		const pic = picturePayload();
		const payload = {
			urls: opened.map((link) => link.url),
			titles: opened.map(titleOf),
			theme,
			...pic,
			referrer: "https://mypikpak.com/",
			ai: await loadAiPlay({
				creds: useShelf.getState().creds,
				fileId: opened[0]?.id || "",
				gcid: opened[0]?.gcid || "",
				mediaId: opened[0]?.mediaId || "",
				url: opened[0]?.url || ""
			})
		};
		const local = await desktopPlay(payload);
		if (!local?.ok) {
			const initialItems = opened.map((link) => ({
				url: link.url,
				title: titleOf(link),
				blob: false,
				fileId: link.id,
				gcid: link.gcid || "",
				mediaId: link.mediaId || ""
			}));
			const headUrl = initialItems[0]?.url || "";
			setWebPlay({ items: initialItems, index: 0 });
			setNote(local?.message || "");
			if (restStart < Math.min(ids.length, 8)) {
				const restIds = ids.slice(restStart, 8);
				void pullLinks(restIds).then((more) => {
					const extra = orderOfIds(restIds, more.links);
					if (!extra.length) return;
					setWebPlay((current) => {
						if (!current || current.items[0]?.url !== headUrl) return current;
						return {
							...current,
							items: current.items.concat(extra.map((link) => ({
								url: link.url,
								title: titleOf(link),
								blob: false,
								fileId: link.id,
								gcid: link.gcid || "",
								mediaId: link.mediaId || ""
							})))
						};
					});
				});
			}
			return;
		}
		setNote("");
		const appendBatch = async (batchIds) => {
			if (!batchIds.length) return;
			const more = await pullLinks(batchIds);
			const extra = orderOfIds(batchIds, more.links);
			if (!extra.length) return;
			await desktopPlayMore({
				urls: extra.map((link) => link.url),
				titles: extra.map(titleOf),
				referrer: "https://mypikpak.com/",
				...pic
			});
		};
		if (restStart < Math.min(ids.length, 8)) {
			await appendBatch(ids.slice(restStart, 8));
		}
		for (let start = 8; start < ids.length; start += 40) {
			await appendBatch(ids.slice(start, start + 40));
		}
	}
	const trail = useMemo(() => {
		if (view === "tags") {
			const pickedTagRows = tagBook.tags.filter((tag) => pickedTags.includes(tag.id));
			return [
				{ id: "tags", name: "標籤" },
				...pickedTagRows.map((tag) => ({ id: tag.id, name: tag.name }))
			];
		}
		if (view === "local") return localCrumbs;
		if (view === "pins") return pinCrumbs;
		if (view === "folder") return crumbs;
		return [{
			id: view,
			name: view === "init" ? "初始化" : view === "home" ? "主頁" : view === "discover" ? "探索" : view === "all" ? "全部" : view === "star" ? "收藏" : view === "trash" ? "垃圾桶" : "常用"
		}];
	}, [view, tagBook.tags, pickedTags, localCrumbs, pinCrumbs, crumbs]);
	const crumbRef = useRef({ trail, view, localCrumbs, pinCrumbs, crumbs });
	crumbRef.current = { trail, view, localCrumbs, pinCrumbs, crumbs };
	const handleCrumb = useCallback((index) => {
		const cur = crumbRef.current;
		const crumb = cur.trail[index];
		if (!crumb) return;
		if (cur.view === "tags") {
			if (index === 0) setPickedTags([]);
			else setPickedTags((current) => current.filter((id) => id !== crumb.id));
			setTrailTick((tick) => tick + 1);
			return;
		}
		if (cur.view === "local") setLocalCrumbs(cur.localCrumbs.slice(0, index + 1));
		else if (cur.view === "pins") setPinCrumbs(cur.pinCrumbs.slice(0, index + 1));
		else if (cur.view === "folder") setCrumbs(cur.crumbs.slice(0, index + 1));
	}, []);
	const menuTarget = fileMenu?.fileId ? files.find((file) => file.id === fileMenu.fileId) ?? homeLocal.find((file) => file.id === fileMenu.fileId) ?? homeOnline.find((file) => file.id === fileMenu.fileId) ?? null : null;
	const typePool = fileMenu ? (menuTarget && selected.some((file) => file.id === menuTarget.id) ? selected : menuTarget ? [menuTarget] : selected) : EMPTY_LIST;
	const ratePool = fileMenu ? typePool.filter((file) => file && file.kind !== "drive#folder") : EMPTY_LIST;
	const rateMarks = fileMenu ? ratePool.map((file) => readRating(filmKey(file))) : EMPTY_LIST;
	const rateShown = rateMarks.length && rateMarks.every((score) => score === rateMarks[0]) ? rateMarks[0] : 0;
	const canType = Boolean(fileMenu) && view !== "trash" && typePool.some((file) => file.kind === "drive#folder" || isVideo(file));
	const detailFile = workFile ? files.find((file) => file.id === workFile.id) || homeLocal.find((file) => file.id === workFile.id) || workFile : null;
	if (view !== "tags") lastLibraryFilesRef.current = files;
	homeLocalRef.current = homeLocal;
	layerRef.current = {
		file: Boolean(fileMenu),
		ask: deleteAsk,
		photo: Boolean(photo),
		film: Boolean(open),
		work: Boolean(workFile),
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
			if (layer.work) {
				setWorkQuery("");
				setWorkFile(null);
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
			if (typePick) {
				setTypePick(null);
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
			if (typePick) {
				setTypePick(null);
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
	// 卡片回呼每輪渲染寫進 ref。身份不變，FileCard 的 memo 才不會被上傳進度或提示洗掉。
	nearEndRef.current = () => {
		void moreLocal();
		if (view !== "home" || homeLane === "all" || homeLane === "cloud") void moreCloud();
		void moreOnline();
	};
	cardBridge.current = {
		onCardPointerDown: (event, file) => {
			if (event.button !== 0 || event.ctrlKey || event.metaKey) return;
			beginCarry(event, file);
			if (useShelf.getState().clickMode === "select") {
				skipOpen.current = false;
				return;
			}
			if (picked.size && !picked.has(file.id)) {
				skipOpen.current = true;
				return;
			}
			skipOpen.current = false;
		},
		onCardClick: (event, file) => {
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
			if (useShelf.getState().clickMode === "select") {
				toggle(file.id);
				return;
			}
			if (skipOpen.current) {
				const clear = picked.size && !picked.has(file.id);
				skipOpen.current = false;
				if (clear) setPicked(/* @__PURE__ */ new Set());
				return;
			}
			if (picked.size && !picked.has(file.id)) {
				setPicked(/* @__PURE__ */ new Set());
				return;
			}
			clickCard(file);
		},
		onCardDoubleClick: (event, file) => {
			if (event.ctrlKey || event.metaKey) return;
			if (useShelf.getState().clickMode === "select") {
				if (file.kind === "drive#folder") {
					openItem(file);
				} else if (isImage(file)) {
					setPhoto(file);
				} else if (isVideo(file) || file.online) {
					void playFile(file);
				} else {
					openItem(file);
				}
				return;
			}
			doubleCard(file);
		},
		onCardContextMenu: (event, file) => {
			if (keepTextMenu(event)) return;
			event.preventDefault();
			event.stopPropagation();
			openFileMenu(file, event.clientX, event.clientY);
		},
		onPrefetch: (file) => {
			if (useShelf.getState().hoverPrefetch === false) return;
			if (file.kind === "drive#folder" && !file.local) {
				prefetchFolder(file.id);
				return;
			}
			if (hoverLinkTimer.current) {
				window.clearTimeout(hoverLinkTimer.current);
				hoverLinkTimer.current = null;
			}
			if (file.online && !file.stream && file.pageUrl && desktopBridge()?.onlineResolve) {
				hoverLinkTimer.current = window.setTimeout(() => {
					hoverLinkTimer.current = null;
					warmVideoLink(file);
				}, 260);
				return;
			}
			if (!file.local && !file.localPath && !file.localFile && isVideo(file)) {
				hoverLinkTimer.current = window.setTimeout(() => {
					hoverLinkTimer.current = null;
					warmVideoLink(file);
				}, 200);
			}
		},
		onPrefetchCancel: () => {
			if (hoverLinkTimer.current) {
				window.clearTimeout(hoverLinkTimer.current);
				hoverLinkTimer.current = null;
			}
		},
		onNamePointerDown: (event, file) => {
			event.stopPropagation();
			if (naming === file.id || wantsTextSelection(event.target)) return;
			beginCarry(event, file);
		},
		onNameContextMenu: (event) => {
			if (keepTextMenu(event)) event.stopPropagation();
		},
		onNameClick: (event, file) => {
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
		onDraft: (value) => setDraft(value),
		onCommit: (file) => {
			void commitName(file);
		},
		onCancelName: () => setNaming(null),
		onLocalThumb: (file) => {
			const key = file?.localPath;
			if (!key || localThumbFlight.current.has(key)) return;
			if (!isImage(file) && !isVideo(file)) return;
			if (file.thumbnailLink || localThumbMapRef.current[normPath(key)]) return;
			const keepFrames = (items) => {
				for (const item of items || []) {
					const path = String(item?.path || "");
					const thumb = String(item?.thumbnail || "");
					if (path && thumb.startsWith("data:")) void storeThumbData(path, thumb);
				}
			};
			localThumbFlight.current.add(key);
			localThumbQueue.current.push(file);
			const pump = () => {
				while (localThumbActive.current < 2 && localThumbQueue.current.length) {
					const first = localThumbQueue.current.shift();
					if (!first?.localPath) continue;
					const directory = parentDir(first.localPath) || localPage.current?.directory || localRootPath.current;
					const batch = [first];
					if (directory) {
						let i = 0;
						while (i < localThumbQueue.current.length && batch.length < 24) {
							const cand = localThumbQueue.current[i];
							const candDir = parentDir(cand?.localPath) || localPage.current?.directory || localRootPath.current;
							if (candDir === directory) {
								batch.push(cand);
								localThumbQueue.current.splice(i, 1);
							} else {
								i += 1;
							}
						}
					}
					localThumbActive.current += 1;
					void (async () => {
						const gotPaths = new Set();
						try {
							const bridge = localBridge();
							if (bridge?.thumbs && (directory || isMobileGateway())) {
								const done = await bridge.thumbs({
									directory,
									files: batch.map((item) => ({ path: item.localPath, size: item.size, modifiedTime: item.modifiedTime }))
								});
								if (done?.items?.length) {
									for (const item of done.items) {
										if (item?.path && item?.thumbnail) gotPaths.add(normPath(item.path));
									}
									keepFrames(done.items);
									queueLocalThumbMerge(done.items);
								}
							}
							const fallbackImages = [];
							for (const item of batch) {
								const norm = normPath(item.localPath);
								if (gotPaths.has(norm)) continue;
								if (isImage(item) && BROWSER_IMAGE.has(fileExt(item))) {
									gotPaths.add(norm);
									fallbackImages.push({ path: item.localPath, thumbnail: localImageUrl(item) });
								}
							}
							if (fallbackImages.length) queueLocalThumbMerge(fallbackImages);
						} catch {
							const fallbackImages = [];
							for (const item of batch) {
								if (isImage(item) && BROWSER_IMAGE.has(fileExt(item))) {
									gotPaths.add(normPath(item.localPath));
									fallbackImages.push({ path: item.localPath, thumbnail: localImageUrl(item) });
								}
							}
							if (fallbackImages.length) queueLocalThumbMerge(fallbackImages);
						} finally {
							localThumbActive.current -= 1;
							for (const item of batch) {
								if (!gotPaths.has(normPath(item.localPath))) localThumbFlight.current.delete(item.localPath);
							}
							pump();
						}
					})();
				}
			};
			if (!localThumbBatchTimer.current) {
				localThumbBatchTimer.current = window.setTimeout(() => {
					localThumbBatchTimer.current = 0;
					pump();
				}, 30);
			}
		},
		onCoverFail: (file) => {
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
		},
		onToggleStar: (file) => toggleStar(file),
		onOpenMenuButton: (file, x, y) => openFileMenu(file, x, y),
		onToggle: (id) => toggle(id),
		onRename: (file) => {
			setNaming(file.id);
			setDraft(file.name);
		},
		onUnpin: (id) => removePin(id)
	};
	return /* @__PURE__ */ jsxs("div", {
		ref: appRef,
		className: `shelf-app relative flex h-dvh max-h-dvh bg-ink text-ivory ${desktop ? "is-desktop" : ""}`,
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
			initVisited ? /* @__PURE__ */ jsx(Suspense, {
				fallback: null,
				children: /* @__PURE__ */ jsx(InitDock, {
					onAuth: noteAuth,
					hidden: frameView === "init",
					onOpen: () => {
						showPanel("");
						setView("init");
						setQuery("");
					}
				})
			}) : null,
			/* @__PURE__ */ jsx("button", {
				type: "button",
				className: "shelf-rail-veil",
				"aria-label": "收合選單",
				onClick: () => setNavOpen(false)
			}),
			/* @__PURE__ */ jsx("aside", {
				className: `shelf-rail ${navOpen ? "is-open" : ""}`,
				children: /* @__PURE__ */ jsxs("div", {
					ref: railPanelRef,
					className: "shelf-rail-panel",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "shelf-rail-head",
							children: [
								/* @__PURE__ */ jsx(RealmSwitch, {}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "shelf-rail-toggle",
									"aria-label": navOpen ? "收合選單" : "展開選單",
									"aria-expanded": navOpen,
									onClick: () => setNavOpen((open) => !open),
									children: /* @__PURE__ */ jsx(PanelLeft, { className: "size-4" })
								})
							]
						}),
						/* @__PURE__ */ jsxs("nav", {
							className: "shelf-rail-nav",
							"aria-label": "片庫",
							"data-lane": Math.max(0, ["home", "local", "folder", "tags", "star", "pins", "trash"].indexOf(view)),
							onMouseLeave: (event) => {
								event.currentTarget.style.removeProperty("--lane");
								event.currentTarget.classList.remove("is-hover");
							},
							children: [
								/* @__PURE__ */ jsx("span", {
									className: `shelf-rail-glider ${["home", "local", "folder", "tags", "star", "pins", "trash"].includes(view) ? "" : "is-off"}`,
									"aria-hidden": true
								}),
								[
									["home", "主頁", House],
									["local", "本地", HardDrive],
									["folder", "雲端", Cloud],
									["tags", "標籤", Tags],
									["star", "收藏", Star],
									["pins", "常用", Pin],
									["trash", "垃圾桶", Trash2]
								].map(([id, label, Icon], idx) => /* @__PURE__ */ jsxs("button", {
									type: "button",
									title: label,
									"aria-label": label,
									"aria-current": view === id ? "page" : undefined,
									className: `shelf-rail-item ${view === id ? "is-on" : ""}`,
									onMouseEnter: (event) => {
										const nav = event.currentTarget.parentElement;
										if (nav) {
											nav.style.setProperty("--lane", String(idx));
											nav.classList.add("is-hover");
										}
										if (id === "tags") void loadTagFilter();
									},
									onClick: () => {
										if (id === "local") {
											void enterLocal();
											return;
										}
										showPanel("");
										setView(id);
										setQuery("");
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
									},
									children: [
										/* @__PURE__ */ jsx(Icon, { className: `size-5 shrink-0 ${id === "star" && view === "star" ? "fill-current" : ""}` }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: label })
									]
								}, id))
							]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "shelf-rail-footer mt-auto space-y-0.5 border-t border-line/40 pt-2",
							children: [
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									title: "上傳",
									"aria-label": "上傳",
									className: "shelf-rail-item disabled:opacity-40",
									disabled: busy,
									onClick: () => {
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
										uploadRef.current?.click();
									},
									children: [
										/* @__PURE__ */ jsx(Upload, { className: "size-5 shrink-0" }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: "上傳" })
									]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									title: "下載",
									"aria-label": "下載",
									"aria-pressed": downloadsOpen,
									className: `shelf-rail-item ${downloadsOpen ? "is-on" : ""}`,
									onMouseEnter: () => { void loadDownloadsPage(); },
									onClick: () => {
										showPanel(downloadsOpen ? "" : "downloads");
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
									},
									children: [
										/* @__PURE__ */ jsx(Download, { className: "size-5 shrink-0" }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: "下載" })
									]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									title: "磁力",
									"aria-label": "磁力",
									"aria-pressed": magnetsOpen,
									className: `shelf-rail-item ${magnetsOpen ? "is-on" : ""}`,
									onMouseEnter: () => { void loadMagnetsPage(); },
									onClick: () => {
										showPanel(magnetsOpen ? "" : "magnets");
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
									},
									children: [
										/* @__PURE__ */ jsx(Magnet, { className: "size-5 shrink-0" }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: "磁力" })
									]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									title: "分享",
									"aria-label": "分享",
									"aria-pressed": menu === "share",
									className: `shelf-rail-item ${menu === "share" ? "is-on" : ""}`,
									onClick: () => {
										setMenu("share");
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
									},
									children: [
										/* @__PURE__ */ jsx(Share2, { className: "size-5 shrink-0" }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: "分享" })
									]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									title: "初始化",
									"aria-label": "初始化",
									"aria-current": view === "init" ? "page" : undefined,
									className: `shelf-rail-item ${view === "init" ? "is-on" : ""}`,
									onMouseEnter: () => { void loadInitPage(); },
									onClick: () => {
										showPanel("");
										setView("init");
										setQuery("");
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
									},
									children: [
										/* @__PURE__ */ jsx(Database, { className: "size-5 shrink-0" }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: "初始化" })
									]
								}),
								/* @__PURE__ */ jsxs("button", {
									type: "button",
									title: "Phoenix 設定",
									"aria-label": "Phoenix 設定",
									className: "shelf-rail-item",
									onClick: () => {
										if (window.matchMedia("(max-width: 1023px)").matches) setNavOpen(false);
										const openDesktop = desktopBridge()?.browserSettings;
										if (openDesktop) {
											void openDesktop("phoenix");
											return;
										}
										window.__mythicalOpenSettings?.("phoenix");
									},
									children: [
										/* @__PURE__ */ jsx(SettingsIcon, { className: "size-5 shrink-0" }),
										/* @__PURE__ */ jsx("span", { className: "shelf-rail-label", children: "設定" })
									]
								})
							]
						})
					]
				})
			}),
			/* @__PURE__ */ jsxs("div", {
				ref: stageRef,
				className: "shelf-stage flex min-h-0 min-w-0 flex-1 flex-col",
				children: [
			/* @__PURE__ */ jsx("div", {
				className: "relative z-10 shrink-0 bg-transparent",
				children: /* @__PURE__ */ jsxs("div", {
					className: "flex w-full flex-col gap-3 px-3 py-3 sm:px-4",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "shelf-tools flex flex-wrap items-center gap-2",
							children: [
							/* @__PURE__ */ jsx(Breadcrumbs, {
								trail,
								view,
								onCrumb: handleCrumb
							}),
								/* @__PURE__ */ jsx(SearchBox, {
									query,
									placeholder: view === "tags" ? "搜尋標籤或影片" : view === "local" ? "搜尋本地" : "搜索檔案",
									open: searchOpen,
									cloud: view !== "local" && view !== "tags",
									folderName: view === "folder" && parentId ? crumbs[crumbs.length - 1]?.name || "" : inPinsFolder ? pinCrumbs[pinCrumbs.length - 1]?.name || "" : "",
									inFolder: searchInFolder,
									filter: searchFilter,
									history: searchHistory,
									onQuery: setQuery,
									onOpen: () => setSearchOpen(true),
									onClose: () => setSearchOpen(false),
									onInFolder: setSearchInFolder,
									onFilter: setSearchFilter,
									onHistory: (item) => {
										setQuery(item);
										setSearchOpen(false);
									},
									onClearHistory: () => {
										setSearchHistory([]);
										writeSearchHistory([]);
									},
									onShare: () => {
										setSearchOpen(false);
										void openShare(query);
									}
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: `icon-tip grid size-10 shrink-0 place-items-center rounded-lg border ${filterOpen || pickedTags.length || scoreFilter != null ? "glass-select text-brass" : "border-line"}`,
									"aria-label": "篩選",
									"data-tip": "篩選",
									"aria-pressed": filterOpen || pickedTags.length > 0 || scoreFilter != null,
									onMouseEnter: () => { void loadTagFilter(); },
									onClick: () => setFilterOpen(true),
									children: /* @__PURE__ */ jsx(Filter, { className: "size-4" })
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "清單播放",
									"data-tip": "清單播放",
									onClick: () => void playList("order"),
									children: /* @__PURE__ */ jsx(ListVideo, { className: "size-4" })
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "隨機播放",
									"data-tip": "隨機播放",
									onClick: () => void playList("shuffle"),
									children: /* @__PURE__ */ jsx(Shuffle, { className: "size-4" })
								}),
								(() => {
									const choice = SORT_CHOICES.find((item) => item[0] === sort) ?? SORT_CHOICES[0];
									const Icon = choice[2];
									return /* @__PURE__ */ jsx("button", {
										type: "button",
										className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
										"aria-label": choice[1],
										"data-tip": choice[1],
										onClick: () => {
											const next = nextChoice(SORT_CHOICES, sort);
											setFolderSort(sortKey, next[0]);
											setHandOrder((current) => {
												if (!current[sortKey]) return current;
												const following = { ...current };
												delete following[sortKey];
												return writeHand(following);
											});
										},
										children: /* @__PURE__ */ jsx(Icon, { className: "size-4" })
									});
								})(),
								(() => {
									const choice = KIND_CHOICES.find((item) => item[0] === fileKind) ?? KIND_CHOICES[0];
									const Icon = choice[2];
									return /* @__PURE__ */ jsx("button", {
										type: "button",
										className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
										"aria-label": choice[1],
										"data-tip": choice[1],
										onClick: () => setFileKind(nextChoice(KIND_CHOICES, fileKind)[0]),
										children: /* @__PURE__ */ jsx(Icon, { className: "size-4" })
									});
								})(),
								(() => {
									const choice = SIZE_CHOICES.find((item) => item[0] === cardSize) ?? SIZE_CHOICES[2];
									const Icon = choice[2];
									return /* @__PURE__ */ jsx("button", {
										type: "button",
										className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
										"aria-label": choice[1],
										"data-tip": choice[1],
										onClick: () => setCardSize(nextChoice(SIZE_CHOICES, cardSize)[0]),
										children: /* @__PURE__ */ jsx(Icon, { className: "size-4" })
									});
								})(),
								canMakeFolder ? /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "建立資料夾",
									"data-tip": "建立資料夾",
									disabled: busy,
									onClick: beginFolder,
									children: /* @__PURE__ */ jsx(FolderPlus, { className: "size-4" })
								}) : null,
								view === "trash" ? /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-danger text-danger disabled:opacity-40",
									"aria-label": "清空垃圾桶",
									"data-tip": "清空垃圾桶",
									disabled: busy || !files.length,
									onClick: () => setDeleteAsk("empty"),
									children: /* @__PURE__ */ jsx(X, { className: "size-4" })
								}) : null,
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
									className: "icon-tip grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "重新整理",
									"data-tip": "重新整理",
									onClick: () => void load(),
									children: /* @__PURE__ */ jsx(RefreshCw, { className: "size-4" })
								})
							]
						}),
						captchaUrl ? /* @__PURE__ */ jsx("p", {
							className: "text-sm text-brass",
							children: "PikPak 這次沒有放行，稍後重新整理即可。已存的縮圖仍會顯示。"
						}) : null,
						error ? /* @__PURE__ */ jsx("p", {
							className: "text-sm text-danger",
							children: error
						}) : null,
						/* @__PURE__ */ jsx(LibraryNote, { filtered: true }),
						folderDraft != null ? /* @__PURE__ */ jsx(NewFolderForm, {
							initialName: folderDraft,
							busy,
							onSubmit: (name) => void commitFolder(name),
							onCancel: cancelFolder
						}) : null
					]
				})
			}),
			/* @__PURE__ */ jsx("div", {
				className: "relative flex min-h-0 flex-1 flex-col overflow-hidden",
				onPointerDown: (event) => {
					if (event.button !== 0) return;
					const target = event.target;
					if (!(target instanceof Element)) return;
					if (target.closest("button, a, input, textarea, select, [data-file-card], [data-tag-browser]")) return;
					if (wantsTextSelection(target)) return;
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
				children: /* @__PURE__ */ jsx("div", {
					className: `shelf-pane flex min-h-0 w-full flex-1 flex-col ${panelPhase === "out" ? "is-out" : "is-in"}`,
					children: downloadsOpen ? /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx("div", { className: "flex min-h-0 flex-1 flex-col overflow-hidden", children: /* @__PURE__ */ jsx(DownloadsPage, {}) }) }) : magnetsOpen ? /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx("div", { className: "flex min-h-0 flex-1 flex-col overflow-hidden", children: /* @__PURE__ */ jsx(MagnetsPage, {
					parentId: preferredFolder(here),
					onAuthLost: expire,
					onCaptcha: setCaptchaUrl
				}) }) }) : frameView === "init" ? /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx(InitPage, { onAuth: noteAuth }) }) : /* @__PURE__ */ jsxs("div", {
					className: `shelf-pane relative flex min-h-0 w-full flex-1 flex-col gap-4 overflow-hidden px-3 py-4 sm:px-4 ${pageLeaving ? "is-out" : "is-in"}${frameView === "home" && contentLane === "discover" ? " is-discover" : ""}${selected.length || clip ? " has-dock" : ""}`,
					children: [frameView === "home" ? /* @__PURE__ */ jsx("div", {
						className: "home-lanes",
						"data-lane": String(["rec", "all", "cloud", "local", "discover"].indexOf(homeLane)),
						role: "tablist",
						"aria-label": "主頁分類",
						onMouseLeave: (event) => {
							event.currentTarget.style.removeProperty("--lane");
						},
						children: [
						/* @__PURE__ */ jsx("span", { className: "home-lane-glider", "aria-hidden": true }),
						[
							["rec", "推介"],
							["all", "全部"],
							["cloud", "雲端"],
							["local", "本地"],
							["discover", "探索"]
						].map(([id, label], idx) => /* @__PURE__ */ jsx("button", {
							type: "button",
							role: "tab",
							"aria-selected": homeLane === id,
							className: `home-lane ${homeLane === id ? "is-on" : ""}`,
							onMouseEnter: (event) => {
								event.currentTarget.parentElement?.style.setProperty("--lane", String(idx));
								if (id === "discover") void loadDiscoverPage();
							},
							onClick: () => setHomeLane(id),
							children: label
						}, id))
					]
					}) : null, frameView === "home" && contentLane === "rec" && recHint ? /* @__PURE__ */ jsx("p", {
						className: "text-center text-xs text-mist",
						children: recHint
					}) : null, frameView === "home" && contentLane === "discover" ? /* @__PURE__ */ jsx(Suspense, {
						fallback: null,
						children: /* @__PURE__ */ jsx(DiscoverPage, {
							ownedNames,
							onOpenLibrary: handleDiscoverOpenLibrary
						})
					}) : null, frameView === "tags" ? /* @__PURE__ */ jsx(Suspense, {
						fallback: null,
						children: /* @__PURE__ */ jsx(TagFilter, {
							tagBook,
							typeName,
							pickedTags,
							onTypeName: setTypeName,
							onAddType: (name) => {
								addTypeNamed(name);
							},
							onClearTags: () => setPickedTags([]),
							onWipe: setTagWipe,
							onToggleTag: (tagId) => {
								setPickedTags((current) => current.includes(tagId) ? current.filter((id) => id !== tagId) : current.concat(tagId));
							},
							onOpenType: (type) => openTagDetail("type", type),
							onOpenTag: (tag) => openTagDetail("tag", tag),
							onAddTag: (typeId, name) => addTagNamed(typeId, name),
							pullingAv,
							shelf: tagShelf,
							onShelf: (name) => {
								setTagShelf(name);
								setPickedTags([]);
								setFiles((current) => reuseThumbs(filmsAsFiles(tagBook, name), current));
								scrollerRef.current?.scrollTo({ top: 0 });
							},
							score: scoreFilter,
							onScore: setScoreFilter
						})
					}) : null, filterOpen ? /* @__PURE__ */ jsx(Suspense, {
						fallback: null,
						children: /* @__PURE__ */ jsx(TagFilterSheet, {
							open: filterOpen,
							onClose: () => setFilterOpen(false),
							tagBook,
							pickedTags,
							onClearTags: () => setPickedTags([]),
							onToggleTag: (tagId) => {
								setPickedTags((current) => current.includes(tagId) ? current.filter((id) => id !== tagId) : current.concat(tagId));
							},
							onOpenType: (type) => openTagDetail("type", type),
							onOpenTag: (tag) => openTagDetail("tag", tag),
							score: scoreFilter,
							onScore: setScoreFilter
						})
					}) : null, !pageLeaving && !(frameView === "home" && contentLane === "discover") && ((cloudSearch && searchBusy && !gridFiles.length) || (!cloudSearch && !settled && !gridFiles.length) || (frameView === "home" && contentLane === "rec" && !recReady && !gridFiles.length)) ? /* @__PURE__ */ jsx("div", {
						className: "shelf-grid",
						"data-size": cardSize,
						children: [0, 1, 2, 3, 4, 5, 6, 7].map((item) => /* @__PURE__ */ jsx("div", { className: "aspect-video animate-pulse rounded-card bg-panel" }, item))
					}) : null, !pageLeaving && !(frameView === "home" && contentLane === "discover") && (cloudSearch ? !searchBusy && !gridFiles.length : settled && readyKey === navKey && !gridFiles.length && !(frameView === "home" && contentLane === "rec" && !recReady)) ? /* @__PURE__ */ jsx("p", {
						className: "py-16 text-center text-sm text-mist",
						children: pickedTags.length || scoreFilter != null ? "沒有符合篩選的檔案。" : cloudSearch ? "沒有找到檔案。" : frameView === "home" ? contentLane === "local" ? "本地還沒有檔案。" : contentLane === "cloud" ? "雲端還沒有檔案。" : contentLane === "rec" ? "還沒有可以推介的作品。" : "主頁還沒有檔案。" : frameView === "tags" ? tagBook.types.length ? pickedTags.length ? "沒有同時符合這些標籤的影片。" : "點選不同類型的標籤來篩選，或在影片上按右鍵加上標籤。" : "還沒有標籤。先新增類型，再在類型下面新增標籤。" : frameView === "local" ? localNeedsGrant ? "還沒有本地資料夾。按一下選擇，之後下載也會放在這裡。" : "這個資料夾是空的。" : frameView === "star" ? "還沒有收藏。" : frameView === "trash" ? "垃圾桶是空的。" : frameView === "pins" && !pinAt ? "還沒有常用。在項目上點選，再按「加入常用」。" : "這裡還沒有影片。"
					}) : null, frameView === "home" && contentLane === "local" && settled && !homeLocal.length ? /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "mx-auto h-10 rounded-lg border border-line px-4 text-sm",
						onClick: () => {
							void (async () => {
								try {
									const downloads = await loadDownloads();
									if (desktopBridge()?.pickFolder && !downloads.readDownloadPath()) {
										const picked = await downloads.chooseDownloadPlace();
										if (!picked?.path) return;
									} else if (!localBridge()?.listDir) {
										const handle = await downloads.grantDownloadDir(true);
										if (!handle) return;
										localRootRef.current = handle;
									}
									const gen = ++homeGen.current;
									setHomeLocal([]);
									void fillHomeLocal(gen);
								} catch (error) {
									if (error instanceof DOMException && error.name === "AbortError") return;
									setNote("沒有選擇本地資料夾。");
								}
							})();
						},
						children: "選擇本地資料夾"
					}) : null, frameView === "local" && localNeedsGrant ? /* @__PURE__ */ jsx("button", {
						type: "button",
						className: "mx-auto h-10 rounded-lg border border-line px-4 text-sm",
						onClick: () => void enterLocal(),
						children: "選擇本地資料夾"
					}) : null, frameView === "home" && contentLane === "discover" ? null : /* @__PURE__ */ jsx(FileGrid, {
						files: gridFiles,
						cardSize,
						picked,
						covers,
						tagBook,
						localThumbMap,
						naming,
						draft: naming ? draft : "",
						view,
						pinAt,
						desktop,
						starredOverride,
						starBook,
						bridge: cardBridge,
						scrollRef: scrollerRef,
						paging: localPaging,
						onNearEnd: handleNearEnd
					}), /* @__PURE__ */ jsx("div", {
						className: "pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-3",
						children: /* @__PURE__ */ jsx(SelectionBar, {
						open: Boolean(selected.length || clip),
						count: selected.length,
						copyDisabled: !selected.length || view === "trash",
						cutDisabled: !selected.length || view === "trash",
						pasteDisabled: !canPaste || busy || view === "trash",
						moveDisabled: !selected.length || view === "local" || view === "trash" || busy,
						starLabel: view === "trash" ? "" : selected.some((file) => file.kind === "drive#file") ? selected.filter((file) => file.kind === "drive#file").every((file) => isStarred(file)) ? "取消收藏" : "加入收藏" : "",
						showPin: view !== "trash" && selected.some((file) => file.kind === "drive#folder"),
						downloadDisabled: view === "local" || view === "trash" || !selected.some((file) => file.kind === "drive#file" && !file.local),
						tagDisabled: view === "trash" || !selected.some((file) => isVideo(file)),
						deleteDisabled: !selected.length || view === "local",
						deleteLabel: view === "trash" ? "永久刪除" : "刪除",
						restoreLabel: view === "trash" && selected.length ? "還原" : "",
						onCopy: copySelection,
						onCut: cutSelection,
						onPaste: () => void paste(),
						onMove: openMove,
						onStar: () => {
							const filesOnly = selected.filter((file) => file.kind === "drive#file");
							starMany(filesOnly, !filesOnly.every((file) => isStarred(file)));
						},
						onPin: () => addPins(selected.filter((file) => file.kind === "drive#folder").map(toPin)),
						onDownload: () => startDownloads(selected),
						onTag: () => openTagPanel(selected),
						onDelete: () => setDeleteAsk(view === "trash" ? "purge" : "trash"),
						onRestore: () => void runChunks((creds, fileIds) => pikpakUntrash({ data: { creds, fileIds } }), selected.map((file) => file.id), "已還原。", () => {
							for (const file of selected) reviveThumb(file.id);
						}),
						onClear: () => setPicked(/* @__PURE__ */ new Set())
					}) })]
				})
				})
			})
			]
			}),
			/* 右鍵選單留在這裡：它同時用到剪貼簿、標籤與移動，拆出去只是把同一包狀態再傳一次。 */ fileMenu ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50",
				onMouseDown: () => setFileMenu(null),
				onContextMenu: (event) => {
					event.preventDefault();
					setFileMenu(null);
				},
				children: /* @__PURE__ */ jsxs("div", {
					role: "menu",
					className: "file-menu absolute w-60 overflow-y-auto p-1",
					style: {
						left: fileMenu.x,
						top: fileMenu.y,
						transformOrigin: fileMenu.origin || "top left",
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
						ratePool.length ? /* @__PURE__ */ jsxs("div", {
							className: "flex h-10 items-center gap-0.5 px-3",
							role: "group",
							"aria-label": ratePool.length > 1 ? `評分 ${ratePool.length} 個` : "評分",
							children: [
								/* @__PURE__ */ jsx("span", { className: "mr-1 text-sm", children: "評分" }),
								[1, 2, 3, 4, 5].map((mark) => /* @__PURE__ */ jsx("button", {
									type: "button",
									className: "grid size-7 place-items-center",
									"aria-label": `${mark} 星`,
									"aria-pressed": rateShown >= mark,
									onClick: () => {
										writeRatings(ratePool.map((file) => [filmKey(file), mark === rateShown ? 0 : mark]));
										setFileMenu(null);
									},
									children: /* @__PURE__ */ jsx(Star, { className: `size-4 ${rateShown >= mark ? "fill-brass text-brass" : "text-mist"}`, strokeWidth: 1.75 })
								}, mark))
							]
						}) : null,
						menuTarget && isVideo(menuTarget) || selected.some((file) => isVideo(file)) ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => openTagPanel(menuTarget && isVideo(menuTarget) ? selected.some((file) => file.id === menuTarget.id) ? selected : [menuTarget] : selected),
							children: [/* @__PURE__ */ jsx(Tags, { className: "size-4" }), "標籤"]
						}) : null,
						canType ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => void openTypeClassify(typePool),
							children: [/* @__PURE__ */ jsx(Film, { className: "size-4 text-brass" }), "類型"]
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
							disabled: !selected.length || view === "trash",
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
							disabled: !selected.length || view === "trash",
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
							disabled: !selected.length || view === "local" || view === "trash" || busy,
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
						menuTarget && !menuTarget.local && view !== "trash" ? /* @__PURE__ */ jsxs("button", {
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
						menuTarget?.kind === "drive#file" && !menuTarget.local && view !== "trash" ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								startDownloads([menuTarget]);
							},
							children: [/* @__PURE__ */ jsx(Download, { className: "size-4" }), "下載"]
						}) : null,
						menuTarget?.kind === "drive#file" && !menuTarget.local && view !== "trash" ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								toggleStar(menuTarget);
							},
							children: [/* @__PURE__ */ jsx(Star, { className: `size-4 ${isStarred(menuTarget) ? "fill-brass text-brass" : "fill-none text-mist"}` }), isStarred(menuTarget) ? "取消收藏" : "加入收藏"]
						}) : null,
						menuTarget?.kind === "drive#file" && here && menuTarget.thumbnailLink && !menuTarget.local && view !== "trash" ? /* @__PURE__ */ jsxs("button", {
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
						menuTarget?.kind === "drive#folder" && !menuTarget.local && view !== "trash" ? /* @__PURE__ */ jsxs("button", {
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
						view === "trash" ? /* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length || busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								void runChunks((creds, fileIds) => pikpakUntrash({ data: { creds, fileIds } }), selected.map((file) => file.id), "已還原。", () => {
									for (const file of selected) reviveThumb(file.id);
								});
							},
							children: [/* @__PURE__ */ jsx(Undo2, { className: "size-4" }), "還原"]
						}) : null,
						/* @__PURE__ */ jsxs("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length || view === "local",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-danger disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								setDeleteAsk(view === "trash" ? "purge" : "trash");
							},
							children: [/* @__PURE__ */ jsx(Trash2, { className: "size-4" }), view === "trash" ? "永久刪除" : "刪除"]
						})
					]
				})
			}) : null,
			slides ? /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx(SlideShow, {
				items: slides,
				index: slideAt,
				auto: slideAuto,
				onAuto: setSlideAuto,
				pace: slidePace,
				onPace: setSlidePace,
				onClose: closeSlides,
				onStep: (delta) => setSlideAt((value) => {
					const total = slides.length || 1;
					return (value + delta + total) % total;
				})
			}) }) : null,
			webPlay ? /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx(WebPlayer, {
				items: webPlay.items,
				index: webPlay.index,
				onIndex: (index) => setWebPlay({ ...webPlay, index }),
				onClose: () => {
					for (const item of webPlay.items) if (item.blob) URL.revokeObjectURL(item.url);
					setWebPlay(null);
				}
			}) }) : null,
			/* @__PURE__ */ jsx(SelectionBand, {}),
			/* @__PURE__ */ jsx(CarryBadge, {}),
			moveOpen ? /* @__PURE__ */ jsx(MoveDialog, {
				ids: moveIds,
				currentParentId: here,
				inCurrentFolder: view === "folder" || inPinsFolder,
				defaultSort: defaultSort || "new",
				noteAuth,
				onClose: closeMove,
				onConfirm: confirmMove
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
					ref: (el) => {
						if (!el) return;
						return attachProgressMemory(
							el,
							open.localPath || open.id || open.name || "",
							useShelf.getState().rememberProgress !== false
						);
					},
					src: open.localPlay,
					controls: true,
					autoPlay: true,
					className: "max-h-[85vh] max-w-full rounded-card"
				})]
			}) : open ? /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx(FilmSheet, {
				file: open,
				onClose: () => setOpen(null),
				onAuthLost: expire,
				onCaptcha: setCaptchaUrl
			}) }) : null,
			detailFile ? /* @__PURE__ */ jsx(Suspense, {
				fallback: null,
				children: /* @__PURE__ */ jsx(WorkLookupSheet, {
					query: workQuery,
					file: detailFile.place || detailFile.local ? detailFile : { ...detailFile, place: cloudPlace(view, inPinsFolder ? pinCrumbs : crumbs) },
					poster: cardThumb(detailFile, localThumbMap),
					onThumb: () => cardBridge.current?.onLocalThumb?.(detailFile),
					owned: true,
					status: "已入庫",
					starred: isStarred(detailFile),
					onStar: () => toggleStar(detailFile),
					tags: tagsOn(detailFile),
					onAddTag: () => setTagPanel([detailFile]),
					onPickTag: (tag) => openTagFilter(tag),
					onShelf: (name) => rememberShelf(detailFile, name),
					shelf: filmShelf(tagBook, detailFile),
					onAvTags: (work) => { void rememberAvWork(detailFile, work); },
					onClose: () => closeDetail(),
					playerRef: dockTitle ? dockRef : null,
					playerSrc: dockSrc,
					playerAi: dockAi
				})
			}) : null,
			photo ? /* @__PURE__ */ jsxs("div", {
				ref: photoStage,
				"data-photo-frame": "",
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
				}), /* @__PURE__ */ jsx(Suspense, { fallback: null, children: /* @__PURE__ */ jsx(PhotoFrame, { file: photo.local && photo.localPath && !photo.thumbnailLink && localThumbMap[normPath(photo.localPath)] ? { ...photo, thumbnailLink: localThumbMap[normPath(photo.localPath)] } : photo }) })]
			}) : null,
			tagDetail ? /* @__PURE__ */ jsx(TagDetailDialog, {
				detail: tagDetail,
				tagBook,
				noteSlot: /* @__PURE__ */ jsx(LibraryNote, { className: "mt-2 text-sm text-danger" }),
				onSave: saveTagDetail,
				onDelete: deleteTagDetail,
				onClose: closeTagDetail
			}) : null,
			typePick ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-[90] grid place-items-center bg-ink/80 p-4 backdrop-blur-sm",
				role: "dialog",
				"aria-modal": "true",
				"aria-label": "類型",
				onMouseDown: () => {
					if (!typePick.busy) setTypePick(null);
				},
				children: /* @__PURE__ */ jsxs("div", {
					className: "rise-in surface-highlight w-full max-w-md rounded-card border border-line bg-panel p-5 shadow-2xl",
					onMouseDown: (event) => event.stopPropagation(),
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "mb-3 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ jsx("h2", {
								className: "font-display text-2xl",
								children: "類型"
							}), /* @__PURE__ */ jsx("button", {
								type: "button",
								className: "grid size-11 place-items-center",
								"aria-label": "關閉",
								onClick: () => setTypePick(null),
								children: /* @__PURE__ */ jsx(X, {})
							})]
						}),
						/* @__PURE__ */ jsx("p", {
							className: "mb-4 text-sm text-mist",
							children: typePick.busy ? "正在讀取資料夾裡的影片…" : `${typePick.files.length} 部影片。選一個類型，會套用到這一批。`
						}),
						/* @__PURE__ */ jsx("div", {
							className: "flex flex-wrap gap-2",
							children: SHELVES.map((name) => {
								const on = !typePick.busy && typePick.files.length > 0 && typePick.files.every((file) => filmShelf(tagBook, file) === name);
								return /* @__PURE__ */ jsx("button", {
									type: "button",
									disabled: typePick.busy || !typePick.files.length,
									className: `h-10 rounded-full border px-3 text-sm disabled:opacity-40 ${on ? "glass-select text-brass" : "border-line text-ivory"}`,
									onClick: () => applyShelfType(name),
									children: name
								}, name);
							})
						})
					]
				})
			}) : null,
			tagPanel ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-[90] grid place-items-center bg-ink/80 p-4 backdrop-blur-sm",
				role: "dialog",
				"aria-modal": "true",
				onMouseDown: () => setTagPanel(null),
				children: /* @__PURE__ */ jsxs("div", {
					className: "rise-in surface-highlight flex max-h-[85vh] w-full max-w-lg flex-col overflow-y-auto rounded-card border border-line bg-panel p-5 shadow-2xl",
					onMouseDown: (event) => event.stopPropagation(),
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
											className: `h-9 rounded-lg border px-3 text-sm ${on ? "glass-select text-brass" : "border-line"}`,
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
								className: "h-11 rounded-lg glass-select px-4 text-sm font-semibold text-brass",
								onClick: () => setTagPanel(null),
								children: "完成"
							})
						})
					]
				})
			}) : null,
			tagWipe ? /* @__PURE__ */ jsx("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4 backdrop-blur-sm",
				role: "dialog",
				"aria-modal": "true",
				onMouseDown: () => setTagWipe(""),
				children: /* @__PURE__ */ jsxs("div", {
					className: "rise-in surface-highlight w-full max-w-sm rounded-card border border-line bg-panel p-5 shadow-2xl",
					onMouseDown: (event) => event.stopPropagation(),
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
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4 backdrop-blur-sm",
				role: "dialog",
				"aria-modal": "true",
				onMouseDown: () => setDeleteAsk(false),
				children: /* @__PURE__ */ jsxs("div", {
					className: "rise-in surface-highlight w-full max-w-sm rounded-card border border-line bg-panel p-5 shadow-2xl",
					onMouseDown: (event) => event.stopPropagation(),
					children: [
						/* @__PURE__ */ jsxs("p", { children: deleteAsk === "empty" ? ["清空垃圾桶？"] : [
							deleteAsk === "purge" ? "永久刪除 " : "刪除 ",
							selected.length,
							" 個項目？"
						] }),
						/* @__PURE__ */ jsx("p", {
							className: "mt-2 text-sm text-mist",
							children: deleteAsk === "purge" || deleteAsk === "empty" ? "會從 PikPak 永久刪除，無法還原。" : "會移到 PikPak 垃圾桶，之後可以還原。"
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
									const mode = deleteAsk;
									const ids = mode === "empty" ? files.filter((file) => !file.local && !file.online).map((file) => file.id) : selected.filter((file) => !file.local && !file.online).map((file) => file.id);
									setDeleteAsk(false);
									if (!ids.length) {
										setNote("本地檔案不會從這裡刪除。");
										return;
									}
									void runChunks((creds, fileIds) => mode === "trash" ? pikpakTrash({ data: {
										creds,
										fileIds
									} }) : pikpakPurge({ data: {
										creds,
										fileIds
									} }), ids, mode === "empty" ? "已清空垃圾桶。" : mode === "purge" ? "已永久刪除。" : "已移到垃圾桶。", () => {
										for (const id of ids) forgetThumb(id);
									});
								},
								children: deleteAsk === "empty" ? "清空" : deleteAsk === "purge" ? "永久刪除" : "刪除"
							})]
						})
					]
				})
			}) : null,
			/* @__PURE__ */ jsx(ShareDrawer, {
				open: menu === "share",
				trigger: shareTrigger,
				noteAuth,
				onNote: setNote,
				onOpenFile: openShareFile,
				onSaveFiles: saveShareFiles,
				onClose: closeShare
			})
		]
	});
}
