import { t as createServerFn } from "./ssr.mjs";
import { t as createServerRpc } from "./createServerRpc-A6pJPYTF.mjs";
import { a as number, o as object, s as string } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/fns-BYJkSEul.js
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
var mcpOpen_createServerFn_handler = createServerRpc({
	id: "347f6c0769e093323a1e5c3811c9f1b55e8a0538f6a865975e558a0146e10d35",
	name: "mcpOpen",
	filename: "src/lib/mcp/fns.ts"
}, (opts) => mcpOpen.__executeServer(opts));
var mcpOpen = createServerFn({ method: "POST" }).validator((input) => object({ creds: credsSchema }).parse(input)).handler(mcpOpen_createServerFn_handler, async ({ data }) => {
	const { issueLink } = await import("./vault.server-DoXS0LRc.mjs").then((n) => n.r);
	return issueLink(data.creds);
});
var mcpClose_createServerFn_handler = createServerRpc({
	id: "6c5544a137d2dc06d4d7a47403933900fbe3e816167c9511fe8e48df31c052af",
	name: "mcpClose",
	filename: "src/lib/mcp/fns.ts"
}, (opts) => mcpClose.__executeServer(opts));
var mcpClose = createServerFn({ method: "POST" }).validator((input) => object({ token: string().min(8).max(300) }).parse(input)).handler(mcpClose_createServerFn_handler, async ({ data }) => {
	const { revokeLink } = await import("./vault.server-DoXS0LRc.mjs").then((n) => n.r);
	return { closed: await revokeLink(data.token) };
});
//#endregion
export { mcpClose_createServerFn_handler, mcpOpen_createServerFn_handler };
