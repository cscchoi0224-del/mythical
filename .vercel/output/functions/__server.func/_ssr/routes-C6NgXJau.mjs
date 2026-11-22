import { o as __toESM } from "../_runtime.mjs";
import { b as require_jsx_runtime, q as require_react } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as TSS_SERVER_FUNCTION, r as getServerFnById, t as createServerFn } from "./ssr.mjs";
import { a as number, n as array, o as object, r as boolean, s as string, t as _enum } from "../_libs/zod.mjs";
import { A as FolderOpen, B as Bell, C as LoaderCircle, D as Forward, E as Image, F as ClipboardPaste, H as ArrowLeft, I as ChevronRight, L as ChevronLeft, M as Ellipsis, N as Download, O as Folder, P as Copy, R as Check, S as LogOut, T as KeyRound, U as Archive, V as BellOff, _ as Pencil, a as Tags, b as Menu, c as Shuffle, d as Search, f as Scissors, g as Pin, h as Play, i as Trash2, j as FolderInput, k as FolderPlus, l as Settings, m as RefreshCw, n as Upload, o as Sun, p as Reply, s as Star, t as X, u as Send, v as Paperclip, w as ListVideo, x as Magnet, y as Moon, z as CheckCheck } from "../_libs/lucide-react.mjs";
import { n as putOss, r as withAppPrefix } from "./router-D0vm1jRp.mjs";
import { t as clsx } from "../_libs/clsx.mjs";
import { t as twMerge } from "../_libs/tailwind-merge.mjs";
import { n as persist, r as create, t as createJSONStorage } from "../_libs/zustand.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-C6NgXJau.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function cn(...inputs) {
	return twMerge(clsx(inputs));
}
var sizeClass = {
	sm: "size-9 text-sm",
	md: "size-12 text-base",
	lg: "size-20 text-3xl"
};
var dotClass = {
	sm: "size-2.5",
	md: "size-3",
	lg: "size-4"
};
function Avatar({ name, size = "md", online = false, tone = "default" }) {
	const ch = [...name].find((c) => c.trim() && c !== "・" && c !== "·") ?? "霧";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
		className: cn("relative inline-grid shrink-0 place-items-center rounded-full font-semibold", tone === "inverse" ? "bg-call-ink text-call" : "bg-brass text-on-mint", sizeClass[size]),
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				"aria-hidden": "true",
				children: ch
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "sr-only",
				children: name
			}),
			online ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: cn("absolute right-0 bottom-0 rounded-full bg-mint ring-2 ring-panel", dotClass[size]),
				"aria-hidden": "true"
			}) : null
		]
	});
}
function ChimeraMark({ className }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", {
		viewBox: "0 0 66 64",
		className: cn("shrink-0", className),
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M26 38C24 46 22 54 25 60C27.2 60 28.4 57 28 50C30 54 31 58 33.4 60C35.6 60 36.4 56 35.2 49C40 50 48 50 52 46C54 54 56 58 58.4 58C60.6 56 58.6 50 56 44C58 40 56 34 48 34C40 32 32 34 26 38Z"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "18.5",
				cy: "33",
				r: "9.2",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "24.2",
				cy: "27.2",
				r: "4.2",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "15.2",
				cy: "24.2",
				r: "4.5",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "12.2",
				cy: "31",
				r: "4.3",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "16.5",
				cy: "40.2",
				r: "4.1",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "8.2",
				cy: "34.2",
				rx: "5.4",
				ry: "3.5",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M38 34c2-8 6-12 8-8 1 2 0 5-2 6-2 .6-4 1.2-6 2z"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "42",
				cy: "18",
				rx: "7.2",
				ry: "5.2",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ellipse", {
				cx: "35.2",
				cy: "18.6",
				rx: "4.2",
				ry: "2.8",
				fill: "currentColor"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M39 22.4 37.2 28.2 42.2 23.4Z"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "3.8",
				strokeLinecap: "round",
				d: "M40 14C37.5 7 33 4 36 1.2"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "3.8",
				strokeLinecap: "round",
				d: "M46 13.5C51 7 57.5 5 55 1"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "40.2",
				cy: "17.2",
				r: "1.2",
				className: "fill-ivory"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "none",
				stroke: "currentColor",
				strokeWidth: "4.6",
				strokeLinecap: "round",
				d: "M52 36C61 33 63 22 57 14"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M55.5 12.5c3.2-5.2 10-3.2 9.4 2-1.6 2.4-4.6 2.6-6.6.8-.6-1.6-1.6-2.2-2.8-2.8z"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				fill: "currentColor",
				d: "M61.4 12.6 64 9.8 61.6 13.4 64 16.6 60.8 14.2Z"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", {
				className: "fill-ivory",
				d: "M5.2 33.2c2-.9 5.4-.6 6.6 1.1-1.6 1.5-4.6 1.6-6.6-.2-.6-.5-.8-.8 0-.9z"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "16.2",
				cy: "32.2",
				r: "1.55",
				className: "fill-ivory"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", {
				cx: "59.4",
				cy: "13.4",
				r: "1.05",
				className: "fill-ivory"
			})
		]
	});
}
var useRealm = create()(persist((set, get) => ({
	realm: "phoenix",
	setRealm: (realm) => set({ realm }),
	toggle: () => set({ realm: get().realm === "phoenix" ? "chimera" : "phoenix" })
}), { name: "mythical-realm" }));
function RealmSwitch({ size = "bar" }) {
	const realm = useRealm((s) => s.realm);
	const toggle = useRealm((s) => s.toggle);
	const phoenix = realm === "phoenix";
	const name = phoenix ? "Phoenix" : "Chimera";
	const label = phoenix ? "Switch to Chimera" : "Switch to Phoenix";
	const icon = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.svg");
	if (size === "hero") return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: toggle,
		className: "block text-left",
		"aria-label": label,
		title: label,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
			src: icon,
			alt: "",
			className: "size-16 rounded-2xl"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "mt-6 block font-display text-6xl leading-none text-ivory",
			children: name
		})]
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: toggle,
		className: "flex min-w-0 items-center gap-2 rounded-lg text-left",
		"aria-label": label,
		title: label,
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
			src: icon,
			alt: "",
			className: "size-6 shrink-0 rounded-md"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "truncate font-display text-lg leading-tight text-ivory",
			children: name
		})]
	});
}
var DIRECTORY = [{
	id: "keung",
	title: "阿強",
	about: "朋友 · 還沒有對話",
	folder: "personal"
}, {
	id: "siu",
	title: "小滿",
	about: "夜跑小隊",
	folder: "personal"
}];
var MIN = 6e4;
var HOUR = 60 * MIN;
var seq = 0;
function uid(prefix = "m") {
	seq += 1;
	return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}
