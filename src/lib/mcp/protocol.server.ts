// Ported MCP bridge from the previous 片匣 build.
// @ts-nocheck
import { openLink, storeLink } from "./vault.server";
import { copyFiles, createFolder, listCompleted, listFiles, moveFiles, renameFile, trashFiles } from "../pikpak/wire.server";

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
function tokenFrom(request) {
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
		link = await openLink(tokenFrom(request));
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
export { handleMcp };
