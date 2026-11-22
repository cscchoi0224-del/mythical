import { o as __toESM } from "../_runtime.mjs";
import { _ as createFileRoute, b as require_jsx_runtime, d as Scripts, f as HeadContent, g as lazyRouteComponent, h as Outlet, m as createRouter, q as require_react, v as createRootRoute, y as useRouter } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as number, c as union, i as literal, o as object, s as string } from "../_libs/zod.mjs";
import { t as __exportAll } from "./rolldown-runtime-D7D4PA-g.mjs";
import { n as storeLink, t as openLink } from "./vault.server-DoXS0LRc.mjs";
import { a as moveFiles, i as listFiles, n as createFolder, o as renameFile, r as listCompleted, s as trashFiles, t as copyFiles } from "./wire.server-C9iPVEr4.mjs";
import { r as TriangleAlert } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/router-D0vm1jRp.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
var FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";
function errorMessage(error) {
	if (error instanceof Error && error.message) return error.message;
	if (typeof error === "string" && error) return error;
	return FALLBACK_MESSAGE;
}
function AppErrorComponent({ error }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "text-red-500",
				"aria-hidden": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(TriangleAlert, {
					className: "size-10",
					strokeWidth: 2
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
				className: "text-lg font-semibold",
				children: "Something went wrong"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "max-w-md text-sm break-words text-zinc-500 dark:text-zinc-400",
				children: errorMessage(error)
			})
		]
	});
}
/**
* Path-based preview hosts serve the dev server under `/{port_id}/` and strip
* that prefix before forwarding, so SSR sees `/` while the browser URL keeps the
* prefix. TanStack Start resets `basepath` on hydration, so a `rewrite` keeps
* client routing and generated links aligned with the public URL.
*/
var PATH_BASED_PREVIEW_HOSTS = /* @__PURE__ */ new Set([
	"preview.grok.genai.mil",
	"preview.grok.mil",
	"preview.grokgsac.com"
]);
var PORT_ID_PREFIX = /^\/hds-[a-z0-9]+-\d+-[a-z0-9]+(?=\/|$)/i;
function previewPathPrefix(hostname, pathname) {
	if (!PATH_BASED_PREVIEW_HOSTS.has(hostname.toLowerCase())) return void 0;
	return PORT_ID_PREFIX.exec(pathname)?.[0];
}
function prefixRewrite(prefix) {
	return {
		input: ({ url }) => {
			if (url.pathname === prefix) url.pathname = "/";
			else if (url.pathname.startsWith(`${prefix}/`)) url.pathname = url.pathname.slice(prefix.length);
			return url;
		},
		output: ({ url }) => {
			url.pathname = `${prefix}${url.pathname}`;
			return url;
		}
	};
}
function previewPathRewrite() {
	if (typeof window === "undefined") return void 0;
	const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
	return prefix ? prefixRewrite(prefix) : void 0;
}
/**
* App-wide client provider mounted once near the root (in `src/routes/__root.tsx`):
*
*   <AuthProvider><Outlet /></AuthProvider>
*
* Better Auth's React client (`@/lib/auth/client`) needs NO context provider —
* its `useSession()` works standalone — so this is a passthrough today. It's
* kept as the single, stable mount point for any future client-side providers
* (e.g. a toast or theme provider) without churning the root shell.
*/
function AuthProvider({ children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_jsx_runtime.Fragment, { children });
}
var CONNECTOR_TOKEN_READY_EVENT = "grok:connector-token-ready";
function isGrokEmbedderOrigin(origin) {
	try {
		const url = new URL(origin);
		if (url.protocol !== "https:" && url.protocol !== "http:") return false;
		const host = url.hostname.toLowerCase();
		if (host === "grok.com" || host.endsWith(".grok.com")) return true;
		if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return true;
		return false;
	} catch {
		return false;
	}
}
function isSandboxPreviewGuestHost(hostname) {
	const host = hostname.toLowerCase();
	return host === "grok-sandbox.com" || host.endsWith(".grok-sandbox.com");
}
function isRemintPreviewPair(guestHost, parentHost) {
	const guest = guestHost.toLowerCase();
	const parent = parentHost.toLowerCase();
	const i = guest.indexOf(".preview.");
	if (i <= 0) return false;
	const label = guest.slice(0, i);
	const rest = guest.slice(i + 9);
	if (label.includes(".") || !rest.includes(".")) return false;
	return parent === rest || parent === `grok.${rest}`;
}
function resolveParentEmbedderOrigin(parentIsSelf, referrer, ancestorOrigin, guestHostname = "") {
	if (parentIsSelf) return null;
	for (const candidate of [referrer, ancestorOrigin ?? ""].filter(Boolean)) try {
		const url = new URL(candidate.includes("://") ? candidate : `https://${candidate}`);
		if (url.protocol !== "https:" && url.protocol !== "http:") continue;
		if (isGrokEmbedderOrigin(url.origin)) return url.origin;
		if (isSandboxPreviewGuestHost(guestHostname) || isRemintPreviewPair(guestHostname, url.hostname)) return url.origin;
	} catch {}
	return null;
}
/**
* Guest side of the grok-web ↔ sandbox preview postMessage bridge.
*
* Activates only when this page is framed by an allowlisted Grok embedder.
* Top-level runs (download/export, local `npm run dev`, deployed sites) noop.
*/
var PREVIEW_BRIDGE_CHANNEL = "grok-preview-bridge";
var EnvelopeSchema = object({
	channel: literal(PREVIEW_BRIDGE_CHANNEL),
	version: number().int().positive(),
	type: string().min(1)
});
var HelloSchema = EnvelopeSchema.extend({ type: literal("hello") });
var NavigateSchema = EnvelopeSchema.extend({
	type: literal("navigate"),
	path: string().min(1)
});
var HistorySchema = EnvelopeSchema.extend({
	type: literal("history"),
	delta: union([literal(-1), literal(1)])
});
var ConnectorTokenReadySchema = EnvelopeSchema.extend({ type: literal("connector-token-ready") });
function isSafeBridgePath(path) {
	if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return false;
	try {
		return new URL(path, "https://preview.invalid").origin === "https://preview.invalid";
	} catch {
		return false;
	}
}
/**
* Origin of the Grok embedder framing this page, or null when the page runs
* top-level (download/export, local `npm run dev`, deployed sites) or under a
* non-Grok parent. Client-only; null during SSR.
*/
function resolveCurrentEmbedderOrigin() {
	if (typeof window === "undefined") return null;
	const ancestorOrigin = typeof location.ancestorOrigins !== "undefined" && location.ancestorOrigins.length > 0 ? location.ancestorOrigins[0] : null;
	return resolveParentEmbedderOrigin(window.parent === window, document.referrer, ancestorOrigin, window.location.hostname);
}
/**
* Install host↔guest messaging. Returns a dispose function.
* Noops (returns a no-op dispose) when not embedded under a Grok parent.
*/
function installPreviewHostBridge(options = {}) {
	const parentOrigin = resolveCurrentEmbedderOrigin();
	if (parentOrigin === null) return () => {};
	const ROOT_STATE_KEY = "__grokPreviewBridgeRoot";
	const originalPushState = window.history.pushState.bind(window.history);
	const originalReplaceState = window.history.replaceState.bind(window.history);
	const isAtHistoryRoot = () => {
		const state = window.history.state;
		return Boolean(state && typeof state === "object" && state[ROOT_STATE_KEY] === true);
	};
	try {
		const current = window.history.state;
		if (!(current !== null && typeof current === "object" && Object.prototype.hasOwnProperty.call(current, ROOT_STATE_KEY))) {
			const isRoot = window.history.length <= 1;
			originalReplaceState(current && typeof current === "object" ? {
				...current,
				[ROOT_STATE_KEY]: isRoot
			} : { [ROOT_STATE_KEY]: isRoot }, "", window.location.href);
		}
	} catch {}
	const post = (message) => {
		window.parent.postMessage(message, parentOrigin);
	};
	const reportLocation = () => {
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "location",
			path: window.location.pathname || "/",
			search: window.location.search,
			hash: window.location.hash
		});
	};
	const reportRoutes = () => {
		const paths = options.getRoutePaths?.() ?? [];
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "routes",
			paths
		});
	};
	const defaultNavigate = (path) => {
		if (!isSafeBridgePath(path)) return;
		try {
			const url = new URL(path, window.location.origin);
			if (url.origin !== window.location.origin) return;
			const next = `${url.pathname}${url.search}${url.hash}`;
			window.history.pushState(window.history.state, "", next);
			window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
		} catch {}
	};
	const navigate = (path) => {
		if (!isSafeBridgePath(path)) return;
		if (options.navigate) {
			options.navigate(path);
			return;
		}
		defaultNavigate(path);
	};
	const announce = () => {
		reportLocation();
		reportRoutes();
		post({
			channel: PREVIEW_BRIDGE_CHANNEL,
			version: 1,
			type: "ready"
		});
	};
	const onHello = (data) => {
		if (!HelloSchema.safeParse(data).success) return;
		announce();
	};
	const onNavigate = (data) => {
		const parsed = NavigateSchema.safeParse(data);
		if (!parsed.success) return;
		navigate(parsed.data.path);
		queueMicrotask(reportLocation);
	};
	const onHistory = (data) => {
		const parsed = HistorySchema.safeParse(data);
		if (!parsed.success) return;
		if (parsed.data.delta === -1 && isAtHistoryRoot()) return;
		window.history.go(parsed.data.delta);
	};
	const onConnectorTokenReady = (data) => {
		if (!ConnectorTokenReadySchema.safeParse(data).success) return;
		window.dispatchEvent(new Event(CONNECTOR_TOKEN_READY_EVENT));
	};
	const hostMessageHandlers = /* @__PURE__ */ new Map([
		["hello", onHello],
		["navigate", onNavigate],
		["history", onHistory],
		["connector-token-ready", onConnectorTokenReady]
	]);
	const onMessage = (event) => {
		if (event.source !== window.parent) return;
		if (event.origin !== parentOrigin) return;
		const envelope = EnvelopeSchema.safeParse(event.data);
		if (!envelope.success || envelope.data.version !== 1) return;
		hostMessageHandlers.get(envelope.data.type)?.(event.data);
	};
	const onPopState = () => {
		reportLocation();
	};
	const onHashChange = () => {
		reportLocation();
	};
	window.history.pushState = (data, unused, url) => {
		const next = data && typeof data === "object" ? {
			...data,
			[ROOT_STATE_KEY]: false
		} : data;
		originalPushState(next, unused, url);
		reportLocation();
	};
	window.history.replaceState = (data, unused, url) => {
		const next = isAtHistoryRoot() ? {
			...data && typeof data === "object" ? data : {},
			[ROOT_STATE_KEY]: true
		} : data;
		originalReplaceState(next, unused, url);
		reportLocation();
	};
	window.addEventListener("message", onMessage);
	window.addEventListener("popstate", onPopState);
	window.addEventListener("hashchange", onHashChange);
	announce();
	return () => {
		window.removeEventListener("message", onMessage);
		window.removeEventListener("popstate", onPopState);
		window.removeEventListener("hashchange", onHashChange);
		window.history.pushState = originalPushState;
		window.history.replaceState = originalReplaceState;
	};
}
/** Collect static path patterns from a TanStack route tree (best-effort). */
function collectRoutePathsFromTree(routeTree) {
	const paths = /* @__PURE__ */ new Set();
	const walk = (node) => {
		if (!node || typeof node !== "object") return;
		const record = node;
		const full = typeof record.fullPath === "string" ? record.fullPath : typeof record.path === "string" ? record.path : null;
		if (full !== null && full !== "") paths.add(full.startsWith("/") ? full : `/${full}`);
		else if (full === "") paths.add("/");
		const children = record.children;
		if (Array.isArray(children)) for (const child of children) walk(child);
		else if (children && typeof children === "object") for (const child of Object.values(children)) walk(child);
	};
	walk(routeTree);
	return [...paths];
}
/**
* Mount once in `__root.tsx` so the Grok preview chrome can drive navigation
* (and later receive registered routes). Noops when the app is not embedded.
*/
function PreviewHostBridge() {
	const router = useRouter();
	(0, import_react.useEffect)(() => {
		return installPreviewHostBridge({
			navigate: (path) => {
				router.history.push(path);
			},
			getRoutePaths: () => collectRoutePathsFromTree(router.routeTree)
		});
	}, [router]);
	return null;
}
var styles_default = "/assets/styles-Cgr3jHNC.css";
var APP_NAME = "Mythical";
var Route$10 = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1"
			},
			{ title: APP_NAME },
			{
				name: "description",
				content: "Mythical 把 Phoenix 片匣和奇美拉收在同一套介面。點左上角的標誌或 Mythical，就能切換。"
			},
			{
				name: "theme-color",
				content: "#110e0b"
			}
		],
		links: [
			{
				rel: "icon",
				type: "image/svg+xml",
				href: "/favicon.svg"
			},
			{
				rel: "stylesheet",
				href: styles_default
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600&family=Noto+Serif+TC:wght@600;700&display=swap"
			},
			{
				rel: "manifest",
				href: "/__grok/manifest.webmanifest"
			},
			{
				rel: "apple-touch-icon",
				href: "/__grok/icon-180.png"
			}
		]
	}),
	component: () => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("html", {
		lang: "zh-Hant",
		suppressHydrationWarning: true,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("head", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(HeadContent, {}) }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("body", { children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PreviewHostBridge, {}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(AuthProvider, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Outlet, {}) }),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scripts, {})
		] })]
	})
});
var $$splitComponentImporter = () => import("./routes-C6NgXJau.mjs");
var Route$9 = createFileRoute("/")({ component: lazyRouteComponent($$splitComponentImporter, "component") });
function officialLink(raw) {
	try {
		const parsed = new URL(raw);
		const host = parsed.hostname.toLowerCase();
		const pikpak = host.endsWith(".mypikpak.com") || host.endsWith(".mypikpak.net");
		return parsed.protocol === "https:" && pikpak && host.startsWith("dl-") && parsed.pathname.startsWith("/download") && parsed.searchParams.has("sign");
	} catch {
		return false;
	}
}
var Route$8 = createFileRoute("/api/download")({ server: { handlers: { GET: async ({ request }) => {
	const target = new URL(request.url).searchParams.get("u") ?? "";
	if (!officialLink(target)) return Response.json({
		ok: false,
		message: "這不是 PikPak 官方直鏈。"
	}, { status: 400 });
	const headers = new Headers();
	const range = request.headers.get("range") ?? "";
	if (/^bytes=\d+-\d*$/.test(range)) headers.set("range", range);
	let upstream;
	try {
		upstream = await fetch(target, {
			headers,
			redirect: "follow"
		});
	} catch {
		return Response.json({
			ok: false,
			message: "連不到官方直鏈。"
		}, { status: 502 });
	}
	const out = new Headers({ "cache-control": "no-store" });
	for (const key of [
		"content-type",
		"content-length",
		"content-range",
		"accept-ranges"
	]) {
		const value = upstream.headers.get(key);
		if (value) out.set(key, value);
	}
	if (!out.has("accept-ranges")) out.set("accept-ranges", "bytes");
	return new Response(upstream.body, {
		status: upstream.status,
		headers: out
	});
} } } });
var ALLOWED = [
	".mypikpak.com",
	".mypikpak.net",
	".mypikpak.me",
	".pikpak.me"
];
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:129.0) Gecko/20100101 Firefox/129.0";
var MIME = {
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	jfif: "image/jpeg",
	png: "image/png",
	gif: "image/gif",
	webp: "image/webp",
	bmp: "image/bmp",
	avif: "image/avif",
	heic: "image/heic",
	heif: "image/heif",
	tif: "image/tiff",
	tiff: "image/tiff"
};
function allowed(hostname) {
	const host = hostname.toLowerCase().replace(/\.$/, "");
	if (!host || host.includes(":") || /^\d+$/.test(host.replace(/\./g, ""))) return false;
	return ALLOWED.some((suffix) => host === suffix.slice(1) || host.endsWith(suffix));
}
function parseHttps(target) {
	let parsed;
	try {
		parsed = new URL(target);
	} catch {
		return null;
	}
	if (parsed.protocol !== "https:") return null;
	return parsed;
}
function privateHost(hostname) {
	const host = hostname.toLowerCase().replace(/\.$/, "");
	if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
	if (host === "0.0.0.0" || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.")) return true;
	const parts = host.split(".").map((part) => Number(part));
	return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255) && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
}
async function follow(target, init, hops = 0) {
	if (hops > 3) return new Response("too many redirects", { status: 502 });
	const parsed = parseHttps(target);
	if (!parsed || privateHost(parsed.hostname)) return new Response("host not allowed", { status: 400 });
	if (hops === 0 && !allowed(parsed.hostname)) return new Response("host not allowed", { status: 400 });
	const upstream = await fetch(parsed, {
		...init,
		redirect: "manual"
	});
	if (upstream.status >= 300 && upstream.status < 400) {
		const next = upstream.headers.get("location");
		if (!next) return new Response("bad redirect", { status: 502 });
		return follow(new URL(next, parsed).toString(), init, hops + 1);
	}
	return upstream;
}
var pikpakHeaders = {
	Referer: "https://mypikpak.com/",
	Origin: "https://mypikpak.com",
	"User-Agent": UA
};
async function proxyMedia(target, range) {
	const headers = {
		...pikpakHeaders,
		Accept: "*/*"
	};
	if (range) headers.Range = range;
	const upstream = await follow(target, { headers });
	if (!upstream.ok && upstream.status !== 206) return new Response("playback failed", { status: 502 });
	const type = upstream.headers.get("content-type") || "video/mp4";
	const out = new Headers();
	out.set("Content-Type", type.startsWith("application/octet-stream") ? "video/mp4" : type);
	out.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
	out.set("Cache-Control", "private, no-store");
	for (const name of ["content-length", "content-range"]) {
		const value = upstream.headers.get(name);
		if (value) out.set(name, value);
	}
	return new Response(upstream.body, {
		status: upstream.status,
		headers: out
	});
}
async function proxyThumb(target) {
	const upstream = await follow(target, {
		headers: {
			...pikpakHeaders,
			Accept: "image/avif,image/webp,image/*,*/*"
		},
		signal: AbortSignal.timeout(15e3)
	});
	const type = upstream.headers.get("content-type") ?? "";
	if (!upstream.ok) return new Response("not an image", { status: upstream.status || 404 });
	if (!(type.startsWith("image/") || type.includes("octet-stream") || type === "" || type.startsWith("binary/"))) return new Response("not an image", { status: 404 });
	return new Response(upstream.body, {
		status: 200,
		headers: {
			"Content-Type": type.startsWith("image/") ? type : "image/jpeg",
			"Cache-Control": "private, max-age=604800"
		}
	});
}
async function proxyPhoto(target, ext) {
	const upstream = await follow(target, { headers: {
		...pikpakHeaders,
		Accept: "image/avif,image/webp,image/*,*/*"
	} });
	if (!upstream.ok) return new Response("photo failed", { status: 502 });
	const upstreamType = upstream.headers.get("content-type") ?? "";
	const type = upstreamType.startsWith("image/") ? upstreamType : MIME[ext] || "image/jpeg";
	const out = new Headers();
	out.set("Content-Type", type);
	out.set("Cache-Control", "private, max-age=604800");
	const length = upstream.headers.get("content-length");
	if (length) out.set("Content-Length", length);
	return new Response(upstream.body, {
		status: 200,
		headers: out
	});
}
var Route$7 = createFileRoute("/api/media")({ server: { handlers: { GET: async ({ request }) => {
	const raw = new URL(request.url).searchParams.get("u") ?? "";
	if (!raw || raw.length > 8e3) return new Response("bad url", { status: 400 });
	try {
		return await proxyMedia(raw, request.headers.get("range") ?? "");
	} catch {
		return new Response("playback failed", { status: 502 });
	}
} } } });
var Route$6 = createFileRoute("/api/photo")({ server: { handlers: { GET: async ({ request }) => {
	const url = new URL(request.url);
	const raw = url.searchParams.get("u") ?? "";
	const ext = (url.searchParams.get("e") ?? "").toLowerCase().replace(/^\./, "");
	if (!raw || raw.length > 8e3) return new Response("bad url", { status: 400 });
	try {
		return await proxyPhoto(raw, ext);
	} catch {
		return new Response("photo failed", { status: 502 });
	}
} } } });
var Route$5 = createFileRoute("/api/play")({ server: { handlers: { POST: async () => {
	return Response.json({
		ok: false,
		message: "MPV 和 SVP 4 只在 Windows 版 Phoenix 裡。這個預覽可以用瀏覽器播放，或下載 Windows 版再用內建 MPV。"
	}, {
		status: 400,
		headers: { "Cache-Control": "no-store" }
	});
} } } });
var Route$4 = createFileRoute("/api/thumb")({ server: { handlers: { GET: async ({ request }) => {
	const raw = new URL(request.url).searchParams.get("u") ?? "";
	if (!raw || raw.length > 8e3) return new Response("bad url", { status: 400 });
	try {
		return await proxyThumb(raw);
	} catch {
		return new Response("thumb failed", { status: 502 });
	}
} } } });
var tools = [
	{
		name: "list_path",
		description: "列出網盤資料夾。path 用斜線分開資料夾名，例如 Collection/3D/AANiX。空字串是根目錄。不要把整句話當成路徑。",
		inputSchema: {
			type: "object",
			properties: { path: { type: "string" } },
			required: ["path"]
		}
	},
	{
		name: "search",
		description: "用短名稱搜尋網盤裡的資料夾或檔案。query 只能是名稱的一部分。",
		inputSchema: {
			type: "object",
			properties: { query: { type: "string" } },
			required: ["query"]
		}
	},
	{
		name: "rename",
		description: "重新命名一個檔案或資料夾。id 必須來自 list_path 或 search。先向用家確認再呼叫。",
		inputSchema: {
			type: "object",
			properties: {
				id: { type: "string" },
				name: { type: "string" }
			},
			required: ["id", "name"]
		}
	},
	{
		name: "move",
		description: "移動檔案或資料夾。parentId 空字串表示根目錄。一次最多 100 個。先向用家確認再呼叫。",
		inputSchema: {
			type: "object",
			properties: {
				ids: {
					type: "array",
					items: { type: "string" }
				},
				parentId: { type: "string" }
			},
			required: ["ids", "parentId"]
		}
	},
	{
		name: "copy",
		description: "複製檔案或資料夾到另一個資料夾。一次最多 100 個。先向用家確認再呼叫。",
		inputSchema: {
			type: "object",
			properties: {
				ids: {
					type: "array",
					items: { type: "string" }
				},
				parentId: { type: "string" }
			},
			required: ["ids", "parentId"]
		}
	},
	{
		name: "mkdir",
		description: "建立資料夾。parentId 空字串表示在根目錄建立。先向用家確認再呼叫。",
		inputSchema: {
			type: "object",
			properties: {
				parentId: { type: "string" },
				name: { type: "string" }
			},
			required: ["parentId", "name"]
		}
	},
	{
		name: "completed_uploads",
		description: "列出已經上傳完成的雲端任務。只回已完成的項目，包含檔名、檔案 id 和大小。用來偵測新上傳。",
		inputSchema: {
			type: "object",
			properties: {
				limit: { type: "number" },
				pageToken: { type: "string" }
			}
		}
	},
	{
		name: "trash",
		description: "把檔案或資料夾移到垃圾桶。這會刪除內容。先向用家確認再呼叫。一次最多 100 個。",
		inputSchema: {
			type: "object",
			properties: { ids: {
				type: "array",
				items: { type: "string" }
			} },
			required: ["ids"]
		}
	}
];
function foldName(value) {
	return value.toLowerCase().replace(/\s+/g, "").replace(/[瀨瀬]/g, "瀬").replace(/[戶戸]/g, "戸");
}
function cleanToken(value) {
	let token = value.trim();
	if (/^bearer\s+/i.test(token)) token = token.replace(/^bearer\s+/i, "").trim();
	try {
		const asUrl = new URL(token);
		const fromQuery = asUrl.searchParams.get("token");
		if (fromQuery) return fromQuery;
		const at = asUrl.pathname.indexOf("/mcp/");
		if (at >= 0) return decodeURIComponent(asUrl.pathname.slice(at + 5).replace(/\/+$/, ""));
	} catch {}
	return token;
}
function tokenFrom$1(request) {
	const header = request.headers.get("authorization") ?? "";
	const bearerMatch = /^Bearer\s+(\S+)/i.exec(header);
	if (bearerMatch) return cleanToken(bearerMatch[1]);
	const raw = header.trim();
	if (raw && !/\s/.test(raw)) return cleanToken(raw);
	const url = new URL(request.url);
	const fromQuery = url.searchParams.get("token");
	if (fromQuery) return cleanToken(fromQuery);
	const at = url.pathname.indexOf("/mcp/");
	if (at >= 0) {
		const rest = decodeURIComponent(url.pathname.slice(at + 5).replace(/\/+$/, ""));
		if (rest && !rest.includes("/")) return cleanToken(rest);
	}
	return "";
}
function cors(response) {
	response.headers.set("Access-Control-Allow-Origin", "*");
	response.headers.set("Access-Control-Allow-Headers", "authorization, content-type, accept, mcp-protocol-version, mcp-session-id");
	response.headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
	response.headers.set("Access-Control-Expose-Headers", "WWW-Authenticate");
	response.headers.set("Cache-Control", "no-store");
	return response;
}
function wantsStream(request) {
	const accept = request.headers.get("accept") ?? "";
	return accept.includes("text/event-stream") && !accept.includes("application/json");
}
function reply(request, body, status = 200) {
	const payload = JSON.stringify(body);
	if (wantsStream(request)) return cors(new Response(`event: message\ndata: ${payload}\n\n`, {
		status,
		headers: { "Content-Type": "text/event-stream; charset=utf-8" }
	}));
	return cors(new Response(payload, {
		status,
		headers: { "Content-Type": "application/json" }
	}));
}
function denied(request, id) {
	const response = reply(request, {
		jsonrpc: "2.0",
		id,
		error: {
			code: -32001,
			message: "需要通行碼。請在已發布的 Phoenix 裡產生，並放到 Authorization，或接在 /mcp/ 後面。"
		}
	}, 401);
	response.headers.set("WWW-Authenticate", "Bearer realm=\"pianxia\"");
	return response;
}
async function remember(link, creds) {
	if (creds) await storeLink(link, creds);
}
async function walk(link, path) {
	const parts = path.split(/[/／\n]/).map((part) => part.trim()).filter((part) => part && part.length <= 40 && !/[，。]/.test(part));
	let creds = link.creds;
	let parentId = "";
	for (const segment of parts) {
		const listed = await listFiles({
			creds,
			parentId,
			scope: "folder",
			pages: parentId ? 3 : 4,
			order: "name asc"
		});
		if (listed.creds) creds = listed.creds;
		if (!listed.ok) {
			await remember(link, creds);
			return { error: listed.message };
		}
		const folders = listed.files.filter((file) => file.kind === "drive#folder");
		const hit = folders.find((file) => foldName(file.name) === foldName(segment)) ?? folders.find((file) => foldName(file.name).includes(foldName(segment)));
		if (!hit) {
			await remember(link, creds);
			return { error: `找不到「${segment}」` };
		}
		parentId = hit.id;
	}
	const listed = await listFiles({
		creds,
		parentId,
		scope: "folder",
		pages: 2,
		order: "modified_time desc"
	});
	if (listed.creds) creds = listed.creds;
	await remember(link, creds);
	if (!listed.ok) return { error: listed.message };
	return { items: listed.files.slice(0, 80).map((file) => ({
		id: file.id,
		name: file.name,
		kind: file.kind === "drive#folder" ? "folder" : "file",
		height: file.height || 0
	})) };
}
function asArgs(value) {
	if (typeof value === "string") try {
		const parsed = JSON.parse(value);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
	} catch {
		return {};
	}
	if (value && typeof value === "object" && !Array.isArray(value)) return value;
	return {};
}
async function runTool(link, name, args) {
	if (name === "list_path") return walk(link, String(args.path ?? ""));
	if (name === "search") {
		const query = String(args.query ?? "").trim();
		if (!query || query.length > 40) return { error: "query 只能是短名稱。" };
		const listed = await listFiles({
			creds: link.creds,
			parentId: "",
			scope: "folder",
			pages: 2,
			anywhere: true,
			namePrefix: query
		});
		if (listed.creds) await remember(link, listed.creds);
		if (!listed.ok) return { error: listed.message };
		return { items: listed.files.slice(0, 40).map((file) => ({
			id: file.id,
			name: file.name,
			kind: file.kind === "drive#folder" ? "folder" : "file"
		})) };
	}
	if (name === "rename") {
		const result = await renameFile({
			creds: link.creds,
			fileId: String(args.id ?? ""),
			name: String(args.name ?? "")
		});
		if (result.creds) await remember(link, result.creds);
		return result.ok ? { ok: true } : { error: result.message };
	}
	const ids = Array.isArray(args.ids) ? args.ids.map(String).slice(0, 100) : [];
	if (name === "move" || name === "copy") {
		const parentId = String(args.parentId ?? "");
		const result = name === "move" ? await moveFiles({
			creds: link.creds,
			fileIds: ids,
			parentId
		}) : await copyFiles({
			creds: link.creds,
			fileIds: ids,
			parentId
		});
		if (result.creds) await remember(link, result.creds);
		return result.ok ? {
			ok: true,
			count: ids.length
		} : { error: result.message };
	}
	if (name === "mkdir") {
		const result = await createFolder({
			creds: link.creds,
			parentId: String(args.parentId ?? ""),
			name: String(args.name ?? "")
		});
		if (result.creds) await remember(link, result.creds);
		return result.ok ? {
			ok: true,
			id: result.id
		} : { error: result.message };
	}
	if (name === "completed_uploads") {
		const result = await listCompleted(link.creds, String(args.pageToken ?? ""), Number(args.limit) || 50);
		if (result.creds) await remember(link, result.creds);
		return result.ok ? {
			ok: true,
			count: result.items.length,
			nextPageToken: result.nextPageToken || "",
			items: result.items
		} : { error: result.message };
	}
	if (name === "trash") {
		const result = await trashFiles({
			creds: link.creds,
			fileIds: ids
		});
		if (result.creds) await remember(link, result.creds);
		return result.ok ? {
			ok: true,
			count: ids.length
		} : { error: result.message };
	}
	return { error: "沒有這個工具。" };
}
async function callRpc(rpc, link) {
	const id = rpc.id ?? null;
	const method = rpc.method ?? "";
	if (!method || method.startsWith("notifications/")) return null;
	if (method === "initialize") {
		const version = String(rpc.params?.protocolVersion ?? "2025-03-26");
		return {
			jsonrpc: "2.0",
			id,
			result: {
				protocolVersion: version === "2024-11-05" || version === "2025-03-26" || version === "2025-06-18" ? version : "2025-03-26",
				capabilities: { tools: { listChanged: false } },
				serverInfo: {
					name: "pianxia",
					version: "1.0.0"
				},
				instructions: "這是用家的 PikPak 網盤。先 list_path 或 search 取得 id。改名、移動、複製、建資料夾、丟進垃圾桶之前，先向用家確認。路徑只能是資料夾名，用斜線分開。"
			}
		};
	}
	if (method === "ping") return {
		jsonrpc: "2.0",
		id,
		result: {}
	};
	if (method === "tools/list") return {
		jsonrpc: "2.0",
		id,
		result: { tools }
	};
	if (method === "tools/call") {
		const params = rpc.params ?? {};
		const value = await runTool(link, String(params.name ?? ""), asArgs(params.arguments));
		const failed = Boolean(value && typeof value === "object" && "error" in value);
		return {
			jsonrpc: "2.0",
			id,
			result: {
				content: [{
					type: "text",
					text: JSON.stringify(value)
				}],
				isError: failed
			}
		};
	}
	return {
		jsonrpc: "2.0",
		id,
		error: {
			code: -32601,
			message: "不支援這個方法。"
		}
	};
}
function rpcId(body) {
	if (body && typeof body === "object" && !Array.isArray(body)) return body.id ?? null;
	return null;
}
async function handleMcp(request) {
	if (request.method === "OPTIONS") return cors(new Response(null, { status: 204 }));
	if (request.method === "GET") return cors(new Response(null, {
		status: 405,
		headers: { Allow: "POST, DELETE, OPTIONS" }
	}));
	if (request.method === "DELETE") return cors(new Response(null, { status: 204 }));
	if (request.method !== "POST") return cors(new Response("Method Not Allowed", { status: 405 }));
	let body;
	try {
		body = await request.json();
	} catch {
		return reply(request, {
			jsonrpc: "2.0",
			id: null,
			error: {
				code: -32700,
				message: "不是 JSON。"
			}
		}, 400);
	}
	let link = null;
	try {
		link = await openLink(tokenFrom$1(request));
	} catch {
		return reply(request, {
			jsonrpc: "2.0",
			id: rpcId(body),
			error: {
				code: -32e3,
				message: "通行碼庫暫時打不開。"
			}
		}, 500);
	}
	if (!link) return denied(request, rpcId(body));
	if (Array.isArray(body)) {
		const out = [];
		for (const item of body) {
			const result = await callRpc(item, link);
			if (result) out.push(result);
		}
		if (!out.length) return cors(new Response(null, { status: 202 }));
		return reply(request, out);
	}
	const result = await callRpc(body, link);
	if (!result) return cors(new Response(null, { status: 202 }));
	return reply(request, result);
}
var Route$3 = createFileRoute("/mcp/")({ server: { handlers: {
	GET: ({ request }) => handleMcp(request),
	POST: ({ request }) => handleMcp(request),
	DELETE: ({ request }) => handleMcp(request),
	OPTIONS: ({ request }) => handleMcp(request)
} } });
var Route$2 = createFileRoute("/mcp/$")({ server: { handlers: {
	GET: ({ request }) => handleMcp(request),
	POST: ({ request }) => handleMcp(request),
	DELETE: ({ request }) => handleMcp(request),
	OPTIONS: ({ request }) => handleMcp(request)
} } });
function withAppPrefix(path) {
	if (typeof window === "undefined") return path;
	const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
	if (!prefix) return path;
	const normalized = path.startsWith("/") ? path : `/${path}`;
	if (normalized === prefix || normalized.startsWith(`${prefix}/`)) return normalized;
	return `${prefix}${normalized}`;
}
var PART = 4194304;
function ossHost(ticket) {
	const endpoint = ticket.endpoint.replace(/^https?:\/\//, "").replace(/\/$/, "");
	return endpoint.startsWith(`${ticket.bucket}.`) ? endpoint : `${ticket.bucket}.${endpoint}`;
}
function objectPath(key) {
	return key.split("/").map(encodeURIComponent).join("/");
}
async function hmacSha1(secret, text) {
	const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {
		name: "HMAC",
		hash: "SHA-1"
	}, false, ["sign"]);
	const raw = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
	let binary = "";
	for (const byte of raw) binary += String.fromCharCode(byte);
	return btoa(binary);
}
async function signOss(ticket, method, contentType, date, subresource) {
	const stringToSign = `${method}\n\n${contentType}\n\n${`x-oss-date:${date}\nx-oss-security-token:${ticket.securityToken}\n`}${`/${ticket.bucket}/${ticket.key}${subresource ? `?${subresource}` : ""}`}`;
	const signature = await hmacSha1(ticket.accessKeySecret, stringToSign);
	return `OSS ${ticket.accessKeyId}:${signature}`;
}
function quoted(etag) {
	const clean = etag.trim();
	return clean.startsWith("\"") ? clean : `"${clean}"`;
}
async function ossFetch(ticket, method, subresource, body, contentType) {
	const date = (/* @__PURE__ */ new Date()).toUTCString();
	const auth = await signOss(ticket, method, contentType, date, subresource);
	const headers = new Headers();
	headers.set("x-oss-method", method);
	headers.set("x-oss-query", subresource);
	headers.set("x-oss-type", contentType);
	headers.set("x-oss-ticket", JSON.stringify(ticket));
	if (contentType) headers.set("content-type", contentType);
	const query = subresource ? `?${subresource}` : "";
	const url = `https://${ossHost(ticket)}/${objectPath(ticket.key)}${query}`;
	try {
		const directHeaders = new Headers();
		directHeaders.set("authorization", auth);
		directHeaders.set("x-oss-date", date);
		directHeaders.set("x-oss-security-token", ticket.securityToken);
		if (contentType) directHeaders.set("content-type", contentType);
		const direct = await fetch(url, {
			method,
			headers: directHeaders,
			body: body ?? void 0
		});
		const needsEtag = method === "PUT" && subresource.includes("partNumber=");
		if (direct.ok && (!needsEtag || direct.headers.get("etag"))) return direct;
	} catch {}
	const response = await fetch(withAppPrefix("/api/upload/oss"), {
		method: "POST",
		headers,
		body: body ?? /* @__PURE__ */ new Uint8Array()
	});
	if (!response.ok) {
		let message = "分片沒有送到雲端。";
		try {
			const data = await response.json();
			if (data.message) message = data.message;
		} catch {}
		throw new Error(message);
	}
	return response;
}
async function putOss(file, ticket, onProgress) {
	if (file.size <= PART) {
		if (!(await ossFetch(ticket, "PUT", "", file, "application/octet-stream")).ok) throw new Error("檔案沒有送到雲端。");
		onProgress?.(1);
		return;
	}
	const openedText = await (await ossFetch(ticket, "POST", "uploads", null, "")).text();
	const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(openedText)?.[1] ?? "";
	if (!uploadId) throw new Error("雲端沒有開始分片。");
	const parts = [];
	try {
		let number = 1;
		for (let offset = 0; offset < file.size; offset += PART) {
			const chunk = file.slice(offset, Math.min(file.size, offset + PART));
			const response = await ossFetch(ticket, "PUT", `partNumber=${number}&uploadId=${encodeURIComponent(uploadId)}`, chunk, "application/octet-stream");
			const etag = response.headers.get("etag") || response.headers.get("x-oss-etag") || "";
			if (!etag) throw new Error("分片沒有回傳校驗。");
			parts.push({
				number,
				etag: quoted(etag)
			});
			number += 1;
			onProgress?.(Math.min(1, (offset + chunk.size) / file.size));
		}
		const xml = `<?xml version="1.0" encoding="UTF-8"?><CompleteMultipartUpload>${parts.map((part) => `<Part><PartNumber>${part.number}</PartNumber><ETag>${part.etag}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
		await ossFetch(ticket, "POST", `uploadId=${encodeURIComponent(uploadId)}`, xml, "application/xml");
	} catch (error) {
		await ossFetch(ticket, "DELETE", `uploadId=${encodeURIComponent(uploadId)}`, null, "").catch(() => void 0);
		throw error;
	}
}
var MAX = 5242880;
function ticketFrom(raw) {
	if (!raw || raw.length > 12e3) return null;
	try {
		const row = JSON.parse(raw);
		const endpoint = String(row.endpoint || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
		const host = endpoint.startsWith(`${row.bucket}.`) ? endpoint.slice(row.bucket.length + 1) : endpoint;
		if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/i.test(row.bucket || "")) return null;
		if (!/(\.aliyuncs\.com|\.mypikpak\.net)$/i.test(host)) return null;
		if (!row.key || row.key.length > 1024 || row.key.includes("..")) return null;
		if (!row.accessKeyId || !row.accessKeySecret || !row.securityToken) return null;
		return {
			...row,
			endpoint: host
		};
	} catch {
		return null;
	}
}
var Route$1 = createFileRoute("/api/upload/oss")({ server: { handlers: { POST: async ({ request }) => {
	const ticket = ticketFrom(request.headers.get("x-oss-ticket") ?? "");
	const method = (request.headers.get("x-oss-method") ?? "").toUpperCase();
	const query = request.headers.get("x-oss-query") ?? "";
	const contentType = request.headers.get("x-oss-type") ?? "";
	if (!ticket || ![
		"PUT",
		"POST",
		"DELETE"
	].includes(method)) return Response.json({
		ok: false,
		message: "上傳參數不正確。"
	}, { status: 400 });
	if (query && !/^[A-Za-z0-9=&%._~-]*$/.test(query)) return Response.json({
		ok: false,
		message: "分片參數不正確。"
	}, { status: 400 });
	const body = await request.arrayBuffer();
	if (body.byteLength > MAX) return Response.json({
		ok: false,
		message: "這一片太大。"
	}, { status: 413 });
	const date = (/* @__PURE__ */ new Date()).toUTCString();
	const authorization = await signOss(ticket, method, contentType, date, query);
	const url = `https://${ticket.endpoint.startsWith(`${ticket.bucket}.`) ? ticket.endpoint : `${ticket.bucket}.${ticket.endpoint}`}/${ticket.key.split("/").map(encodeURIComponent).join("/")}${query ? `?${query}` : ""}`;
	let upstream;
	try {
		upstream = await fetch(url, {
			method,
			headers: {
				authorization,
				"x-oss-date": date,
				"x-oss-security-token": ticket.securityToken,
				...contentType ? { "content-type": contentType } : {}
			},
			body: method === "DELETE" || body.byteLength === 0 ? void 0 : body
		});
	} catch {
		return Response.json({
			ok: false,
			message: "連不到雲端儲存。"
		}, { status: 502 });
	}
	const payload = await upstream.arrayBuffer();
	if (!upstream.ok) return Response.json({
		ok: false,
		message: `雲端儲存拒絕了這一片（${upstream.status}）。`
	}, { status: 502 });
	return new Response(payload, {
		status: 200,
		headers: {
			etag: upstream.headers.get("etag") ?? "",
			"cache-control": "no-store"
		}
	});
} } } });
function tokenFrom(request) {
	const header = request.headers.get("authorization") ?? "";
	const bearer = /^Bearer\s+(\S+)/i.exec(header);
	if (bearer) return bearer[1];
	return new URL(request.url).searchParams.get("token") ?? "";
}
function credsFrom(request) {
	const raw = request.headers.get("x-creds");
	if (!raw || raw.length > 4e4) return null;
	try {
		const row = JSON.parse(raw);
		if (!row.accessToken || !row.refreshToken || !row.userId) return null;
		return row;
	} catch {
		return null;
	}
}
var Route = createFileRoute("/api/uploads/completed")({ server: { handlers: { GET: async ({ request }) => {
	const url = new URL(request.url);
	const limit = Number(url.searchParams.get("limit") ?? "50");
	const pageToken = url.searchParams.get("pageToken") ?? "";
	const token = tokenFrom(request);
	let creds = credsFrom(request);
	let link = null;
	if (!creds && token) {
		try {
			link = await openLink(token);
		} catch {
			link = null;
		}
		creds = link?.creds ?? null;
	}
	if (!creds) return Response.json({
		ok: false,
		message: "需要通行碼。請在 Phoenix 的官網 Grok 裡產生，再用 Authorization: Bearer 帶上。"
	}, {
		status: 401,
		headers: { "Cache-Control": "no-store" }
	});
	const result = await listCompleted(creds, pageToken, limit);
	if (link && result.creds) try {
		await storeLink(link, result.creds);
	} catch {}
	if (!result.ok) return Response.json({
		ok: false,
		message: result.message || "讀不到已完成的上傳。"
	}, {
		status: result.code === "auth" ? 401 : 502,
		headers: { "Cache-Control": "no-store" }
	});
	return Response.json({
		ok: true,
		count: result.items.length,
		nextPageToken: result.nextPageToken || "",
		items: result.items
	}, { headers: { "Cache-Control": "no-store" } });
} } } });
var IndexRoute = Route$9.update({
	id: "/",
	path: "/",
	getParentRoute: () => Route$10
});
var ApiDownloadRoute = Route$8.update({
	id: "/api/download",
	path: "/api/download",
	getParentRoute: () => Route$10
});
var ApiMediaRoute = Route$7.update({
	id: "/api/media",
	path: "/api/media",
	getParentRoute: () => Route$10
});
var ApiPhotoRoute = Route$6.update({
	id: "/api/photo",
	path: "/api/photo",
	getParentRoute: () => Route$10
});
var ApiPlayRoute = Route$5.update({
	id: "/api/play",
	path: "/api/play",
	getParentRoute: () => Route$10
});
var ApiThumbRoute = Route$4.update({
	id: "/api/thumb",
	path: "/api/thumb",
	getParentRoute: () => Route$10
});
var McpIndexRoute = Route$3.update({
	id: "/mcp/",
	path: "/mcp/",
	getParentRoute: () => Route$10
});
var rootRouteChildren = {
	IndexRoute,
	ApiDownloadRoute,
	ApiMediaRoute,
	ApiPhotoRoute,
	ApiPlayRoute,
	ApiThumbRoute,
	McpSplatRoute: Route$2.update({
		id: "/mcp/$",
		path: "/mcp/$",
		getParentRoute: () => Route$10
	}),
	McpIndexRoute,
	ApiUploadOssRoute: Route$1.update({
		id: "/api/upload/oss",
		path: "/api/upload/oss",
		getParentRoute: () => Route$10
	}),
	ApiUploadsCompletedRoute: Route.update({
		id: "/api/uploads/completed",
		path: "/api/uploads/completed",
		getParentRoute: () => Route$10
	})
};
var routeTree = Route$10._addFileChildren(rootRouteChildren)._addFileTypes();
var router_exports = /* @__PURE__ */ __exportAll({ getRouter: () => getRouter });
function getRouter() {
	return createRouter({
		routeTree,
		rewrite: previewPathRewrite(),
		defaultErrorComponent: AppErrorComponent
	});
}
//#endregion
export { putOss as n, withAppPrefix as r, router_exports as t };