function clock(ts) {
	const d = new Date(ts);
	return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function dayStart(ts) {
	const d = new Date(ts);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
function dayKey(ts) {
	const d = new Date(ts);
	return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function dayLabel(ts, now = Date.now()) {
	const diff = Math.round((dayStart(now) - dayStart(ts)) / 864e5);
	if (diff <= 0) return "今天";
	if (diff === 1) return "昨天";
	const d = new Date(ts);
	return `${d.getMonth() + 1}月${d.getDate()}日`;
}
function listTime(ts, now = Date.now()) {
	const diff = Math.round((dayStart(now) - dayStart(ts)) / 864e5);
	if (diff <= 0) return clock(ts);
	if (diff === 1) return "昨天";
	if (diff < 7) return `週${"日一二三四五六"[new Date(ts).getDay()]}`;
	const d = new Date(ts);
	return `${d.getMonth() + 1}/${d.getDate()}`;
}
function formatDuration$1(seconds) {
	const s = Math.max(0, Math.round(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function barsFrom(seed, count = 22) {
	return Array.from({ length: count }, (_, i) => 28 + Math.round((Math.sin(seed * .37 + i * .85) * .5 + .5) * 72));
}
function text(chatId, id, from, body, at, extra) {
	return {
		id,
		chatId,
		from,
		text: body,
		at,
		kind: "text",
		reactions: [],
		status: "read",
		...extra
	};
}
function buildSeed(now = Date.now()) {
	return {
		chats: [
			{
				id: "qing",
				title: "林曉晴",
				kind: "dm",
				folder: "personal",
				members: [],
				pinned: true,
				muted: false,
				archived: false,
				unread: 2,
				draft: "",
				online: true,
				lastSeen: now - 2 * MIN,
				typing: false,
				about: "平面設計。正在改夜市海報。"
			},
			{
				id: "run",
				title: "夜跑小隊",
				kind: "group",
				folder: "personal",
				members: ["阿澤", "小滿"],
				pinned: false,
				muted: false,
				archived: false,
				unread: 2,
				draft: "",
				online: false,
				lastSeen: now,
				typing: false,
				about: "河濱來回。遲到的人請豆漿。"
			},
			{
				id: "client",
				title: "委託・南灣",
				kind: "dm",
				folder: "work",
				members: [],
				pinned: false,
				muted: false,
				archived: false,
				unread: 1,
				draft: "",
				online: false,
				lastSeen: now - 3 * HOUR,
				typing: false,
				about: "橱窗與小樣。下週二前要看。"
			},
			{
				id: "aze",
				title: "阿澤",
				kind: "dm",
				folder: "personal",
				members: [],
				pinned: false,
				muted: false,
				archived: false,
				unread: 0,
				draft: "週末河濱見",
				online: false,
				lastSeen: now - 40 * MIN,
				typing: false,
				about: "跑者。話不多。"
			},
			{
				id: "mom",
				title: "媽媽",
				kind: "dm",
				folder: "personal",
				members: [],
				pinned: false,
				muted: false,
				archived: false,
				unread: 0,
				draft: "",
				online: false,
				lastSeen: now - 5 * HOUR,
				typing: false,
				about: "家。湯在爐上。"
			},
			{
				id: "studio",
				title: "工作室・週會",
				kind: "group",
				folder: "work",
				members: [
					"周念",
					"老克",
					"阿晴"
				],
				pinned: false,
				muted: true,
				archived: false,
				unread: 3,
				draft: "",
				online: false,
				lastSeen: now,
				typing: false,
				about: "每週三中午對進度。"
			},
			{
				id: "board",
				title: "霧訊佈告",
				kind: "channel",
				folder: "personal",
				members: [],
				pinned: false,
				muted: false,
				archived: false,
				unread: 1,
				draft: "",
				online: false,
				lastSeen: now,
				typing: false,
				about: "使用備忘。這個頻道只讀。"
			},
			{
				id: "saved",
				title: "我的收藏",
				kind: "saved",
				folder: "personal",
				members: [],
				pinned: false,
				muted: false,
				archived: false,
				unread: 0,
				draft: "",
				online: false,
				lastSeen: now,
				typing: false,
				about: "只給自己看的備忘。"
			},
			{
				id: "book",
				title: "慢頁書店",
				kind: "dm",
				folder: "personal",
				members: [],
				pinned: false,
				muted: false,
				archived: true,
				unread: 0,
				draft: "",
				online: false,
				lastSeen: now - 5184e5,
				typing: false,
				about: "獨立書店。週二公休。"
			}
		],
		messages: {
			qing: [
				text("qing", "q1", "林曉晴", "主標我想換成「夜市以後」，會不會太靜？", now - 26 * HOUR),
				text("qing", "q2", "me", "靜比較耐看。上一版字滿到沒有路。", now - 25.5 * HOUR),
				text("qing", "q3", "林曉晴", "副標就用細黑體，顏色收成墨綠。", now - 25 * HOUR),
				text("qing", "q4", "me", "好。我把左右留白再拉開。", now - 24.4 * HOUR),
				text("qing", "q5", "林曉晴", "印刷廠星期五要檔，這次別再壓線。", now - 24 * HOUR),
				text("qing", "q6", "me", "出血我照 3mm 留。檔案晚上給你。", now - 23.5 * HOUR),
				text("qing", "q7", "林曉晴", "他們說銅版紙沒貨，改灰卡可以嗎？", now - 5 * HOUR),
				text("qing", "q8", "me", "灰卡更適合這個調。表面不要太亮。", now - 4.7 * HOUR),
				text("qing", "q9", "林曉晴", "那就灰卡，300g。", now - 4.5 * HOUR),
				text("qing", "q10", "me", "收到。我把色票一起放進資料夾。", now - 4.2 * HOUR),
				text("qing", "q11", "林曉晴", "色票用昨晚那組，別用螢幕上看起來的亮綠。", now - 80 * MIN, {
					replyId: "q10",
					reactions: [{
						icon: "heart",
						mine: true
					}]
				}),
				text("qing", "q12", "me", "知道，我會對著印刷樣。", now - 70 * MIN),
				text("qing", "q13", "林曉晴", "你今晚有空看一版嗎？", now - 18 * MIN),
				text("qing", "q14", "林曉晴", "未定稿我先放這，你直接在上面改就好。", now - 9 * MIN)
			],
			run: [
				text("run", "r1", "小滿", "今晚還跑嗎？天色看起來會晴。", now - 20 * HOUR),
				text("run", "r2", "阿澤", "我可以。鞋昨天到了。", now - 19.5 * HOUR),
				text("run", "r3", "me", "我把水帶上。", now - 19 * HOUR),
				text("run", "r4", "小滿", "今晚七點半，天水圍站集合？", now - 46 * MIN),
				text("run", "r5", "阿澤", "我可以，先到先伸展。", now - 40 * MIN),
				{
					id: "r6",
					chatId: "run",
					from: "小滿",
					text: "",
					at: now - 34 * MIN,
					kind: "voice",
					reactions: [],
					status: "read",
					voice: {
						seconds: 8,
						bars: barsFrom(8)
					}
				},
				text("run", "r7", "me", "語音我聽了。我晚十分鐘。", now - 28 * MIN),
				text("run", "r8", "小滿", "沒問題，我們在閘機等。", now - 12 * MIN),
				{
					id: "r9",
					chatId: "run",
					from: "阿澤",
					text: "",
					at: now - 8 * MIN,
					kind: "place",
					reactions: [],
					status: "read",
					place: {
						title: "天水圍站",
						detail: "輕鐵 · 出口 A 閘機"
					}
				},
				text("run", "r10", "小滿", "記得伸展，上次小腿緊。", now - 4 * MIN)
			],
			client: [
				text("client", "c1", "南灣", "橱窗海報可以沿用夜市那套字嗎？", now - 1728e5),
				text("client", "c2", "me", "可以，我會改成橫式，字再收一點。", now - 1728e5 + HOUR),
				{
					id: "c3",
					chatId: "client",
					from: "me",
					text: "",
					at: now - 26 * HOUR,
					kind: "file",
					reactions: [],
					status: "read",
					file: {
						name: "南灣橱窗-橫式.pdf",
						size: "2.4 MB"
					}
				},
				text("client", "c4", "南灣", "下週二前要看到小樣，淺底就可以。", now - 25 * MIN)
			],
			aze: [
				text("aze", "a1", "阿澤", "跑鞋到了，輕得有點不真實。", now - 30 * HOUR),
				text("aze", "a2", "me", "哪一雙？", now - 29 * HOUR),
				text("aze", "a3", "阿澤", "那雙灰的。週末試一下河濱。", now - 28 * HOUR),
				text("aze", "a4", "me", "行，我帶水。", now - 27.5 * HOUR)
			],
			mom: [
				text("mom", "o1", "媽媽", "今晚回來吃飯嗎？", now - 6 * HOUR),
				text("mom", "o2", "me", "回來，不用等太晚。", now - 5.6 * HOUR),
				text("mom", "o3", "媽媽", "有湯。慢慢走。", now - 5.4 * HOUR)
			],
			studio: [
				text("studio", "s1", "周念", "週三照舊十二點半，帶各自的進度。", now - 2592e5),
				text("studio", "s2", "老克", "南灣那件我還沒看到橫式。", now - 1728e5),
				text("studio", "s3", "阿晴", "色票我放在共用夾第二層。", now - 27 * HOUR),
				text("studio", "s4", "周念", "印刷報價晚點補上，先不要對外講日期。", now - 26 * HOUR),
				text("studio", "s5", "老克", "灰卡 300g 我跟廠確認過，有貨。", now - 6 * HOUR)
			],
			board: [
				text("board", "b1", "霧訊佈告", "霧訊把對話留在這部裝置。關掉再打開，還在。", now - 3456e5),
				text("board", "b2", "霧訊佈告", "點一下訊息，就能回覆、複製、轉發或刪除。", now - 2592e5),
				text("board", "b3", "霧訊佈告", "長按左邊的對話，可以置頂、靜音或封存。", now - 1728e5),
				text("board", "b4", "霧訊佈告", "麥克風可以留語音。這個頻道本身只讀。", now - 3 * HOUR)
			],
			saved: [text("saved", "v1", "me", "印刷：灰卡 300g，出血 3mm，色票對印刷樣。", now - 4 * HOUR), text("saved", "v2", "me", "夜跑：天水圍站閘機，遲到十分鐘，帶水。", now - 20 * MIN)],
			book: [text("book", "k1", "慢頁", "窗邊新到一批詩集，週二公休。", now - 7776e5), text("book", "k2", "me", "週四我過去坐一下。", now - 6912e5)]
		}
	};
}
var REPLIES = {
	qing: {
		from: "林曉晴",
		lines: [
			"我看完回你。",
			"這個方向對，字距再收一點。",
			"好，我標在檔案上。",
			"晚上前我回一版。"
		]
	},
	aze: {
		from: "阿澤",
		lines: [
			"收到。",
			"哈哈好。",
			"那我先過去。"
		]
	},
	mom: {
		from: "媽媽",
		lines: [
			"好。",
			"慢慢來，不用趕。",
			"記得吃東西。"
		]
	},
	run: {
		from: "小滿",
		lines: [
			"收到！",
			"那我們閘機等你。",
			"今天風不大。"
		]
	},
	client: {
		from: "南灣",
		lines: [
			"好的，麻煩你。",
			"小樣用淺底就可以。",
			"謝謝，我轉給店長。"
		]
	},
	studio: {
		from: "周念",
		lines: [
			"記下了。",
			"週會我補進文件。",
			"這個先不展開。"
		]
	},
	keung: {
		from: "阿強",
		lines: ["喔，看到了。", "好啊，約。"]
	},
	siu: {
		from: "小滿",
		lines: ["我在。", "今晚見。"]
	},
	book: {
		from: "慢頁",
		lines: ["歡迎再來坐。", "新到的詩集在窗邊。"]
	}
};
var seed = buildSeed();
var memoryStorage = {
	getItem: (name) => typeof window === "undefined" ? null : localStorage.getItem(name),
	setItem: (name, value) => {
		if (typeof window !== "undefined") localStorage.setItem(name, value);
	},
	removeItem: (name) => {
		if (typeof window !== "undefined") localStorage.removeItem(name);
	}
};
var replyTimers = /* @__PURE__ */ new Map();
var toastTimer;
function armToast() {
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => {
		useMist.setState({ toast: null });
	}, 1500);
}
function patchMessage(chatId, id, status) {
	const st = useMist.getState();
	const list = st.messages[chatId];
	if (!list?.some((m) => m.id === id)) return;
	useMist.setState({ messages: {
		...st.messages,
		[chatId]: list.map((m) => m.id === id ? {
			...m,
			status
		} : m)
	} });
}
function settle(chatId, id) {
	setTimeout(() => patchMessage(chatId, id, "sent"), 280);
	setTimeout(() => {
		if (!useMist.getState().readReceipts) return;
		patchMessage(chatId, id, "read");
	}, 720);
}
function deliverReply(chatId) {
	const pack = REPLIES[chatId];
	const st = useMist.getState();
	if (!pack || !st.chats.some((c) => c.id === chatId)) {
		useMist.setState({ chats: st.chats.map((c) => c.id === chatId ? {
			...c,
			typing: false
		} : c) });
		return;
	}
	const list = st.messages[chatId] ?? [];
	const line = pack.lines[list.length % pack.lines.length] ?? pack.lines[0] ?? "好。";
	const msg = {
		id: uid("m"),
		chatId,
		from: pack.from,
		text: line,
		at: Date.now(),
		kind: "text",
		reactions: [],
		status: "read"
	};
	const active = st.activeId === chatId;
	useMist.setState({
		messages: {
			...st.messages,
			[chatId]: [...list, msg]
		},
		chats: st.chats.map((c) => c.id === chatId ? {
			...c,
			typing: false,
			unread: active ? 0 : c.unread + 1
		} : c)
	});
}
function queueReply(chatId) {
	const prev = replyTimers.get(chatId);
	if (prev) clearTimeout(prev);
	const st = useMist.getState();
	const chat = st.chats.find((c) => c.id === chatId);
	if (!chat || chat.kind === "channel" || chat.kind === "saved" || !REPLIES[chatId]) return;
	useMist.setState({ chats: st.chats.map((c) => c.id === chatId ? {
		...c,
		typing: true
	} : c) });
	const delay = 900 + chatId.length % 4 * 120;
	replyTimers.set(chatId, setTimeout(() => {
		replyTimers.delete(chatId);
		deliverReply(chatId);
	}, delay));
}
var useMist = create()(persist((set, get) => {
	const flash = (text) => {
		set({ toast: text });
		armToast();
	};
	const append = (chatId, fields, clearDraft) => {
		const chat = get().chats.find((c) => c.id === chatId);
		if (!chat) return;
		if (chat.kind === "channel") {
			flash("這個頻道不能發言");
			return;
		}
		const reply = get().reply;
		const replyId = reply?.chatId === chatId ? reply.messageId : void 0;
		const msg = {
			id: uid("m"),
			chatId,
			from: "me",
			text: fields.text,
			at: Date.now(),
			kind: fields.kind,
			replyId,
			reactions: [],
			status: chat.kind === "saved" ? "read" : "sending",
			voice: fields.voice,
			file: fields.file,
			place: fields.place
		};
		const list = get().messages[chatId] ?? [];
		set({
			messages: {
				...get().messages,
				[chatId]: [...list, msg]
			},
			reply: replyId ? null : get().reply,
			attachOpen: false,
			chats: get().chats.map((c) => c.id === chatId && clearDraft ? {
				...c,
				draft: ""
			} : c)
		});
		if (chat.kind !== "saved") settle(chatId, msg.id);
		queueReply(chatId);
	};
	return {
		chats: seed.chats,
		messages: seed.messages,
		activeId: null,
		filter: "all",
		query: "",
		listMode: "inbox",
		theme: "dark",
		compact: false,
		readReceipts: true,
		showPreview: true,
		reply: null,
		chatMenuId: null,
		settingsOpen: false,
		newOpen: false,
		profileId: null,
		forward: null,
		attachOpen: false,
		call: null,
		focusTick: 0,
		toast: null,
		openChat: (id) => set({
			activeId: id,
			reply: get().reply?.chatId === id ? get().reply : null,
			chats: get().chats.map((c) => c.id === id ? {
				...c,
				unread: 0
			} : c)
		}),
		closeChat: () => set({
			activeId: null,
			reply: null
		}),
		setFilter: (filter) => set({ filter }),
		setQuery: (query) => set({ query }),
		setListMode: (listMode) => set({ listMode }),
		setDraft: (id, draft) => set({ chats: get().chats.map((c) => c.id === id ? {
			...c,
			draft
		} : c) }),
		setReply: (reply) => set({ reply }),
		sendText: (chatId) => {
			const text = get().chats.find((c) => c.id === chatId)?.draft.trim() ?? "";
			if (!text) return;
			append(chatId, {
				kind: "text",
				text
			}, true);
		},
		sendVoice: (chatId, seconds) => {
			const safe = Math.max(1, Math.min(60, Math.round(seconds)));
			append(chatId, {
				kind: "voice",
				text: "",
				voice: {
					seconds: safe,
					bars: barsFrom(safe + chatId.length)
				}
			}, false);
		},
		sendFile: (chatId) => append(chatId, {
			kind: "file",
			text: "",
			file: {
				name: "夜市海報-v3.pdf",
				size: "1.8 MB"
			}
		}, false),
		sendPlace: (chatId) => append(chatId, {
			kind: "place",
			text: "",
			place: {
				title: "天水圍站",
				detail: "輕鐵 · 出口 A"
			}
		}, false),
		toggleReaction: (chatId, messageId, icon) => {
			const list = get().messages[chatId] ?? [];
			set({ messages: {
				...get().messages,
				[chatId]: list.map((m) => {
					if (m.id !== messageId) return m;
					const has = m.reactions.some((r) => r.icon === icon);
					return {
						...m,
						reactions: has ? m.reactions.filter((r) => r.icon !== icon) : [...m.reactions, {
							icon,
							mine: true
						}]
					};
				})
			} });
		},
		deleteMessage: (chatId, messageId) => {
			const list = (get().messages[chatId] ?? []).filter((m) => m.id !== messageId);
			const reply = get().reply;
			set({
				messages: {
					...get().messages,
					[chatId]: list
				},
				reply: reply?.messageId === messageId ? null : reply
			});
			flash("已刪除");
		},
		forwardTo: (toChatId) => {
			const targetRef = get().forward;
			if (!targetRef) return;
			const src = (get().messages[targetRef.chatId] ?? []).find((m) => m.id === targetRef.messageId);
			const fromChat = get().chats.find((c) => c.id === targetRef.chatId);
			const to = get().chats.find((c) => c.id === toChatId);
			if (!src || !to) return;
			if (to.kind === "channel") {
				flash("不能轉發到頻道");
				return;
			}
			const msg = {
				...src,
				id: uid("m"),
				chatId: toChatId,
				from: "me",
				at: Date.now(),
				status: to.kind === "saved" ? "read" : "sending",
				replyId: void 0,
				reactions: [],
				forwarded: src.from === "me" ? fromChat?.title ?? "你" : src.from
			};
			const list = get().messages[toChatId] ?? [];
			set({
				messages: {
					...get().messages,
					[toChatId]: [...list, msg]
				},
				forward: null
			});
			if (to.kind !== "saved") settle(toChatId, msg.id);
			flash(`已轉發到${to.title}`);
		},
		togglePin: (id) => {
			const chat = get().chats.find((c) => c.id === id);
			if (!chat) return;
			const pinned = !chat.pinned;
			set({
				chatMenuId: null,
				chats: get().chats.map((c) => c.id === id ? {
					...c,
					pinned
				} : c)
			});
			flash(pinned ? "已置頂" : "已取消置頂");
		},
		toggleMute: (id) => {
			const chat = get().chats.find((c) => c.id === id);
			if (!chat) return;
			const muted = !chat.muted;
			set({
				chatMenuId: null,
				chats: get().chats.map((c) => c.id === id ? {
					...c,
					muted
				} : c)
			});
			flash(muted ? "已靜音" : "已取消靜音");
		},
		toggleArchive: (id) => {
			const chat = get().chats.find((c) => c.id === id);
			if (!chat) return;
			const archived = !chat.archived;
			set({
				chatMenuId: null,
				profileId: null,
				activeId: archived && get().activeId === id ? null : get().activeId,
				chats: get().chats.map((c) => c.id === id ? {
					...c,
					archived
				} : c)
			});
			flash(archived ? "已封存" : "已移出封存");
		},
		markUnread: (id) => set({
			chatMenuId: null,
			activeId: get().activeId === id ? null : get().activeId,
			chats: get().chats.map((c) => c.id === id ? {
				...c,
				unread: Math.max(1, c.unread)
			} : c)
		}),
		markRead: (id) => set({
			chatMenuId: null,
			chats: get().chats.map((c) => c.id === id ? {
				...c,
				unread: 0
			} : c)
		}),
		deleteChat: (id) => {
			const messages = { ...get().messages };
			delete messages[id];
			set({
				messages,
				chats: get().chats.filter((c) => c.id !== id),
				activeId: get().activeId === id ? null : get().activeId,
				chatMenuId: null,
				profileId: get().profileId === id ? null : get().profileId
			});
			flash("已刪除對話");
		},
		createChat: (id) => {
			if (get().chats.find((c) => c.id === id)) {
				get().openChat(id);
				set({ newOpen: false });
				return;
			}
			const person = DIRECTORY.find((p) => p.id === id);
			if (!person) return;
			const chat = {
				id: person.id,
				title: person.title,
				kind: "dm",
				folder: person.folder,
				members: [],
				pinned: false,
				muted: false,
				archived: false,
				unread: 0,
				draft: "",
				online: false,
				lastSeen: Date.now(),
				typing: false,
				about: person.about
			};
			set({
				chats: [chat, ...get().chats],
				messages: {
					...get().messages,
					[chat.id]: []
				},
				activeId: chat.id,
				newOpen: false,
				listMode: "inbox"
			});
		},
		setTheme: (theme) => set({ theme }),
		setCompact: (compact) => set({ compact }),
		setReadReceipts: (readReceipts) => set({ readReceipts }),
		setShowPreview: (showPreview) => set({ showPreview }),
		setChatMenu: (chatMenuId) => set({ chatMenuId }),
		setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
		setNewOpen: (newOpen) => set({ newOpen }),
		setProfileId: (profileId) => set({
			profileId,
			chatMenuId: null
		}),
		setForward: (forward) => set({ forward }),
		setAttachOpen: (attachOpen) => set({ attachOpen }),
		startCall: (chatId, kind) => set({ call: {
			chatId,
			kind
		} }),
		endCall: () => set({ call: null }),
		bumpFocus: () => set({ focusTick: get().focusTick + 1 }),
		closeTransient: () => set({
			settingsOpen: false,
			newOpen: false,
			chatMenuId: null,
			profileId: null,
			forward: null,
			attachOpen: false
		}),
		flash,
		resetDemo: () => {
			replyTimers.forEach((t) => clearTimeout(t));
			replyTimers.clear();
			const next = buildSeed(Date.now());
			set({
				chats: next.chats,
				messages: next.messages,
				activeId: null,
				filter: "all",
				query: "",
				listMode: "inbox",
				reply: null,
				chatMenuId: null,
				settingsOpen: false,
				newOpen: false,
				profileId: null,
				forward: null,
				attachOpen: false,
				call: null,
				toast: "已還原示範對話"
			});
			armToast();
		}
	};
}, {
	name: "mist-v1",
	skipHydration: true,
	storage: createJSONStorage(() => memoryStorage),
	partialize: (s) => ({
		chats: s.chats.map((c) => ({
			...c,
			typing: false
		})),
		messages: s.messages,
		theme: s.theme,
		compact: s.compact,
		readReceipts: s.readReceipts,
		showPreview: s.showPreview
	}),
	merge: (persisted, current) => {
		if (!persisted || typeof persisted !== "object") return current;
		const p = persisted;
		const chats = Array.isArray(p.chats) ? p.chats.map((c) => ({
			...c,
			typing: false
		})) : current.chats;
		const messages = p.messages && typeof p.messages === "object" ? p.messages : current.messages;
		return {
			...current,
			theme: p.theme === "dark" ? "dark" : p.theme === "light" ? "light" : current.theme,
			compact: typeof p.compact === "boolean" ? p.compact : current.compact,
			readReceipts: typeof p.readReceipts === "boolean" ? p.readReceipts : current.readReceipts,
			showPreview: typeof p.showPreview === "boolean" ? p.showPreview : current.showPreview,
			chats,
			messages
		};
	}
}));
var LOGIN_KEY = "pianxia-login";
function readLogin() {
	if (typeof localStorage === "undefined") return null;
	try {
		const raw = localStorage.getItem(LOGIN_KEY);
		if (!raw) return null;
		const row = JSON.parse(raw);
		if (!row.username || !row.password) return null;
		return {
			username: row.username,
			password: row.password
		};
	} catch {
		return null;
	}
}
function writeLogin(login) {
	localStorage.setItem(LOGIN_KEY, JSON.stringify(login));
}
function clearLogin() {
	if (typeof localStorage === "undefined") return;
	localStorage.removeItem(LOGIN_KEY);
}
var useShelf = create()(persist((set) => ({
	deviceId: "",
	username: "",
	creds: null,
	sorts: {},
	pins: [],
	theme: "dark",
	defaultSort: "new",
	cardSize: "lg",
	nvidiaSr: false,
	nvidiaHdr: false,
	openHdr: false,
	dlss5: false,
	dlaa: true,
	dlssNeural: true,
	dlssScale: "100",
	dlssPasses: "1",
	dlssStrength: "mid",
	dlssNetwork: "a",
	dlssMask: false,
	fullscreen: true,
	sharpen: "off",
	sharpenLevel: "mid",
	denoise: "off",
	denoiseLevel: "mid",
	deband: "mid",
	closeOnEnd: false,
	renderer: "gpu-next",
	gpuApi: "d3d11",
	scale: "sharp",
	shader: "off",
	pictureProfiles: [],
	activePicture: "",
	setDeviceId: (deviceId) => set({ deviceId }),
	setSession: (username, creds) => set({
		username,
		creds,
		deviceId: creds.deviceId
	}),
	setCreds: (creds) => set({ creds }),
	setFolderSort: (key, sort) => set((state) => ({ sorts: {
		...state.sorts,
		[key]: sort
	} })),
	setTheme: (theme) => set({ theme }),
	setDefaultSort: (defaultSort) => set({ defaultSort }),
	setCardSize: (cardSize) => set({ cardSize }),
	setNvidiaSr: (nvidiaSr) => set({ nvidiaSr }),
	setNvidiaHdr: (nvidiaHdr) => set({ nvidiaHdr }),
	setOpenHdr: (openHdr) => set({ openHdr }),
	setDlss5: (dlss5) => set({ dlss5 }),
	setDlaa: (dlaa) => set(dlaa ? {
		dlaa,
		dlssScale: "100"
	} : { dlaa }),
	setDlssNeural: (dlssNeural) => set({ dlssNeural }),
	setDlssScale: (dlssScale) => set(dlssScale === "100" ? { dlssScale } : {
		dlssScale,
		dlaa: false
	}),
	setDlssPasses: (dlssPasses) => set({ dlssPasses }),
	setDlssStrength: (dlssStrength) => set({ dlssStrength }),
	setDlssNetwork: (dlssNetwork) => set({ dlssNetwork }),
	setDlssMask: (dlssMask) => set({ dlssMask }),
	setFullscreen: (fullscreen) => set({ fullscreen }),
	setSharpen: (sharpen) => set({ sharpen }),
	setSharpenLevel: (sharpenLevel) => set({ sharpenLevel }),
	setDenoise: (denoise) => set({ denoise }),
	setDenoiseLevel: (denoiseLevel) => set({ denoiseLevel }),
	setDeband: (deband) => set({ deband }),
	setCloseOnEnd: (closeOnEnd) => set({ closeOnEnd }),
	setRenderer: (renderer) => set({ renderer }),
	setGpuApi: (gpuApi) => set({ gpuApi }),
	setScale: (scale) => set({ scale }),
	setShader: (shader) => set({ shader }),
	savePicture: (name) => set((state) => {
		const title = name.trim().slice(0, 40);
		if (!title) return state;
		const shot = pictureSnapshot(state);
		const found = state.pictureProfiles.find((item) => item.name === title);
		if (found) return {
			pictureProfiles: state.pictureProfiles.map((item) => item.id === found.id ? {
				...item,
				...shot,
				name: title
			} : item),
			activePicture: found.id
		};
		const id = `p${Date.now().toString(36)}`;
		return {
			pictureProfiles: [...state.pictureProfiles, {
				id,
				name: title,
				...shot
			}],
			activePicture: id
		};
	}),
	applyPicture: (id) => set((state) => {
		if (!id) return { activePicture: "" };
		const profile = state.pictureProfiles.find((item) => item.id === id);
		if (!profile) return { activePicture: "" };
		const { id: _id, name: _name, ...shot } = profile;
		return {
			...shot,
			activePicture: id
		};
	}),
	deletePicture: (id) => set((state) => ({
		pictureProfiles: state.pictureProfiles.filter((item) => item.id !== id),
		activePicture: state.activePicture === id ? "" : state.activePicture
	})),
	addPins: (incoming) => set((state) => {
		const next = state.pins.slice();
		for (const pin of incoming) {
			const index = next.findIndex((item) => item.id === pin.id);
			if (index >= 0) next[index] = pin;
			else next.push(pin);
		}
		return { pins: next };
	}),
	removePin: (id) => set((state) => ({ pins: state.pins.filter((pin) => pin.id !== id) })),
	renamePin: (id, name) => set((state) => ({ pins: state.pins.map((pin) => pin.id === id ? {
		...pin,
		name
	} : pin) })),
	expire: () => set({ creds: null }),
	logout: () => {
		clearLogin();
		set({
			creds: null,
			username: ""
		});
	}
}), {
	name: "pianxia",
	storage: createJSONStorage(() => localStorage),
	skipHydration: true,
	partialize: (state) => ({
		deviceId: state.deviceId,
		username: state.username,
		creds: state.creds,
		sorts: state.sorts,
		pins: state.pins,
		theme: state.theme,
		defaultSort: state.defaultSort,
		cardSize: state.cardSize,
		nvidiaSr: state.nvidiaSr,
		nvidiaHdr: state.nvidiaHdr,
		openHdr: state.openHdr,
		dlss5: state.dlss5,
		dlaa: state.dlaa,
		dlssNeural: state.dlssNeural,
		dlssScale: state.dlssScale,
		dlssPasses: state.dlssPasses,
		dlssStrength: state.dlssStrength,
		dlssNetwork: state.dlssNetwork,
		dlssMask: state.dlssMask,
		fullscreen: state.fullscreen,
		sharpen: state.sharpen,
		sharpenLevel: state.sharpenLevel,
		denoise: state.denoise,
		denoiseLevel: state.denoiseLevel,
		deband: state.deband,
		closeOnEnd: state.closeOnEnd,
		renderer: state.renderer,
		gpuApi: state.gpuApi,
		scale: state.scale,
		shader: state.shader,
		pictureProfiles: state.pictureProfiles,
		activePicture: state.activePicture
	})
}));
function pictureSnapshot(state) {
	return {
		nvidiaSr: state.nvidiaSr,
		nvidiaHdr: state.nvidiaHdr,
		openHdr: state.openHdr,
		dlss5: state.dlss5,
		dlaa: state.dlaa,
		dlssNeural: state.dlssNeural,
		dlssScale: state.dlssScale,
		dlssPasses: state.dlssPasses,
		dlssStrength: state.dlssStrength,
		dlssNetwork: state.dlssNetwork,
		dlssMask: state.dlssMask,
		fullscreen: state.fullscreen,
		sharpen: state.sharpen,
		sharpenLevel: state.sharpenLevel,
		denoise: state.denoise,
		denoiseLevel: state.denoiseLevel,
		deband: state.deband,
		closeOnEnd: state.closeOnEnd,
		renderer: state.renderer,
		gpuApi: state.gpuApi,
		scale: state.scale,
		shader: state.shader
	};
}
function picturePayload() {
	const shot = pictureSnapshot(useShelf.getState());
	return {
		...shot,
		superResolution: shot.nvidiaSr,
		hdr: shot.nvidiaHdr
	};
}
var CREDS_KEY = "mist-tg-creds";
var SESSION_KEY = "mist-tg-session";
var client = null;
var credSig = "";
var dialogs = /* @__PURE__ */ new Map();
var rawMessages = /* @__PURE__ */ new Map();
var blobUrls = /* @__PURE__ */ new Map();
var inflightMedia = /* @__PURE__ */ new Map();
function clearMediaCache() {
	rawMessages.clear();
	inflightMedia.clear();
	for (const url of blobUrls.values()) URL.revokeObjectURL(url);
	blobUrls.clear();
}
function loadCreds() {
	try {
		const raw = localStorage.getItem(CREDS_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw);
		if (!parsed.apiId || !parsed.apiHash) return null;
		return parsed;
	} catch {
		return null;
	}
}
function saveCreds(creds) {
	localStorage.setItem(CREDS_KEY, JSON.stringify(creds));
}
function humanize(err) {
	const coded = err;
	const msg = `${coded.errorMessage ?? ""} ${coded.message ?? ""}`.trim() || String(err);
	if (/API_ID_INVALID|API_ID_PUBLISHED_FLOOD/.test(msg)) return "api_id 或 api_hash 不對。到 my.telegram.org 核對。";
	if (/PHONE_NUMBER_INVALID|PHONE_NUMBER_BANNED/.test(msg)) return "電話號碼格式不對，要連國碼，例如 +852。";
	if (/PHONE_CODE_INVALID|PHONE_CODE_EMPTY/.test(msg)) return "驗證碼不對，請再輸入。";
	if (/PHONE_CODE_EXPIRED/.test(msg)) return "驗證碼過期了，請重新取得。";
	if (/PASSWORD_HASH_INVALID|Password is empty/.test(msg)) return "兩步驗證密碼不對。";
	if (/No account is registered/.test(msg)) return "這個號碼還沒有 Telegram 帳號。";
	if (/payment to send the login code|SentCodePaymentRequired/.test(msg)) return "這個號碼要官方 App 才能收驗證碼。";
	if (/login email/.test(msg)) return "這個帳號要先在官方 App 設定登入電郵。";
	if (/AUTH_USER_CANCEL/.test(msg)) return "登入已取消。";
	const flood = msg.match(/FLOOD_WAIT_(\d+)/) ?? msg.match(/A wait of (\d+) seconds/);
	if (flood) return `操作太密，請等 ${flood[1]} 秒。`;
	if (/TIMEOUT|timeout|WebSocket|CONNECTION|Not connected|network/i.test(msg)) return "連不上 Telegram。檢查網絡後再試。";
	return msg || "連線失敗";
}
function ms(n) {
	if (!n) return 0;
	return n > 0xe8d4a51000 ? n : n * 1e3;
}
function peerKey(peer) {
	if (!peer) return "";
	if (peer.channelId) return `-100${peer.channelId.toString()}`;
	if (peer.chatId) return `-${peer.chatId.toString()}`;
	if (peer.userId) return peer.userId.toString();
	return "";
}
function rowKey(d) {
	return d.id?.toString() ?? "";
}
function classify(m) {
	const attrs = m.media?.document?.attributes ?? [];
	const mime = m.media?.document?.mimeType ?? "";
	const cls = m.media?.className ?? "";
	if (attrs.some((a) => a.className === "DocumentAttributeSticker")) return {
		label: "貼圖",
		visual: ""
	};
	if (attrs.some((a) => a.className === "DocumentAttributeAudio" && a.voice)) return {
		label: "語音訊息",
		visual: ""
	};
	if (attrs.some((a) => a.className === "DocumentAttributeAnimated") || mime === "image/gif") return {
		label: "動畫",
		visual: "animation"
	};
	const video = attrs.find((a) => a.className === "DocumentAttributeVideo");
	if (video || mime.startsWith("video/")) return {
		label: video?.roundMessage ? "視訊訊息" : "影片",
		visual: "video",
		seconds: typeof video?.duration === "number" ? video.duration : void 0
	};
	if (cls.includes("Photo") || mime.startsWith("image/")) return {
		label: "相片",
		visual: "photo"
	};
	if (cls.includes("Document")) return {
		label: "檔案",
		visual: ""
	};
	if (cls.includes("Geo") || cls.includes("Venue")) return {
		label: "位置",
		visual: ""
	};
	if (m.action) return {
		label: "服務訊息",
		visual: ""
	};
	if (m.media) return {
		label: "附件",
		visual: ""
	};
	return {
		label: "",
		visual: ""
	};
}
function mediaLabel(m) {
	return classify(m).label;
}
function senderName(m) {
	if (m.out) return "me";
	const s = m.sender;
	if (s?.firstName) return [s.firstName, s.lastName].filter(Boolean).join(" ");
	if (s?.title) return s.title;
	return "";
}
function mapMessage(m, fallback = "") {
	const text = (m.message || "").trim();
	const info = classify(m);
	return {
		id: m.id,
		out: Boolean(m.out),
		from: senderName(m) || fallback,
		text,
		media: info.label,
		visual: info.visual,
		seconds: info.seconds,
		date: ms(m.date),
		replyId: m.replyTo?.replyToMsgId
	};
}
function stash(key, m) {
	if (key && m?.id) rawMessages.set(`${key}:${m.id}`, m);
}
function mapStored(key, m, fallback = "") {
	stash(key, m);
	return mapMessage(m, fallback);
}
function mapDialog(d) {
	const msg = d.message;
	const text = msg ? (msg.message || "").trim() : "";
	const media = msg && !text ? mediaLabel(msg) : "";
	const who = msg && !msg.out && d.isGroup ? senderName(msg) : "";
	const body = text || media;
	const preview = body ? msg?.out ? `你：${body}` : who ? `${who}：${body}` : body : "尚未有訊息";
	const muteUntil = d.dialog?.notifySettings?.muteUntil ?? 0;
	const entity = d.entity;
	return {
		key: rowKey(d),
		title: d.title || d.name || "未命名",
		preview,
		unread: d.unreadCount || 0,
		pinned: Boolean(d.pinned),
		muted: muteUntil > Math.floor(Date.now() / 1e3),
		archived: Boolean(d.archived),
		kind: d.isGroup ? "group" : d.isChannel ? "channel" : "dm",
		date: ms(d.date ?? msg?.date),
		online: d.isUser && entity?.status?.className === "UserStatusOnline"
	};
}
async function libs() {
	const [{ TelegramClient }, { StringSession }, events] = await Promise.all([
		import("../_libs/teleproto.mjs").then((n) => /* @__PURE__ */ __toESM(n.t())),
		import("../_libs/teleproto.mjs").then((n) => /* @__PURE__ */ __toESM(n.n())),
		import("../_libs/teleproto.mjs").then((n) => /* @__PURE__ */ __toESM(n.r()))
	]);
	return {
		TelegramClient,
		StringSession,
		NewMessage: events.NewMessage
	};
}
var opening$2 = null;
async function ensure(creds) {
	const sig = `${creds.apiId}:${creds.apiHash}`;
	if (client && credSig === sig) return client;
	if (opening$2) return opening$2;
	opening$2 = (async () => {
		if (client) {
			try {
				await client.disconnect();
			} catch {}
			client = null;
			dialogs.clear();
			clearMediaCache();
		}
		const { TelegramClient, StringSession } = await libs();
		client = new TelegramClient(new StringSession(localStorage.getItem(SESSION_KEY) ?? ""), creds.apiId, creds.apiHash, {
			connectionRetries: 4,
			timeout: 12,
			deviceModel: "奇美拉",
			systemVersion: "web",
			appVersion: "1.0"
		});
		credSig = sig;
		return client;
	})();
	try {
		return await opening$2;
	} finally {
		opening$2 = null;
	}
}
function persistSession() {
	if (!client) return;
	const saved = client.session.save();
	if (typeof saved === "string" && saved) localStorage.setItem(SESSION_KEY, saved);
}
async function restore(creds) {
	const c = await ensure(creds);
	await c.connect();
	if (!await c.checkAuthorization()) return false;
	const me = await c.getMe();
	String(me.id ?? "");
	persistSession();
	return true;
}
function retryable(err) {
	const coded = err;
	const msg = `${coded.errorMessage ?? ""} ${coded.message ?? ""}`;
	return /PHONE_CODE_INVALID|PASSWORD_HASH_INVALID/.test(msg);
}
function codeDetail(viaApp, info) {
	const kind = info?.type;
	if (kind === "sms") return "驗證碼已用短訊寄出";
	if (kind === "call") return "Telegram 會打電話讀出驗證碼";
	if (kind === "email") return "驗證碼已寄到登入電郵";
	if (kind === "app" || viaApp) return "驗證碼已發到 Telegram 應用程式";
	return "請輸入 Telegram 發來的驗證碼";
}
async function login(creds, phone, ask) {
	saveCreds({
		...creds,
		phone
	});
	const c = await ensure(creds);
	try {
		await c.start({
			phoneNumber: phone,
			phoneCode: (viaApp, info) => ask.onCode(codeDetail(Boolean(viaApp), info)),
			password: (hint) => ask.onPassword(hint),
			onError: async (err) => {
				ask.onError(err);
				return !retryable(err);
			}
		});
	} catch (err) {
		try {
			await c.disconnect();
		} catch {}
		if (client === c) {
			client = null;
			credSig = "";
		}
		throw err;
	}
	const me = await c.getMe();
	String(me.id ?? "");
	persistSession();
}
async function loadDialogs(archived = false) {
	if (!client) return [];
	const list = await client.getDialogs({
		limit: archived ? 40 : 80,
		archived
	});
	const rows = [];
	for (const item of list) {
		const d = item;
		d.archived = archived;
		const row = mapDialog(d);
		dialogs.set(row.key, d);
		rows.push(row);
	}
	return rows;
}
async function loadMessages(key, offsetId) {
	const d = dialogs.get(key);
	if (!client || !d) return [];
	const list = await client.getMessages(d.inputEntity, {
		limit: 40,
		...offsetId ? { offsetId } : {}
	});
	const title = d.title || d.name || "";
	return [...list].reverse().map((m) => mapStored(key, m, title));
}
async function sendText(key, text, replyId) {
	const d = dialogs.get(key);
	if (!client || !d) throw new Error("對話不在了");
	const sent = await client.sendMessage(d.inputEntity, {
		message: text,
		...replyId ? { replyTo: replyId } : {}
	});
	persistSession();
	return mapStored(key, sent, "me");
}
async function sendFile(key, file, caption) {
	const d = dialogs.get(key);
	if (!client || !d) throw new Error("對話不在了");
	const sent = await client.sendFile(d.inputEntity, {
		file,
		caption: caption || void 0
	});
	persistSession();
	return mapStored(key, sent, "me");
}
async function markRead(key) {
	const d = dialogs.get(key);
	if (!d) return;
	try {
		await d.markAsRead();
	} catch {}
}
async function togglePin(key) {
	const d = dialogs.get(key);
	if (!d) return;
	await d.pin(!d.pinned);
	d.pinned = !d.pinned;
}
async function toggleArchive(key) {
	const d = dialogs.get(key);
	if (!d) return;
	if (d.archived) await d.unarchive();
	else await d.archive();
	d.archived = !d.archived;
}
async function toggleMute(key, muted) {
	const d = dialogs.get(key);
	if (!client || !d) return;
	await client.updateNotifySettings(d.inputEntity, { muteUntil: muted ? 0 : 2147483647 });
}
async function forwardMessage(fromKey, messageId, toKey) {
	const from = dialogs.get(fromKey);
	const to = dialogs.get(toKey);
	if (!client || !from || !to) throw new Error("不能轉發");
	await client.forwardMessages(to.inputEntity, {
		messages: [messageId],
		fromPeer: from.inputEntity
	});
}
async function removeMessage(key, messageId) {
	const d = dialogs.get(key);
	if (!client || !d) return;
	await client.deleteMessages(d.inputEntity, [messageId], { revoke: true });
}
function messageKey(m) {
	return peerKey(m.peerId);
}
function fileBytes(m) {
	const size = m.media?.document?.size;
	if (typeof size === "number") return size;
	if (size && typeof size.toString === "function") {
		const n = Number(size.toString());
		return Number.isFinite(n) ? n : 0;
	}
	return 0;
}
function posterIndex(m) {
	const thumbs = m.media?.document?.thumbs ?? [];
	const score = (t) => t.size ?? ((t.w ?? 0) * (t.h ?? 0) || (t.bytes?.length ?? 0));
	const indexed = thumbs.map((t, index) => ({
		t,
		index,
		score: score(t)
	})).sort((a, b) => a.score - b.score || a.index - b.index).filter((item) => item.t.className !== "PhotoPathSize");
	const stills = indexed.filter((item) => item.t.className !== "VideoSize");
	if (!stills.length) return void 0;
	return indexed.indexOf(stills[stills.length - 1]);
}
function mimeFor(m, mode) {
	const mime = m.media?.document?.mimeType ?? "";
	if (mode === "video") return mime.startsWith("video/") ? mime : "video/mp4";
	if (mode === "image" && mime.startsWith("image/")) return mime;
	return "image/jpeg";
}
function bytesToUrl(data, mime) {
	if (!data || typeof data === "string") return null;
	const view = data;
	if (!view.byteLength) return null;
	const copy = new Uint8Array(view.byteLength);
	copy.set(view);
	return URL.createObjectURL(new Blob([copy], { type: mime }));
}
function mediaObjectUrl(key, id, mode, onProgress) {
	const cacheKey = `${key}:${id}:${mode}`;
	const hit = blobUrls.get(cacheKey);
	if (hit) return Promise.resolve(hit);
	const pending = inflightMedia.get(cacheKey);
	if (pending) return pending;
	const job = fetchMedia(key, id, mode, onProgress).then((url) => {
		inflightMedia.delete(cacheKey);
		if (url) blobUrls.set(cacheKey, url);
		return url;
	}, (err) => {
		inflightMedia.delete(cacheKey);
		throw err;
	});
	inflightMedia.set(cacheKey, job);
	return job;
}
async function fetchMedia(key, id, mode, onProgress) {
	const raw = rawMessages.get(`${key}:${id}`);
	if (!client || !raw?.media) return null;
	let thumb;
	let asPoster = mode === "poster";
	if (mode === "poster" || mode === "image" && fileBytes(raw) > 12e6) {
		thumb = posterIndex(raw);
		if (mode === "poster" && thumb === void 0) return null;
		asPoster = thumb !== void 0;
	}
	return bytesToUrl(await client.downloadMedia(raw, {
		...thumb !== void 0 ? { thumb } : {},
		progressCallback: onProgress ? (downloaded, total) => {
			const whole = Number(total);
			const got = Number(downloaded);
			if (whole > 0) onProgress(Math.min(1, got / whole));
		} : void 0
	}), mimeFor(raw, asPoster ? "poster" : mode));
}
async function listen(onMessage) {
	if (!client) return () => {};
	const { NewMessage } = await libs();
	const builder = new NewMessage({});
	const handler = (event) => {
		const key = messageKey(event.message);
		if (!key) return;
		const cached = dialogs.get(key);
		const title = cached?.title || cached?.name || "";
		onMessage(key, mapStored(key, event.message, title));
	};
	client.addEventHandler(handler, builder);
	return () => {
		client?.removeEventHandler(handler, builder);
	};
}
async function whoAmI() {
	if (!client) return "";
	const me = await client.getMe();
	return [me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || "已登入";
}
async function logout(forgetCreds = false) {
	try {
		await client?.logOut();
	} catch {
		try {
			await client?.disconnect();
		} catch {}
	}
	client = null;
	credSig = "";
	dialogs.clear();
	clearMediaCache();
	localStorage.removeItem(SESSION_KEY);
	if (forgetCreds) localStorage.removeItem(CREDS_KEY);
}
var FOLDERS = [
	{
		id: "all",
		label: "全部"
	},
	{
		id: "dm",
		label: "個人"
	},
	{
		id: "group",
		label: "群組"
	},
	{
		id: "channel",
		label: "頻道"
	}
];
function savedCreds() {
	if (typeof window === "undefined") return null;
	return loadCreds();
}
function hasSession() {
	return typeof window !== "undefined" && Boolean(localStorage.getItem("mist-tg-session"));
}
function sortRows(list) {
	return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.date - a.date);
}
function bodyOf(msg) {
	return msg.text || msg.media || "訊息";
}
function AccountApp() {
	const theme = useMist((s) => s.theme);
	const setTheme = useMist((s) => s.setTheme);
	const compact = useMist((s) => s.compact);
	const setCompact = useMist((s) => s.setCompact);
	const showPreview = useMist((s) => s.showPreview);
	const setShowPreview = useMist((s) => s.setShowPreview);
	const initial = savedCreds();
	const [gate, setGate] = (0, import_react.useState)(() => initial && hasSession() ? "checking" : "auth");
	const [apiId, setApiId] = (0, import_react.useState)(initial ? String(initial.apiId) : "");
	const [apiHash, setApiHash] = (0, import_react.useState)(initial?.apiHash ?? "");
	const [phone, setPhone] = (0, import_react.useState)(initial?.phone ?? "");
	const [step, setStep] = (0, import_react.useState)("form");
	const [code, setCode] = (0, import_react.useState)("");
	const [password, setPassword] = (0, import_react.useState)("");
	const [codeHelp, setCodeHelp] = (0, import_react.useState)("請輸入 Telegram 發來的驗證碼");
	const [hint, setHint] = (0, import_react.useState)("");
	const [error, setError] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const wait = (0, import_react.useRef)(null);
	const surfaced = (0, import_react.useRef)(false);
	const [me, setMe] = (0, import_react.useState)("");
	const [rows, setRows] = (0, import_react.useState)([]);
	const [archived, setArchived] = (0, import_react.useState)([]);
	const [synced, setSynced] = (0, import_react.useState)(false);
	const [listError, setListError] = (0, import_react.useState)("");
	const [mode, setMode] = (0, import_react.useState)("inbox");
	const [folder, setFolder] = (0, import_react.useState)("all");
	const [query, setQuery] = (0, import_react.useState)("");
	const [active, setActive] = (0, import_react.useState)(null);
	const [cache, setCache] = (0, import_react.useState)({});
	const [olderDone, setOlderDone] = (0, import_react.useState)({});
	const [threadError, setThreadError] = (0, import_react.useState)("");
	const [pendingKey, setPendingKey] = (0, import_react.useState)(null);
	const [settings, setSettings] = (0, import_react.useState)(false);
	const [menuKey, setMenuKey] = (0, import_react.useState)(null);
	const [toast, setToast] = (0, import_react.useState)("");
	const [confirmOut, setConfirmOut] = (0, import_react.useState)(false);
	const history = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const rowsRef = (0, import_react.useRef)(rows);
	const archRef = (0, import_react.useRef)(archived);
	const activeRef = (0, import_react.useRef)(active);
	rowsRef.current = rows;
	archRef.current = archived;
	activeRef.current = active;
	(0, import_react.useLayoutEffect)(() => {
		useMist.persist.rehydrate();
	}, []);
	(0, import_react.useEffect)(() => {
		if (!toast) return;
		const id = window.setTimeout(() => setToast(""), 1600);
		return () => window.clearTimeout(id);
	}, [toast]);
	(0, import_react.useEffect)(() => {
		const creds = loadCreds();
		if (!creds) return;
		setApiId((value) => value || String(creds.apiId));
		setApiHash((value) => value || creds.apiHash);
		setPhone((value) => value || creds.phone || "");
	}, []);
	(0, import_react.useEffect)(() => {
		const id = Number(apiId.trim());
		const hash = apiHash.trim();
		if (!Number.isInteger(id) || id <= 0 || hash.length < 16) return;
		saveCreds({
			apiId: id,
			apiHash: hash,
			phone: phone.replace(/[\s-]/g, "") || void 0
		});
	}, [
		apiId,
		apiHash,
		phone
	]);
	const reload = async () => {
		const [inbox, arch] = await Promise.all([loadDialogs(false), loadDialogs(true).catch(() => [])]);
		setRows(inbox);
		setArchived(arch);
		setSynced(true);
		setListError("");
	};
	(0, import_react.useEffect)(() => {
		if (gate !== "checking") return;
		const creds = loadCreds();
		if (!creds || !hasSession()) {
			setGate("auth");
			return;
		}
		let dead = false;
		restore(creds).then((ok) => {
			if (!dead) setGate(ok ? "ready" : "auth");
		}).catch((err) => {
			if (dead) return;
			setError(humanize(err));
			setGate("auth");
		});
		return () => {
			dead = true;
		};
	}, [gate]);
	(0, import_react.useEffect)(() => {
		if (gate !== "ready") return;
		let dead = false;
		reload().catch((err) => {
			if (!dead) setListError(humanize(err));
		});
		whoAmI().then((name) => {
			if (!dead && name) setMe(name);
		});
		return () => {
			dead = true;
		};
	}, [gate]);
	const refreshTimer = (0, import_react.useRef)(null);
	const scheduleRefresh = () => {
		if (refreshTimer.current) return;
		refreshTimer.current = window.setTimeout(() => {
			refreshTimer.current = null;
			reload().catch(() => void 0);
		}, 500);
	};
	const onLiveRef = (0, import_react.useRef)(() => void 0);
	onLiveRef.current = (key, msg) => {
		setCache((current) => {
			const prev = current[key] ?? [];
			if (prev.some((item) => item.id === msg.id)) return current;
			return {
				...current,
				[key]: [...prev, msg].sort((a, b) => a.id - b.id)
			};
		});
		const known = rowsRef.current.some((row) => row.key === key) || archRef.current.some((row) => row.key === key);
		const viewing = activeRef.current === key;
		const row = rowsRef.current.find((item) => item.key === key) ?? archRef.current.find((item) => item.key === key);
		const text = bodyOf(msg);
		const preview = msg.out ? `你：${text}` : row?.kind === "group" && msg.from ? `${msg.from}：${text}` : text;
		const bump = (list) => {
			let found = false;
			const next = list.map((item) => {
				if (item.key !== key) return item;
				found = true;
				return {
					...item,
					preview,
					date: msg.date || Date.now(),
					unread: viewing || msg.out ? 0 : item.unread + 1
				};
			});
			return found ? sortRows(next) : list;
		};
		setRows(bump);
		setArchived(bump);
		if (viewing) markRead(key);
		if (!known) scheduleRefresh();
	};
	(0, import_react.useEffect)(() => {
		if (gate !== "ready") return;
		let stop = () => {};
		let dead = false;
		listen((key, msg) => onLiveRef.current(key, msg)).then((fn) => {
			if (dead) fn();
			else stop = fn;
		});
		return () => {
			dead = true;
			stop();
		};
	}, [gate]);
	(0, import_react.useEffect)(() => {
		const onKey = (event) => {
			if (event.key !== "Escape") return;
			if (settings) {
				setSettings(false);
				setConfirmOut(false);
				return;
			}
			if (menuKey) {
				setMenuKey(null);
				return;
			}
			if (active && window.matchMedia("(max-width: 767px)").matches) setActive(null);
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [
		settings,
		menuKey,
		active
	]);
	const startLogin = async () => {
		const id = Number(apiId.trim());
		const hash = apiHash.trim();
		const normalized = phone.replace(/[\s-]/g, "");
		if (!Number.isInteger(id) || id <= 0 || hash.length < 16) {
			setError("請填上 my.telegram.org 的 api_id 和 api_hash。");
			return;
		}
		if (!/^\+\d{8,15}$/.test(normalized)) {
			setError("電話要連國碼，例如 +85291234567。");
			return;
		}
		setError("");
		setBusy(true);
		surfaced.current = false;
		try {
			await login({
				apiId: id,
				apiHash: hash,
				phone: normalized
			}, normalized, {
				onCode: (detail) => {
					setCodeHelp(detail);
					setCode("");
					setStep("code");
					setBusy(false);
					return new Promise((resolve, reject) => {
						wait.current = {
							resolve,
							reject
						};
					});
				},
				onPassword: (passwordHint) => {
					setHint(passwordHint ?? "");
					setPassword("");
					setStep("password");
					setBusy(false);
					return new Promise((resolve, reject) => {
						wait.current = {
							resolve,
							reject
						};
					});
				},
				onError: (err) => {
					if (err instanceof Error && err.name === "LoginCancel") return;
					surfaced.current = true;
					setError(humanize(err));
					setBusy(false);
				}
			});
			setPhone(normalized);
			setStep("form");
			setGate("ready");
		} catch (err) {
			setBusy(false);
			if (!surfaced.current) {
				const message = err instanceof Error ? err.message : "";
				if (message && message !== "AUTH_USER_CANCEL") setError(humanize(err));
			}
			setStep("form");
		}
	};
	const submitWait = (value) => {
		const pending = wait.current;
		wait.current = null;
		if (!pending) return;
		setBusy(true);
		setError("");
		pending.resolve(value);
	};
	const cancelWait = () => {
		const pending = wait.current;
		wait.current = null;
		const err = /* @__PURE__ */ new Error("取消");
		err.name = "LoginCancel";
		pending?.reject(err);
		setBusy(false);
		setStep("form");
	};
	const openRow = (key) => {
		setActive(key);
		setRows((list) => list.map((row) => row.key === key ? {
			...row,
			unread: 0
		} : row));
		setArchived((list) => list.map((row) => row.key === key ? {
			...row,
			unread: 0
		} : row));
		markRead(key);
		if (history.current.has(key)) return;
		history.current.add(key);
		setPendingKey(key);
		setThreadError("");
		loadMessages(key).then((list) => {
			setCache((current) => {
				const prev = current[key] ?? [];
				const ids = new Set(list.map((item) => item.id));
				const extra = prev.filter((item) => !ids.has(item.id));
				return {
					...current,
					[key]: [...list, ...extra].sort((a, b) => a.id - b.id)
				};
			});
			if (list.length < 40) setOlderDone((current) => ({
				...current,
				[key]: true
			}));
		}).catch((err) => {
			history.current.delete(key);
			setThreadError(humanize(err));
		}).finally(() => setPendingKey((current) => current === key ? null : current));
	};
	const allRows = mode === "archived" ? archived : rows;
	const visible = (0, import_react.useMemo)(() => {
		const q = query.trim().toLowerCase();
		return allRows.filter((row) => {
			if (mode === "inbox" && folder !== "all" && row.kind !== folder) return false;
			if (!q) return true;
			return `${row.title}\n${row.preview}`.toLowerCase().includes(q);
		});
	}, [
		allRows,
		folder,
		mode,
		query
	]);
	const activeRow = rows.find((row) => row.key === active) ?? archived.find((row) => row.key === active) ?? null;
	const patchRow = (key, patch) => {
		const apply = (list) => list.some((row) => row.key === key) ? sortRows(list.map((row) => row.key === key ? patch(row) : row)) : list;
		setRows(apply);
		setArchived(apply);
	};
	const onPin = async (row) => {
		setMenuKey(null);
		try {
			await togglePin(row.key);
			patchRow(row.key, (item) => ({
				...item,
				pinned: !item.pinned
			}));
		} catch (err) {
			setToast(humanize(err));
		}
	};
	const onMute = async (row) => {
		setMenuKey(null);
		try {
			await toggleMute(row.key, row.muted);
			patchRow(row.key, (item) => ({
				...item,
				muted: !item.muted
			}));
		} catch (err) {
			setToast(humanize(err));
		}
	};
	const onArchive = async (row) => {
		setMenuKey(null);
		try {
			await toggleArchive(row.key);
			if (row.archived) {
				setArchived((list) => list.filter((item) => item.key !== row.key));
				setRows((list) => sortRows([{
					...row,
					archived: false
				}, ...list.filter((item) => item.key !== row.key)]));
			} else {
				setRows((list) => list.filter((item) => item.key !== row.key));
				setArchived((list) => sortRows([{
					...row,
					archived: true
				}, ...list.filter((item) => item.key !== row.key)]));
				if (active === row.key) setActive(null);
			}
		} catch (err) {
			setToast(humanize(err));
		}
	};
	const signOut = async (forget) => {
		setBusy(true);
		try {
			await logout(forget);
		} finally {
			setBusy(false);
		}
		if (forget) {
			setApiId("");
			setApiHash("");
			setPhone("");
		}
		history.current.clear();
		setGate("auth");
		setStep("form");
		setRows([]);
		setArchived([]);
		setCache({});
		setPendingKey(null);
		setActive(null);
		setMe("");
		setSynced(false);
		setSettings(false);
		setConfirmOut(false);
		setMode("inbox");
	};
	const menuRow = rows.find((row) => row.key === menuKey) ?? archived.find((row) => row.key === menuKey) ?? null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "h-dvh overflow-hidden bg-bg text-ink",
		children: [
			gate !== "ready" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoginScreen, {
				gate,
				step,
				apiId,
				apiHash,
				phone,
				code,
				password,
				codeHelp,
				hint,
				error,
				busy,
				onApiId: setApiId,
				onApiHash: setApiHash,
				onPhone: setPhone,
				onCode: setCode,
				onPassword: setPassword,
				onSubmit: () => void startLogin(),
				onCodeSubmit: () => submitWait(code.trim()),
				onPasswordSubmit: () => submitWait(password),
				onBack: cancelWait
			}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex h-full min-h-0",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
					"aria-label": "對話列表",
					className: cn("h-full min-h-0 w-full min-w-0 flex-col bg-panel md:flex md:w-96 md:shrink-0 md:border-r md:border-line", active ? "hidden md:flex" : "flex"),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ListPane, {
						me,
						mode,
						folder,
						query,
						rows: visible,
						archivedCount: archived.length,
						compact,
						showPreview,
						active,
						synced,
						error: listError,
						onQuery: setQuery,
						onFolder: setFolder,
						onMode: setMode,
						onOpen: openRow,
						onMenu: setMenuKey,
						onSettings: () => {
							setConfirmOut(false);
							setSettings(true);
						},
						onRetry: () => {
							setListError("");
							reload().catch((err) => setListError(humanize(err)));
						}
					})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
					"aria-label": "訊息",
					className: cn("h-full min-h-0 min-w-0 flex-1 flex-col bg-bg", active ? "flex" : "hidden md:flex"),
					children: active && activeRow ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Conversation, {
						row: activeRow,
						messages: cache[active] ?? [],
						olderDone: Boolean(olderDone[active]),
						loading: pendingKey === active,
						error: threadError,
						onBack: () => setActive(null),
						onMenu: () => setMenuKey(active),
						onOlder: async () => {
							const oldest = (cache[active] ?? [])[0]?.id;
							if (!oldest || olderDone[active]) return 0;
							const older = await loadMessages(active, oldest);
							let freshCount = 0;
							setCache((current) => {
								const prev = current[active] ?? [];
								const ids = new Set(prev.map((item) => item.id));
								const fresh = older.filter((item) => !ids.has(item.id));
								freshCount = fresh.length;
								return {
									...current,
									[active]: [...fresh, ...prev].sort((a, b) => a.id - b.id)
								};
							});
							if (freshCount === 0) setOlderDone((current) => ({
								...current,
								[active]: true
							}));
							return freshCount;
						},
						onSent: (msg) => {
							setCache((current) => {
								const prev = current[active] ?? [];
								if (prev.some((item) => item.id === msg.id)) return current;
								return {
									...current,
									[active]: [...prev, msg]
								};
							});
							patchRow(active, (item) => ({
								...item,
								preview: `你：${bodyOf(msg)}`,
								date: msg.date || Date.now()
							}));
						},
						onDeleted: (id) => {
							setCache((current) => ({
								...current,
								[active]: (current[active] ?? []).filter((item) => item.id !== id)
							}));
						},
						onToast: setToast,
						targets: rows
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "grid h-full place-items-center px-8 text-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "mx-auto grid size-14 place-items-center rounded-3xl bg-mint text-on-mint",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChimeraMark, { className: "size-10" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-4 text-lg font-semibold",
								children: "選一個對話"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1 text-sm text-muted",
								children: "訊息直接跟 Telegram 往來，留在這部裝置。"
							})
						] })
					})
				})]
			}),
			settings ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scrim, {
				onClose: () => {
					setSettings(false);
					setConfirmOut(false);
				},
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
					className: "mist-drawer absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-panel",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SheetHead, {
						title: "設定",
						onClose: () => {
							setSettings(false);
							setConfirmOut(false);
						}
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "scroll min-h-0 flex-1 overflow-y-auto px-4 pb-8",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "pt-2 text-xs font-medium text-faint",
								children: "帳號"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1 text-base font-semibold",
								children: me || "已登入"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-1 text-sm leading-relaxed text-muted",
								children: "工作階段、api_id、api_hash 和電話都記在這部裝置，下次不用重填。不會送到奇美拉的伺服器。"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "pt-6 pb-2 text-xs font-medium text-faint",
								children: "外觀"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "grid grid-cols-2 gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Choice, {
									on: theme === "light",
									label: "淺色",
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Sun, { className: "size-4" }),
									onClick: () => {
										setTheme("light");
										useShelf.getState().setTheme("light");
									}
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Choice, {
									on: theme === "dark",
									label: "深色",
									icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Moon, { className: "size-4" }),
									onClick: () => {
										setTheme("dark");
										useShelf.getState().setTheme("dark");
									}
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-4 flex flex-col",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle$1, {
									label: "緊湊列表",
									detail: "對話列收短一點",
									on: compact,
									onToggle: () => setCompact(!compact)
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle$1, {
									label: "訊息預覽",
									detail: "列表顯示最後一句",
									on: showPreview,
									onToggle: () => setShowPreview(!showPreview)
								})]
							}),
							confirmOut ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-6 grid gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-12 rounded-lg bg-brass text-sm font-semibold text-on-mint",
										onClick: () => void signOut(false),
										children: "登出，下次不用重填"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-12 rounded-full bg-mist text-sm font-medium",
										onClick: () => void signOut(true),
										children: "登出並清除金鑰"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-11 text-sm text-muted",
										onClick: () => setConfirmOut(false),
										children: "取消"
									})
								]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => setConfirmOut(true),
								className: "mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-mist text-sm font-medium",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "size-4" }), "登出"]
							})
						]
					})]
				})
			}) : null,
			menuRow ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(BottomSheet, {
				title: menuRow.title,
				onClose: () => setMenuKey(null),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuButton, {
						icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pin, { className: "size-4" }),
						label: menuRow.pinned ? "取消置頂" : "置頂",
						onClick: () => void onPin(menuRow)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuButton, {
						icon: menuRow.muted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Bell, { className: "size-4" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, { className: "size-4" }),
						label: menuRow.muted ? "取消靜音" : "靜音",
						onClick: () => void onMute(menuRow)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(MenuButton, {
						icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Archive, { className: "size-4" }),
						label: menuRow.archived ? "移出封存" : "封存",
						onClick: () => void onArchive(menuRow)
					})
				]
			}) : null,
			toast ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none fixed inset-x-0 top-0 z-toast grid place-items-center",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "mist-fade mt-6 rounded-full bg-ink px-4 py-2 text-sm text-panel",
					children: toast
				})
			}) : null
		]
	});
}
function LoginScreen(props) {
	if (props.gate === "checking") return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "grid h-full place-items-center px-6 text-center",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "mx-auto size-6 animate-spin text-mint" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "mt-3 text-sm text-muted",
			children: "正在核對這個瀏覽器的登入"
		})] })
	});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto flex h-full min-h-0 w-full max-w-md flex-col px-5 pt-safe",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "flex items-center gap-3 py-4",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RealmSwitch, {})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "scroll min-h-0 flex-1 overflow-y-auto pb-8",
			children: [
				props.step === "form" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					className: "grid gap-4",
					onSubmit: (event) => {
						event.preventDefault();
						props.onSubmit();
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm leading-relaxed text-muted",
							children: [
								"到",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "font-medium text-mint underline",
									href: "https://my.telegram.org",
									target: "_blank",
									rel: "noreferrer",
									children: "my.telegram.org"
								}),
								" ",
								"用電話登入，打開 API development tools，建立應用後複製 api_id 和 api_hash。填過一次就記在這部裝置，之後不用再輸入。"
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
							label: "api_id",
							inputMode: "numeric",
							autoComplete: "off",
							value: props.apiId,
							onChange: props.onApiId,
							placeholder: "12345678"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
							label: "api_hash",
							autoComplete: "off",
							spellCheck: false,
							value: props.apiHash,
							onChange: props.onApiHash,
							placeholder: "32 位字元"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
							label: "電話（連國碼）",
							inputMode: "tel",
							autoComplete: "tel",
							value: props.phone,
							onChange: props.onPhone,
							placeholder: "+85291234567"
						}),
						props.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-2xl bg-soft px-4 py-3 text-sm leading-relaxed",
							role: "alert",
							children: props.error
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: props.busy,
							className: "h-12 rounded-full bg-mint text-base font-semibold text-on-mint disabled:opacity-60",
							children: props.busy ? "正在連線…" : "取得驗證碼"
						})
					]
				}) : null,
				props.step === "code" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					className: "grid gap-4",
					onSubmit: (event) => {
						event.preventDefault();
						if (props.code.trim()) props.onCodeSubmit();
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm leading-relaxed text-muted",
							children: props.codeHelp
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
							label: "驗證碼",
							inputMode: "numeric",
							autoComplete: "one-time-code",
							value: props.code,
							onChange: props.onCode,
							placeholder: "12345"
						}),
						props.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-2xl bg-soft px-4 py-3 text-sm",
							role: "alert",
							children: props.error
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: props.busy || !props.code.trim(),
							className: "h-12 rounded-full bg-mint text-base font-semibold text-on-mint disabled:opacity-60",
							children: props.busy ? "正在核對…" : "登入"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-11 text-sm text-muted",
							onClick: props.onBack,
							children: "返回"
						})
					]
				}) : null,
				props.step === "password" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					className: "grid gap-4",
					onSubmit: (event) => {
						event.preventDefault();
						if (props.password) props.onPasswordSubmit();
					},
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm leading-relaxed text-muted",
							children: ["這個帳號開了兩步驗證", props.hint ? `。提示：${props.hint}` : "。"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
							label: "密碼",
							type: "password",
							autoComplete: "current-password",
							value: props.password,
							onChange: props.onPassword
						}),
						props.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "rounded-2xl bg-soft px-4 py-3 text-sm",
							role: "alert",
							children: props.error
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "submit",
							disabled: props.busy || !props.password,
							className: "h-12 rounded-full bg-mint text-base font-semibold text-on-mint disabled:opacity-60",
							children: props.busy ? "正在核對…" : "確認"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-11 text-sm text-muted",
							onClick: props.onBack,
							children: "返回"
						})
					]
				}) : null
			]
		})]
	});
}
function Field({ label, value, onChange, ...props }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "mb-1.5 block text-xs font-medium text-muted",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			...props,
			value,
			onChange: (event) => onChange(event.target.value),
			className: "h-12 w-full rounded-2xl bg-mist px-4 text-base text-ink outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
		})]
	});
}
function ListPane(props) {
	const showSections = props.mode === "inbox" && !props.query.trim() && props.rows.some((row) => row.pinned);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex h-full min-h-0 flex-col",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
			className: "shrink-0 border-b border-line bg-bg/95 px-3 pt-safe backdrop-blur sm:px-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex h-14 items-center gap-2",
					children: [
						props.mode === "archived" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid size-11 shrink-0 place-items-center rounded-lg",
							"aria-label": "返回對話",
							onClick: () => props.onMode("inbox"),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ArrowLeft, { className: "size-5" })
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "min-w-0 flex-1",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RealmSwitch, {})
						}),
						props.mode === "inbox" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid size-11 shrink-0 place-items-center rounded-lg",
							"aria-label": "設定",
							onClick: props.onSettings,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings, { className: "size-5" })
						}) : null
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
					className: "relative mb-3 block",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
						value: props.query,
						onChange: (event) => props.onQuery(event.target.value),
						placeholder: props.mode === "archived" ? "搜尋封存" : "搜尋對話",
						"aria-label": "搜尋",
						className: "h-11 w-full rounded-full bg-mist pr-4 pl-10 text-base text-ink outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
					})]
				}),
				props.mode === "inbox" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-3",
					children: FOLDERS.map((tab) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						onClick: () => props.onFolder(tab.id),
						className: cn("h-10 shrink-0 rounded-full px-4 text-sm font-medium", props.folder === tab.id ? "bg-brass text-on-mint" : "bg-mist text-muted"),
						children: tab.label
					}, tab.id))
				}) : null
			]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "scroll min-h-0 flex-1 overflow-y-auto",
			children: [
				props.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "px-4 py-8 text-center",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm text-muted",
						children: props.error
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "mt-3 h-10 rounded-full bg-mist px-4 text-sm font-medium",
						onClick: props.onRetry,
						children: "重試"
					})]
				}) : null,
				props.mode === "inbox" && props.archivedCount > 0 && !props.query.trim() ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => props.onMode("archived"),
					className: "flex h-14 w-full items-center gap-3 px-4 text-left",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "grid size-12 place-items-center rounded-full bg-mist text-mint",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Archive, { className: "size-5" })
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "flex min-w-0 flex-1 items-center justify-between border-b border-line py-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-medium",
							children: "已封存"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "text-sm tabular-nums text-muted",
							children: props.archivedCount
						})]
					})]
				}) : null,
				!props.synced && !props.error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-6 py-16 text-center text-sm text-muted",
					children: "正在同步對話…"
				}) : null,
				props.synced && props.rows.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "px-6 py-16 text-center text-sm text-muted",
					children: props.query.trim() ? "沒有符合的對話" : "這裡還沒有對話"
				}) : props.rows.map((row, index) => {
					const prev = props.rows[index - 1];
					const label = showSections && row.pinned && !prev?.pinned ? "置頂" : showSections && prev?.pinned && !row.pinned ? "對話" : null;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [label ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "px-4 pt-3 pb-1 text-xs font-medium tracking-wide text-faint",
						children: label
					}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DialogRow, {
						row,
						active: props.active === row.key,
						compact: props.compact,
						preview: props.showPreview ? row.preview : "訊息",
						onOpen: () => props.onOpen(row.key),
						onMenu: () => props.onMenu(row.key)
					})] }, row.key);
				})
			]
		})]
	});
}
function DialogRow({ row, active, compact, preview, onOpen, onMenu }) {
	const timer = (0, import_react.useRef)(null);
	const held = (0, import_react.useRef)(false);
	const clear = () => {
		if (timer.current) window.clearTimeout(timer.current);
		timer.current = null;
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: () => {
			if (held.current) {
				held.current = false;
				return;
			}
			onOpen();
		},
		onContextMenu: (event) => {
			event.preventDefault();
			onMenu();
		},
		onPointerDown: () => {
			held.current = false;
			clear();
			timer.current = window.setTimeout(() => {
				held.current = true;
				onMenu();
			}, 460);
		},
		onPointerUp: clear,
		onPointerLeave: clear,
		onPointerCancel: clear,
		className: cn("flex w-full items-center gap-3 px-4 text-left select-none", compact ? "py-1.5" : "py-0.5", active && "bg-mist"),
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
			name: row.title,
			size: compact ? "sm" : "md",
			online: row.online && row.kind === "dm"
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: cn("min-w-0 flex-1 border-b border-line", compact ? "py-2" : "py-3"),
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "flex items-baseline justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
					className: "flex min-w-0 items-center gap-1",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate font-medium",
							children: row.title
						}),
						row.pinned ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pin, {
							className: "size-3 shrink-0 text-faint",
							"aria-hidden": "true"
						}) : null,
						row.muted ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BellOff, {
							className: "size-3 shrink-0 text-faint",
							"aria-hidden": "true"
						}) : null
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: cn("shrink-0 text-xs tabular-nums", row.unread > 0 && !row.muted ? "text-mint" : "text-muted"),
					children: row.date ? listTime(row.date) : ""
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
				className: "mt-0.5 flex items-center justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "truncate text-sm text-muted",
					children: preview
				}), row.unread > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: cn("grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums", row.muted ? "bg-mist text-muted" : "bg-mint text-on-mint"),
					children: row.unread > 99 ? "99+" : row.unread
				}) : null]
			})]
		})]
	});
}
function Conversation({ row, messages, olderDone, loading, error, onBack, onMenu, onOlder, onSent, onDeleted, onToast, targets }) {
	const scroller = (0, import_react.useRef)(null);
	const stick = (0, import_react.useRef)(true);
	const adjust = (0, import_react.useRef)(null);
	const seenKey = (0, import_react.useRef)(row.key);
	const [text, setText] = (0, import_react.useState)("");
	const [file, setFile] = (0, import_react.useState)(null);
	const [reply, setReply] = (0, import_react.useState)(null);
	const [selected, setSelected] = (0, import_react.useState)(null);
	const [confirmDelete, setConfirmDelete] = (0, import_react.useState)(false);
	const [forwardId, setForwardId] = (0, import_react.useState)(null);
	const [sending, setSending] = (0, import_react.useState)(false);
	const [loadingOlder, setLoadingOlder] = (0, import_react.useState)(false);
	const loadingRef = (0, import_react.useRef)(false);
	const fileRef = (0, import_react.useRef)(null);
	const inputRef = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		stick.current = true;
		setSelected(null);
		setReply(null);
		setConfirmDelete(false);
	}, [row.key]);
	(0, import_react.useLayoutEffect)(() => {
		const el = scroller.current;
		if (!el) return;
		const switched = seenKey.current !== row.key;
		seenKey.current = row.key;
		if (adjust.current != null && !switched) {
			const previous = adjust.current;
			adjust.current = null;
			el.scrollTop = el.scrollHeight - previous;
			return;
		}
		adjust.current = null;
		if (switched || stick.current) el.scrollTop = el.scrollHeight;
	}, [messages, row.key]);
	const loadOlder = async () => {
		if (loadingRef.current || olderDone) return;
		loadingRef.current = true;
		const el = scroller.current;
		if (el) adjust.current = el.scrollHeight;
		setLoadingOlder(true);
		try {
			if (await onOlder() === 0) adjust.current = null;
		} catch (err) {
			adjust.current = null;
			onToast(humanize(err));
		} finally {
			loadingRef.current = false;
			setLoadingOlder(false);
		}
	};
	const submit = async () => {
		const value = text.trim();
		if (sending || !value && !file) return;
		setSending(true);
		const draft = text;
		const attachment = file;
		const replyId = reply?.id;
		setText("");
		setFile(null);
		setReply(null);
		try {
			onSent(attachment ? await sendFile(row.key, attachment, value) : await sendText(row.key, value, replyId));
			stick.current = true;
		} catch (err) {
			setText(draft);
			setFile(attachment);
			onToast(humanize(err));
		} finally {
			setSending(false);
		}
	};
	const chosen = messages.find((item) => item.id === selected) ?? null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex h-full min-h-0 flex-col",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
				className: "shrink-0 border-b border-line bg-panel pt-safe md:pt-0",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex h-14 items-center gap-1 px-2",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid size-11 place-items-center rounded-full md:hidden",
							"aria-label": "返回",
							onClick: onBack,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronLeft, { className: "size-5" })
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
							name: row.title,
							size: "sm",
							online: row.online && row.kind === "dm"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1 px-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "truncate font-semibold",
								children: row.title
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "truncate text-xs text-muted",
								children: row.kind === "group" ? "群組" : row.kind === "channel" ? "頻道" : row.online ? "在線" : "個人對話"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid size-11 place-items-center rounded-full",
							"aria-label": "對話選項",
							onClick: onMenu,
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Ellipsis, { className: "size-5" })
						})
					]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				ref: scroller,
				className: "scroll min-h-0 flex-1 overflow-y-auto px-3 py-3",
				onScroll: (event) => {
					const el = event.currentTarget;
					stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
					if (el.scrollTop < 40) loadOlder();
				},
				children: [
					!olderDone && messages.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mb-3 text-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "h-8 rounded-full bg-mist px-3 text-xs text-muted",
							onClick: () => void loadOlder(),
							children: loadingOlder ? "載入中…" : "更早的訊息"
						})
					}) : null,
					error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "py-8 text-center text-sm text-muted",
						children: error
					}) : null,
					!error && messages.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "py-16 text-center text-sm text-muted",
						children: loading ? "正在載入訊息…" : "還沒有訊息"
					}) : null,
					messages.map((msg, index) => {
						const prev = messages[index - 1];
						const day = !prev || dayKey(prev.date) !== dayKey(msg.date);
						const replyMsg = msg.replyId ? messages.find((item) => item.id === msg.replyId) : void 0;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [day && msg.date ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "my-3 text-center text-xs text-faint",
							children: dayLabel(msg.date)
						}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: cn("mb-1.5 flex", msg.out ? "justify-end" : "justify-start"),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								role: "button",
								tabIndex: 0,
								"data-mid": msg.id,
								onClick: () => {
									setSelected((current) => current === msg.id ? null : msg.id);
									setConfirmDelete(false);
								},
								onKeyDown: (event) => {
									if (event.target !== event.currentTarget) return;
									if (event.key !== "Enter" && event.key !== " ") return;
									event.preventDefault();
									setSelected((current) => current === msg.id ? null : msg.id);
									setConfirmDelete(false);
								},
								className: cn("max-w-[85%] rounded-3xl text-left", msg.visual ? "w-full p-1" : "px-3.5 py-2", msg.out ? "rounded-br-md bg-bubble text-bubble-ink" : "rounded-bl-md bg-them", selected === msg.id && "ring-2 ring-mint"),
								children: [
									!msg.out && row.kind === "group" && msg.from ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: cn("mb-0.5 block text-xs font-medium text-mint", msg.visual && "px-2.5 pt-1"),
										children: msg.from
									}) : null,
									replyMsg ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: cn("mb-1 block truncate rounded-xl bg-soft px-2 py-1 text-xs text-muted", msg.visual && "mx-1.5"),
										children: bodyOf(replyMsg)
									}) : null,
									msg.visual ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MediaFrame, {
										chatKey: row.key,
										msg
									}) : null,
									msg.text ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: cn("text-[15px] leading-relaxed break-words whitespace-pre-wrap", msg.visual && "block px-2.5 pt-1.5"),
										children: msg.text
									}) : null,
									!msg.visual && msg.media ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: cn("block text-sm", msg.text && "mt-1 text-muted"),
										children: msg.media
									}) : null,
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: cn("mt-1 block text-right text-[11px] tabular-nums text-faint", msg.visual && "px-2.5 pb-1"),
										children: msg.date ? clock(msg.date) : ""
									})
								]
							})
						})] }, msg.id);
					})
				]
			}),
			chosen ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-1 overflow-x-auto border-t border-line bg-panel px-2 py-1",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tiny, {
						icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Reply, { className: "size-4" }),
						label: "回覆",
						onClick: () => {
							setReply(chosen);
							setSelected(null);
							inputRef.current?.focus();
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tiny, {
						icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "size-4" }),
						label: "複製",
						onClick: () => {
							const value = chosen.text || chosen.media;
							if (!value) return;
							navigator.clipboard.writeText(value).then(() => onToast("已複製"), () => onToast("複製失敗"));
							setSelected(null);
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tiny, {
						icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Forward, { className: "size-4" }),
						label: "轉發",
						onClick: () => {
							setForwardId(chosen.id);
							setSelected(null);
						}
					}),
					confirmDelete ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "h-10 shrink-0 rounded-full bg-ink px-3 text-xs font-medium text-panel",
						onClick: () => {
							const id = chosen.id;
							setSelected(null);
							setConfirmDelete(false);
							removeMessage(row.key, id).then(() => onDeleted(id)).catch((err) => onToast(humanize(err)));
						},
						children: "刪除"
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tiny, {
						icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-4" }),
						label: "刪除",
						onClick: () => setConfirmDelete(true)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "ml-auto grid size-10 shrink-0 place-items-center rounded-full",
						"aria-label": "取消選取",
						onClick: () => setSelected(null),
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
					})
				]
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("footer", {
				className: "pb-safe border-t border-line bg-panel px-3 pt-2",
				children: [
					reply ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-2 flex items-center gap-2 rounded-2xl bg-soft px-3 py-2 text-sm",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Reply, { className: "size-4 shrink-0 text-mint" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "min-w-0 flex-1 truncate text-muted",
								children: bodyOf(reply)
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": "取消回覆",
								onClick: () => setReply(null),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
							})
						]
					}) : null,
					file ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mb-2 flex items-center gap-2 rounded-2xl bg-mist px-3 py-2 text-sm",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Paperclip, { className: "size-4 shrink-0 text-mint" }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "min-w-0 flex-1 truncate",
								children: file.name
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": "移除檔案",
								onClick: () => setFile(null),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
							})
						]
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-end gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "grid size-11 shrink-0 place-items-center rounded-full",
								"aria-label": "附加檔案",
								onClick: () => fileRef.current?.click(),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Paperclip, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								ref: fileRef,
								type: "file",
								className: "hidden",
								onChange: (event) => {
									const next = event.target.files?.[0] ?? null;
									setFile(next);
									event.target.value = "";
								}
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								ref: inputRef,
								rows: 1,
								value: text,
								placeholder: "訊息",
								"aria-label": "訊息",
								onChange: (event) => setText(event.target.value),
								onKeyDown: (event) => {
									if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
									if (window.matchMedia("(pointer: coarse)").matches) return;
									event.preventDefault();
									submit();
								},
								className: "max-h-32 min-h-12 flex-1 resize-none rounded-3xl bg-mist px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-mint"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								"aria-label": "傳送",
								disabled: sending || !text.trim() && !file,
								onClick: () => void submit(),
								className: "grid size-11 shrink-0 place-items-center rounded-full bg-mint text-on-mint disabled:opacity-40",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, { className: "size-5" })
							})
						]
					})
				]
			}),
			forwardId != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(BottomSheet, {
				title: "轉發到",
				onClose: () => setForwardId(null),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "max-h-80 overflow-y-auto",
					children: [targets.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "py-6 text-center text-sm text-muted",
						children: "沒有可轉發的對話"
					}) : null, targets.map((target) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
						type: "button",
						className: "flex h-14 w-full items-center gap-3 text-left",
						onClick: () => {
							const id = forwardId;
							setForwardId(null);
							forwardMessage(row.key, id, target.key).then(() => onToast(`已轉發到${target.title}`)).catch((err) => onToast(humanize(err)));
						},
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Avatar, {
							name: target.title,
							size: "sm"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "truncate font-medium",
							children: target.title
						})]
					}, target.key))]
				})
			}) : null
		]
	});
}
function Tiny({ icon, label, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick,
		className: "flex h-10 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted",
		children: [icon, label]
	});
}
function Scrim({ onClose, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mist-fade fixed inset-0 z-sheet",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			"aria-label": "關閉",
			className: "absolute inset-0 bg-scrim",
			onClick: onClose
		}), children]
	});
}
function SheetHead({ title, onClose }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "pt-safe flex items-center gap-2 px-2",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
			type: "button",
			className: "grid size-11 place-items-center rounded-full",
			"aria-label": "關閉",
			onClick: onClose,
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-5" })
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
			className: "text-lg font-semibold",
			children: title
		})]
	});
}
function BottomSheet({ title, onClose, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scrim, {
		onClose,
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "mist-sheet absolute inset-x-0 bottom-0 max-h-[80dvh] rounded-t-3xl bg-panel px-4 pt-2 pb-safe",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "mx-auto mb-2 h-1 w-10 rounded-full bg-line" }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mb-2 truncate text-base font-semibold",
					children: title
				}),
				children
			]
		})
	});
}
function MenuButton({ icon, label, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick,
		className: "flex h-12 w-full items-center gap-3 text-left text-base",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-mint",
			children: icon
		}), label]
	});
}
function Choice({ on, label, icon, onClick }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick,
		className: cn("flex h-11 items-center justify-center gap-2 rounded-full text-sm font-medium", on ? "bg-brass text-on-mint" : "bg-mist text-muted"),
		children: [icon, label]
	});
}
function Toggle$1({ label, detail, on, onToggle }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		onClick: onToggle,
		className: "flex items-center gap-3 border-b border-line py-3 text-left",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
			className: "min-w-0 flex-1",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "block text-sm font-medium",
				children: label
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "block text-xs text-muted",
				children: detail
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: cn("grid h-7 w-12 place-items-center rounded-full px-1", on ? "bg-mint" : "bg-mist"),
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: cn("size-5 rounded-full bg-panel", on ? "translate-x-2.5" : "-translate-x-2.5") })
		})]
	});
}
function MediaFrame({ chatKey, msg }) {
	const [visible, setVisible] = (0, import_react.useState)(false);
	const [image, setImage] = (0, import_react.useState)("");
	const [clip, setClip] = (0, import_react.useState)("");
	const [poster, setPoster] = (0, import_react.useState)("");
	const [failed, setFailed] = (0, import_react.useState)(false);
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [ratio, setRatio] = (0, import_react.useState)(0);
	const [attempt, setAttempt] = (0, import_react.useState)(0);
	const [zoomed, setZoomed] = (0, import_react.useState)(false);
	const box = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
		const el = box.current;
		if (!el) return;
		const obs = new IntersectionObserver(([entry]) => {
			if (entry?.isIntersecting) setVisible(true);
		}, { rootMargin: "280px" });
		obs.observe(el);
		return () => obs.disconnect();
	}, []);
	(0, import_react.useEffect)(() => {
		if (!visible || msg.visual === "video") return;
		let dead = false;
		setFailed(false);
		mediaObjectUrl(chatKey, msg.id, msg.visual === "photo" ? "image" : "video").then((url) => {
			if (dead) return;
			if (!url) {
				setFailed(true);
				return;
			}
			if (msg.visual === "photo") setImage(url);
			else setClip(url);
		}).catch(() => {
			if (!dead) setFailed(true);
		});
		return () => {
			dead = true;
		};
	}, [
		visible,
		attempt,
		chatKey,
		msg.id,
		msg.visual
	]);
	(0, import_react.useEffect)(() => {
		if (!visible || msg.visual !== "video") return;
		let dead = false;
		mediaObjectUrl(chatKey, msg.id, "poster").then((url) => {
			if (!dead && url) setPoster(url);
		}).catch(() => void 0);
		return () => {
			dead = true;
		};
	}, [
		visible,
		chatKey,
		msg.id,
		msg.visual
	]);
	const play = () => {
		if (clip || busy) return;
		setBusy(true);
		setFailed(false);
		mediaObjectUrl(chatKey, msg.id, "video", (next) => setRatio(next)).then((url) => {
			if (url) setClip(url);
			else setFailed(true);
		}).catch(() => setFailed(true)).finally(() => setBusy(false));
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		ref: box,
		onClick: (event) => event.stopPropagation(),
		onKeyDown: (event) => event.stopPropagation(),
		children: [
			image ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "block w-full",
				"aria-label": "放大相片",
				onClick: () => setZoomed(true),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: image,
					alt: "相片",
					className: "max-h-80 w-full rounded-2xl object-contain"
				})
			}) : null,
			clip ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
				src: clip,
				poster: poster || void 0,
				controls: true,
				playsInline: true,
				autoPlay: msg.visual === "animation",
				muted: msg.visual === "animation",
				loop: msg.visual === "animation",
				className: "max-h-80 w-full rounded-2xl bg-mist"
			}) : null,
			!image && !clip && !failed && msg.visual === "photo" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "grid h-36 place-items-center rounded-2xl bg-mist text-xs text-muted",
				children: "載入相片…"
			}) : null,
			!clip && msg.visual !== "photo" && !failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
				type: "button",
				className: "relative block w-full",
				"aria-label": busy ? "下載中" : "播放影片",
				onClick: play,
				children: [
					poster ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
						src: poster,
						alt: "",
						className: "max-h-80 w-full rounded-2xl object-contain"
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "grid h-36 place-items-center rounded-2xl bg-mist text-xs text-muted",
						children: msg.media || "影片"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute inset-0 grid place-items-center",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "grid size-12 place-items-center rounded-full bg-brass text-on-mint",
							children: busy ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LoaderCircle, { className: "size-5 animate-spin" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, { className: "size-5 fill-current" })
						})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "absolute bottom-2 left-2 rounded-full bg-ink px-2 py-0.5 text-[11px] text-panel",
						children: busy ? ratio > 0 ? `${Math.round(ratio * 100)}%` : "下載中" : msg.seconds ? formatDuration$1(msg.seconds) : "播放"
					})
				]
			}) : null,
			failed ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "grid h-24 w-full place-items-center rounded-2xl bg-mist px-3 text-xs text-muted",
				onClick: () => msg.visual === "video" ? play() : setAttempt((n) => n + 1),
				children: "無法載入，再試一次"
			}) : null,
			zoomed && image ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mist-fade fixed inset-0 z-modal grid place-items-center bg-scrim p-4",
				role: "dialog",
				"aria-label": "相片",
				onClick: () => setZoomed(false),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
					src: image,
					alt: "相片",
					className: "max-h-full max-w-full object-contain"
				})
			}) : null
		]
	});
}
function MistRoot() {
	const [ready, setReady] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => setReady(true), []);
	if (!ready) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MistBoot, {});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(AccountApp, {});
}
function MistBoot() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("main", {
		className: "grid h-dvh place-items-center bg-bg px-6 text-center",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RealmSwitch, {})
	});
}
var createSsrRpc = (functionId) => {
	const url = "/_serverFn/" + functionId;
	const serverFnMeta = { id: functionId };
	const fn = async (...args) => {
		return (await getServerFnById(functionId, { origin: "server" }))(...args);
	};
	return Object.assign(fn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var credsSchema$1 = object({
	deviceId: string().regex(/^[a-f0-9]{32}$/i),
	userId: string().min(1).max(128),
	accessToken: string().min(10).max(12e3),
	refreshToken: string().min(10).max(12e3),
	accessExpiresAt: number(),
	captchaToken: string().max(12e3),
	captchaExpiresAt: number(),
	captchaAction: string().max(200).optional()
});
var loginSchema = object({
	username: string().min(1).max(200),
	password: string().min(1).max(200),
	deviceId: string().regex(/^[a-f0-9]{32}$/i),
	captchaToken: string().max(12e3).optional()
});
var listSchema = object({
	creds: credsSchema$1,
	parentId: string().max(128),
	pageToken: string().max(4e3).optional(),
	scope: _enum([
		"folder",
		"all",
		"star"
	]).optional(),
	pages: number().int().min(1).max(12).optional(),
	sample: boolean().optional(),
	order: _enum([
		"modified_time desc",
		"name asc",
		"size desc"
	]).optional(),
	filesOnly: boolean().optional(),
	onlyFolders: boolean().optional(),
	limit: number().int().min(1).max(100).optional(),
	thumb: _enum(["medium", "large"]).optional()
});
var detailSchema = object({
	creds: credsSchema$1,
	fileId: string().min(1).max(128)
});
var thumbSchema = detailSchema.extend({ skip: string().max(4e3).optional() });
var originalsSchema = object({
	creds: credsSchema$1,
	fileIds: array(string().min(1).max(128)).min(1).max(40),
	file: boolean().optional()
});
var starSchema = object({
	creds: credsSchema$1,
	fileId: string().min(1).max(128).optional(),
	fileIds: array(string().min(1).max(128)).max(100).optional(),
	starred: boolean()
});
var shareSchema = object({
	creds: credsSchema$1,
	shareId: string().min(4).max(128),
	passCode: string().max(64).optional(),
	passCodeToken: string().max(4e3).optional(),
	parentId: string().max(128).optional(),
	pageToken: string().max(4e3).optional()
});
var shareFileSchema = object({
	creds: credsSchema$1,
	shareId: string().min(4).max(128),
	fileId: string().min(1).max(128),
	passCodeToken: string().max(4e3)
});
var shareSaveSchema = object({
	creds: credsSchema$1,
	shareId: string().min(4).max(128),
	passCodeToken: string().max(4e3),
	fileIds: array(string().min(1).max(128)).min(1).max(100)
});
var renameSchema = object({
	creds: credsSchema$1,
	fileId: string().min(1).max(128),
	name: string().min(1).max(255)
});
var mkdirSchema = object({
	creds: credsSchema$1,
	parentId: string().max(128),
	name: string().min(1).max(255)
});
var trashSchema = object({
	creds: credsSchema$1,
	fileIds: array(string().min(1).max(128)).min(1).max(100)
});
var moveSchema = object({
	creds: credsSchema$1,
	fileIds: array(string().min(1).max(128)).min(1).max(100),
	parentId: string().max(128)
});
var pikpakLogin = createServerFn({ method: "POST" }).validator((input) => loginSchema.parse(input)).handler(createSsrRpc("71ca0c137f97756ea32ec89ea1a805517b2933c771aaa27c0d056832f1b5ea7b"));
var pikpakList = createServerFn({ method: "POST" }).validator((input) => listSchema.parse(input)).handler(createSsrRpc("6c0b1a6f2ec32b4d7a7e7ad5e0d8495bee8b1f3baa1da95a84a21816b2a5cefe"));
var pikpakDetail = createServerFn({ method: "POST" }).validator((input) => detailSchema.parse(input)).handler(createSsrRpc("bd58953daacf3f24511b3076d2daa40f2ec0f7f282f828bcb8e2bc501d775fda"));
var pikpakThumb = createServerFn({ method: "POST" }).validator((input) => thumbSchema.parse(input)).handler(createSsrRpc("7e11226cf834998c1a396f2aa339941982b1f89d6c516bd94b60d2f391b12fd3"));
var pikpakOriginals = createServerFn({ method: "POST" }).validator((input) => originalsSchema.parse(input)).handler(createSsrRpc("6ca8ccdf0259445464e719f5faff1486f70c53030a328f3382872ffd035fa754"));
var pikpakAbout = createServerFn({ method: "POST" }).validator((input) => credsSchema$1.parse(input)).handler(createSsrRpc("3b0e7375ce99b9881865a33d15e39307d95d24c9d4da8b8c976357db89122e18"));
var pikpakStar = createServerFn({ method: "POST" }).validator((input) => starSchema.parse(input)).handler(createSsrRpc("b01f4d82be6b58439e458a3a2e5ccd5961729e4c3ba0ad856b484cca7900e1c2"));
var pikpakShareOpen = createServerFn({ method: "POST" }).validator((input) => shareSchema.parse(input)).handler(createSsrRpc("f75e846ee4ccbe44bbd3be196250c0fdb05095d6c81ba977cd95d600abd74f3b"));
createServerFn({ method: "POST" }).validator((input) => shareSchema.parse(input)).handler(createSsrRpc("aa4b6f9c69a47e7f727e41cd139baa490449fb14dd81546bdde3e34f3198a9eb"));
var pikpakShareFile = createServerFn({ method: "POST" }).validator((input) => shareFileSchema.parse(input)).handler(createSsrRpc("b8fa41e338004e8d2503dc84c9587c689c12649088a23b6fdeb7a330a292f169"));
var pikpakShareSave = createServerFn({ method: "POST" }).validator((input) => shareSaveSchema.parse(input)).handler(createSsrRpc("5204ab679d3af1263a2105dc2530e0d6959c8857d85fb4ed1e2bae29dc5603d3"));
var pikpakRename = createServerFn({ method: "POST" }).validator((input) => renameSchema.parse(input)).handler(createSsrRpc("bd23e25b3f620ef0b25c4b235d2a52961fd05f570ab0a278bd61af0a1e8e72ae"));
var pikpakMkdir = createServerFn({ method: "POST" }).validator((input) => mkdirSchema.parse(input)).handler(createSsrRpc("5ce55b7328292e08958d999b3ff085628a1b1fe263cd9aec20b9ad6256b75770"));
var pikpakTrash = createServerFn({ method: "POST" }).validator((input) => trashSchema.parse(input)).handler(createSsrRpc("979682f6ba206411b947c3f6c9d604d96b7ac57c9750a8c320a21db805e7bb04"));
var pikpakCopy = createServerFn({ method: "POST" }).validator((input) => moveSchema.parse(input)).handler(createSsrRpc("0d48e9860898d6386d2d6015c3ea299bb1da66927ccbd8bbd0ecbdfacfdfdf5b"));
var uploadSchema = object({
	creds: credsSchema$1,
	parentId: string().max(128),
	name: string().min(1).max(255),
	size: number().int().min(0).max(Number.MAX_SAFE_INTEGER),
	gcid: string().regex(/^[a-fA-F0-9]{40}$/)
});
var pikpakBeginUpload = createServerFn({ method: "POST" }).validator((input) => uploadSchema.parse(input)).handler(createSsrRpc("3686429ed17570b253b9bd10c6ef80e03854c7c72109a55a9abd4c0089802518"));
var offlineSaveSchema = object({
	creds: credsSchema$1,
	url: string().min(8).max(2e4),
	parentId: string().max(128)
});
var pikpakOfflineSave = createServerFn({ method: "POST" }).validator((input) => offlineSaveSchema.parse(input)).handler(createSsrRpc("f86f3b1aaf1d84e4a682dcd20cd0de27175362cc9ca2414909ac5c4aa758c0fc"));
var pikpakOfflineList = createServerFn({ method: "POST" }).validator((input) => object({ creds: credsSchema$1 }).parse(input)).handler(createSsrRpc("08fc837acabc55058a68bd7f587c449dcb4f39d51b3c7e3b2cd431a0ae2fd71d"));
var pikpakMove = createServerFn({ method: "POST" }).validator((input) => moveSchema.parse(input)).handler(createSsrRpc("7f13503b6364f010156c5466568c6b899e8c76676a7a6bfb35b8cf661ea335f2"));
var WINDOWS_PAGE$1 = "https://github.com/cscchoi0224-del/Phoenix/releases/download/v1.2.11/Phoenix-Windows-1.2.11.zip";
function makeDeviceId$1() {
	const bytes = /* @__PURE__ */ new Uint8Array(16);
	crypto.getRandomValues(bytes);
	return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function Gate() {
	const deviceId = useShelf((s) => s.deviceId);
	const setDeviceId = useShelf((s) => s.setDeviceId);
	const setSession = useShelf((s) => s.setSession);
	const [username, setUsername] = (0, import_react.useState)("");
	const [password, setPassword] = (0, import_react.useState)("");
	const [remember, setRemember] = (0, import_react.useState)(true);
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [message, setMessage] = (0, import_react.useState)("");
	const [captchaUrl, setCaptchaUrl] = (0, import_react.useState)("");
	const [captchaToken, setCaptchaToken] = (0, import_react.useState)("");
	(0, import_react.useEffect)(() => {
		const saved = readLogin();
		if (!saved) return;
		setUsername(saved.username);
		setPassword(saved.password);
	}, []);
	async function submit(token) {
		const name = username.trim();
		if (!name || !password) {
			setMessage("請輸入 PikPak 帳號與密碼。");
			return;
		}
		setBusy(true);
		setMessage("");
		const id = deviceId.length === 32 ? deviceId : makeDeviceId$1();
		if (id !== deviceId) setDeviceId(id);
		try {
			const result = await pikpakLogin({ data: {
				username: name,
				password,
				deviceId: id,
				captchaToken: token || void 0
			} });
			if (!result.ok || !result.creds || !result.username) {
				setCaptchaUrl(result.captchaUrl ?? "");
				setCaptchaToken(result.captchaToken ?? "");
				setMessage(result.captchaUrl ? "" : result.message || "登入沒有完成，請再試一次。");
				return;
			}
			setPassword("");
			setCaptchaUrl("");
			setCaptchaToken("");
			if (remember) writeLogin({
				username: name,
				password
			});
			else clearLogin();
			setSession(result.username, result.creds);
		} catch {
			setMessage("登入沒有完成，請再試一次。");
		} finally {
			setBusy(false);
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(22rem,32rem)]",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
			className: "relative hidden overflow-hidden border-r border-line bg-panel lg:block",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,color-mix(in_srgb,var(--color-brass)_28%,transparent),transparent_42%)]" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "relative flex h-full flex-col justify-end p-10",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RealmSwitch, { size: "hero" })
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("section", {
			className: "flex min-h-screen flex-col justify-center bg-ink px-6 py-10",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mx-auto w-full max-w-sm",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "lg:hidden",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RealmSwitch, {})
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "mt-2 text-xl font-semibold text-ivory",
						children: "接入 PikPak"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						className: "mt-6 space-y-3",
						onSubmit: (event) => {
							event.preventDefault();
							submit();
						},
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-sm text-mist",
								children: ["帳號", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: username,
									autoComplete: "username",
									onChange: (event) => setUsername(event.target.value),
									className: "mt-1 h-11 w-full rounded-lg border border-line bg-panel px-3 text-ivory"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "block text-sm text-mist",
								children: ["密碼", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "password",
									value: password,
									autoComplete: "current-password",
									onChange: (event) => setPassword(event.target.value),
									className: "mt-1 h-11 w-full rounded-lg border border-line bg-panel px-3 text-ivory"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex items-center gap-2 text-sm text-ivory",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									type: "checkbox",
									checked: remember,
									onChange: (event) => setRemember(event.target.checked),
									className: "size-4 accent-brass"
								}), "記住登入"]
							}),
							message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-sm text-danger",
								children: message
							}) : null,
							captchaUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
								href: captchaUrl,
								target: "_blank",
								rel: "noreferrer",
								className: "block text-sm text-brass underline underline-offset-4",
								children: "前往 PikPak 完成驗證"
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								disabled: busy,
								className: "h-11 w-full rounded-lg bg-brass font-semibold text-ink disabled:opacity-60",
								children: busy ? "正在登入" : "進入片庫"
							}),
							captchaToken ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								disabled: busy,
								onClick: () => void submit(captchaToken),
								className: "h-11 w-full rounded-lg border border-line text-ivory",
								children: "我已完成驗證"
							}) : null
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
						href: WINDOWS_PAGE$1,
						download: "Phoenix-Windows-1.2.11.zip",
						className: "mt-8 inline-flex text-sm text-mist underline underline-offset-4",
						children: "下載 Windows 版"
					})
				]
			})
		})]
	});
}
function desktopBridge() {
	if (typeof window === "undefined") return null;
	const bridge = window.pianxia;
	return bridge?.desktop ? bridge : null;
}
function desktopPlay(body) {
	const play = desktopBridge()?.play;
	return play ? play(body) : null;
}
async function copyText(value) {
	try {
		await navigator.clipboard.writeText(value);
		return true;
	} catch {
		return false;
	}
}
function FilmSheet({ file, share, onClose, onAuthLost, onCaptcha }) {
	const setCreds = useShelf((s) => s.setCreds);
	const [detail, setDetail] = (0, import_react.useState)(file);
	const [choices, setChoices] = (0, import_react.useState)([]);
	const [picked, setPicked] = (0, import_react.useState)("");
	const [message, setMessage] = (0, import_react.useState)("");
	const [note, setNote] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(true);
	(0, import_react.useEffect)(() => {
		let live = true;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		setBusy(true);
		(share ? pikpakShareFile({ data: {
			creds,
			shareId: share.shareId,
			fileId: file.id,
			passCodeToken: share.passCodeToken
		} }) : pikpakDetail({ data: {
			creds,
			fileId: file.id
		} })).then((raw) => {
			if (!live) return;
			const result = raw;
			if (result.creds) setCreds(result.creds);
			if (!result.ok) {
				if (result.code === "auth") onAuthLost();
				if (result.code === "captcha" && result.captchaUrl) onCaptcha(result.captchaUrl);
				setMessage(result.message || "這部影片暫時沒有可播放的連結。");
				setBusy(false);
				return;
			}
			if (result.file) setDetail({
				...file,
				...result.file,
				name: result.file.name || file.name
			});
			const next = result.choices ?? [];
			setChoices(next);
			const origin = next.find((choice) => choice.origin) ?? next.find((choice) => choice.browserSafe) ?? next[0];
			setPicked(origin?.id ?? "");
			setBusy(false);
		}).catch(() => {
			if (!live) return;
			setMessage("這部影片暫時沒有可播放的連結。");
			setBusy(false);
		});
		return () => {
			live = false;
		};
	}, [
		file,
		onAuthLost,
		onCaptcha,
		setCreds,
		share
	]);
	const current = choices.find((choice) => choice.id === picked) ?? choices[0];
	const src = current ? withAppPrefix(`/api/media?u=${encodeURIComponent(current.url)}`) : "";
	async function openMpv() {
		const urls = choices.filter((choice) => choice.origin).map((choice) => choice.url);
		const list = urls.length ? urls : current ? [current.url] : [];
		if (!list.length) {
			setNote("這部影片暫時沒有可播放的連結。");
			return;
		}
		const payload = {
			urls: list,
			titles: list.map(() => detail.name),
			theme: useShelf.getState().theme,
			...picturePayload()
		};
		setNote("");
		try {
			const local = await desktopPlay(payload);
			const data = local ?? await fetch(withAppPrefix("/api/play"), {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(payload)
			}).then((response) => response.json().catch(() => null));
			if (local?.ok && local.dlss) setNote(local.dlss);
			else if (!data?.ok && !local?.ok) setNote(data?.message || "沒有打開 MPV。");
		} catch {
			setNote("沒有打開 MPV。");
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "fixed inset-0 z-40 flex items-end justify-center bg-ink/80 p-0 sm:items-center sm:p-6",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": detail.name || "影片",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "rise-in flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-card border border-line bg-panel sm:rounded-card",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-start justify-between gap-3 border-b border-line px-4 py-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "min-w-0",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-xs tracking-widest text-brass",
						children: "影片"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "truncate font-display text-xl text-ivory",
						children: detail.name || file.name
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: onClose,
					className: "grid size-11 place-items-center rounded-lg text-ivory",
					"aria-label": "關閉",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-5" })
				})]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "min-h-0 flex-1 overflow-y-auto p-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "overflow-hidden rounded-xl bg-ink",
						children: src ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
							src,
							controls: true,
							playsInline: true,
							className: "aspect-video w-full bg-black",
							poster: detail.thumbnailLink ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(detail.thumbnailLink)}`) : void 0
						}, src) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "grid aspect-video place-items-center text-sm text-mist",
							children: busy ? "正在取得直鏈" : "這部影片暫時沒有可播放的連結。"
						})
					}),
					message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-2 text-sm text-danger",
						children: message
					}) : null,
					choices.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-3 flex flex-wrap gap-2",
						children: choices.map((choice) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => setPicked(choice.id),
							className: `h-10 rounded-lg border px-3 text-sm ${choice.id === (current?.id ?? "") ? "border-brass text-brass" : "border-line text-ivory"}`,
							children: choice.label
						}, choice.id + choice.url))
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "mt-4 flex flex-wrap gap-2",
						children: [desktopBridge()?.play ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void openMpv(),
							className: "h-11 rounded-lg bg-brass px-4 font-semibold text-ink",
							children: "用 MPV 打開"
						}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: !current,
							onClick: () => void copyText(current?.url ?? "").then((ok) => {
								if (!ok) setNote("複製失敗，請再試一次。");
								else setNote("");
							}),
							className: "h-11 rounded-lg border border-line px-4 text-ivory disabled:opacity-40",
							children: "複製直鏈"
						})]
					}),
					note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-3 text-sm text-mist",
						children: note
					}) : null
				]
			})]
		})
	});
}
var VIDEO_EXT = /* @__PURE__ */ new Set([
	"mp4",
	"mkv",
	"avi",
	"mov",
	"wmv",
	"flv",
	"webm",
	"m4v",
	"ts",
	"m2ts",
	"rmvb",
	"rm",
	"mpg",
	"mpeg",
	"3gp",
	"ogv",
	"m2v",
	"vob"
]);
var IMAGE_EXT = /* @__PURE__ */ new Set([
	"jpg",
	"jpeg",
	"png",
	"gif",
	"webp",
	"bmp",
	"heic",
	"heif",
	"avif",
	"jfif",
	"tif",
	"tiff"
]);
function nameExt(name) {
	return name.trim().toLowerCase().match(/\.([a-z0-9]{2,8})$/)?.[1] ?? "";
}
function isImage(file) {
	if (file.kind !== "drive#file") return false;
	const named = nameExt(file.name);
	const field = file.extension.trim().toLowerCase().replace(/^\./, "");
	if (IMAGE_EXT.has(named) || IMAGE_EXT.has(field)) return true;
	const category = file.category.trim().toUpperCase();
	if (category === "IMAGE" || category === "PHOTO" || category === "PICTURE") return true;
	return file.mimeType.trim().toLowerCase().startsWith("image/");
}
function isVideo(file) {
	if (file.kind !== "drive#file" || isImage(file)) return false;
	const named = nameExt(file.name);
	const field = file.extension.trim().toLowerCase().replace(/^\./, "");
	if (VIDEO_EXT.has(named) || VIDEO_EXT.has(field)) return true;
	if (file.category.trim().toUpperCase() === "VIDEO") return true;
	return file.mimeType.trim().toLowerCase().startsWith("video/");
}
function formatBytes(size) {
	if (!Number.isFinite(size) || size <= 0) return "";
	const units = [
		"B",
		"KB",
		"MB",
		"GB",
		"TB"
	];
	let value = size;
	let unit = 0;
	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit += 1;
	}
	return `${value >= 10 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}
