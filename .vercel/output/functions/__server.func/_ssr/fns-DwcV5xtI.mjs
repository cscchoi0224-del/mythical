import { t as createServerFn } from "./ssr.mjs";
import { t as createServerRpc } from "./createServerRpc-A6pJPYTF.mjs";
import { a as number, n as array, o as object, r as boolean, s as string, t as _enum } from "../_libs/zod.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/fns-DwcV5xtI.js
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
var loginSchema = object({
	username: string().min(1).max(200),
	password: string().min(1).max(200),
	deviceId: string().regex(/^[a-f0-9]{32}$/i),
	captchaToken: string().max(12e3).optional()
});
var listSchema = object({
	creds: credsSchema,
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
	creds: credsSchema,
	fileId: string().min(1).max(128)
});
var thumbSchema = detailSchema.extend({ skip: string().max(4e3).optional() });
var originalsSchema = object({
	creds: credsSchema,
	fileIds: array(string().min(1).max(128)).min(1).max(40),
	file: boolean().optional()
});
var starSchema = object({
	creds: credsSchema,
	fileId: string().min(1).max(128).optional(),
	fileIds: array(string().min(1).max(128)).max(100).optional(),
	starred: boolean()
});
var shareSchema = object({
	creds: credsSchema,
	shareId: string().min(4).max(128),
	passCode: string().max(64).optional(),
	passCodeToken: string().max(4e3).optional(),
	parentId: string().max(128).optional(),
	pageToken: string().max(4e3).optional()
});
var shareFileSchema = object({
	creds: credsSchema,
	shareId: string().min(4).max(128),
	fileId: string().min(1).max(128),
	passCodeToken: string().max(4e3)
});
var shareSaveSchema = object({
	creds: credsSchema,
	shareId: string().min(4).max(128),
	passCodeToken: string().max(4e3),
	fileIds: array(string().min(1).max(128)).min(1).max(100)
});
var renameSchema = object({
	creds: credsSchema,
	fileId: string().min(1).max(128),
	name: string().min(1).max(255)
});
var mkdirSchema = object({
	creds: credsSchema,
	parentId: string().max(128),
	name: string().min(1).max(255)
});
var trashSchema = object({
	creds: credsSchema,
	fileIds: array(string().min(1).max(128)).min(1).max(100)
});
var moveSchema = object({
	creds: credsSchema,
	fileIds: array(string().min(1).max(128)).min(1).max(100),
	parentId: string().max(128)
});
var pikpakLogin_createServerFn_handler = createServerRpc({
	id: "71ca0c137f97756ea32ec89ea1a805517b2933c771aaa27c0d056832f1b5ea7b",
	name: "pikpakLogin",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakLogin.__executeServer(opts));
var pikpakLogin = createServerFn({ method: "POST" }).validator((input) => loginSchema.parse(input)).handler(pikpakLogin_createServerFn_handler, async ({ data }) => {
	const { login } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return login(data);
});
var pikpakList_createServerFn_handler = createServerRpc({
	id: "6c0b1a6f2ec32b4d7a7e7ad5e0d8495bee8b1f3baa1da95a84a21816b2a5cefe",
	name: "pikpakList",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakList.__executeServer(opts));
var pikpakList = createServerFn({ method: "POST" }).validator((input) => listSchema.parse(input)).handler(pikpakList_createServerFn_handler, async ({ data }) => {
	const { listFiles } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return listFiles(data);
});
var pikpakDetail_createServerFn_handler = createServerRpc({
	id: "bd58953daacf3f24511b3076d2daa40f2ec0f7f282f828bcb8e2bc501d775fda",
	name: "pikpakDetail",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakDetail.__executeServer(opts));
var pikpakDetail = createServerFn({ method: "POST" }).validator((input) => detailSchema.parse(input)).handler(pikpakDetail_createServerFn_handler, async ({ data }) => {
	const { fileDetail } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return fileDetail(data);
});
var pikpakThumb_createServerFn_handler = createServerRpc({
	id: "7e11226cf834998c1a396f2aa339941982b1f89d6c516bd94b60d2f391b12fd3",
	name: "pikpakThumb",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakThumb.__executeServer(opts));
var pikpakThumb = createServerFn({ method: "POST" }).validator((input) => thumbSchema.parse(input)).handler(pikpakThumb_createServerFn_handler, async ({ data }) => {
	const { fileThumb } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return fileThumb(data);
});
var pikpakOriginals_createServerFn_handler = createServerRpc({
	id: "6ca8ccdf0259445464e719f5faff1486f70c53030a328f3382872ffd035fa754",
	name: "pikpakOriginals",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakOriginals.__executeServer(opts));
var pikpakOriginals = createServerFn({ method: "POST" }).validator((input) => originalsSchema.parse(input)).handler(pikpakOriginals_createServerFn_handler, async ({ data }) => {
	const { originalLinks } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return originalLinks(data);
});
var pikpakAbout_createServerFn_handler = createServerRpc({
	id: "3b0e7375ce99b9881865a33d15e39307d95d24c9d4da8b8c976357db89122e18",
	name: "pikpakAbout",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakAbout.__executeServer(opts));
var pikpakAbout = createServerFn({ method: "POST" }).validator((input) => credsSchema.parse(input)).handler(pikpakAbout_createServerFn_handler, async ({ data }) => {
	const { about } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return about(data);
});
var pikpakStar_createServerFn_handler = createServerRpc({
	id: "b01f4d82be6b58439e458a3a2e5ccd5961729e4c3ba0ad856b484cca7900e1c2",
	name: "pikpakStar",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakStar.__executeServer(opts));
var pikpakStar = createServerFn({ method: "POST" }).validator((input) => starSchema.parse(input)).handler(pikpakStar_createServerFn_handler, async ({ data }) => {
	const { setStar } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return setStar(data);
});
var pikpakShareOpen_createServerFn_handler = createServerRpc({
	id: "f75e846ee4ccbe44bbd3be196250c0fdb05095d6c81ba977cd95d600abd74f3b",
	name: "pikpakShareOpen",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakShareOpen.__executeServer(opts));
var pikpakShareOpen = createServerFn({ method: "POST" }).validator((input) => shareSchema.parse(input)).handler(pikpakShareOpen_createServerFn_handler, async ({ data }) => {
	const { openShare } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return openShare(data);
});
var pikpakShareList_createServerFn_handler = createServerRpc({
	id: "aa4b6f9c69a47e7f727e41cd139baa490449fb14dd81546bdde3e34f3198a9eb",
	name: "pikpakShareList",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakShareList.__executeServer(opts));
var pikpakShareList = createServerFn({ method: "POST" }).validator((input) => shareSchema.parse(input)).handler(pikpakShareList_createServerFn_handler, async ({ data }) => {
	const { listShare } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return listShare(data);
});
var pikpakShareFile_createServerFn_handler = createServerRpc({
	id: "b8fa41e338004e8d2503dc84c9587c689c12649088a23b6fdeb7a330a292f169",
	name: "pikpakShareFile",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakShareFile.__executeServer(opts));
var pikpakShareFile = createServerFn({ method: "POST" }).validator((input) => shareFileSchema.parse(input)).handler(pikpakShareFile_createServerFn_handler, async ({ data }) => {
	const { shareFile } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return shareFile(data);
});
var pikpakShareSave_createServerFn_handler = createServerRpc({
	id: "5204ab679d3af1263a2105dc2530e0d6959c8857d85fb4ed1e2bae29dc5603d3",
	name: "pikpakShareSave",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakShareSave.__executeServer(opts));
var pikpakShareSave = createServerFn({ method: "POST" }).validator((input) => shareSaveSchema.parse(input)).handler(pikpakShareSave_createServerFn_handler, async ({ data }) => {
	const { saveShare } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return saveShare(data);
});
var pikpakRename_createServerFn_handler = createServerRpc({
	id: "bd23e25b3f620ef0b25c4b235d2a52961fd05f570ab0a278bd61af0a1e8e72ae",
	name: "pikpakRename",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakRename.__executeServer(opts));
var pikpakRename = createServerFn({ method: "POST" }).validator((input) => renameSchema.parse(input)).handler(pikpakRename_createServerFn_handler, async ({ data }) => {
	const { renameFile } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return renameFile(data);
});
var pikpakMkdir_createServerFn_handler = createServerRpc({
	id: "5ce55b7328292e08958d999b3ff085628a1b1fe263cd9aec20b9ad6256b75770",
	name: "pikpakMkdir",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakMkdir.__executeServer(opts));
var pikpakMkdir = createServerFn({ method: "POST" }).validator((input) => mkdirSchema.parse(input)).handler(pikpakMkdir_createServerFn_handler, async ({ data }) => {
	const { createFolder } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return createFolder(data);
});
var pikpakTrash_createServerFn_handler = createServerRpc({
	id: "979682f6ba206411b947c3f6c9d604d96b7ac57c9750a8c320a21db805e7bb04",
	name: "pikpakTrash",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakTrash.__executeServer(opts));
var pikpakTrash = createServerFn({ method: "POST" }).validator((input) => trashSchema.parse(input)).handler(pikpakTrash_createServerFn_handler, async ({ data }) => {
	const { trashFiles } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return trashFiles(data);
});
var pikpakCopy_createServerFn_handler = createServerRpc({
	id: "0d48e9860898d6386d2d6015c3ea299bb1da66927ccbd8bbd0ecbdfacfdfdf5b",
	name: "pikpakCopy",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakCopy.__executeServer(opts));
var pikpakCopy = createServerFn({ method: "POST" }).validator((input) => moveSchema.parse(input)).handler(pikpakCopy_createServerFn_handler, async ({ data }) => {
	const { copyFiles } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return copyFiles(data);
});
var uploadSchema = object({
	creds: credsSchema,
	parentId: string().max(128),
	name: string().min(1).max(255),
	size: number().int().min(0).max(Number.MAX_SAFE_INTEGER),
	gcid: string().regex(/^[a-fA-F0-9]{40}$/)
});
var pikpakBeginUpload_createServerFn_handler = createServerRpc({
	id: "3686429ed17570b253b9bd10c6ef80e03854c7c72109a55a9abd4c0089802518",
	name: "pikpakBeginUpload",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakBeginUpload.__executeServer(opts));
var pikpakBeginUpload = createServerFn({ method: "POST" }).validator((input) => uploadSchema.parse(input)).handler(pikpakBeginUpload_createServerFn_handler, async ({ data }) => {
	const { beginUpload } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return beginUpload(data);
});
var offlineSaveSchema = object({
	creds: credsSchema,
	url: string().min(8).max(2e4),
	parentId: string().max(128)
});
var pikpakOfflineSave_createServerFn_handler = createServerRpc({
	id: "f86f3b1aaf1d84e4a682dcd20cd0de27175362cc9ca2414909ac5c4aa758c0fc",
	name: "pikpakOfflineSave",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakOfflineSave.__executeServer(opts));
var pikpakOfflineSave = createServerFn({ method: "POST" }).validator((input) => offlineSaveSchema.parse(input)).handler(pikpakOfflineSave_createServerFn_handler, async ({ data }) => {
	const { saveOffline } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return saveOffline(data);
});
var pikpakOfflineList_createServerFn_handler = createServerRpc({
	id: "08fc837acabc55058a68bd7f587c449dcb4f39d51b3c7e3b2cd431a0ae2fd71d",
	name: "pikpakOfflineList",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakOfflineList.__executeServer(opts));
var pikpakOfflineList = createServerFn({ method: "POST" }).validator((input) => object({ creds: credsSchema }).parse(input)).handler(pikpakOfflineList_createServerFn_handler, async ({ data }) => {
	const { listOffline } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return listOffline(data.creds);
});
var pikpakMove_createServerFn_handler = createServerRpc({
	id: "7f13503b6364f010156c5466568c6b899e8c76676a7a6bfb35b8cf661ea335f2",
	name: "pikpakMove",
	filename: "src/lib/pikpak/fns.ts"
}, (opts) => pikpakMove.__executeServer(opts));
var pikpakMove = createServerFn({ method: "POST" }).validator((input) => moveSchema.parse(input)).handler(pikpakMove_createServerFn_handler, async ({ data }) => {
	const { moveFiles } = await import("./wire.server-C9iPVEr4.mjs").then((n) => n.c);
	return moveFiles(data);
});
//#endregion
export { pikpakAbout_createServerFn_handler, pikpakBeginUpload_createServerFn_handler, pikpakCopy_createServerFn_handler, pikpakDetail_createServerFn_handler, pikpakList_createServerFn_handler, pikpakLogin_createServerFn_handler, pikpakMkdir_createServerFn_handler, pikpakMove_createServerFn_handler, pikpakOfflineList_createServerFn_handler, pikpakOfflineSave_createServerFn_handler, pikpakOriginals_createServerFn_handler, pikpakRename_createServerFn_handler, pikpakShareFile_createServerFn_handler, pikpakShareList_createServerFn_handler, pikpakShareOpen_createServerFn_handler, pikpakShareSave_createServerFn_handler, pikpakStar_createServerFn_handler, pikpakThumb_createServerFn_handler, pikpakTrash_createServerFn_handler };