function formatDuration(seconds) {
	if (!Number.isFinite(seconds) || seconds <= 0) return "";
	const total = Math.round(seconds);
	const h = Math.floor(total / 3600);
	const m = Math.floor(total % 3600 / 60);
	const s = total % 60;
	const pad = (n) => String(n).padStart(2, "0");
	if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
	return `${m}:${pad(s)}`;
}
function parseShare(raw) {
	const text = raw.trim();
	if (!text) return null;
	try {
		const url = new URL(text);
		const parts = url.pathname.split("/").filter(Boolean);
		const marker = parts.indexOf("s");
		if (marker >= 0 && parts[marker + 1]) return {
			shareId: parts[marker + 1],
			parentId: parts[marker + 2] ?? "",
			passCode: url.searchParams.get("pass_code") ?? url.searchParams.get("pwd") ?? ""
		};
	} catch {}
	const match = text.match(/\/s\/([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?/);
	if (!match?.[1]) return null;
	return {
		shareId: match[1],
		parentId: match[2] ?? "",
		passCode: ""
	};
}
function quotaLabel(quota) {
	if (!quota) return "空間資訊讀取中";
	if (quota.unlimited) return `${formatBytes(quota.used)} · 不限`;
	if (!quota.limit) return formatBytes(quota.used);
	return `${formatBytes(quota.used)} / ${formatBytes(quota.limit)}`;
}
var jobs = [];
var targets = /* @__PURE__ */ new Map();
var controllers = /* @__PURE__ */ new Map();
var listeners = /* @__PURE__ */ new Set();
var credsRef = null;
var pumping = false;
var emitAt = 0;
function listJobs() {
	return jobs;
}
function subscribeDownloads(listener) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}
function emit(force = false) {
	const now = performance.now();
	if (!force && now - emitAt < 200) return;
	emitAt = now;
	for (const listener of listeners) listener();
}
function patch(id, partial, force = false) {
	const job = jobs.find((item) => item.id === id);
	if (!job) return;
	Object.assign(job, partial);
	emit(force);
}
function cancelDownload(id) {
	controllers.get(id)?.abort();
	desktopBridge()?.cancelDownload?.(id);
	patch(id, {
		status: "canceled",
		message: "已取消",
		speed: 0
	}, true);
}
function clearFinished() {
	for (let index = jobs.length - 1; index >= 0; index -= 1) {
		const status = jobs[index]?.status;
		if (status === "done" || status === "error" || status === "canceled") jobs.splice(index, 1);
	}
	emit(true);
}
async function pickSaveTarget(names) {
	const host = window;
	if (names.length > 1 && host.showDirectoryPicker) return {
		kind: "dir",
		handle: await host.showDirectoryPicker()
	};
	if (names.length === 1 && host.showSaveFilePicker) return {
		kind: "file",
		handle: await host.showSaveFilePicker({ suggestedName: names[0] || "download" })
	};
	return { kind: "memory" };
}
function dirDb() {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open("phoenix-downloads", 1);
		request.onupgradeneeded = () => request.result.createObjectStore("dir");
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}
async function readDownloadDir() {
	try {
		const db = await dirDb();
		const handle = await new Promise((resolve, reject) => {
			const request = db.transaction("dir").objectStore("dir").get("default");
			request.onsuccess = () => resolve(request.result ?? null);
			request.onerror = () => reject(request.error);
		});
		db.close();
		return handle;
	} catch {
		return null;
	}
}
async function saveDownloadDir(handle) {
	const db = await dirDb();
	await new Promise((resolve, reject) => {
		const tx = db.transaction("dir", "readwrite");
		tx.objectStore("dir").put(handle, "default");
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	db.close();
}
async function clearDownloadDir() {
	const db = await dirDb();
	await new Promise((resolve, reject) => {
		const tx = db.transaction("dir", "readwrite");
		tx.objectStore("dir").delete("default");
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
	db.close();
}
var PATH_KEY = "phoenix-download-path";
function readDownloadPath() {
	try {
		const parsed = JSON.parse(localStorage.getItem(PATH_KEY) || "null");
		if (parsed?.path && parsed.name) return {
			path: parsed.path,
			name: parsed.name
		};
	} catch {}
	return null;
}
function clearDownloadPath() {
	localStorage.removeItem(PATH_KEY);
}
async function chooseDownloadPlace() {
	const pick = desktopBridge()?.pickFolder;
	if (pick) {
		const result = await pick();
		if (!result?.ok || !result.path) return null;
		const saved = {
			path: result.path,
			name: result.name || result.path
		};
		localStorage.setItem(PATH_KEY, JSON.stringify(saved));
		return saved;
	}
	const host = window;
	if (!host.showDirectoryPicker) return null;
	const handle = await host.showDirectoryPicker();
	await saveDownloadDir(handle);
	return {
		name: handle.name,
		path: ""
	};
}
async function grantDownloadDir(request) {
	const host = window;
	let handle = await readDownloadDir();
	if (!handle && request && host.showDirectoryPicker) {
		handle = await host.showDirectoryPicker();
		await saveDownloadDir(handle);
	}
	if (!handle) return null;
	const options = { mode: "readwrite" };
	const gated = handle;
	let state = await gated.queryPermission?.(options).catch(() => "prompt") ?? "prompt";
	if (state !== "granted" && request) state = await gated.requestPermission?.(options).catch(() => "denied") ?? "denied";
	return state === "granted" ? handle : null;
}
async function listLocalDirectory(handle, prefix) {
	const out = [];
	const directory = handle;
	const iterator = directory.entries?.() ?? directory.values?.();
	if (!iterator) return out;
	for await (const item of iterator) {
		const entry = Array.isArray(item) ? item[1] : item;
		const name = Array.isArray(item) ? item[0] : entry.name;
		const id = `${prefix}/${name}`;
		if (entry.kind === "directory") {
			out.push({
				id,
				name,
				kind: "drive#folder",
				size: 0,
				modifiedTime: "",
				thumbnailLink: "",
				mimeType: "",
				extension: "",
				handle: entry
			});
			continue;
		}
		const file = await entry.getFile();
		const extension = name.includes(".") ? name.split(".").pop() ?? "" : "";
		const image = file.type.startsWith("image/") || /^(jpe?g|png|gif|webp|bmp|avif|heic|heif|jfif)$/i.test(extension);
		out.push({
			id,
			name,
			kind: "drive#file",
			size: file.size,
			modifiedTime: new Date(file.lastModified).toISOString(),
			thumbnailLink: image ? URL.createObjectURL(file) : "",
			mimeType: file.type,
			extension,
			localFile: file
		});
	}
	return out;
}
async function resolveDownloadTarget(names) {
	const saved = readDownloadPath();
	if (saved && desktopBridge()?.download) return {
		kind: "desktop",
		directory: saved.path
	};
	const handle = await readDownloadDir();
	if (handle) {
		const options = { mode: "readwrite" };
		const gated = handle;
		const current = await gated.queryPermission?.(options).catch(() => "prompt") ?? "prompt";
		if ((current === "granted" ? current : await gated.requestPermission?.(options).catch(() => "denied") ?? "denied") === "granted") return {
			kind: "dir",
			handle
		};
	}
	return pickSaveTarget(names);
}
function enqueueDownloads(files, creds, target) {
	credsRef = creds;
	for (const file of files) {
		targets.set(file.id, target);
		const existing = jobs.find((job) => job.id === file.id);
		if (existing && (existing.status === "queued" || existing.status === "linking" || existing.status === "downloading")) continue;
		const next = {
			id: file.id,
			name: file.name,
			size: file.size,
			loaded: 0,
			speed: 0,
			threads: 0,
			status: "queued",
			message: "排隊中"
		};
		if (existing) Object.assign(existing, next);
		else jobs.unshift(next);
	}
	emit(true);
	pump();
}
async function pump() {
	if (pumping) return;
	pumping = true;
	try {
		while (credsRef) {
			const job = jobs.find((item) => item.status === "queued");
			if (!job) break;
			await runJob(job);
		}
	} finally {
		pumping = false;
		if (jobs.some((job) => job.status === "queued")) pump();
	}
}
async function officialUrl(fileId) {
	if (!credsRef) throw new Error("請先登入。");
	const result = await pikpakOriginals({ data: {
		creds: credsRef,
		fileIds: [fileId],
		file: true
	} });
	if (result.creds) credsRef = result.creds;
	const url = result.links?.find((link) => link.id === fileId)?.url ?? "";
	if (!result.ok || !url) throw new Error(result.message || "沒有拿到官方直鏈。");
	return url;
}
var lane = "";
function resetLane() {
	lane = "";
}
async function pull(url, range, signal) {
	const headers = range ? { Range: range } : void 0;
	if (lane !== "proxy") {
		try {
			const direct = await fetch(url, {
				headers,
				signal,
				cache: "no-store"
			});
			if ((direct.status === 200 || direct.status === 206) && direct.type !== "opaque") {
				lane = "direct";
				return direct;
			}
			await direct.body?.cancel();
		} catch (error) {
			if (signal.aborted) throw error;
		}
		if (lane === "direct") throw new Error("官方 CDN 直連中斷。");
	}
	lane = "proxy";
	return fetch(withAppPrefix(`/api/download?u=${encodeURIComponent(url)}`), {
		headers,
		signal
	});
}
async function openWriter(job, target) {
	if (target.kind === "file") return target.handle.createWritable();
	if (target.kind === "dir") return (await target.handle.getFileHandle(job.name.replace(/[\\/]/g, "_"), { create: true })).createWritable();
	const parts = [];
	return {
		write: async (piece) => {
			if (piece instanceof ArrayBuffer || ArrayBuffer.isView(piece)) {
				const data = piece instanceof Uint8Array ? piece : new Uint8Array(piece instanceof ArrayBuffer ? piece : piece.buffer);
				const position = parts.reduce((sum, part) => sum + part.data.byteLength, 0);
				parts.push({
					position,
					data
				});
				return;
			}
			const data = piece.data instanceof Uint8Array ? piece.data : new Uint8Array(piece.data instanceof ArrayBuffer ? piece.data : piece.data.buffer);
			parts.push({
				position: piece.position,
				data
			});
		},
		close: async () => void 0,
		finish: async () => {
			parts.sort((a, b) => a.position - b.position);
			const blob = new Blob(parts.map((part) => new Uint8Array(part.data)));
			const link = document.createElement("a");
			link.href = URL.createObjectURL(blob);
			link.download = job.name;
			link.click();
			window.setTimeout(() => URL.revokeObjectURL(link.href), 6e4);
		}
	};
}
function threadsFor(size) {
	if (size < 8388608) return 1;
	if (size < 536870912) return 8;
	return 16;
}
async function runDesktop(job, directory, controller) {
	const bridge = desktopBridge();
	if (!bridge?.download) throw new Error("這台沒有直連下載。");
	patch(job.id, {
		status: "linking",
		message: "正在取得官方直鏈"
	}, true);
	const url = await officialUrl(job.id);
	if (controller.signal.aborted) throw new DOMException("canceled", "AbortError");
	let mark = performance.now();
	let markLoaded = 0;
	const stop = bridge.onDownload?.((payload) => {
		if (payload.id !== job.id) return;
		const now = performance.now();
		const speed = now - mark >= 400 ? (payload.loaded - markLoaded) / ((now - mark) / 1e3) : job.speed;
		if (now - mark >= 400) {
			mark = now;
			markLoaded = payload.loaded;
		}
		patch(job.id, {
			status: "downloading",
			loaded: payload.loaded,
			size: payload.total || job.size,
			threads: payload.threads,
			speed,
			message: `官方 CDN 直連 · ${payload.threads} 線`
		});
	});
	try {
		const result = await bridge.download({
			id: job.id,
			url,
			directory,
			name: job.name
		});
		if (controller.signal.aborted) throw new DOMException("canceled", "AbortError");
		if (!result?.ok) throw new Error(result?.message || "官方 CDN 直連沒有完成。");
		patch(job.id, {
			status: "done",
			message: "已完成",
			speed: 0,
			loaded: job.size
		}, true);
	} finally {
		stop?.();
	}
}
async function runJob(job) {
	const target = targets.get(job.id) ?? { kind: "memory" };
	const controller = new AbortController();
	controllers.set(job.id, controller);
	let writer = null;
	try {
		if (target.kind === "desktop") {
			await runDesktop(job, target.directory, controller);
			return;
		}
		resetLane();
		if (target.kind === "memory" && job.size > 536870912) throw new Error("檔案太大，請用 Chrome 或 Edge 選一個資料夾再下載。");
		patch(job.id, {
			status: "linking",
			message: "正在取得官方直鏈"
		}, true);
		const link = { url: await officialUrl(job.id) };
		if (controller.signal.aborted) throw new DOMException("canceled", "AbortError");
		const probe = await pull(link.url, "bytes=0-0", controller.signal);
		const total = Number((probe.headers.get("content-range") ?? "").split("/")[1]) || job.size;
		const ranged = probe.status === 206 && total > 1;
		await probe.body?.cancel();
		writer = await openWriter(job, target);
		job.size = total || job.size;
		job.loaded = 0;
		const threads = ranged ? threadsFor(job.size) : 1;
		patch(job.id, {
			status: "downloading",
			threads,
			size: job.size,
			message: lane === "direct" ? `${threads} 線 · 官方 CDN` : ranged ? `${threads} 線下載` : "單線下載"
		}, true);
		if (!ranged) await streamWhole(job, link, writer, controller.signal);
		else await streamParts(job, link, writer, threads, controller.signal);
		await writer.close();
		await writer.finish?.();
		if (job.status !== "canceled") patch(job.id, {
			status: "done",
			message: "已完成",
			speed: 0,
			loaded: job.size
		}, true);
	} catch (error) {
		await writer?.abort?.().catch(() => void 0);
		if (controller.signal.aborted || error instanceof DOMException && error.name === "AbortError") patch(job.id, {
			status: "canceled",
			message: "已取消",
			speed: 0
		}, true);
		else patch(job.id, {
			status: "error",
			speed: 0,
			message: error instanceof Error ? error.message : "下載沒有完成。"
		}, true);
	} finally {
		controllers.delete(job.id);
	}
}
async function streamWhole(job, link, writer, signal) {
	const response = await pull(link.url, "", signal);
	if (!response.ok || !response.body) throw new Error("官方直鏈沒有開始傳送。");
	const reader = response.body.getReader();
	let mark = performance.now();
	let markLoaded = 0;
	while (true) {
		const chunk = await reader.read();
		if (chunk.done) break;
		await writer.write(chunk.value);
		job.loaded += chunk.value.byteLength;
		const now = performance.now();
		if (now - mark >= 400) {
			patch(job.id, {
				loaded: job.loaded,
				speed: (job.loaded - markLoaded) / ((now - mark) / 1e3)
			});
			mark = now;
			markLoaded = job.loaded;
		}
	}
}
async function streamParts(job, link, writer, threads, signal) {
	const chunk = 4194304;
	const count = Math.ceil(job.size / chunk);
	let cursor = 0;
	let mark = performance.now();
	let markLoaded = 0;
	const worker = async () => {
		while (!signal.aborted) {
			const index = cursor;
			cursor += 1;
			if (index >= count) return;
			const start = index * chunk;
			const end = Math.min(job.size - 1, start + chunk - 1);
			const data = await readChunk(link, job.id, start, end, signal);
			await writer.write({
				type: "write",
				position: start,
				data
			});
			job.loaded += data.byteLength;
			const now = performance.now();
			if (now - mark >= 400) {
				patch(job.id, {
					loaded: job.loaded,
					speed: (job.loaded - markLoaded) / ((now - mark) / 1e3)
				});
				mark = now;
				markLoaded = job.loaded;
			}
		}
	};
	await Promise.all(Array.from({ length: Math.min(threads, count) }, () => worker()));
	if (signal.aborted) throw new DOMException("canceled", "AbortError");
}
async function readChunk(link, fileId, start, end, signal) {
	let last = "分片失敗";
	for (let attempt = 0; attempt < 4; attempt += 1) {
		if (signal.aborted) throw new DOMException("canceled", "AbortError");
		const response = await pull(link.url, `bytes=${start}-${end}`, signal);
		if (response.status === 401 || response.status === 403) {
			await response.body?.cancel();
			link.url = await officialUrl(fileId);
			continue;
		}
		if (response.status !== 206 && response.status !== 200) {
			await response.body?.cancel();
			last = `直鏈回應 ${response.status}`;
			await new Promise((resolve) => window.setTimeout(resolve, 300 * (attempt + 1)));
			continue;
		}
		const data = new Uint8Array(await response.arrayBuffer());
		if (data.byteLength === end - start + 1) return data;
		last = "分片長度不對";
	}
	throw new Error(last);
}
function amount(size) {
	return formatBytes(size) || "0 B";
}
function ratio(job) {
	if (!job.size) return 0;
	return Math.max(0, Math.min(1, job.loaded / job.size));
}
function DownloadsPage() {
	const [jobs, setJobs] = (0, import_react.useState)(() => listJobs().map((job) => ({ ...job })));
	(0, import_react.useEffect)(() => subscribeDownloads(() => setJobs(listJobs().map((job) => ({ ...job })))), []);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "min-h-0 flex-1 overflow-y-auto overscroll-contain",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex w-full flex-col gap-3 px-3 py-4 sm:px-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-3",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-lg",
							children: "下載"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-mist",
							children: "官方直鏈，多線程分段"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "ml-auto h-9 px-2 text-sm text-mist",
							onClick: clearFinished,
							children: "清除已完成"
						})
					]
				}),
				!jobs.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "py-16 text-center text-sm text-mist",
					children: "還沒有下載。在檔案上點選，或先選取再按下載。"
				}) : null,
				jobs.map((job) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
					className: "rounded-xl border border-line bg-panel p-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-start gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "truncate text-sm",
								children: job.name
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1 text-xs text-mist",
								children: [
									amount(job.loaded),
									" / ",
									amount(job.size),
									job.speed > 0 ? ` · ${amount(job.speed)}/s` : "",
									job.threads > 1 ? ` · ${job.threads} 線` : "",
									` · ${job.message}`
								]
							})]
						}), job.status === "queued" || job.status === "linking" || job.status === "downloading" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "grid size-8 place-items-center",
							"aria-label": "取消",
							onClick: () => cancelDownload(job.id),
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
						}) : null]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "mt-3 h-1 overflow-hidden rounded-full bg-ink",
						children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "h-full bg-brass",
							style: { width: `${Math.round(ratio(job) * 100)}%` }
						})
					})]
				}, job.id))
			]
		})
	});
}
function phaseLabel(phase) {
	if (phase === "PHASE_TYPE_COMPLETE") return "完成";
	if (phase === "PHASE_TYPE_ERROR") return "失敗";
	if (phase === "PHASE_TYPE_PENDING") return "等待";
	if (phase === "PHASE_TYPE_RUNNING") return "保存中";
	return "處理中";
}
function MagnetsPage({ parentId, onAuthLost, onCaptcha }) {
	const setCreds = useShelf((s) => s.setCreds);
	const [link, setLink] = (0, import_react.useState)("");
	const [items, setItems] = (0, import_react.useState)([]);
	const [message, setMessage] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(false);
	async function refresh() {
		const creds = useShelf.getState().creds;
		if (!creds) return;
		const result = await pikpakOfflineList({ data: { creds } });
		if (result.creds) setCreds(result.creds);
		if (!result.ok) {
			if (result.code === "auth") onAuthLost();
			if (result.code === "captcha" && result.captchaUrl) onCaptcha(result.captchaUrl);
			return;
		}
		setItems(result.items ?? []);
	}
	(0, import_react.useEffect)(() => {
		refresh();
		const timer = window.setInterval(() => void refresh(), 3e3);
		return () => window.clearInterval(timer);
	}, []);
	async function save() {
		const creds = useShelf.getState().creds;
		const url = link.trim();
		if (!creds || !url) return;
		setBusy(true);
		setMessage("");
		try {
			const result = await pikpakOfflineSave({ data: {
				creds,
				url,
				parentId
			} });
			if (result.creds) setCreds(result.creds);
			if (result.code === "auth") onAuthLost();
			if (result.code === "captcha" && result.captchaUrl) onCaptcha(result.captchaUrl);
			if (!result.ok) {
				setMessage(result.message || "沒有保存。");
				return;
			}
			setLink("");
			setMessage(result.message || "");
			if (result.tasks?.length) setItems((prev) => {
				const seen = new Set(result.tasks?.map((item) => item.id));
				return [...result.tasks ?? [], ...prev.filter((item) => !seen.has(item.id))];
			});
			refresh();
		} catch {
			setMessage("沒有保存。");
		} finally {
			setBusy(false);
		}
	}
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "min-h-0 flex-1 overflow-y-auto overscroll-contain",
		children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex w-full flex-col gap-3 px-3 py-4 sm:px-4",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "font-display text-lg",
					children: "磁力"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-sm text-mist",
					children: [
						"保存到",
						parentId ? "目前資料夾" : "雲端",
						"，進度會自動更新。"
					]
				})] }),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
					className: "flex flex-col gap-2 sm:flex-row",
					onSubmit: (event) => {
						event.preventDefault();
						save();
					},
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
						value: link,
						onChange: (event) => setLink(event.target.value),
						placeholder: "磁力或下載連結，一行一個",
						rows: 3,
						className: "min-h-20 w-full flex-1 rounded-lg border border-line bg-ink px-3 py-2 text-sm text-ivory"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "submit",
						disabled: busy || !link.trim(),
						className: "h-11 shrink-0 rounded-lg bg-brass px-4 font-semibold text-ink disabled:opacity-40",
						children: busy ? "保存中" : "保存"
					})]
				}),
				message ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm text-danger",
					children: message
				}) : null,
				!items.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "py-16 text-center text-sm text-mist",
					children: "還沒有保存任務。"
				}) : null,
				items.map((item) => {
					const width = item.phase === "PHASE_TYPE_COMPLETE" ? 100 : Math.max(0, Math.min(100, item.progress || 0));
					const failed = item.phase === "PHASE_TYPE_ERROR";
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
						className: "rounded-xl border border-line bg-panel p-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "truncate text-sm",
								children: item.name || "未命名"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: `mt-1 text-xs ${failed ? "text-danger" : "text-mist"}`,
								children: [
									phaseLabel(item.phase),
									item.size ? ` · ${formatBytes(item.size)}` : "",
									item.message ? ` · ${item.message}` : ""
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "mt-3 h-1 overflow-hidden rounded-full bg-ink",
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: `h-full ${failed ? "bg-danger" : "bg-brass"}`,
									style: { width: `${width}%` }
								})
							})
						]
					}, item.id);
				})
			]
		})
	});
}
var credsSchema = object({
	deviceId: string().regex(/^[a-f0-9]{32}$/i),
	userId: string().min(1).max(128),
	accessToken: string().min(10).max(12e3),
	refreshToken: string().min(10).max(12e3),
	accessExpiresAt: number(),
	captchaToken: string().max(12e3),
	captchaExpiresAt: number(),
	captchaAction: string().max(200).optional()
});
var mcpOpen = createServerFn({ method: "POST" }).validator((input) => object({ creds: credsSchema }).parse(input)).handler(createSsrRpc("347f6c0769e093323a1e5c3811c9f1b55e8a0538f6a865975e558a0146e10d35"));
var mcpClose = createServerFn({ method: "POST" }).validator((input) => object({ token: string().min(8).max(300) }).parse(input)).handler(createSsrRpc("6c5544a137d2dc06d4d7a47403933900fbe3e816167c9511fe8e48df31c052af"));
var DB_NAME$1 = "phoenix-lists";
var STORE$1 = "lists";
var opening$1 = null;
function openDb$1() {
	if (typeof indexedDB === "undefined") return Promise.resolve(null);
	if (opening$1) return opening$1;
	opening$1 = new Promise((resolve) => {
		const request = indexedDB.open(DB_NAME$1, 1);
		request.onupgradeneeded = () => {
			if (!request.result.objectStoreNames.contains(STORE$1)) request.result.createObjectStore(STORE$1);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => {
			opening$1 = null;
			resolve(null);
		};
	});
	return opening$1;
}
async function readCachedList(key) {
	const db = await openDb$1();
	if (!db) return null;
	return new Promise((resolve) => {
		const request = db.transaction(STORE$1).objectStore(STORE$1).get(key);
		request.onsuccess = () => {
			const value = request.result;
			resolve(value?.files ? value : null);
		};
		request.onerror = () => resolve(null);
	});
}
async function writeCachedList(key, entry) {
	const db = await openDb$1();
	if (!db) return;
	await new Promise((resolve) => {
		const request = db.transaction(STORE$1, "readwrite").objectStore(STORE$1).put(entry, key);
		request.onsuccess = () => resolve();
		request.onerror = () => resolve();
	});
}
var DB_NAME = "phoenix-thumbs";
var STORE = "thumbs";
var DB_VERSION = 2;
var memory = /* @__PURE__ */ new Map();
var inflight = /* @__PURE__ */ new Map();
var opening = null;
function openDb() {
	if (typeof indexedDB === "undefined") return Promise.resolve(null);
	if (opening) return opening;
	opening = new Promise((resolve) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE);
			db.createObjectStore(STORE);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => {
			opening = null;
			resolve(null);
		};
	});
	return opening;
}
function remember(id, url) {
	if (memory.has(id)) return memory.get(id) ?? url;
	memory.set(id, url);
	return url;
}
async function readBlob(id) {
	const db = await openDb();
	if (!db) return null;
	return new Promise((resolve) => {
		const request = db.transaction(STORE).objectStore(STORE).get(id);
		request.onsuccess = () => {
			const blob = request.result;
			resolve(blob instanceof Blob ? blob : null);
		};
		request.onerror = () => resolve(null);
	});
}
async function writeBlob(id, blob) {
	const db = await openDb();
	if (!db) return;
	await new Promise((resolve) => {
		const request = db.transaction(STORE, "readwrite").objectStore(STORE).put(blob, id);
		request.onsuccess = () => resolve();
		request.onerror = () => resolve();
	});
}
function peekThumb(id) {
	return memory.get(id) ?? "";
}
function loadThumb(id, remote) {
	const hit = memory.get(id);
	if (hit) return Promise.resolve(hit);
	const running = inflight.get(id);
	if (running) return running;
	const task = (async () => {
		try {
			const cached = await readBlob(id);
			if (cached) return remember(id, URL.createObjectURL(cached));
			if (!remote) return "";
			if (remote.startsWith("data:") || remote.startsWith("blob:")) return remember(id, remote);
			const response = await fetch(remote);
			if (!response.ok) return "";
			const blob = await response.blob();
			if (!blob.type.startsWith("image/") || blob.size < 32) return "";
			await writeBlob(id, blob);
			return remember(id, URL.createObjectURL(blob));
		} catch {
			return "";
		} finally {
			inflight.delete(id);
		}
	})();
	inflight.set(id, task);
	return task;
}
function gcidBlockSize(size) {
	let block = 262144;
	while (size / block > 512 && block < 2097152) block <<= 1;
	return block;
}
async function sha1(bytes) {
	return new Uint8Array(await crypto.subtle.digest("SHA-1", bytes));
}
function hex(bytes) {
	let out = "";
	for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
	return out;
}
async function gcidOf(file, onProgress) {
	const size = file.size;
	if (!size) return hex(await sha1(/* @__PURE__ */ new Uint8Array()));
	const block = gcidBlockSize(size);
	const parts = [];
	for (let offset = 0; offset < size; offset += block) {
		const slice = await file.slice(offset, Math.min(size, offset + block)).arrayBuffer();
		parts.push(await sha1(slice));
		onProgress?.(Math.min(1, (offset + slice.byteLength) / size));
	}
	const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) {
		joined.set(part, at);
		at += part.length;
	}
	return hex(await sha1(joined));
}
var KEY = "phoenix-tags";
function empty() {
	return {
		types: [],
		tags: [],
		films: []
	};
}
function newId() {
	return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `tag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
function cleanTagName(value) {
	const name = String(value || "").trim();
	if (!name || name.length > 80 || /[\\/]/.test(name)) return "";
	return name;
}
function validType(value) {
	if (!value || typeof value !== "object") return false;
	const row = value;
	return Boolean(row.id && cleanTagName(row.name));
}
function validTag(value) {
	if (!value || typeof value !== "object") return false;
	const row = value;
	return Boolean(row.id && row.typeId && cleanTagName(row.name));
}
function validFilm(value) {
	if (!value || typeof value !== "object") return false;
	const row = value;
	return Boolean(row.key && row.name && Array.isArray(row.tagIds));
}
function readTagBook() {
	if (typeof localStorage === "undefined") return empty();
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return empty();
		const parsed = JSON.parse(raw);
		const types = (Array.isArray(parsed.types) ? parsed.types : []).filter(validType).map((type) => ({
			id: type.id,
			name: cleanTagName(type.name)
		}));
		const typeIds = new Set(types.map((type) => type.id));
		const tags = (Array.isArray(parsed.tags) ? parsed.tags : []).filter(validTag).filter((tag) => typeIds.has(tag.typeId)).map((tag) => ({
			id: tag.id,
			typeId: tag.typeId,
			name: cleanTagName(tag.name)
		}));
		const tagIds = new Set(tags.map((tag) => tag.id));
		return {
			types,
			tags,
			films: (Array.isArray(parsed.films) ? parsed.films : []).filter(validFilm).map((film) => ({
				...film,
				kind: "drive#file",
				thumbnailLink: String(film.thumbnailLink || "").startsWith("data:") ? "" : String(film.thumbnailLink || ""),
				tagIds: film.tagIds.filter((id) => tagIds.has(id))
			})).filter((film) => film.tagIds.length)
		};
	} catch {
		return empty();
	}
}
function writeTagBook(book) {
	localStorage.setItem(KEY, JSON.stringify(book));
}
function filmKey(file) {
	if (file.local) {
		const path = String(file.localPath || file.id || "");
		return path ? `local:${path}` : "";
	}
	if (file.key && String(file.key).startsWith("cloud:")) return String(file.key);
	return file.id ? `cloud:${file.id}` : "";
}
function snapshot(file, tagIds) {
	const thumb = String(file.thumbnailLink || "");
	return {
		key: filmKey(file),
		id: String(file.id || ""),
		name: String(file.name || "影片"),
		kind: "drive#file",
		size: Number(file.size) || 0,
		modifiedTime: String(file.modifiedTime || ""),
		thumbnailLink: thumb.startsWith("data:") ? "" : thumb,
		category: String(file.category || ""),
		mimeType: String(file.mimeType || ""),
		extension: String(file.extension || ""),
		duration: Number(file.duration) || 0,
		width: Number(file.width) || 0,
		height: Number(file.height) || 0,
		local: Boolean(file.local),
		localPath: String(file.localPath || ""),
		tagIds
	};
}
function labelFor(book, file) {
	const film = book.films.find((item) => item.key === filmKey(file));
	if (!film) return "";
	return film.tagIds.map((id) => book.tags.find((tag) => tag.id === id)?.name || "").filter(Boolean).join(" · ");
}
function namesFor(book, file) {
	const film = book.films.find((item) => item.key === filmKey(file));
	if (!film) return "";
	return film.tagIds.map((id) => {
		const tag = book.tags.find((item) => item.id === id);
		if (!tag) return "";
		const type = book.types.find((item) => item.id === tag.typeId);
		return type ? `${type.name} ${tag.name}` : tag.name;
	}).filter(Boolean).join(" ");
}
function filmsAsFiles(book) {
	return book.films.map((film) => ({
		...film,
		starred: false,
		tagIds: film.tagIds,
		tagLabel: film.tagIds.map((id) => book.tags.find((tag) => tag.id === id)?.name || "").filter(Boolean).join(" · "),
		tagNames: film.tagIds.map((id) => {
			const tag = book.tags.find((item) => item.id === id);
			if (!tag) return "";
			const type = book.types.find((item) => item.id === tag.typeId);
			return type ? `${type.name} ${tag.name}` : tag.name;
		}).filter(Boolean).join(" ")
	}));
}
function createType(book, value) {
	const name = cleanTagName(value);
	if (!name) return {
		ok: false,
		message: "這個名稱不能用。"
	};
	if (book.types.some((type) => type.name === name)) return {
		ok: false,
		message: "已經有這個類型。"
	};
	const id = newId();
	return {
		ok: true,
		id,
		book: {
			...book,
			types: [...book.types, {
				id,
				name
			}]
		}
	};
}
function createTag(book, typeId, value) {
	const name = cleanTagName(value);
	if (!book.types.some((type) => type.id === typeId)) return {
		ok: false,
		message: "請先選定類型。"
	};
	if (!name) return {
		ok: false,
		message: "這個名稱不能用。"
	};
	if (book.tags.some((tag) => tag.typeId === typeId && tag.name === name)) return {
		ok: false,
		message: "這個類型下已經有這個標籤。"
	};
	const id = newId();
	return {
		ok: true,
		id,
		book: {
			...book,
			tags: [...book.tags, {
				id,
				typeId,
				name
			}]
		}
	};
}
function renameType(book, typeId, value) {
	const name = cleanTagName(value);
	if (!name) return {
		ok: false,
		message: "這個名稱不能用。"
	};
	if (book.types.some((type) => type.id !== typeId && type.name === name)) return {
		ok: false,
		message: "已經有這個類型。"
	};
	if (!book.types.some((type) => type.id === typeId)) return {
		ok: false,
		message: "找不到這個類型。"
	};
	return {
		ok: true,
		book: {
			...book,
			types: book.types.map((type) => type.id === typeId ? {
				...type,
				name
			} : type)
		}
	};
}
function renameTag(book, tagId, value) {
	const name = cleanTagName(value);
	const current = book.tags.find((tag) => tag.id === tagId);
	if (!current) return {
		ok: false,
		message: "找不到這個標籤。"
	};
	if (!name) return {
		ok: false,
		message: "這個名稱不能用。"
	};
	if (book.tags.some((tag) => tag.id !== tagId && tag.typeId === current.typeId && tag.name === name)) return {
		ok: false,
		message: "這個類型下已經有這個標籤。"
	};
	return {
		ok: true,
		book: {
			...book,
			tags: book.tags.map((tag) => tag.id === tagId ? {
				...tag,
				name
			} : tag)
		}
	};
}
function removeType(book, typeId) {
	const gone = new Set(book.tags.filter((tag) => tag.typeId === typeId).map((tag) => tag.id));
	return {
		types: book.types.filter((type) => type.id !== typeId),
		tags: book.tags.filter((tag) => tag.typeId !== typeId),
		films: book.films.map((film) => ({
			...film,
			tagIds: film.tagIds.filter((id) => !gone.has(id))
		})).filter((film) => film.tagIds.length)
	};
}
function removeTag(book, tagId) {
	return removeTags(book, [tagId]);
}
function removeTags(book, ids) {
	const gone = new Set(ids);
	return {
		...book,
		tags: book.tags.filter((tag) => !gone.has(tag.id)),
		films: book.films.map((film) => ({
			...film,
			tagIds: film.tagIds.filter((id) => !gone.has(id))
		})).filter((film) => film.tagIds.length)
	};
}
function toggleFilmTag(book, file, tagId, on) {
	const key = filmKey(file);
	if (!key || !book.tags.some((tag) => tag.id === tagId)) return book;
	const films = book.films.map((film) => ({
		...film,
		tagIds: film.tagIds.slice()
	}));
	const found = films.find((film) => film.key === key);
	if (!found) {
		if (!on) return book;
		films.push(snapshot(file, [tagId]));
	} else {
		const ids = new Set(found.tagIds);
		if (on) ids.add(tagId);
		else ids.delete(tagId);
		found.tagIds = [...ids];
		found.name = String(file.name || found.name);
		const thumb = String(file.thumbnailLink || "");
		if (thumb && !thumb.startsWith("data:")) found.thumbnailLink = thumb;
	}
	return {
		...book,
		films: films.filter((film) => film.tagIds.length)
	};
}
function filmHasTag(book, file, tagId) {
	const film = book.films.find((item) => item.key === filmKey(file));
	return Boolean(film && film.tagIds.includes(tagId));
}
var WINDOWS_PAGE = "https://github.com/cscchoi0224-del/Phoenix/releases/download/v1.2.11/Phoenix-Windows-1.2.11.zip";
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
	const seen = /* @__PURE__ */ new Set();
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
	return `${snap.view}|${snap.crumbs.map((crumb) => crumb.id).join("/")}|${snap.pinCrumbs.map((crumb) => crumb.id).join("/")}`;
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
	return arrange(decorated.filter((file) => {
		const names = String(file.tagNames || "").toLowerCase();
		if (needle && !file.name.toLowerCase().includes(needle) && !names.includes(needle)) return false;
		const ids = file.tagIds || [];
		return !wanted.length || wanted.every((id) => ids.includes(id));
	}), "", sort);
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
	const [crumbs, setCrumbs] = (0, import_react.useState)([{
		id: "",
		name: "雲端"
	}]);
	const [pinCrumbs, setPinCrumbs] = (0, import_react.useState)([{
		id: "",
		name: "常用"
	}]);
	const [files, setFiles] = (0, import_react.useState)([]);
	const [quota, setQuota] = (0, import_react.useState)(null);
	const [query, setQuery] = (0, import_react.useState)("");
	const [view, setView] = (0, import_react.useState)("folder");
	const [settled, setSettled] = (0, import_react.useState)(false);
	const [error, setError] = (0, import_react.useState)("");
	const [captchaUrl, setCaptchaUrl] = (0, import_react.useState)("");
	const [open, setOpen] = (0, import_react.useState)(null);
	const [webPlay, setWebPlay] = (0, import_react.useState)(null);
	const [photo, setPhoto] = (0, import_react.useState)(null);
	const photoStage = (0, import_react.useRef)(null);
	const photoWheel = (0, import_react.useRef)(0);
	const [menu, setMenu] = (0, import_react.useState)(null);
	const [drawer, setDrawer] = (0, import_react.useState)(null);
	const [drawerOn, setDrawerOn] = (0, import_react.useState)(false);
	const [shareLink, setShareLink] = (0, import_react.useState)("");
	const [sharePass, setSharePass] = (0, import_react.useState)("");
	const [shareError, setShareError] = (0, import_react.useState)("");
	const [shareBusy, setShareBusy] = (0, import_react.useState)(false);
	const [shareSession, setShareSession] = (0, import_react.useState)(null);
	const [note, setNote] = (0, import_react.useState)("");
	const [busy, setBusy] = (0, import_react.useState)(false);
	const [mcpToken, setMcpToken] = (0, import_react.useState)("");
	const [starredOverride, setStarredOverride] = (0, import_react.useState)({});
	const [starBook, setStarBook] = (0, import_react.useState)(() => readStars());
	const [picked, setPicked] = (0, import_react.useState)(/* @__PURE__ */ new Set());
	const [clip, setClip] = (0, import_react.useState)(null);
	const [naming, setNaming] = (0, import_react.useState)(null);
	const [draft, setDraft] = (0, import_react.useState)("");
	const [folderDraft, setFolderDraft] = (0, import_react.useState)(null);
	const [tagBook, setTagBook] = (0, import_react.useState)(() => readTagBook());
	const [tagTypeId, setTagTypeId] = (0, import_react.useState)("");
	const [pickedTags, setPickedTags] = (0, import_react.useState)([]);
	const [focusTag, setFocusTag] = (0, import_react.useState)("");
	const [tagPanel, setTagPanel] = (0, import_react.useState)(null);
	const [tagDetail, setTagDetail] = (0, import_react.useState)(null);
	const [typeName, setTypeName] = (0, import_react.useState)("");
	const [newTagName, setNewTagName] = (0, import_react.useState)("");
	const [renameValue, setRenameValue] = (0, import_react.useState)("");
	const [renaming, setRenaming] = (0, import_react.useState)("");
	const [deleteAsk, setDeleteAsk] = (0, import_react.useState)(false);
	const [tagWipe, setTagWipe] = (0, import_react.useState)("");
	const [menuOpen, setMenuOpen] = (0, import_react.useState)(false);
	const [navOpen, setNavOpen] = (0, import_react.useState)(true);
	const [desktop, setDesktop] = (0, import_react.useState)(false);
	const [held, setHeld] = (0, import_react.useState)([]);
	const [heldKey, setHeldKey] = (0, import_react.useState)("");
	const [pane, setPane] = (0, import_react.useState)("in");
	const [fileMenu, setFileMenu] = (0, import_react.useState)(null);
	const [band, setBand] = (0, import_react.useState)(null);
	const [moveOpen, setMoveOpen] = (0, import_react.useState)(false);
	const [moveCrumbs, setMoveCrumbs] = (0, import_react.useState)([{
		id: "",
		name: "雲端"
	}]);
	const [moveFolders, setMoveFolders] = (0, import_react.useState)([]);
	const [moveBusy, setMoveBusy] = (0, import_react.useState)(false);
	const [moveError, setMoveError] = (0, import_react.useState)("");
	const uploadRef = (0, import_react.useRef)(null);
	const uploadLock = (0, import_react.useRef)(false);
	const dragDepth = (0, import_react.useRef)(0);
	const [dragOver, setDragOver] = (0, import_react.useState)(false);
	const [downloadsOpen, setDownloadsOpen] = (0, import_react.useState)(false);
	const [magnetsOpen, setMagnetsOpen] = (0, import_react.useState)(false);
	const [localCrumbs, setLocalCrumbs] = (0, import_react.useState)([{
		id: "local-root",
		name: "本地"
	}]);
	const [localNeedsGrant, setLocalNeedsGrant] = (0, import_react.useState)(false);
	const localRootRef = (0, import_react.useRef)(null);
	const localDirRef = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const requestId = (0, import_react.useRef)(0);
	const thumbStop = (0, import_react.useRef)(null);
	const historyRef = (0, import_react.useRef)([{
		view: "folder",
		crumbs: [{
			id: "",
			name: "雲端"
		}],
		pinCrumbs: [{
			id: "",
			name: "常用"
		}]
	}]);
	const historyAt = (0, import_react.useRef)(0);
	const applyingNav = (0, import_react.useRef)(null);
	const actionRef = (0, import_react.useRef)({
		back: () => {},
		forward: () => {},
		copy: () => {},
		cut: () => {},
		paste: () => {},
		selectAll: () => {},
		dismiss: () => {}
	});
	const layerRef = (0, import_react.useRef)({
		file: false,
		ask: false,
		photo: false,
		film: false,
		panel: false
	});
	const listCache = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const prefetched = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const prefetching = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const coverBusy = (0, import_react.useRef)(/* @__PURE__ */ new Set());
	const coverTries = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const coverPool = (0, import_react.useRef)(/* @__PURE__ */ new Map());
	const quotaRef = (0, import_react.useRef)(null);
	const clickTimer = (0, import_react.useRef)(null);
	const skipOpen = (0, import_react.useRef)(false);
	const marqueeMoved = (0, import_react.useRef)(false);
	const moveIds = (0, import_react.useRef)([]);
	const scrollerRef = (0, import_react.useRef)(null);
	const [readyKey, setReadyKey] = (0, import_react.useState)("");
	const [covers, setCovers] = (0, import_react.useState)(() => readCovers());
	const [coverTick, setCoverTick] = (0, import_react.useState)(0);
	const [trackKey, setTrackKey] = (0, import_react.useState)("");
	const parentId = crumbs[crumbs.length - 1]?.id ?? "";
	const pinAt = pinCrumbs[pinCrumbs.length - 1]?.id ?? "";
	const inPinsFolder = view === "pins" && pinAt !== "";
	const localAt = localCrumbs[localCrumbs.length - 1]?.id ?? "local-root";
	const sortKey = view === "local" ? `local:${localAt}` : view === "folder" || inPinsFolder ? `folder:${view === "folder" ? parentId : pinAt}` : view;
	const sort = sorts[sortKey] ?? defaultSort ?? "new";
	const navKey = view === "local" ? `local:${localAt}:${sort}` : view === "tags" ? `tags:${sort}` : `${view}:${view === "folder" ? parentId : inPinsFolder ? pinAt : view}:${sort}`;
	const cardSizeRef = (0, import_react.useRef)(cardSize);
	cardSizeRef.current = cardSize;
	const noteAuth = (0, import_react.useCallback)((result) => {
		if (result.creds) setCreds(result.creds);
		if (result.code === "auth") expire();
		if (result.code === "captcha" && result.captchaUrl) setCaptchaUrl(result.captchaUrl);
	}, [expire, setCreds]);
	const load = (0, import_react.useCallback)(async () => {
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
				const relative = localAt === "local-root" ? "" : localAt.slice(11);
				try {
					const listed = await listDir({
						directory: saved.path,
						relative
					});
					if (id !== requestId.current) return;
					setLocalNeedsGrant(false);
					setFiles(listed.map((file) => {
						return {
							id: `local-root/${relative ? `${relative}/${file.name}` : file.name}`,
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
							return hit ? {
								...file,
								thumbnailLink: hit.thumbnail
							} : file;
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
				for (const file of listed) if (file.handle) localDirRef.current.set(file.id, file.handle);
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
		if (bulk && !cached) readCachedList(navKey).then((disk) => {
			if (id !== requestId.current || !disk?.files.length || listCache.current.has(navKey)) return;
			listCache.current.set(navKey, disk);
			setFiles(disk.files);
			setSettled(true);
			setReadyKey(navKey);
		});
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
				if (shown) writeCachedList(navKey, shown);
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
	(0, import_react.useEffect)(() => {
		if (!menu) {
			setDrawerOn(false);
			const timer = window.setTimeout(() => setDrawer(null), 340);
			return () => window.clearTimeout(timer);
		}
		setDrawer(menu);
	}, [menu]);
	(0, import_react.useEffect)(() => {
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
	(0, import_react.useEffect)(() => {
		if (!note || note.startsWith("正在")) return;
		const timer = window.setTimeout(() => setNote(""), 5e3);
		return () => window.clearTimeout(timer);
	}, [note]);
	(0, import_react.useEffect)(() => {
		if (!files.length) return;
		const known = readStars();
		const ids = files.filter((file) => file.kind === "drive#file" && (file.starred || view === "star") && known[file.id] === void 0).map((file) => file.id);
		if (!ids.length) return;
		const next = { ...known };
		for (const id of ids) next[id] = true;
		writeStars(next);
		setStarBook(next);
	}, [files, view]);
	(0, import_react.useEffect)(() => {
		setPicked(/* @__PURE__ */ new Set());
		setNaming(null);
		scrollerRef.current?.scrollTo({ top: 0 });
		load();
	}, [load]);
	(0, import_react.useEffect)(() => {
		setDesktop(Boolean(desktopBridge()));
	}, []);
	(0, import_react.useEffect)(() => {
		if (!desktop) return;
		if (heldKey === navKey && pane === "in") {
			setHeld(files);
			return;
		}
		if (readyKey !== navKey) {
			setPane("out");
			return;
		}
		if (listCache.current.has(navKey)) {
			setHeld(files);
			setHeldKey(navKey);
			setPane("in");
			return;
		}
		setPane("out");
		const timer = window.setTimeout(() => {
			setHeld(files);
			setHeldKey(navKey);
			setPane("in");
		}, 70);
		return () => window.clearTimeout(timer);
	}, [
		desktop,
		files,
		heldKey,
		navKey,
		pane,
		readyKey
	]);
	(0, import_react.useEffect)(() => {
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
	(0, import_react.useEffect)(() => {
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
	}, [
		moveCrumbs,
		moveOpen,
		noteAuth
	]);
	(0, import_react.useEffect)(() => {
		if (view === "pins" && !pinAt) setFiles(pins.map(pinAsFile));
	}, [
		pinAt,
		pins,
		view
	]);
	(0, import_react.useEffect)(() => {
		const snap = {
			view,
			crumbs: crumbs.map((crumb) => ({ ...crumb })),
			pinCrumbs: pinCrumbs.map((crumb) => ({ ...crumb }))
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
		view
	]);
	const stepHistory = (0, import_react.useCallback)((dir) => {
		const nextAt = historyAt.current + dir;
		const snap = historyRef.current[nextAt];
		if (!snap) return;
		historyAt.current = nextAt;
		applyingNav.current = snapKey(snap);
		setView(snap.view);
		setCrumbs(snap.crumbs.map((crumb) => ({ ...crumb })));
		setPinCrumbs(snap.pinCrumbs.map((crumb) => ({ ...crumb })));
	}, []);
	(0, import_react.useEffect)(() => {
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
		function swallowSide(event) {
			if (event.button === 3 || event.button === 4) {
				event.preventDefault();
				event.stopPropagation();
			}
		}
		function onSide(event) {
			if (event.button !== 3 && event.button !== 4) return;
			event.preventDefault();
			event.stopPropagation();
			if (event.button === 3) actionRef.current.back();
			else actionRef.current.forward();
		}
		window.addEventListener("keydown", onKey);
		window.addEventListener("mousedown", swallowSide, true);
		window.addEventListener("mouseup", onSide, true);
		window.addEventListener("auxclick", swallowSide, true);
		return () => {
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("mousedown", swallowSide, true);
			window.removeEventListener("mouseup", onSide, true);
			window.removeEventListener("auxclick", swallowSide, true);
		};
	}, []);
	const prefetchFolder = (0, import_react.useCallback)((folderId) => {
		if (!folderId || String(folderId).startsWith("local-")) return;
		const sortName = useShelf.getState().sorts[`folder:${folderId}`] ?? useShelf.getState().defaultSort ?? "new";
		const key = `folder:${folderId}:${sortName}`;
		if (listCache.current.has(key) || prefetched.current.has(key) || prefetching.current.has(key)) return;
		const creds = useShelf.getState().creds;
		if (!creds) return;
		prefetching.current.add(key);
		pikpakList({ data: {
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
	const visible = (0, import_react.useMemo)(() => presentFiles(files, tagBook, view, pickedTags, query, sort), [
		files,
		pickedTags,
		query,
		sort,
		tagBook,
		view
	]);
	const gridFiles = desktop ? presentFiles(held, tagBook, view, pickedTags, query, sort) : visible;
	(0, import_react.useEffect)(() => {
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
	(0, import_react.useEffect)(() => {
		if (!photo) return;
		const list = gridFiles.filter((file) => isImage(file));
		const index = list.findIndex((file) => file.id === photo.id);
		if (index < 0) return;
		for (let step = 1; step <= 3; step += 1) for (const file of [list[index + step], list[index - step]]) {
			if (!file || peekThumb(file.id)) continue;
			const remote = photoRemote(file);
			if (remote) loadThumb(file.id, remote);
		}
	}, [photo, gridFiles]);
	(0, import_react.useEffect)(() => {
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
					for (const row of rows) if (row.kind === "drive#file" && row.thumbnailLink && !urls.includes(row.thumbnailLink)) urls.push(row.thumbnailLink);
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
				setCovers((currentCovers) => currentCovers[folderId] === url ? currentCovers : {
					...currentCovers,
					[folderId]: url
				});
			} catch {
				coverBusy.current.delete(folderId);
			}
		}
		Promise.all(Array.from({ length: width }, async () => {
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
					parentId: here,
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
			setBand({
				left,
				top,
				width,
				height
			});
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
	function openMove() {
		const ids = (selected.length ? selected : menuTarget ? [menuTarget] : []).filter((file) => !file.local).map((file) => file.id);
		if (!ids.length || view === "local") {
			setNote("這裡不能移動。");
			return;
		}
		moveIds.current = ids.slice(0, 100);
		setMoveCrumbs([{
			id: "",
			name: "雲端"
		}]);
		setMoveFolders([]);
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
		if (taken.has(name)) for (let index = 2; index < 100; index += 1) {
			const next = `新資料夾 (${index})`;
			if (!taken.has(next)) {
				name = next;
				break;
			}
		}
		setFileMenu(null);
		setFolderDraft(name);
	}
	async function makeLocalFolder(name) {
		const saved = readDownloadPath();
		const mkdir = desktopBridge()?.mkdir;
		if (saved?.path && mkdir) {
			const relative = localAt === "local-root" ? name : `${localAt.slice(11)}/${name}`;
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
		for (const id of made) for (const file of files || []) book = toggleFilmTag(book, file, id, true);
		saveTags(book);
		setFocusTag(lastId);
		setNewTagName("");
		setRenaming("");
		setNote(failed.length ? `已新增。這幾個沒有加上：${failed.join("、")}` : "");
		return true;
	}
	function openTagDetail(kind, item) {
		setTagDetail({
			kind,
			id: item.id
		});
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
			saveTags({
				types: [],
				tags: [],
				films: []
			});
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
			fileIds: ids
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
		const local = await desktopPlay({
			urls: result.links.map((link) => link.url),
			titles: result.links.map(() => file.name),
			theme,
			...picturePayload()
		});
		if (local) {
			setNote(local.ok ? [local.dlss, local.hdr].filter(Boolean).join(" ") : local.message || "沒有打開。");
			return;
		}
		setWebPlay({
			items: result.links.map((link) => ({
				url: link.url,
				title: file.name,
				blob: false
			})),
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
	async function playList(mode) {
		const videos = gridFiles.filter(isVideo);
		if (!videos.length) {
			setNote("子資料夾裡沒有影片。");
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
				items: files.map((file) => ({
					url: URL.createObjectURL(file.localFile),
					title: file.name,
					blob: true
				})),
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
		const local = await desktopPlay({
			urls: result.links.map((link) => link.url),
			titles: result.links.map(titleOf),
			theme,
			...picturePayload()
		});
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
	const trail = view === "tags" ? [{
		id: "tags",
		name: "標籤"
	}, ...pickedTagRows.map((tag) => ({
		id: tag.id,
		name: tag.name
	}))] : view === "local" ? localCrumbs : view === "pins" ? pinCrumbs : view === "folder" ? crumbs : [{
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
		forward: () => stepHistory(1),
		copy: copySelection,
		cut: cutSelection,
		paste: () => {
			paste();
		},
		selectAll,
		dismiss: () => {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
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
			dragOver ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none absolute inset-0 z-40 grid place-items-center bg-ink/75",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "rounded-xl border border-line bg-panel px-6 py-4 text-sm",
					children: "放開即可上傳到這個資料夾"
				})
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
				className: "relative z-20 shrink-0 border-b border-line bg-ink/95 backdrop-blur",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex items-center gap-2 px-3 py-3 sm:px-5",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RealmSwitch, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "ml-auto flex items-center gap-1",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "grid size-11 place-items-center rounded-lg lg:hidden",
								"aria-label": "選單",
								onClick: () => setMenuOpen((v) => !v),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, { className: "size-5" })
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: `nav-clip ${navOpen ? "is-open" : ""}`,
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("nav", {
									className: `${menuOpen ? "flex" : "hidden"} absolute inset-x-0 top-full flex-col gap-1 border-b border-line bg-panel p-2 lg:static lg:flex lg:flex-row lg:border-0 lg:bg-transparent lg:p-0`,
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => void enterLocal(),
											className: `h-10 rounded-lg border px-3 text-sm ${view === "local" ? "border-brass-deep bg-brass-deep text-ivory" : "border-line text-ivory"}`,
											children: "本地"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setView("tags");
												setMenuOpen(false);
												setQuery("");
											},
											className: `h-10 rounded-lg border px-3 text-sm ${view === "tags" ? "border-brass-deep bg-brass-deep text-ivory" : "border-line text-ivory"}`,
											children: "標籤"
										}),
										[
											["folder", "雲端"],
											["all", "全部"],
											["star", "收藏"],
											["pins", "常用"]
										].map(([id, label]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setView(id);
												setMenuOpen(false);
												setQuery("");
											},
											className: `h-10 rounded-lg border px-3 text-sm ${view === id ? "border-brass-deep bg-brass-deep text-ivory" : "border-line text-ivory"}`,
											children: label
										}, id)),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											className: "h-10 rounded-lg border border-line px-3 text-sm",
											onClick: () => {
												setMenu("share");
												setMenuOpen(false);
											},
											children: "分享"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											className: "h-10 rounded-lg border border-line px-3 text-sm",
											onClick: () => {
												setMenu("settings");
												setMenuOpen(false);
											},
											children: "設定"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "hidden size-10 place-items-center rounded-lg border border-line lg:grid",
								"aria-label": navOpen ? "收合選單" : "打開選單",
								"aria-expanded": navOpen,
								onClick: () => setNavOpen((open) => !open),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronRight, { className: `nav-chevron size-4 ${navOpen ? "is-open" : ""}` })
							})
						]
					})]
				})
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "z-10 shrink-0 border-b border-line bg-ink/95 backdrop-blur",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex w-full flex-col gap-3 px-3 py-3 sm:px-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "shelf-tools flex flex-wrap items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "flex min-w-0 basis-full items-center gap-1 text-sm sm:basis-auto sm:flex-1",
									children: trail.map((crumb, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "max-w-40 truncate text-mist",
										onClick: () => {
											if (view === "tags") {
												if (index === 0) setPickedTags([]);
												else setPickedTags((current) => current.filter((id) => id !== crumb.id));
												return;
											}
											if (view === "local") setLocalCrumbs(localCrumbs.slice(0, index + 1));
											else if (view === "pins") setPinCrumbs(pinCrumbs.slice(0, index + 1));
											else if (view === "folder") setCrumbs(crumbs.slice(0, index + 1));
										},
										children: [index ? " / " : "", crumb.name]
									}, `${crumb.id}-${index}`))
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
									className: "shelf-search relative min-w-0 flex-1 sm:max-w-xs",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Search, { className: "pointer-events-none absolute top-3 left-3 size-4 text-mist" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: query,
										onChange: (event) => setQuery(event.target.value),
										placeholder: view === "tags" ? "搜尋標籤或影片" : view === "local" ? "搜尋本地" : view === "star" ? "搜尋收藏" : view === "pins" ? "搜尋常用" : view === "all" ? "搜尋全部影片" : "搜尋這個資料夾",
										className: "h-10 w-full rounded-lg border border-line bg-panel pr-3 pl-10 text-sm"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line px-3 text-sm",
									"aria-label": "清單播放",
									onClick: () => void playList("order"),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ListVideo, { className: "size-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "max-lg:sr-only",
										children: "清單播放"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line px-3 text-sm",
									"aria-label": "隨機播放",
									onClick: () => void playList("shuffle"),
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Shuffle, { className: "size-4" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "max-lg:sr-only",
										children: "隨機播放"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: sort,
									onChange: (event) => setFolderSort(sortKey, event.target.value),
									"aria-label": "排序",
									className: "h-10 min-w-0 rounded-lg border border-line bg-panel px-2 text-sm max-lg:flex-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "new",
											children: "最近更新"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "name",
											children: "名稱"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "size",
											children: "檔案大小"
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
									value: cardSize,
									onChange: (event) => setCardSize(event.target.value),
									"aria-label": "卡片大小",
									className: "h-10 min-w-0 rounded-lg border border-line bg-panel px-2 text-sm max-lg:flex-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "sm",
											children: "小 · 10"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "md",
											children: "中 · 8"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
											value: "lg",
											children: "大 · 6"
										})
									]
								}),
								canMakeFolder ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "建立資料夾",
									title: "建立資料夾",
									disabled: busy,
									onClick: beginFolder,
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderPlus, { className: "size-4" })
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "上傳",
									disabled: busy,
									onClick: () => uploadRef.current?.click(),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Upload, { className: "size-4" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "下載",
									"aria-pressed": downloadsOpen,
									onClick: () => {
										setMagnetsOpen(false);
										setDownloadsOpen((open) => !open);
									},
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: `size-4 ${downloadsOpen ? "text-brass" : ""}` })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "磁力",
									"aria-pressed": magnetsOpen,
									onClick: () => {
										setDownloadsOpen(false);
										setMagnetsOpen((open) => !open);
									},
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Magnet, { className: `size-4 ${magnetsOpen ? "text-brass" : ""}` })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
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
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "grid size-10 shrink-0 place-items-center rounded-lg border border-line",
									"aria-label": "重新整理",
									onClick: () => void load(),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "size-4" })
								})
							]
						}),
						captchaUrl ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "text-sm text-brass",
							children: [
								"需要驗證。",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "underline underline-offset-4",
									href: captchaUrl,
									target: "_blank",
									rel: "noreferrer",
									children: "打開驗證頁"
								}),
								"，完成後按重新整理。"
							]
						}) : null,
						error ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-danger",
							children: error
						}) : null,
						note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-mist",
							children: note
						}) : null,
						folderDraft != null ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							className: "flex flex-wrap items-center gap-2",
							onSubmit: (event) => {
								event.preventDefault();
								commitFolder();
							},
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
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
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									disabled: busy,
									className: "h-10 rounded-lg bg-brass px-3 text-sm font-semibold text-ink disabled:opacity-60",
									children: "建立"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-10 rounded-lg border border-line px-3 text-sm",
									onClick: () => setFolderDraft(null),
									children: "取消"
								})
							]
						}) : null,
						selected.length || clip ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							"data-selection-keep": "",
							className: "flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-sm",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [selected.length, " 個"] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.length,
									onClick: copySelection,
									children: "複製"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.length,
									onClick: cutSelection,
									children: "剪下"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !canPaste || busy,
									onClick: () => void paste(),
									children: "貼上"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.length || view === "local" || busy,
									onClick: openMove,
									children: "移動"
								}),
								selected.some((file) => file.kind === "drive#file") ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									onClick: () => {
										const filesOnly = selected.filter((file) => file.kind === "drive#file");
										starMany(filesOnly, !filesOnly.every((file) => isStarred(file)));
									},
									children: selected.filter((file) => file.kind === "drive#file").every((file) => isStarred(file)) ? "取消收藏" : "加入收藏"
								}) : null,
								selected.some((file) => file.kind === "drive#folder") ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									onClick: () => addPins(selected.filter((file) => file.kind === "drive#folder").map(toPin)),
									children: "加入常用"
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: view === "local" || !selected.some((file) => file.kind === "drive#file" && !file.local),
									onClick: () => {
										startDownloads(selected);
									},
									children: "下載"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2",
									disabled: !selected.some((file) => isVideo(file)),
									onClick: () => openTagPanel(selected),
									children: "標籤"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-9 px-2 text-danger",
									disabled: !selected.length || view === "local",
									onClick: () => setDeleteAsk(true),
									children: "刪除"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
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
				children: downloadsOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(DownloadsPage, {}) : magnetsOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MagnetsPage, {
					parentId: here,
					onAuthLost: expire,
					onCaptcha: setCaptchaUrl
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex w-full flex-col gap-4 px-3 py-4 sm:px-4",
					children: [
						view === "tags" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							"data-tag-browser": "",
							className: "space-y-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex flex-wrap items-center gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
										className: "flex items-center gap-2",
										onSubmit: (event) => {
											event.preventDefault();
											addTypeNamed(typeName);
										},
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: typeName,
											onChange: (event) => setTypeName(event.target.value),
											placeholder: "類型名稱，用、分開",
											"aria-label": "類型名稱",
											className: "h-9 w-36 rounded-lg border border-line bg-ink px-2 text-sm"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "submit",
											className: "h-9 rounded-lg border border-line px-3 text-sm",
											children: "新增類型"
										})]
									}),
									pickedTags.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-9 px-2 text-sm text-danger",
										onClick: () => setTagWipe("picked"),
										children: "刪除已選"
									}) : null,
									pickedTags.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-9 px-2 text-sm text-mist",
										onClick: () => setPickedTags([]),
										children: "清除篩選"
									}) : null,
									tagBook.tags.length || tagBook.types.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-9 px-2 text-sm text-danger",
										onClick: () => setTagWipe("all"),
										children: "全部刪除"
									}) : null,
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-xs text-mist",
										children: "可同時選不同類型的標籤，影片要全部符合。"
									})
								]
							}), tagBook.types.map((type) => {
								const tags = tagBook.tags.filter((tag) => tag.typeId === type.id);
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap items-center gap-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-sm",
											onContextMenu: (event) => {
												event.preventDefault();
												event.stopPropagation();
												openTagDetail("type", type);
											},
											children: type.name
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
											className: "flex items-center gap-2",
											onSubmit: (event) => {
												event.preventDefault();
												const input = event.currentTarget.elements.namedItem("tag");
												if (addTagNamed(type.id, input.value)) input.value = "";
											},
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
												name: "tag",
												placeholder: "標籤名稱，用、分開",
												"aria-label": `${type.name}的標籤名稱`,
												className: "h-9 w-36 rounded-lg border border-line bg-ink px-2 text-sm"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "submit",
												className: "h-9 rounded-lg border border-line px-3 text-sm",
												children: "新增標籤"
											})]
										})]
									}), tags.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "flex flex-wrap items-center gap-2 pl-3",
										children: tags.map((tag) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => {
												setPickedTags((current) => current.includes(tag.id) ? current.filter((id) => id !== tag.id) : current.concat(tag.id));
											},
											onContextMenu: (event) => {
												event.preventDefault();
												event.stopPropagation();
												openTagDetail("tag", tag);
											},
											className: `h-9 rounded-lg border px-3 text-sm ${pickedTags.includes(tag.id) ? "border-brass-deep bg-brass-deep text-ivory" : "border-line"}`,
											children: tag.name
										}, tag.id))
									}) : null]
								}, type.id);
							})]
						}) : null,
						(desktop && pane === "in" && heldKey === navKey || !desktop) && settled && readyKey === navKey && !gridFiles.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "py-16 text-center text-sm text-mist",
							children: view === "tags" ? tagBook.types.length ? pickedTags.length ? "沒有同時符合這些標籤的影片。" : "點選不同類型的標籤來篩選，或在影片上按右鍵加上標籤。" : "還沒有標籤。先新增類型，再在類型下面新增標籤。" : view === "local" ? localNeedsGrant ? "還沒有本地資料夾。按一下選擇，之後下載也會放在這裡。" : "這個資料夾是空的。" : view === "star" ? "還沒有收藏。" : view === "pins" && !pinAt ? "還沒有常用。在項目上點選，再按「加入常用」。" : "這裡還沒有影片。"
						}) : null,
						view === "local" && localNeedsGrant ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "mx-auto h-10 rounded-lg border border-line px-4 text-sm",
							onClick: () => void enterLocal(),
							children: "選擇本地資料夾"
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: `shelf-grid ${desktop ? `shelf-pane ${pane === "out" ? "is-out" : "is-in"}` : ""}`,
							"data-size": cardSize,
							style: { "--cols": String(rowCount(cardSize)) },
							children: gridFiles.map((file) => {
								const hot = picked.has(file.id);
								const thumb = file.thumbnailLink ? file.local ? file.thumbnailLink : withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`) : "";
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
									className: `group relative overflow-hidden rounded-card border border-line bg-panel ${file.kind === "drive#folder" ? "folder-card" : "film-card"} ${hot ? "is-hot ring-2 ring-brass" : ""}`,
									"data-file-card": "",
									"data-file-id": file.id,
									"data-selection-keep": hot ? "" : void 0,
									onContextMenu: (event) => {
										if (keepTextMenu(event)) return;
										event.preventDefault();
										event.stopPropagation();
										openFileMenu(file, event.clientX, event.clientY);
									},
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
											type: "button",
											className: "block w-full text-left",
											onPointerDown: (event) => {
												if (event.button !== 0 || event.ctrlKey || event.metaKey) return;
												beginMarquee(event, event.shiftKey);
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
												if (skipOpen.current || picked.size && !hot) {
													skipOpen.current = false;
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
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "relative aspect-video bg-panel-2",
												children: [file.kind === "drive#folder" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderCover, {
													name: file.name,
													thumb: covers[file.id] && covers[file.id] !== file.thumbnailLink ? covers[file.id] : "",
													onFail: () => {
														const pool = (coverPool.current.get(file.id) ?? []).filter((url) => url && url !== covers[file.id]);
														coverPool.current.set(file.id, pool);
														if (pool[0]) {
															writeCover(file.id, pool[0]);
															setCovers((current) => ({
																...current,
																[file.id]: pool[0]
															}));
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
												}) : file.local && !thumb ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
													className: "grid h-full place-items-center text-mist",
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, { className: "size-6" })
												}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FilmThumb, {
													id: file.id,
													remote: thumb,
													raw: file.thumbnailLink || "",
													alt: file.thumbAlt || "",
													cloud: !file.local,
													fade: desktop
												}), formatDuration(file.duration) ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
													className: "absolute right-2 bottom-2 rounded-md bg-ink px-2 py-1 text-xs tabular-nums",
													children: formatDuration(file.duration)
												}) : null]
											})]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "space-y-1 p-3",
											onPointerDown: (event) => event.stopPropagation(),
											onContextMenu: (event) => {
												if (keepTextMenu(event)) event.stopPropagation();
											},
											onClick: (event) => {
												if (textSelected() || isTextField(event.target)) return;
												if (event.ctrlKey || event.metaKey) {
													event.preventDefault();
													toggle(file.id);
													return;
												}
												setPicked(/* @__PURE__ */ new Set([file.id]));
											},
											children: [naming === file.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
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
											}) : file.kind === "drive#folder" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
												className: "flex items-center gap-2",
												children: [
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, { className: "size-4 shrink-0 text-brass" }),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
														className: "min-w-0 flex-1 truncate text-sm select-text",
														children: file.name
													}),
													/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
														className: "shrink-0 text-xs text-mist",
														children: "資料夾"
													})
												]
											}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
												className: "line-clamp-2 cursor-text text-sm select-text",
												children: file.name
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "cursor-text text-xs text-mist tabular-nums select-text",
												children: formatBytes(file.size)
											})] }), file.tagLabel ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
												className: "truncate text-xs text-brass",
												children: file.tagLabel
											}) : null]
										}),
										file.kind === "drive#file" && !file.local ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
											children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Star, {
												className: `size-3.5 ${isStarred(file) ? "fill-brass text-brass" : "fill-none text-white/45"}`,
												strokeWidth: 1.75
											})
										}) : null,
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: `pointer-events-none absolute top-2 right-2 flex flex-wrap justify-end gap-1 opacity-100 max-lg:left-auto lg:opacity-0 lg:group-hover:opacity-100 ${file.kind === "drive#file" ? "lg:left-10" : "lg:left-2"}`,
											children: [
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													"aria-label": "選單",
													title: "選單",
													className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
													onClick: (event) => {
														event.stopPropagation();
														const rect = event.currentTarget.getBoundingClientRect();
														openFileMenu(file, rect.left, rect.bottom + 6);
													},
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Menu, { className: "size-4" })
												}),
												/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													"aria-label": "選取",
													title: "選取",
													className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
													onClick: (event) => {
														event.stopPropagation();
														toggle(file.id);
													},
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Check, { className: `size-4 ${hot ? "text-brass" : ""}` })
												}),
												view !== "local" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													"aria-label": "重新命名",
													title: "重新命名",
													className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
													onClick: (event) => {
														event.stopPropagation();
														setNaming(file.id);
														setDraft(file.name);
													},
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, { className: "size-4" })
												}) : null,
												view === "pins" && !pinAt ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
													type: "button",
													"aria-label": "移出常用",
													className: "pointer-events-auto grid size-8 place-items-center rounded-lg bg-ink/80",
													onClick: (event) => {
														event.stopPropagation();
														removePin(file.id);
													},
													children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" })
												}) : null
											]
										})
									]
								}, file.id);
							})
						})
					]
				})
			}),
			fileMenu ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50",
				onMouseDown: () => setFileMenu(null),
				onContextMenu: (event) => {
					event.preventDefault();
					setFileMenu(null);
				},
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					role: "menu",
					className: "file-menu rise-in absolute w-60 overflow-y-auto rounded-xl border border-line bg-panel p-1 shadow-lg",
					style: {
						left: fileMenu.x,
						top: fileMenu.y,
						maxHeight: `calc(100vh - ${fileMenu.y}px - 8px)`
					},
					onMouseDown: (event) => event.stopPropagation(),
					children: [
						menuTarget ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								openItem(menuTarget);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderOpen, { className: "size-4 text-brass" }), "開啟"]
						}) : null,
						menuTarget && isVideo(menuTarget) || selected.some((file) => isVideo(file)) ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => openTagPanel(menuTarget && isVideo(menuTarget) ? selected.some((file) => file.id === menuTarget.id) ? selected : [menuTarget] : selected),
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Tags, { className: "size-4" }), "標籤"]
						}) : null,
						canMakeFolder ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							disabled: busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: beginFolder,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderPlus, { className: "size-4" }), "建立資料夾"]
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								copySelection();
							},
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, { className: "size-4" }),
								"複製",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+C"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								cutSelection();
							},
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Scissors, { className: "size-4" }),
								"剪下",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+X"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							disabled: !canPaste || busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								paste();
							},
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ClipboardPaste, { className: "size-4" }),
								"貼上",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+V"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length || view === "local" || busy,
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm disabled:opacity-40",
							onClick: openMove,
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(FolderInput, { className: "size-4" }), "移動到…"]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								selectAll();
							},
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(CheckCheck, { className: "size-4" }),
								"全選",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "ml-auto text-xs text-mist",
									children: "Ctrl+A"
								})
							]
						}),
						menuTarget && !menuTarget.local ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								setNaming(menuTarget.id);
								setDraft(menuTarget.name);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, { className: "size-4" }), "重新命名"]
						}) : null,
						menuTarget?.kind === "drive#file" && !menuTarget.local ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								startDownloads([menuTarget]);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-4" }), "下載"]
						}) : null,
						menuTarget?.kind === "drive#file" && !menuTarget.local ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								toggleStar(menuTarget);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Star, { className: `size-4 ${isStarred(menuTarget) ? "fill-brass text-brass" : "fill-none text-mist"}` }), isStarred(menuTarget) ? "取消收藏" : "加入收藏"]
						}) : null,
						menuTarget?.kind === "drive#file" && here && menuTarget.thumbnailLink && !menuTarget.local ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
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
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Image, { className: "size-4" }), "設為資料夾封面"]
						}) : null,
						menuTarget?.kind === "drive#folder" && !menuTarget.local ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								addPins([toPin(menuTarget)]);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pin, { className: "size-4" }), "加入常用"]
						}) : null,
						menuTarget && view === "pins" && !pinAt ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								removePin(menuTarget.id);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-4" }), "移出常用"]
						}) : null,
						!menuTarget ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm",
							onClick: () => {
								setFileMenu(null);
								load();
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(RefreshCw, { className: "size-4" }), "重新整理"]
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "button",
							role: "menuitem",
							disabled: !selected.length || view === "local",
							className: "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-danger disabled:opacity-40",
							onClick: () => {
								setFileMenu(null);
								setDeleteAsk(true);
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-4" }), "刪除"]
						})
					]
				})
			}) : null,
			webPlay ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(WebPlayer, {
				items: webPlay.items,
				index: webPlay.index,
				onIndex: (index) => setWebPlay({
					...webPlay,
					index
				}),
				onClose: () => {
					for (const item of webPlay.items) if (item.blob) URL.revokeObjectURL(item.url);
					setWebPlay(null);
				}
			}) : null,
			band ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "pointer-events-none fixed z-40 border border-brass bg-brass/25",
				style: {
					left: band.left,
					top: band.top,
					width: band.width,
					height: band.height
				}
			}) : null,
			moveOpen ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				onMouseDown: () => setMoveOpen(false),
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex max-h-[min(32rem,80vh)] w-full max-w-md flex-col rounded-card border border-line bg-panel p-5",
					onMouseDown: (event) => event.stopPropagation(),
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
							"移動 ",
							moveIds.current.length,
							" 個項目"
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-3 flex flex-wrap items-center gap-1 text-sm",
							children: moveCrumbs.map((crumb, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [index ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-mist",
								children: "/"
							}) : null, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "rounded px-1 text-left hover:text-brass",
								onClick: () => setMoveCrumbs((current) => current.slice(0, index + 1)),
								children: crumb.name
							})] }, `${crumb.id}:${index}`))
						}),
						moveError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-danger",
							children: moveError
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-3 min-h-40 flex-1 overflow-y-auto rounded-lg border border-line",
							children: moveBusy && !moveFolders.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "px-3 py-8 text-center text-sm text-mist",
								children: "讀取中…"
							}) : moveFolders.length ? moveFolders.map((folder) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "flex h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-panel-2",
								onClick: () => setMoveCrumbs((current) => [...current, {
									id: folder.id,
									name: folder.name
								}]),
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, { className: "size-4 shrink-0 text-brass" }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "truncate",
									children: folder.name
								})]
							}, folder.id)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "px-3 py-8 text-center text-sm text-mist",
								children: "沒有子資料夾。可以移到這裡。"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 rounded-lg border border-line px-4 text-sm",
								onClick: () => setMoveOpen(false),
								children: "取消"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 rounded-lg bg-brass px-4 text-sm font-semibold text-ink disabled:opacity-40",
								disabled: moveBusy || (view === "folder" || inPinsFolder) && (moveCrumbs[moveCrumbs.length - 1]?.id ?? "") === here,
								onClick: () => void confirmMove(),
								children: "移到這裡"
							})]
						})
					]
				})
			}) : null,
			open?.localPlay ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "fixed inset-0 z-40 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "absolute top-3 right-3 grid size-11 place-items-center",
					"aria-label": "關閉",
					onClick: () => {
						URL.revokeObjectURL(open.localPlay);
						setOpen(null);
					},
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
					src: open.localPlay,
					controls: true,
					autoPlay: true,
					className: "max-h-[85vh] max-w-full rounded-card"
				})]
			}) : open ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(FilmSheet, {
				file: open,
				onClose: () => setOpen(null),
				onAuthLost: expire,
				onCaptcha: setCaptchaUrl
			}) : null,
			photo ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				ref: photoStage,
				className: "fixed inset-0 z-40 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				onClick: (event) => {
					if (event.target === event.currentTarget) setPhoto(null);
				},
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "absolute top-3 right-3 grid size-11 place-items-center",
					"aria-label": "關閉",
					onClick: () => setPhoto(null),
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {})
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PhotoFrame, { file: photo })]
			}) : null,
			tagDetail ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: (() => {
					const detailTag = tagDetail.kind === "tag" ? tagBook.tags.find((tag) => tag.id === tagDetail.id) : null;
					const detailType = tagDetail.kind === "type" ? tagBook.types.find((type) => type.id === tagDetail.id) : tagBook.types.find((type) => type.id === detailTag?.typeId);
					if (!detailType && !detailTag) return null;
					const filmCount = detailTag ? tagBook.films.filter((film) => film.tagIds.includes(detailTag.id)).length : tagBook.films.filter((film) => film.tagIds.some((id) => tagBook.tags.some((tag) => tag.id === id && tag.typeId === tagDetail.id))).length;
					return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
						className: "w-full max-w-sm rounded-card border border-line bg-panel p-5",
						onSubmit: (event) => {
							event.preventDefault();
							saveTagDetail();
						},
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mb-3 flex items-center justify-between gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "font-display text-2xl",
									children: tagDetail.kind === "type" ? "類型詳情" : "標籤詳情"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "grid size-11 place-items-center",
									"aria-label": "關閉",
									onClick: () => setTagDetail(null),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {})
								})]
							}),
							detailTag ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mb-3 text-sm text-mist",
								children: ["類型 ", detailType?.name || ""]
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								autoFocus: true,
								value: renameValue,
								onChange: (event) => setRenameValue(event.target.value),
								"aria-label": tagDetail.kind === "type" ? "類型名稱" : "標籤名稱",
								className: "h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-3 text-sm text-mist",
								children: [
									filmCount,
									" 部影片",
									tagDetail.kind === "type" ? "。刪除類型會一併刪掉下面的標籤。" : ""
								]
							}),
							note ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 text-sm text-danger",
								children: note
							}) : null,
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-4 flex justify-end gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-11 rounded-lg px-3 text-sm text-danger",
									onClick: deleteTagDetail,
									children: tagDetail.kind === "type" ? "刪除類型" : "刪除標籤"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									className: "h-11 rounded-lg bg-brass px-4 text-sm font-semibold text-ink",
									children: "儲存名稱"
								})]
							})
						]
					});
				})()
			}) : null,
			tagPanel ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex max-h-[85vh] w-full max-w-lg flex-col overflow-y-auto rounded-card border border-line bg-panel p-5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-3 flex items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
								className: "font-display text-2xl",
								children: ["標籤", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "ml-2 text-sm text-mist",
									children: [tagPanel.length, " 部影片"]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "grid size-11 place-items-center",
								"aria-label": "關閉",
								onClick: () => setTagPanel(null),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {})
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							className: "mb-4 flex gap-2",
							onSubmit: (event) => {
								event.preventDefault();
								const input = event.currentTarget.elements.namedItem("type");
								if (addTypeNamed(input.value)) input.value = "";
							},
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								name: "type",
								placeholder: "類型名稱，用、分開",
								"aria-label": "類型名稱",
								className: "h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "submit",
								className: "h-10 shrink-0 rounded-lg border border-line px-3 text-sm",
								children: "新增類型"
							})]
						}),
						tagBook.types.length ? tagBook.types.map((type) => {
							const tags = tagBook.tags.filter((tag) => tag.typeId === type.id);
							return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
								className: "mb-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap items-center gap-2",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-sm",
										children: type.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
										className: "flex min-w-0 flex-1 gap-2",
										onSubmit: (event) => {
											event.preventDefault();
											const input = event.currentTarget.elements.namedItem("tag");
											if (addTagNamed(type.id, input.value, tagPanel)) input.value = "";
										},
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											name: "tag",
											placeholder: "標籤名稱，用、分開",
											"aria-label": `${type.name}的標籤名稱`,
											className: "h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-sm"
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "submit",
											className: "h-10 shrink-0 rounded-lg border border-line px-3 text-sm",
											children: "新增標籤"
										})]
									})]
								}), tags.length ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-2 flex flex-wrap gap-2 pl-3",
									children: tags.map((tag) => {
										const on = tagPanel.every((file) => filmHasTag(tagBook, file, tag.id));
										return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											onClick: () => flipTag(tag.id),
											className: `h-9 rounded-lg border px-3 text-sm ${on ? "border-brass-deep bg-brass-deep text-ivory" : "border-line"}`,
											children: tag.name
										}, tag.id);
									})
								}) : null]
							}, type.id);
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-mist",
							children: "先新增類型，標籤會排在類型下面。"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "mt-2 flex justify-end",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 rounded-lg bg-brass px-4 text-sm font-semibold text-ink",
								onClick: () => setTagPanel(null),
								children: "完成"
							})
						})
					]
				})
			}) : null,
			tagWipe ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-sm rounded-card border border-line bg-panel p-5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: tagWipe === "all" ? "刪除全部標籤和類型？" : `刪除已選的 ${pickedTags.length} 個標籤？` }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-mist",
							children: "只會清掉這台裝置上的標籤，影片不會刪。"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 px-3",
								onClick: () => setTagWipe(""),
								children: "取消"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 rounded-lg bg-danger px-4 text-ink",
								onClick: confirmTagWipe,
								children: "刪除"
							})]
						})
					]
				})
			}) : null,
			deleteAsk ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4",
				role: "dialog",
				"aria-modal": "true",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "w-full max-w-sm rounded-card border border-line bg-panel p-5",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: [
							"刪除 ",
							selected.length,
							" 個項目？"
						] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm text-mist",
							children: "會移到 PikPak 回收站。"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 flex justify-end gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 px-3",
								onClick: () => setDeleteAsk(false),
								children: "取消"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
			drawer ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: `drawer-veil fixed inset-0 z-30 flex justify-end bg-ink/70 ${drawerOn ? "is-on" : ""}`,
				role: "dialog",
				"aria-modal": "true",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "hidden flex-1 sm:block",
					"aria-label": "關閉",
					onClick: () => setMenu(null)
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
					className: `drawer-sheet h-full w-full overflow-y-auto border-l border-line bg-panel p-5 sm:max-w-md ${drawerOn ? "is-on" : ""}`,
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-4 flex items-center justify-between",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
								className: "font-display text-2xl",
								children: drawer === "share" ? "分享" : drawer === "mcp" ? "連接 Grok" : "設定"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "grid size-11 place-items-center",
								"aria-label": "關閉",
								onClick: () => setMenu(null),
								children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, {})
							})]
						}),
						drawer === "share" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
									value: shareLink,
									onChange: (event) => setShareLink(event.target.value),
									placeholder: "貼上分享連結",
									className: "h-24 w-full rounded-lg border border-line bg-ink p-3 text-sm"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									value: sharePass,
									onChange: (event) => setSharePass(event.target.value),
									placeholder: "提取碼（如有）",
									className: "h-11 w-full rounded-lg border border-line bg-ink px-3 text-sm"
								}),
								shareError ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-sm text-danger",
									children: shareError
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									disabled: shareBusy,
									onClick: () => void openShare(),
									className: "h-11 rounded-lg bg-brass px-4 font-semibold text-ink",
									children: shareBusy ? "打開中" : "打開"
								}),
								shareSession ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "space-y-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "text-sm text-brass",
										onClick: () => void saveShare(shareSession.files.map((file) => file.id)),
										children: "全部儲存"
									}), shareSession.files.map((file) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex items-center justify-between gap-2 border-t border-line py-2",
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											className: "min-w-0 truncate text-left text-sm",
											onClick: () => setOpen(file),
											children: file.name
										}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
											type: "button",
											className: "h-9 shrink-0 text-sm text-brass",
											onClick: () => void saveShare([file.id]),
											children: "儲存"
										})]
									}, file.id))]
								}) : null
							]
						}) : null,
						drawer === "settings" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Settings$1, { quota }) : null,
						drawer === "mcp" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "space-y-3 text-sm leading-normal text-mist",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									href: "https://grok.com",
									target: "_blank",
									rel: "noreferrer",
									className: "inline-flex h-11 items-center rounded-lg bg-brass px-4 font-semibold text-ink",
									children: "打開 Grok"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "把 Phoenix 接到 Grok。Grok 可以列出、搜尋這個網盤，改名、移動、複製、建資料夾或丟進垃圾桶前會先問你。" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "在 Grok 新增連接器，選自訂。網址填 MCP 網址，授權欄貼通行碼。如果只讓你填一個網址，就貼含通行碼的那一條。" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "請先發布 Phoenix。在發布後的網頁登入，再產生通行碼。這裡的預覽不是公開網址，Grok 連不到。" }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "text-ivory",
									children: "MCP 網址"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
									className: "block break-all rounded-lg bg-ink p-3 text-ivory",
									children: mcpUrl
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "h-10 text-brass",
									onClick: () => void navigator.clipboard.writeText(mcpUrl),
									children: "複製網址"
								}),
								mcpToken ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
										className: "text-ivory",
										children: "通行碼"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
										className: "block break-all rounded-lg bg-ink p-3 text-ivory",
										children: mcpToken
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "這條網址就是鑰匙。不要貼到公開地方。不用時按停用。" }),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
										className: "block break-all rounded-lg bg-ink p-3 text-ivory",
										children: mcpWithToken
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
										className: "flex flex-wrap gap-3",
										children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												className: "h-10 text-brass",
												onClick: () => void navigator.clipboard.writeText(mcpToken),
												children: "複製通行碼"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
												type: "button",
												className: "h-10 text-brass",
												onClick: () => void navigator.clipboard.writeText(mcpWithToken),
												children: "複製含通行碼的網址"
											}),
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
								] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									disabled: busy,
									onClick: () => void makeMcp(),
									className: "inline-flex h-11 items-center gap-2 rounded-lg bg-brass px-4 font-semibold text-ink",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, { className: "size-4" }), busy ? "正在產生" : "產生通行碼"]
								})
							]
						}) : null
					]
				})]
			}) : null
		]
	});
}
function WebPlayer({ items, index, onIndex, onClose }) {
	const item = items[index];
	if (!item) return null;
	const src = item.blob ? item.url : withAppPrefix(`/api/media?u=${encodeURIComponent(item.url)}`);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "fixed inset-0 z-40 flex flex-col bg-ink",
		role: "dialog",
		"aria-modal": "true",
		"aria-label": item.title || "播放",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center justify-between gap-3 px-4 py-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "min-w-0 truncate text-sm text-ivory",
					children: item.title || "影片"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					type: "button",
					className: "grid size-11 shrink-0 place-items-center rounded-lg text-ivory",
					"aria-label": "關閉",
					onClick: onClose,
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(X, { className: "size-5" })
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("video", {
				key: src,
				src,
				controls: true,
				autoPlay: true,
				playsInline: true,
				className: "min-h-0 w-full flex-1 bg-black",
				onEnded: () => {
					if (index + 1 < items.length) onIndex(index + 1);
				}
			}),
			items.length > 1 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2 px-4 py-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40",
						disabled: index <= 0,
						onClick: () => onIndex(index - 1),
						children: "上一支"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "h-10 rounded-lg border border-line px-3 text-sm text-ivory disabled:opacity-40",
						disabled: index + 1 >= items.length,
						onClick: () => onIndex(index + 1),
						children: "下一支"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm text-mist",
						children: `${index + 1} / ${items.length}`
					})
				]
			}) : null
		]
	});
}
var thumbWait = [];
var thumbActive = 0;
function photoRemote(file) {
	if (!file?.thumbnailLink) return "";
	if (file.local) return file.thumbnailLink;
	return withAppPrefix(`/api/thumb?u=${encodeURIComponent(file.thumbnailLink)}`);
}
function PhotoFrame({ file }) {
	const remote = photoRemote(file);
	const [src, setSrc] = (0, import_react.useState)(() => peekThumb(file.id) || remote);
	(0, import_react.useEffect)(() => {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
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
	const [chosen, setChosen] = (0, import_react.useState)(remote);
	const [src, setSrc] = (0, import_react.useState)(() => peekThumb(id) || remote);
	const tried = (0, import_react.useRef)(false);
	const usedAlt = (0, import_react.useRef)(false);
	(0, import_react.useEffect)(() => {
		usedAlt.current = false;
		tried.current = false;
		setChosen(remote);
		const known = peekThumb(id);
		setSrc(known || remote);
		if (known || remote || !cloud) return;
		let stop = false;
		fallback(() => stop);
		return () => {
			stop = true;
		};
	}, [
		id,
		remote,
		cloud
	]);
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
			const result = await pikpakThumb({ data: {
				creds,
				fileId: id,
				skip: raw || ""
			} });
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
	(0, import_react.useEffect)(() => {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
		src,
		alt: "",
		decoding: "async",
		className: `h-full w-full object-cover ${fade ? "cover-in" : ""}`,
		onError: () => {
			if (!tried.current && cloud) {
				fallback();
				return;
			}
			setSrc((current) => current === chosen ? "" : current);
		}
	});
}
function FolderCover({ name, thumb, onFail }) {
	const remote = thumb ? withAppPrefix(`/api/thumb?u=${encodeURIComponent(thumb)}`) : "";
	const id = thumb ? coverId(thumb) : "";
	const [src, setSrc] = (0, import_react.useState)(() => id && peekThumb(id) || remote);
	const failed = (0, import_react.useRef)(false);
	(0, import_react.useEffect)(() => {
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
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: "relative grid h-full place-items-center bg-panel-2",
		children: src ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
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
		}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Folder, { className: "size-10 text-brass" })
	});
}
function coverId(url) {
	try {
		return `cover:${new URL(url).pathname}`;
	} catch {
		return `cover:${url.slice(0, 160)}`;
	}
}
var LEVELS = [
	["low", "低"],
	["mid", "中"],
	["high", "高"],
	["ultra", "超高"]
];
function Fold({ title, open, onToggle, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "overflow-hidden rounded-lg border border-line",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
			className: "flex items-center gap-2 px-3",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "min-w-0 flex-1 py-3 font-semibold text-ivory",
				children: title
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				className: "grid size-10 shrink-0 place-items-center text-ivory",
				"aria-expanded": open,
				"aria-label": open ? `收合${title}` : `打開${title}`,
				onClick: onToggle,
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ChevronRight, { className: `fold-chevron size-4 ${open ? "is-open" : ""}` })
			})]
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: `fold-body ${open ? "is-open" : ""}`,
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "fold-body-inner",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "space-y-4 border-t border-line px-3 py-3",
					children
				})
			})
		})]
	});
}
function Settings$1({ quota }) {
	const username = useShelf((s) => s.username);
	const theme = useShelf((s) => s.theme);
	const setTheme = useShelf((s) => s.setTheme);
	const defaultSort = useShelf((s) => s.defaultSort);
	const setDefaultSort = useShelf((s) => s.setDefaultSort);
	const nvidiaSr = useShelf((s) => s.nvidiaSr);
	const nvidiaHdr = useShelf((s) => s.nvidiaHdr);
	const openHdr = useShelf((s) => s.openHdr);
	const dlss5 = useShelf((s) => s.dlss5);
	const dlaa = useShelf((s) => s.dlaa);
	const dlssNeural = useShelf((s) => s.dlssNeural);
	const dlssScale = useShelf((s) => s.dlssScale);
	const dlssPasses = useShelf((s) => s.dlssPasses);
	const dlssStrength = useShelf((s) => s.dlssStrength);
	const dlssNetwork = useShelf((s) => s.dlssNetwork);
	const dlssMask = useShelf((s) => s.dlssMask);
	const fullscreen = useShelf((s) => s.fullscreen);
	const closeOnEnd = useShelf((s) => s.closeOnEnd);
	const sharpen = useShelf((s) => s.sharpen);
	const sharpenLevel = useShelf((s) => s.sharpenLevel);
	const denoise = useShelf((s) => s.denoise);
	const denoiseLevel = useShelf((s) => s.denoiseLevel);
	const deband = useShelf((s) => s.deband);
	const renderer = useShelf((s) => s.renderer);
	const gpuApi = useShelf((s) => s.gpuApi);
	const scale = useShelf((s) => s.scale);
	const shader = useShelf((s) => s.shader);
	const profiles = useShelf((s) => s.pictureProfiles);
	const activePicture = useShelf((s) => s.activePicture);
	const set = useShelf;
	const [downloadDir, setDownloadDir] = (0, import_react.useState)("");
	const [profileName, setProfileName] = (0, import_react.useState)("");
	const [homeUrl, setHomeUrl] = (0, import_react.useState)("");
	const [homeNote, setHomeNote] = (0, import_react.useState)("");
	const logout = useShelf((s) => s.logout);
	const [openGroups, setOpenGroups] = (0, import_react.useState)(() => /* @__PURE__ */ new Set());
	function toggleGroup(id) {
		setOpenGroups((current) => {
			const next = new Set(current);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}
	(0, import_react.useEffect)(() => {
		const named = readDownloadPath()?.name || "";
		readDownloadDir().then((handle) => setDownloadDir(named || handle?.name || ""));
		setHomeUrl(window.location.href);
	}, []);
	(0, import_react.useEffect)(() => {
		const current = profiles.find((item) => item.id === activePicture);
		if (current) setProfileName(current.name);
	}, [activePicture, profiles]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "space-y-2 text-sm",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-3 space-y-1 border-b border-line pb-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-mist",
					children: ["帳戶 ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-ivory",
						children: username || "未登入"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "text-mist",
					children: ["空間 ", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-ivory",
						children: quotaLabel(quota)
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Fold, {
				title: "片庫",
				open: openGroups.has("shelf"),
				onToggle: () => toggleGroup("shelf"),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block text-mist",
						children: ["外觀", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: theme,
							onChange: (event) => setTheme(event.target.value),
							className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "dark",
								children: "黑夜"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
								value: "light",
								children: "白天"
							})]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block text-mist",
						children: ["預設排序", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: defaultSort,
							onChange: (event) => setDefaultSort(event.target.value),
							className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "new",
									children: "最近更新"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "name",
									children: "名稱"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "size",
									children: "檔案大小"
								})
							]
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "block text-mist",
						children: ["本地資料夾", /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-1 flex items-center gap-2",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "min-w-0 flex-1 truncate text-ivory",
									children: downloadDir || "尚未選擇"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
								downloadDir ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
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
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Fold, {
				title: "畫面",
				open: openGroups.has("picture"),
				onToggle: () => toggleGroup("picture"),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "block text-mist",
						children: [
							"設定檔",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
								value: activePicture,
								onChange: (event) => set.getState().applyPicture(event.target.value),
								className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "",
									children: "不套用"
								}, "none"), ...profiles.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: item.id,
									children: item.name
								}, item.id))]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-2 flex gap-2",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: profileName,
										onChange: (event) => setProfileName(event.target.value),
										placeholder: "設定檔名稱",
										className: "h-11 min-w-0 flex-1 rounded-lg border border-line bg-ink px-3 text-ivory"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-11 shrink-0 rounded-lg border border-line px-3 text-ivory",
										onClick: () => set.getState().savePicture(profileName),
										children: "儲存"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										disabled: !activePicture,
										className: "h-11 shrink-0 rounded-lg border border-line px-3 text-ivory disabled:opacity-40",
										onClick: () => set.getState().deletePicture(activePicture),
										children: "刪除"
									})
								]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "著色器",
						value: [
							"artcnn",
							"anime4k",
							"krig",
							"cfl",
							"ssim",
							"ravu"
						].includes(shader) ? shader : "off",
						onChange: (value) => set.getState().setShader(value),
						options: [
							["off", "關"],
							["artcnn", "ArtCNN (C4F16)"],
							["anime4k", "Anime4K (v4 / CNN 系列)"],
							["krig", "KrigBilateral"],
							["cfl", "CfL_Prediction"],
							["ssim", "SSimSuperRes"],
							["ravu", "RAVU / ravu-lite"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "演算法",
						value: scale === "sharp" || scale === "sharper" ? "ewa_lanczossharp" : scale === "ewa" ? "ewa_lanczos" : scale === "soft" ? "spline36" : scale === "plain" ? "bilinear" : scale,
						onChange: (value) => set.getState().setScale(value),
						options: [
							["bilinear", "bilinear"],
							["spline36", "spline36"],
							["lanczos", "lanczos"],
							["ewa_lanczos", "ewa_lanczos"],
							["ewa_lanczossharp", "ewa_lanczossharp"],
							["mitchell", "mitchell"],
							["nnedi3", "nnedi3"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "銳化方法",
						value: sharpen,
						onChange: (value) => set.getState().setSharpen(value),
						options: [
							["off", "關"],
							["unsharp", "普通銳化"],
							["adaptive", "自適應"],
							["adaptive-sharpen", "Adaptive Sharpen"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "銳化強度",
						value: sharpenLevel,
						onChange: (value) => set.getState().setSharpenLevel(value),
						options: LEVELS
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "降噪方法",
						value: denoise,
						onChange: (value) => set.getState().setDenoise(value),
						options: [
							["off", "關"],
							["hqdn3d", "普通"],
							["anime4k", "Anime4K"],
							["nlmeans", "NLMeans"],
							["nlmeans-lite", "NLmeans Lite"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "降噪強度",
						value: denoiseLevel,
						onChange: (value) => set.getState().setDenoiseLevel(value),
						options: LEVELS
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "去色帶",
						value: deband,
						onChange: (value) => set.getState().setDeband(value),
						options: [
							["off", "關"],
							["low", "低"],
							["mid", "中"],
							["high", "高"],
							["ultra", "超高"]
						]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Fold, {
				title: "NVIDIA",
				open: openGroups.has("nvidia"),
				onToggle: () => toggleGroup("nvidia"),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "NVIDIA 超分辨率",
						on: nvidiaSr,
						set: (value) => set.getState().setNvidiaSr(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "NVIDIA 真 HDR",
						on: nvidiaHdr,
						set: (value) => set.getState().setNvidiaHdr(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "DLSS 5",
						on: dlss5,
						set: (value) => set.getState().setDlss5(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "DLAA",
						on: dlaa,
						set: (value) => set.getState().setDlaa(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "神經渲染",
						on: dlssNeural,
						set: (value) => set.getState().setDlssNeural(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "自動遮罩",
						on: dlssMask,
						set: (value) => set.getState().setDlssMask(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "處理比例",
						value: dlaa ? "100" : dlssScale || "100",
						onChange: (value) => set.getState().setDlssScale(value),
						options: [
							["100", "100%"],
							["75", "75%"],
							["50", "50%"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "渲染遍數",
						value: dlssPasses || "1",
						onChange: (value) => set.getState().setDlssPasses(value),
						options: [
							["1", "1"],
							["2", "2"],
							["3", "3"],
							["4", "4"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "神經渲染強度",
						value: dlssStrength || "mid",
						onChange: (value) => set.getState().setDlssStrength(value),
						options: [
							["low", "低"],
							["mid", "中"],
							["high", "高"]
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "渲染網路",
						value: dlssNetwork || "a",
						onChange: (value) => set.getState().setDlssNetwork(value),
						options: [["a", "網路 A"], ["b", "網路 B"]]
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Fold, {
				title: "播放",
				open: openGroups.has("play"),
				onToggle: () => toggleGroup("play"),
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "播放時開啟 HDR",
						on: openHdr,
						set: (value) => set.getState().setOpenHdr(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "預設全螢幕",
						on: fullscreen,
						set: (value) => set.getState().setFullscreen(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Toggle, {
						label: "播完關閉",
						on: closeOnEnd,
						set: (value) => set.getState().setCloseOnEnd(value)
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
						label: "渲染器",
						value: renderer,
						onChange: (value) => set.getState().setRenderer(value),
						options: [["gpu-next", "gpu-next"], ["gpu", "gpu"]]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Select, {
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
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "space-y-3 border-t border-line pt-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "block text-mist",
						children: ["網址", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: homeUrl,
							onChange: (event) => setHomeUrl(event.target.value),
							placeholder: "https://",
							className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory"
						})]
					}),
					homeNote ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm text-danger",
						children: homeNote
					}) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap gap-2",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
								className: "inline-flex h-11 items-center rounded-lg border border-brass-deep bg-brass-deep px-4 font-semibold text-ivory",
								href: WINDOWS_PAGE,
								download: "Phoenix-Windows-1.2.11.zip",
								children: "下載 Windows 版"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 rounded-lg border border-line px-4 text-ivory",
								onClick: () => {
									const next = homeUrl.trim();
									if (!/^https?:\/\//i.test(next)) {
										setHomeNote("請貼上 http 或 https 網址。");
										return;
									}
									const setHome = desktopBridge()?.setHome;
									if (!setHome) {
										setHomeNote("更換網址只在 Windows 版裡生效。");
										return;
									}
									setHome(next).then((result) => {
										setHomeNote(result?.ok ? "" : result?.message || "沒有更換。");
									});
								},
								children: "更換網址"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								className: "inline-flex h-11 items-center gap-2 rounded-lg border border-line px-4 text-ivory",
								onClick: logout,
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(LogOut, { className: "size-4" }), "登出"]
							})
						]
					})
				]
			})
		]
	});
}
function Toggle({ label, on, set }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "flex items-center justify-between gap-3 text-ivory",
		children: [label, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
			type: "checkbox",
			checked: on,
			onChange: (event) => set(event.target.checked),
			className: "size-4 accent-brass"
		})]
	});
}
function Select({ label, value, onChange, options }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		className: "block text-mist",
		children: [label, /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", {
			value,
			onChange: (event) => onChange(event.target.value),
			className: "mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory",
			children: options.map(([id, name]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
				value: id,
				children: name
			}, id))
		})]
	});
}
function makeDeviceId() {
	const bytes = /* @__PURE__ */ new Uint8Array(16);
	crypto.getRandomValues(bytes);
	return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function restoreSession() {
	const saved = readLogin();
	if (!saved) return false;
	const existing = useShelf.getState().deviceId;
	const deviceId = existing.length === 32 ? existing : makeDeviceId();
	if (deviceId !== existing) useShelf.getState().setDeviceId(deviceId);
	try {
		const result = await Promise.race([pikpakLogin({ data: {
			username: saved.username,
			password: saved.password,
			deviceId
		} }), new Promise((_, reject) => setTimeout(() => reject(/* @__PURE__ */ new Error("timeout")), 8e3))]);
		if (!result.ok || !result.creds || !result.username) return false;
		useShelf.getState().setSession(result.username, result.creds);
		return true;
	} catch {
		return false;
	}
}
function ShelfApp() {
	const creds = useShelf((s) => s.creds);
	const theme = useShelf((s) => s.theme);
	const tried = (0, import_react.useRef)(false);
	const [hydrated, setHydrated] = (0, import_react.useState)(false);
	(0, import_react.useEffect)(() => {
		document.documentElement.dataset.theme = theme ?? "dark";
	}, [theme]);
	(0, import_react.useEffect)(() => {
		const finish = () => setHydrated(true);
		if (useShelf.persist.hasHydrated()) finish();
		const unsub = useShelf.persist.onFinishHydration(finish);
		useShelf.persist.rehydrate();
		const timer = window.setTimeout(finish, 1200);
		return () => {
			window.clearTimeout(timer);
			unsub();
		};
	}, []);
	(0, import_react.useEffect)(() => {
		if (!hydrated || creds || tried.current || !readLogin()) return;
		tried.current = true;
		restoreSession();
	}, [creds, hydrated]);
	if (!hydrated || !creds) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Gate, {});
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Library, {});
}
function MythicalApp() {
	const realm = useRealm((s) => s.realm);
	const theme = useShelf((s) => s.theme);
	(0, import_react.useEffect)(() => {
		const next = theme ?? "dark";
		document.documentElement.dataset.theme = next;
		if (useMist.getState().theme !== next) useMist.getState().setTheme(next);
	}, [theme]);
	(0, import_react.useEffect)(() => {
		const phoenix = realm === "phoenix";
		document.title = phoenix ? "Phoenix" : "Chimera";
		const icon = document.querySelector("link[rel='icon']");
		if (icon) {
			icon.type = phoenix ? "image/png" : "image/svg+xml";
			icon.href = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.svg");
		}
	}, [realm]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative h-dvh overflow-hidden",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: `realm-pane absolute inset-0 ${realm === "phoenix" ? "is-on" : ""}`,
			inert: realm !== "phoenix",
			"aria-hidden": realm !== "phoenix",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShelfApp, {})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: `realm-chimera realm-pane absolute inset-0 ${realm === "chimera" ? "is-on" : ""}`,
			inert: realm !== "chimera",
			"aria-hidden": realm !== "chimera",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(MistRoot, {})
		})]
	});
}
//#endregion
export { MythicalApp as component };
