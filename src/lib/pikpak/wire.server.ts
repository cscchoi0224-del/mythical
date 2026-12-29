// Ported from the previous 片匣 build. Logic is unchanged.
// @ts-nocheck
import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isImage, isVideo } from "@/lib/files";
import { humanizeSubsrelayError, normalizeNodeUrl } from "@/lib/pikpak/ai-subtitle";
import { nativeThumb } from "@/lib/pikpak/native-thumb";

const CLIENT_ID = "YNxT9w7GMdWvEOKa";
const CLIENT_SECRET = "dbw2OtmVEeuUvIptb1Coyg";
var CLIENT_VERSION = "1.53.2";
var PACKAGE_NAME = "com.pikcloud.pikpak";
var USER_HOST = "https://user.mypikpak.net";
var DRIVE_HOST = "https://api-drive.mypikpak.net";
var SUBSRELAY_HOSTS = ["https://api-drive.mypikpak.com", "https://api-drive.mypikpak.net"];
var SALTS = [
	"SOP04dGzk0TNO7t7t9ekDbAmx+eq0OI1ovEx",
	"nVBjhYiND4hZ2NCGyV5beamIr7k6ifAsAbl",
	"Ddjpt5B/Cit6EDq2a6cXgxY9lkEIOw4yC1GDF28KrA",
	"VVCogcmSNIVvgV6U+AochorydiSymi68YVNGiz",
	"u5ujk5sM62gpJOsB/1Gu/zsfgfZO",
	"dXYIiBOAHZgzSruaQ2Nhrqc2im",
	"z5jUTBSIpBN9g4qSJGlidNAutX6",
	"KJE2oveZ34du/g1tiimm"
];
function md5(text) {
	return createHash("md5").update(text).digest("hex");
}
function captchaSign(deviceId) {
	const timestamp = String(Date.now());
	let str = `${CLIENT_ID}${CLIENT_VERSION}${PACKAGE_NAME}${deviceId}${timestamp}`;
	for (const salt of SALTS) str = md5(str + salt);
	return {
		timestamp,
		sign: `1.${str}`
	};
}
function asRecord(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) return null;
	return value;
}
function str(value) {
	return typeof value === "string" ? value : "";
}
function num(value) {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
	return 0;
}
function humanize(reason, message) {
	const blob = `${reason} ${message}`.toLowerCase();
	if (blob.includes("invalid_account_or_password") || blob.includes("password") || blob.includes("invalid_grant")) return "帳號或密碼不正確，或登入已失效。";
	if (blob.includes("client_secret") || blob.includes("not safe")) return "PikPak 拒絕更新登入。請在 Phoenix 重新登入後再保存。";
	if (blob.includes("captcha")) return "PikPak 要求先完成驗證。";
	if (blob.includes("verification") || blob.includes("otp") || blob.includes("phone")) return "這個帳號需要額外驗證。請先到 PikPak 官網登入一次，再回到 Phoenix。";
	return message || reason || "PikPak 沒有回應。";
}
function fail(code, message, extra) {
	return {
		ok: false,
		code,
		message,
		...extra
	};
}
function isAuthProblem(status, body) {
	if (status === 401) return true;
	const reason = `${body?.error ?? ""} ${body?.error_description ?? ""}`.toLowerCase();
	if (body?.error_code === 16) return true;
	return reason.includes("unauthenticated") || reason.includes("invalid_grant") || reason.includes("token");
}
function isCaptchaProblem(status, body) {
	const code = num(body?.error_code);
	const reason = `${body?.error ?? ""} ${body?.error_description ?? ""} ${body?.error_message ?? ""}`.toLowerCase();
	if (code === 4002 || code === 9) return true;
	return reason.includes("captcha") || status === 400 && reason.includes("verify");
}
async function readBody(res) {
	const text = await res.text();
	if (!text) return null;
	try {
		return asRecord(JSON.parse(text));
	} catch {
		return {
			error: "bad_response",
			error_description: text.slice(0, 180)
		};
	}
}
function authHeaders(deviceId, captchaToken) {
	const headers = {
		"User-Agent": `ANDROID-${PACKAGE_NAME}/${CLIENT_VERSION}`,
		"x-client-id": CLIENT_ID,
		"x-client-version": CLIENT_VERSION,
		"x-device-id": deviceId,
		"x-device-model": "Pixel 7",
		"x-os-version": "13",
		Accept: "application/json"
	};
	if (captchaToken) headers["x-captcha-token"] = captchaToken;
	return headers;
}
function baseHeaders(deviceId, captchaToken) {
	return authHeaders(deviceId, captchaToken);
}
const captchaJar = new Map();
function captchaKey(deviceId, action) {
	return `${deviceId}|${action || ""}`;
}
function rememberCaptcha(deviceId, action, token, expiresAt) {
	if (!deviceId || !action || !token || expiresAt <= Date.now() + 15e3) return;
	captchaJar.set(captchaKey(deviceId, action), { token, expiresAt });
}
function cachedCaptcha(deviceId, action) {
	const hit = captchaJar.get(captchaKey(deviceId, action));
	if (!hit || hit.expiresAt <= Date.now() + 15e3) return null;
	return hit;
}
async function initCaptcha(input) {
	const signed = captchaSign(input.deviceId);
	const meta = {
		captcha_sign: signed.sign,
		timestamp: signed.timestamp,
		client_version: CLIENT_VERSION,
		package_name: PACKAGE_NAME,
		user_id: input.userId ?? ""
	};
	const name = input.username ?? "";
	if (name.includes("@")) meta.email = name;
	else if (name) meta.username = name;
	const action = input.action === "POST:/v1/auth/signin" ? `POST:${USER_HOST}/v1/auth/signin` : input.action;
	let res;
	try {
		res = await fetch(`${USER_HOST}/v1/shield/captcha/init?client_id=${encodeURIComponent(CLIENT_ID)}`, {
			method: "POST",
			cache: "no-store",
			headers: {
				...baseHeaders(input.deviceId),
				"Content-Type": "application/json; charset=utf-8"
			},
			body: JSON.stringify({
				action,
				captcha_token: input.oldToken ?? "",
				client_id: CLIENT_ID,
				device_id: input.deviceId,
				redirect_uri: "xlaccsdk01://xbase.cloud/callback?state=harbor",
				meta
			}),
			signal: AbortSignal.timeout(2e4)
		});
	} catch {
		return fail("api", "連不到 PikPak，請稍後再試。");
	}
	const body = await readBody(res);
	const token = str(body?.captcha_token);
	if (!res.ok || !token) return fail("api", humanize(str(body?.error), str(body?.error_description) || "無法取得驗證憑證。"));
	const expiresIn = num(body?.expires_in) || 300;
	const url = str(body?.url) || void 0;
	return {
		token,
		expiresAt: Date.now() + expiresIn * 1e3,
		url
	};
}
function captchaFresh(creds, action) {
	if (!creds.captchaToken || creds.captchaExpiresAt <= Date.now() + 15e3) return false;
	return !action || creds.captchaAction === action;
}
async function ensureCaptcha(creds, action) {
	const cached = cachedCaptcha(creds.deviceId, action);
	if (cached) {
		return {
			creds: {
				...creds,
				captchaToken: cached.token,
				captchaExpiresAt: cached.expiresAt,
				captchaAction: action
			}
		};
	}
	if (captchaFresh(creds, action)) {
		rememberCaptcha(creds.deviceId, action, creds.captchaToken, creds.captchaExpiresAt);
		return { creds };
	}
	const sameAction = creds.captchaAction === action;
	const cap = await initCaptcha({
		deviceId: creds.deviceId,
		action,
		userId: creds.userId,
		oldToken: sameAction ? creds.captchaToken : ""
	});
	if ("ok" in cap) return {
		creds,
		challenge: cap
	};
	const next = {
		...creds,
		captchaToken: cap.token,
		captchaExpiresAt: cap.expiresAt,
		captchaAction: action
	};
	rememberCaptcha(creds.deviceId, action, cap.token, cap.expiresAt);
	return { creds: next };
}
function tokenToCreds(deviceId, body, previous) {
	const accessToken = str(body.access_token);
	const refreshToken = str(body.refresh_token) || previous?.refreshToken || "";
	if (!accessToken || !refreshToken) return null;
	const expiresIn = num(body.expires_in) || 3600;
	return {
		deviceId,
		userId: str(body.sub) || previous?.userId || "",
		accessToken,
		refreshToken,
		accessExpiresAt: Date.now() + expiresIn * 1e3,
		captchaToken: previous?.captchaToken ?? "",
		captchaExpiresAt: previous?.captchaExpiresAt ?? 0,
		captchaAction: previous?.captchaAction ?? ""
	};
}
async function refreshAccess(creds) {
	const cap = await ensureCaptcha(creds, "POST:/v1/auth/token");
	if (cap.challenge) return cap.challenge;
	let res;
	try {
		res = await fetch(`${USER_HOST}/v1/auth/token`, {
			method: "POST",
			cache: "no-store",
			headers: {
				...authHeaders(cap.creds.deviceId, cap.creds.captchaToken),
				"Content-Type": "application/json; charset=utf-8"
			},
			body: JSON.stringify({
				client_id: CLIENT_ID,
				client_secret: CLIENT_SECRET,
				grant_type: "refresh_token",
				refresh_token: cap.creds.refreshToken
			}),
			signal: AbortSignal.timeout(2e4)
		});
	} catch {
		return fail("api", "更新登入狀態失敗，請稍後再試。");
	}
	const body = await readBody(res);
	if (!res.ok || !body?.access_token) {
		const code = isAuthProblem(res.status, body) ? "auth" : "api";
		return fail(code, code === "auth" ? "登入已過期，請重新登入。" : humanize(str(body?.error), str(body?.error_description)));
	}
	const next = tokenToCreds(cap.creds.deviceId, body, cap.creds);
	if (!next) return fail("auth", "登入已過期，請重新登入。");
	return { creds: next };
}
async function ensureAccess(creds) {
	if (creds.accessToken && creds.accessExpiresAt > Date.now() + 6e4) return { creds };
	return refreshAccess(creds);
}
async function driveGet(creds, path, action, params) {
	let ready = await ensureAccess(creds);
	if ("ok" in ready) return ready;
	let current = ready.creds;
	const cap = await ensureCaptcha(current, action);
	if (cap.challenge) return cap.challenge;
	current = cap.creds;
	const run = async (c) => {
		const query = new URLSearchParams(params);
		const res = await fetch(`${DRIVE_HOST}${path}?${query.toString()}`, {
			method: "GET",
			cache: "no-store",
			headers: {
				...baseHeaders(c.deviceId, c.captchaToken),
				Authorization: `Bearer ${c.accessToken}`
			},
			signal: AbortSignal.timeout(25e3)
		});
		return {
			res,
			body: await readBody(res)
		};
	};
	let round;
	try {
		round = await run(current);
	} catch {
		return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds: current });
	}
	if (isCaptchaProblem(round.res.status, round.body)) {
		const forced = await initCaptcha({
			deviceId: current.deviceId,
			action,
			userId: current.userId,
			oldToken: current.captchaToken
		});
		if ("ok" in forced) return forced;
		current = {
			...current,
			captchaToken: forced.token,
			captchaExpiresAt: forced.expiresAt,
			captchaAction: action
		};
		rememberCaptcha(current.deviceId, action, forced.token, forced.expiresAt);
		try {
			round = await run(current);
		} catch {
			return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds: current });
		}
	}
	if (isAuthProblem(round.res.status, round.body)) {
		const refreshed = await refreshAccess({
			...current,
			accessExpiresAt: 0
		});
		if ("ok" in refreshed) return refreshed;
		current = refreshed.creds;
		try {
			round = await run(current);
		} catch {
			return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds: current });
		}
	}
	if (isCaptchaProblem(round.res.status, round.body)) return fail("captcha", "請先完成 PikPak 驗證，再回來重試。", {
		captchaUrl: str(round.body?.url) || str(round.body?.captcha_url) || void 0,
		creds: current
	});
	if (!round.res.ok || !round.body) return fail("api", humanize(str(round.body?.error), str(round.body?.error_description)), { creds: current });
	if (round.body.error) return fail(isAuthProblem(round.res.status, round.body) ? "auth" : "api", humanize(str(round.body.error), str(round.body.error_description)), { creds: current });
	return {
		creds: current,
		body: round.body
	};
}
async function drivePost(creds, path, action, payload, failMessage = "收藏沒有更新。", method = "POST", host = DRIVE_HOST) {
	const ready = await ensureAccess(creds);
	if ("ok" in ready) return ready;
	let current = ready.creds;
	const cap = await ensureCaptcha(current, action);
	if (cap.challenge) return cap.challenge;
	current = cap.creds;
	const run = async (c) => {
		const res = await fetch(`${host}${path}`, {
			method,
			cache: "no-store",
			headers: {
				...baseHeaders(c.deviceId, c.captchaToken),
				Authorization: `Bearer ${c.accessToken}`,
				"Content-Type": "application/json; charset=utf-8"
			},
			body: JSON.stringify(payload),
			signal: AbortSignal.timeout(2e4)
		});
		return {
			res,
			body: await readBody(res)
		};
	};
	let round;
	try {
		round = await run(current);
	} catch {
		return fail("api", failMessage, { creds: current });
	}
	if (isAuthProblem(round.res.status, round.body)) {
		const refreshed = await refreshAccess({
			...current,
			accessExpiresAt: 0
		});
		if ("ok" in refreshed) return refreshed;
		current = refreshed.creds;
		try {
			round = await run(current);
		} catch {
			return fail("api", failMessage, { creds: current });
		}
	}
	if (isCaptchaProblem(round.res.status, round.body)) {
		const forced = await initCaptcha({
			deviceId: current.deviceId,
			action,
			userId: current.userId,
			oldToken: current.captchaToken
		});
		if (!("ok" in forced)) {
			current = {
				...current,
				captchaToken: forced.token,
				captchaExpiresAt: forced.expiresAt,
				captchaAction: action
			};
			rememberCaptcha(current.deviceId, action, forced.token, forced.expiresAt);
			try {
				round = await run(current);
			} catch {
				return fail("api", failMessage, { creds: current });
			}
		}
	}
	if (isCaptchaProblem(round.res.status, round.body)) return fail("captcha", "請先完成 PikPak 驗證，再回來重試。", {
		captchaUrl: str(round.body?.url) || str(round.body?.captcha_url) || void 0,
		creds: current
	});
	if (!round.res.ok || round.body?.error) {
		const code = isAuthProblem(round.res.status, round.body) ? "auth" : "api";
		const reason = str(round.body?.error_description) || str(round.body?.error);
		const message = code === "auth" ? "登入已過期，請重新登入。" : reason ? `${failMessage}（${reason.slice(0, 140)}）` : failMessage;
		return fail(code, message, { creds: current });
	}
	return {
		ok: true,
		creds: current,
		body: round.body
	};
}
async function setStar(input) {
	const ids = (Array.isArray(input.fileIds) && input.fileIds.length ? input.fileIds : [input.fileId]).filter(Boolean).slice(0, 100);
	if (!ids.length) return fail("api", "沒有選到檔案。");
	const path = input.starred ? "/drive/v1/files:star" : "/drive/v1/files:unstar";
	const action = input.starred ? "POST:/drive/v1/files:star" : "POST:/drive/v1/files:unstar";
	return drivePost(input.creds, path, action, { ids });
}
async function renameFile(input) {
	const name = input.name.trim();
	if (!name || name.length > 255 || /[\\/]/.test(name)) return fail("api", "這個名稱不能用。");
	return drivePost(input.creds, `/drive/v1/files/${encodeURIComponent(input.fileId)}`, `PATCH:/drive/v1/files/${input.fileId}`, { name }, "沒有重新命名。", "PATCH");
}
async function copyFiles(input) {
	const ids = input.fileIds.slice(0, 100);
	if (!ids.length) return fail("api", "沒有選到檔案。");
	return drivePost(input.creds, "/drive/v1/files:batchCopy", "POST:/drive/v1/files:batchCopy", {
		ids,
		to: { parent_id: input.parentId }
	}, "沒有複製。");
}
async function trashFiles(input) {
	const ids = input.fileIds.slice(0, 100);
	if (!ids.length) return fail("api", "沒有選到檔案。");
	return drivePost(input.creds, "/drive/v1/files:batchTrash", "POST:/drive/v1/files:batchTrash", { ids }, "沒有刪除。");
}
async function untrashFiles(input) {
	const ids = input.fileIds.slice(0, 100);
	if (!ids.length) return fail("api", "沒有選到檔案。");
	return drivePost(input.creds, "/drive/v1/files:batchUntrash", "POST:/drive/v1/files:batchUntrash", { ids }, "沒有還原。");
}
async function purgeFiles(input) {
	const ids = input.fileIds.slice(0, 100);
	if (!ids.length) return fail("api", "沒有選到檔案。");
	return drivePost(input.creds, "/drive/v1/files:batchDelete", "POST:/drive/v1/files:batchDelete", { ids }, "沒有永久刪除。");
}
async function createFolder(input) {
	const name = input.name.trim();
	if (!name || name.length > 255 || /[\\/]/.test(name)) return fail("api", "這個名稱不能用。");
	const result = await drivePost(input.creds, "/drive/v1/files", "POST:/drive/v1/files", {
		kind: "drive#folder",
		name,
		parent_id: input.parentId
	}, "沒有建立資料夾。");
	if (!result.ok) return result;
	const id = str(result.body?.id);
	if (!id) return fail("api", "沒有建立資料夾。", { creds: result.creds });
	return {
		ok: true,
		creds: result.creds,
		id
	};
}
async function moveFiles(input) {
	const ids = input.fileIds.slice(0, 100);
	if (!ids.length) return fail("api", "沒有選到檔案。");
	return drivePost(input.creds, "/drive/v1/files:batchMove", "POST:/drive/v1/files:batchMove", {
		ids,
		to: { parent_id: input.parentId }
	}, "沒有移動。");
}
function realThumb(value) {
	return nativeThumb(str(value));
}
function collectThumbs(row) {
	const found = [];
	const push = (value) => {
		const url = realThumb(value);
		if (!url || found.includes(url)) return;
		found.push(url);
	};
	push(row.thumbnail_link);
	const ref = asRecord(row.reference_resource);
	if (ref) push(ref.thumbnail_link);
	const medias = Array.isArray(row.medias) ? row.medias : [];
	for (const item of medias) {
		const media = asRecord(item);
		if (!media) continue;
		push(media.thumbnail_link);
		const video = asRecord(media.video);
		push(video?.thumbnail_link);
	}
	return found;
}
function thumbOf(row) {
	return collectThumbs(row)[0] || "";
}
function fileGcid(row) {
	const params = asRecord(row?.params);
	const raw = str(row?.hash) || str(params?.gcid) || str(params?.hash);
	return /^[a-fA-F0-9]{40}$/.test(raw) ? raw.toUpperCase() : "";
}
function mediaIdOf(row) {
	const medias = Array.isArray(row?.medias) ? row.medias : [];
	for (const item of medias) {
		const media = asRecord(item);
		const id = str(media?.media_id);
		if (id && isOriginMedia(media)) return id;
	}
	for (const item of medias) {
		const id = str(asRecord(item)?.media_id);
		if (id) return id;
	}
	return "";
}
function mapFile(value) {
	const row = asRecord(value);
	if (!row) return null;
	const kind = str(row.kind);
	if (kind !== "drive#file" && kind !== "drive#folder") return null;
	const params = asRecord(row.params);
	const id = str(row.id);
	const name = str(row.name);
	if (!id || !name) return null;
	return {
		id,
		name,
		kind,
		size: num(row.size),
		modifiedTime: str(row.modified_time) || str(row.created_time),
		thumbnailLink: collectThumbs(row)[0] || "",
		thumbAlt: collectThumbs(row)[1] || "",
		category: str(row.file_category) || str(row.category) || str(params?.file_category),
		mimeType: str(row.mime_type) || str(params?.mime_type),
		extension: (str(row.file_extension) || str(params?.file_extension)).replace(/^\./, ""),
		duration: num(params?.duration),
		width: num(params?.width),
		height: num(params?.height),
		starred: isStarredRow(row),
		hash: fileGcid(row)
	};
}
function isStarredRow(row) {
	if (row.starred === true || row.starred === 1 || row.starred === "true" || row.starred === "1") return true;
	const tags = [];
	const take = (value) => {
		if (Array.isArray(value)) {
			for (const item of value) take(item);
			return;
		}
		if (value && typeof value === "object") {
			const name = value.name ?? value.tag_name ?? value.tag ?? value.id;
			if (name != null && name !== value) tags.push(String(name).toUpperCase());
			return;
		}
		if (value != null && value !== false) tags.push(String(value).toUpperCase());
	};
	take(row.system_tag);
	take(row.system_tags);
	return tags.some((tag) => tag === "STAR" || tag === "STARRED");
}
function browserSafe(codec, origin) {
	if (origin) return false;
	const c = codec.toLowerCase();
	if (c.includes("hevc") || c.includes("h265") || c.includes("av1")) return false;
	if (c.includes("h264") || c.includes("avc")) return true;
	return true;
}
function isDavLink(url) {
	try {
		const host = new URL(url).hostname.toLowerCase();
		return host === "dav.mypikpak.com" || host.endsWith(".dav.mypikpak.com");
	} catch {
		return true;
	}
}
function isPikpakCdnHost(host) {
	return host.endsWith(".mypikpak.com") || host.endsWith(".mypikpak.net") || host.endsWith(".mypikpak.me") || host.endsWith(".pikpak.me") || host === "mypikpak.com" || host === "pikpak.me";
}
function isFastDownload(url) {
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "https:") return false;
		const host = parsed.hostname.toLowerCase();
		if (!isPikpakCdnHost(host)) return false;
		if (host === "dav.mypikpak.com" || host.endsWith(".dav.mypikpak.com")) return false;
		const dl = host.startsWith("dl-") || host.startsWith("dl.");
		if (!dl) return false;
		const path = parsed.pathname || "/";
		const onDownload = path === "/download" || path.startsWith("/download/") || path.startsWith("/download");
		const sign = parsed.searchParams.has("sign");
		const pk = parsed.searchParams.has("pk");
		const token = parsed.searchParams.has("token") || parsed.searchParams.has("auth_key");
		if (onDownload && (sign || pk || token || parsed.search.length > 1 || path.startsWith("/download/"))) return true;
		return (sign || pk) && parsed.search.length > 1;
	} catch {
		return false;
	}
}
function collectChoices(body, file) {
	const row = asRecord(body);
	const octet = asRecord(asRecord(row?.links)?.["application/octet-stream"]);
	const seen = /* @__PURE__ */ new Set();
	const choices = [];
	const push = (choice) => {
		if (!choice.url.startsWith("https://") || isDavLink(choice.url) || seen.has(choice.url)) return;
		seen.add(choice.url);
		choices.push(choice);
	};
	const loose = [str(row?.web_content_link), str(octet?.url)].find((url) => url.startsWith("https://") && !isDavLink(url));
	if (loose) push({
		id: "fetch",
		label: "原檔",
		url: loose,
		height: file.height,
		width: file.width,
		duration: file.duration,
		origin: false,
		browserSafe: false
	});
	const medias = Array.isArray(row?.medias) ? row.medias : [];
	for (const item of medias) {
		const media = asRecord(item);
		if (!media) continue;
		const url = str(asRecord(media.link)?.url) || str(media.redirect_link);
		const video = asRecord(media.video);
		const height = num(video?.height);
		const codec = str(video?.video_codec);
		const label = str(media.resolution_name) || str(media.media_name) || (height ? `${height}p` : "轉碼");
		push({
			id: str(media.media_id) || label,
			label,
			url,
			height,
			width: num(video?.width),
			duration: num(video?.duration) || file.duration,
			origin: false,
			browserSafe: !media.need_more_quota && browserSafe(codec, false)
		});
	}
	const bestDuration = choices.reduce((max, choice) => Math.max(max, choice.duration), file.duration);
	if (bestDuration && !file.duration) file.duration = bestDuration;
	const bestHeight = choices.reduce((max, choice) => Math.max(max, choice.height), file.height);
	if (bestHeight && !file.height) file.height = bestHeight;
	return choices;
}
function preferPotPlayer(choices) {
	for (const choice of choices) choice.origin = false;
	const best = choices.reduce((picked, choice) => {
		if (!picked) return choice;
		const score = (item) => (isFastDownload(item.url) ? 1e6 : 0) + item.height;
		return score(choice) > score(picked) ? choice : picked;
	}, null);
	if (!best) return;
	best.origin = true;
	if (isFastDownload(best.url)) best.label = `${best.label} 直鏈`;
}
function httpsFileUrl(url) {
	return url.startsWith("https://") && !isDavLink(url) ? url : "";
}
function looseOriginal(row) {
	if (!row) return "";
	const octet = asRecord(asRecord(row.links)?.["application/octet-stream"]);
	return httpsFileUrl(str(row.web_content_link)) || httpsFileUrl(str(octet?.url));
}
function isOriginMedia(media) {
	if (media.is_origin === true || media.is_origin === 1) return true;
	const name = `${str(media.media_name)} ${str(media.resolution_name)}`.toLowerCase();
	return name.includes("origin") || name.includes("原始") || name.includes("原檔");
}
function describePick(url, kind) {
	if (!url) return { url: "", kind: "", host: "", fast: false };
	let host = "";
	try { host = new URL(url).hostname.toLowerCase(); } catch { host = ""; }
	const fast = isFastDownload(url);
	console.info(`[mythical] playback ${kind} host=${host || "?"} fast=${fast ? "yes" : "no"}`);
	return { url, kind, host, fast };
}
function chooseOriginal(body) {
	const row = asRecord(body);
	const loose = looseOriginal(row);
	const medias = Array.isArray(row?.medias) ? row.medias : [];
	let originFast = null;
	let fast = null;
	let raw = null;
	let any = null;
	const better = (next, prev) => !prev || next.height >= prev.height;
	for (const item of medias) {
		const media = asRecord(item);
		if (!media) continue;
		const url = httpsFileUrl(str(asRecord(media.link)?.url) || str(media.redirect_link));
		if (!url) continue;
		const height = num(asRecord(media.video)?.height);
		const entry = { url, height };
		if (better(entry, any)) any = entry;
		if (!isTranscoded(url) && better(entry, raw)) raw = entry;
		if (!isFastDownload(url)) continue;
		if (better(entry, fast)) fast = entry;
		if (isOriginMedia(media) && better(entry, originFast)) originFast = entry;
	}
	if (originFast) return describePick(originFast.url, "originFast");
	if (loose && isFastDownload(loose)) return describePick(loose, "loose");
	if (fast) return describePick(fast.url, "fast");
	if (loose && !isTranscoded(loose)) return describePick(loose, "loose");
	if (raw) return describePick(raw.url, "loose");
	if (loose) return describePick(loose, "any");
	if (any) return describePick(any.url, "any");
	return describePick("", "");
}
function pickOriginalUrl(body) {
	return chooseOriginal(body).url;
}
function linkQuery(url, key) {
	try {
		return new URL(url).searchParams.get(key) ?? "";
	} catch {
		return "";
	}
}
function isTranscoded(url) {
	return linkQuery(url, "category").toLowerCase() === "transcoded";
}
function pickDownloadUrl(body) {
	const row = asRecord(body);
	const octet = asRecord(asRecord(row?.links)?.["application/octet-stream"]);
	const size = str(row?.size);
	return [httpsFileUrl(str(octet?.url)), httpsFileUrl(str(row?.web_content_link))].filter(Boolean).map((url) => {
		const fast = isFastDownload(url) ? 8 : 0;
		const raw = isTranscoded(url) ? 0 : 4;
		const sized = size && linkQuery(url, "f") === size ? 2 : 0;
		return {
			url,
			score: fast + raw + sized,
			raw: raw > 0
		};
	}).sort((a, b) => b.score - a.score).find((item) => item.raw)?.url ?? "";
}
async function downloadFor(creds, fileId) {
	const fetched = await fetchFile(creds, fileId, "FETCH");
	if ("ok" in fetched) {
		if (fetched.code === "auth" || fetched.code === "captcha") return fetched;
		return {
			creds: fetched.creds ?? creds,
			url: ""
		};
	}
	return {
		creds: fetched.creds,
		...describePick(pickDownloadUrl(fetched.body), "loose"),
		gcid: fileGcid(fetched.body),
		mediaId: mediaIdOf(fetched.body)
	};
}
const ORIGINAL_CACHE_TTL_MS = 3 * 60 * 1000;
const ORIGINAL_CACHE_MAX = 300;
const originalCache = /* @__PURE__ */ new Map();
const originalInFlight = /* @__PURE__ */ new Map();

function readOriginalCache(key) {
	const entry = originalCache.get(key);
	if (!entry) return null;
	if (entry.expiresAt <= Date.now()) {
		originalCache.delete(key);
		return null;
	}
	originalCache.delete(key);
	originalCache.set(key, entry);
	return entry.value;
}

function writeOriginalCache(key, value) {
	if (!value?.url) return;
	originalCache.delete(key);
	originalCache.set(key, { value, expiresAt: Date.now() + ORIGINAL_CACHE_TTL_MS });
	while (originalCache.size > ORIGINAL_CACHE_MAX) {
		const oldest = originalCache.keys().next();
		if (oldest.done) break;
		originalCache.delete(oldest.value);
	}
}

async function originalForFresh(creds, fileId) {
	const played = await fetchFile(creds, fileId, "PLAY", { skipThumb: true });
	if ("ok" in played) {
		if (played.code === "auth" || played.code === "captcha") return played;
	} else {
		const picked = chooseOriginal(played.body);
		if (picked.url) return {
			creds: played.creds,
			...picked,
			gcid: fileGcid(played.body),
			mediaId: mediaIdOf(played.body)
		};
		creds = played.creds;
	}
	const fetched = await fetchFile(creds, fileId, "FETCH", { skipThumb: true });
	if ("ok" in fetched) {
		if (fetched.code === "auth" || fetched.code === "captcha") return fetched;
		return {
			creds: fetched.creds ?? creds,
			url: "",
			kind: "",
			host: "",
			fast: false
		};
	}
	const downloaded = pickDownloadUrl(fetched.body);
	const picked = downloaded ? describePick(downloaded, isFastDownload(downloaded) ? "loose" : isTranscoded(downloaded) ? "any" : "loose") : chooseOriginal(fetched.body);
	return {
		creds: fetched.creds,
		...picked,
		gcid: fileGcid(fetched.body),
		mediaId: mediaIdOf(fetched.body)
	};
}

async function originalFor(creds, fileId) {
	const key = `${creds?.userId || creds?.deviceId || "anon"}:${fileId}`;
	const cached = readOriginalCache(key);
	if (cached) return { creds, ...cached };
	const existing = originalInFlight.get(key);
	if (existing) {
		const shared = await existing;
		if (shared && !("ok" in shared) && shared.url) return { ...shared, creds: shared.creds || creds };
		return shared;
	}
	const job = originalForFresh(creds, fileId).then((res) => {
		if (res && !("ok" in res) && res.url) {
			const { creds: _ignored, ...pure } = res;
			writeOriginalCache(key, pure);
		}
		return res;
	}).finally(() => {
		if (originalInFlight.get(key) === job) originalInFlight.delete(key);
	});
	originalInFlight.set(key, job);
	return job;
}
async function originalLinks(input) {
	const ready = await ensureAccess(input.creds);
	if ("ok" in ready) return ready;
	let creds = ready.creds;
	const ids = input.fileIds;
	const found = /* @__PURE__ */ new Map();
	const gate = { fail: null };
	let cursor = 0;
	const worker = async () => {
		while (!gate.fail) {
			const id = ids[cursor];
			cursor += 1;
			if (!id) return;
			const got = await (input.file ? downloadFor(creds, id) : originalFor(creds, id));
			if ("ok" in got) {
				if (got.creds) creds = got.creds;
				if (got.code === "auth" || got.code === "captcha") gate.fail = got;
				continue;
			}
			creds = got.creds;
			if (got.url) found.set(id, got);
		}
	};
	await Promise.all(Array.from({ length: Math.min(4, ids.length) }, () => worker()));
	if (gate.fail) return {
		...gate.fail,
		creds: gate.fail.creds ?? creds
	};
	const links = ids.flatMap((id) => {
		const got = found.get(id);
		return got?.url ? [{
			id,
			url: got.url,
			kind: got.kind || "",
			host: got.host || "",
			fast: Boolean(got.fast),
			gcid: got.gcid || "",
			mediaId: got.mediaId || ""
		}] : [];
	});
	if (!links.length) return fail("api", "沒有拿到任何原檔直鏈。", { creds });
	return {
		ok: true,
		links,
		creds
	};
}
async function login(input) {
	const username = input.username.trim();
	let token = str(input.captchaToken);
	let expiresAt = Date.now() + 3e5;
	if (!token) {
		const cap = await initCaptcha({
			deviceId: input.deviceId,
			action: "POST:/v1/auth/signin",
			username
		});
		if ("ok" in cap) return cap;
		token = cap.token;
		expiresAt = cap.expiresAt;
	}
	let res;
	try {
		res = await fetch(`${USER_HOST}/v1/auth/signin?client_id=${encodeURIComponent(CLIENT_ID)}`, {
			method: "POST",
			cache: "no-store",
			headers: {
				...authHeaders(input.deviceId, token),
				"Content-Type": "application/json; charset=utf-8"
			},
			body: JSON.stringify({
				captcha_token: token,
				client_id: CLIENT_ID,
				client_secret: CLIENT_SECRET,
				username,
				password: input.password
			}),
			signal: AbortSignal.timeout(2e4)
		});
	} catch {
		return fail("api", "連不到 PikPak，請稍後再試。");
	}
	let body = await readBody(res);
	if (!res.ok || !body?.access_token) {
		if (isCaptchaProblem(res.status, body)) {
			const again = await initCaptcha({
				deviceId: input.deviceId,
				action: "POST:/v1/auth/signin",
				username,
				oldToken: token
			});
			if (!("ok" in again)) {
				token = again.token;
				expiresAt = again.expiresAt;
				try {
					res = await fetch(`${USER_HOST}/v1/auth/signin?client_id=${encodeURIComponent(CLIENT_ID)}`, {
						method: "POST",
						cache: "no-store",
						headers: {
							...authHeaders(input.deviceId, token),
							"Content-Type": "application/json; charset=utf-8"
						},
						body: JSON.stringify({
							captcha_token: token,
							client_id: CLIENT_ID,
							client_secret: CLIENT_SECRET,
							username,
							password: input.password
						}),
						signal: AbortSignal.timeout(2e4)
					});
					body = await readBody(res);
				} catch {
					return fail("api", "連不到 PikPak，請稍後再試。");
				}
			}
		}
		if (!res.ok || !body?.access_token) return fail("api", humanize(str(body?.error), str(body?.error_description) || "登入失敗。"));
	}
	const creds = tokenToCreds(input.deviceId, body);
	if (!creds?.userId) return fail("api", "登入成功但沒有取得使用者編號。");
	creds.captchaToken = token;
	creds.captchaExpiresAt = expiresAt;
	creds.captchaAction = "POST:/v1/auth/signin";
	return {
		ok: true,
		username,
		creds
	};
}
const searchIndex = new Map();
const searchLoads = new Map();
const searchSaves = new Map();
function emptyBucket() {
	return { byId: new Map(), pending: [], queued: new Set(), done: new Set(), running: false, at: Date.now(), nextSeq: 0 };
}
function indexFile(userId) {
	const safe = String(userId || "user").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) || "user";
	const root = process.env.MYTHICAL_DATA || path.join(os.tmpdir(), "mythical");
	return path.join(root, "search-index", `${safe}.json`);
}
function packSearchFile(file) {
	return {
		id: file.id,
		name: file.name,
		kind: file.kind,
		size: file.size || 0,
		modifiedTime: file.modifiedTime || "",
		thumbnailLink: file.thumbnailLink || "",
		thumbAlt: file.thumbAlt || "",
		category: file.category || "",
		mimeType: file.mimeType || "",
		extension: file.extension || "",
		duration: file.duration || 0,
		width: file.width || 0,
		height: file.height || 0,
		starred: Boolean(file.starred),
		parentId: file.parentId || "",
		platform: file.platform || "",
		seq: Number(file.seq) || 0
	};
}
const INDEX_VERSION = 4;
async function loadBucket(userId) {
	try {
		const data = JSON.parse(await readFile(indexFile(userId), "utf8"));
		const bucket = emptyBucket();
		const fresh = Number(data.version) === INDEX_VERSION;
		bucket.at = Number(data.at) || Date.now();
		let nextSeq = 0;
		if (fresh) {
			for (const id of data.done || []) {
				if (id === "" || typeof id === "string") bucket.done.add(id);
			}
			for (const job of data.pending || []) {
				if (!job || typeof job.id !== "string") continue;
				bucket.pending.push({ id: job.id, token: String(job.token || ""), fails: Number(job.fails) || 0 });
				bucket.queued.add(job.id);
			}
		} else {
			bucket.pending.push({ id: "", token: "", fails: 0 });
			bucket.queued.add("");
		}
		for (const file of data.files || []) {
			if (!file?.id || !file?.name) continue;
			const seq = Number(file.seq) || 0;
			if (seq > nextSeq) nextSeq = seq;
			bucket.byId.set(file.id, file);
			if (fresh && file.kind === "drive#folder") bucket.queued.add(file.id);
		}
		let assigned = false;
		for (const file of bucket.byId.values()) {
			if (Number(file.seq) > 0) continue;
			nextSeq += 1;
			file.seq = nextSeq;
			assigned = true;
		}
		bucket.nextSeq = nextSeq;
		bucket.seqFilled = assigned;
		if (fresh) for (const id of bucket.done) bucket.queued.add(id);
		return bucket;
	} catch {
		return emptyBucket();
	}
}
async function writeBucket(userId, bucket) {
	const file = indexFile(userId);
	const body = JSON.stringify({
		version: INDEX_VERSION,
		at: bucket.at,
		done: [...bucket.done],
		pending: bucket.pending.map((job) => ({ id: job.id, token: job.token || "", fails: Number(job.fails) || 0 })),
		files: [...bucket.byId.values()].map(packSearchFile)
	});
	await mkdir(path.dirname(file), { recursive: true });
	const temp = `${file}.${process.pid}.tmp`;
	await writeFile(temp, body);
	await rename(temp, file);
}
function scheduleSave(userId, bucket) {
	const prev = searchSaves.get(userId);
	if (prev) clearTimeout(prev);
	searchSaves.set(userId, setTimeout(() => {
		searchSaves.delete(userId);
		void writeBucket(userId, bucket).catch(() => {});
	}, 600));
}
async function searchBucket(userId) {
	const existing = searchIndex.get(userId);
	if (existing) return existing;
	let loading = searchLoads.get(userId);
	if (!loading) {
		loading = loadBucket(userId).then((bucket) => {
			searchIndex.set(userId, bucket);
			searchLoads.delete(userId);
			if (bucket.seqFilled) scheduleSave(userId, bucket);
			return bucket;
		});
		searchLoads.set(userId, loading);
	}
	return loading;
}
function queueFolder(bucket, id) {
	if (bucket.done.has(id) || bucket.queued.has(id)) return;
	bucket.pending.push({ id, token: "", fails: 0 });
	bucket.queued.add(id);
}
function rememberFile(bucket, file) {
	const prev = bucket.byId.get(file.id);
	if (prev) {
		if (!file.thumbnailLink && prev.thumbnailLink) file.thumbnailLink = prev.thumbnailLink;
		if (!file.thumbAlt && prev.thumbAlt) file.thumbAlt = prev.thumbAlt;
		file.seq = Number(prev.seq) || 0;
	}
	if (!Number(file.seq)) {
		bucket.nextSeq = (Number(bucket.nextSeq) || 0) + 1;
		file.seq = bucket.nextSeq;
	}
	bucket.byId.set(file.id, file);
	if (file.kind === "drive#folder") queueFolder(bucket, file.id);
}
function searchQuery(input) {
	const pick = input.searchFilter || "";
	const query = { name: String(input.nameMatch || "").trim().toLowerCase() };
	if (pick === "star") query.star = true;
	else if (pick === "folder") query.kind = "folder";
	else if (pick === "image") query.mime = "image/";
	else if (pick === "video") query.mime = "video/";
	else if (pick === "pornhub" || pick === "share" || pick === "telegram" || pick === "upload") query.platform = pick;
	return query;
}
function pikpakHit(file, query) {
	const okName = !query.name || String(file.name || "").toLowerCase().includes(query.name);
	const okStar = !query.star || file.starred;
	const okKind = !query.kind || (query.kind === "folder" ? file.kind === "drive#folder" : file.kind === "drive#file");
	const mime = String(file.mimeType || "").toLowerCase();
	const okMime = !query.mime || mime.startsWith(query.mime) || (query.mime === "image/" && isImage(file)) || (query.mime === "video/" && isVideo(file));
	const okPlatform = !query.platform || String(file.platform || "").toLowerCase() === query.platform;
	return okName && okStar && okKind && okMime && okPlatform;
}
function keywordScore(name, query) {
	if (!query) return 0;
	const text = String(name || "").toLowerCase();
	if (text === query) return 1000;
	if (text.startsWith(query)) return 800;
	const parts = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
	if (parts.some((part) => part === query)) return 700;
	if (parts.some((part) => part.startsWith(query))) return 600;
	const at = text.indexOf(query);
	return at >= 0 ? 400 - Math.min(at, 199) : 0;
}
function rankKey(file, query) {
	return {
		score: keywordScore(file.name, query.name),
		kind: file.kind === "drive#folder" ? 1 : 0,
		time: String(file.modifiedTime || ""),
		id: String(file.id || "")
	};
}
function worseThan(file, cursor, query) {
	const key = rankKey(file, query);
	if (key.score !== cursor.score) return key.score < cursor.score;
	if (key.kind !== cursor.kind) return key.kind > cursor.kind;
	if (key.time !== cursor.time) return key.time < cursor.time;
	return key.id < cursor.id;
}
function byRank(query) {
	return (a, b) => {
		const left = rankKey(a, query);
		const right = rankKey(b, query);
		if (left.score !== right.score) return right.score - left.score;
		if (left.kind !== right.kind) return left.kind - right.kind;
		if (left.time !== right.time) return left.time < right.time ? 1 : -1;
		if (left.id === right.id) return 0;
		return left.id < right.id ? 1 : -1;
	};
}
function readCursor(token) {
	const raw = String(token || "");
	if (!raw.startsWith("walk:")) return null;
	const body = raw.slice(5);
	if (!body || body === "1") return null;
	try {
		const data = JSON.parse(decodeURIComponent(body));
		if (!data || typeof data !== "object") return null;
		return {
			score: Number(data.score) || 0,
			kind: Number(data.kind) || 0,
			time: String(data.time || ""),
			id: String(data.id || "")
		};
	} catch {
		return null;
	}
}
function writeCursor(file, query) {
	return `walk:${encodeURIComponent(JSON.stringify(rankKey(file, query)))}`;
}
function readSeq(token) {
	const match = /^walk:seq:(\d+)$/.exec(String(token || ""));
	return match ? Number(match[1]) || 0 : 0;
}
function pagingMode(bucket, token) {
	const raw = String(token || "");
	if (raw.startsWith("walk:seq:")) return "seq";
	// 索引還沒走完時，排序游標會把後來才掃到、但比較新的檔案永遠丟掉。
	if (bucket.pending.length) return "seq";
	return "rank";
}
function takeSeq(bucket, query, rootId, after, limit) {
	const hits = [];
	for (const file of bucket.byId.values()) {
		const seq = Number(file.seq) || 0;
		if (seq <= after) continue;
		if (!underFolder(bucket, file, rootId) || !pikpakHit(file, query)) continue;
		hits.push(file);
	}
	hits.sort((a, b) => Number(a.seq) - Number(b.seq));
	const files = hits.slice(0, limit);
	return { files, more: hits.length > limit || bucket.pending.length > 0 };
}
function enoughSeq(bucket, query, rootId, after, limit) {
	let count = 0;
	for (const file of bucket.byId.values()) {
		const seq = Number(file.seq) || 0;
		if (seq <= after) continue;
		if (!underFolder(bucket, file, rootId) || !pikpakHit(file, query)) continue;
		count += 1;
		if (count >= limit) return true;
	}
	return false;
}
function nextWalk(page, query, input) {
	if (!page.more) return "";
	const last = page.files[page.files.length - 1];
	if (last) return writeCursor(last, query);
	const current = String(input.pageToken || "");
	return current.startsWith("walk:") ? current : "walk:1";
}
function topHits(bucket, query, rootId, cursor, limit) {
	const compare = byRank(query);
	const best = [];
	let extra = false;
	for (const file of bucket.byId.values()) {
		if (!underFolder(bucket, file, rootId) || !pikpakHit(file, query)) continue;
		if (cursor && !worseThan(file, cursor, query)) continue;
		if (best.length < limit) {
			let at = best.length;
			while (at > 0 && compare(file, best[at - 1]) < 0) at -= 1;
			best.splice(at, 0, file);
			continue;
		}
		extra = true;
		if (compare(file, best[limit - 1]) >= 0) continue;
		let at = limit - 1;
		while (at > 0 && compare(file, best[at - 1]) < 0) at -= 1;
		best.splice(at, 0, file);
		best.pop();
	}
	return { files: best, more: extra || bucket.pending.length > 0 };
}
function enoughHits(bucket, query, rootId, cursor, limit) {
	let count = 0;
	for (const file of bucket.byId.values()) {
		if (!underFolder(bucket, file, rootId) || !pikpakHit(file, query)) continue;
		if (cursor && !worseThan(file, cursor, query)) continue;
		count += 1;
		if (count >= limit) return true;
	}
	return false;
}
function underFolder(bucket, file, rootId) {
	if (!rootId) return true;
	if (file.id === rootId) return false;
	let parent = file.parentId || "";
	let guard = 0;
	while (parent && guard < 64) {
		if (parent === rootId) return true;
		parent = bucket.byId.get(parent)?.parentId || "";
		guard += 1;
	}
	return false;
}
function folderPlace(bucket, file) {
	const names = [];
	let parent = file?.parentId || "";
	const seen = new Set();
	while (parent && names.length < 32 && !seen.has(parent)) {
		seen.add(parent);
		const folder = bucket.byId.get(parent);
		if (!folder?.name) break;
		names.push(folder.name);
		parent = folder.parentId || "";
	}
	names.reverse();
	return names.length ? `雲端 / ${names.join(" / ")}` : "";
}
function withPlace(bucket, files) {
	return files.map((file) => {
		const place = folderPlace(bucket, file);
		return place ? { ...file, place } : file;
	});
}
async function listFolderPage(creds, parentId, pageToken) {
	const params = {
		limit: "100",
		with_audit: "true",
		thumbnail_size: "SIZE_LARGE",
		filters: JSON.stringify({
			phase: { eq: "PHASE_TYPE_COMPLETE" },
			trashed: { eq: false }
		})
	};
	if (pageToken) params.page_token = pageToken;
	if (parentId) params.parent_id = parentId;
	const result = await driveGet(creds, "/drive/v1/files", "GET:/drive/v1/files", params);
	if (!result || typeof result !== "object") return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds });
	if ("ok" in result) return result;
	if (!result.creds) return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds });
	const rows = Array.isArray(result.body.files) ? result.body.files : [];
	const files = [];
	for (const row of rows) {
		const file = mapFile(row);
		if (!file) continue;
		const record = asRecord(row);
		const extra = asRecord(record?.params);
		file.parentId = str(record?.parent_id);
		file.platform = str(extra?.platform || record?.platform);
		files.push(file);
	}
	return {
		ok: true,
		files,
		nextPageToken: str(result.body.next_page_token),
		creds: result.creds
	};
}
async function searchDeep(input) {
	let creds = input.creds;
	if (!creds?.accessToken) return fail("auth", "登入已過期，請重新登入。");
	const userId = creds.userId || creds.accessToken.slice(0, 24);
	const bucket = await searchBucket(userId);
	const rootId = input.inFolder && input.parentId ? input.parentId : "";
	queueFolder(bucket, rootId);
	const query = searchQuery(input);
	const token = String(input.pageToken || "");
	const mode = pagingMode(bucket, token);
	const seqAfter = mode === "seq" ? readSeq(token) : 0;
	const cursor = mode === "rank" ? readCursor(token) : null;
	const limit = Math.min(500, Math.max(1, Number(input.limit) || 48));
	const take = () => mode === "seq" ? takeSeq(bucket, query, rootId, seqAfter, limit) : topHits(bucket, query, rootId, cursor, limit);
	const filled = () => mode === "seq" ? enoughSeq(bucket, query, rootId, seqAfter, limit) : enoughHits(bucket, query, rootId, cursor, limit);
	const pageTokenFor = (page) => {
		if (!page.more) return "";
		if (mode === "seq") {
			const last = page.files[page.files.length - 1];
			const seq = last ? Number(last.seq) || seqAfter : seqAfter;
			return `walk:seq:${seq}`;
		}
		return nextWalk(page, query, input);
	};
	if (bucket.running) {
		const page = take();
		return {
			ok: true,
			files: withPlace(bucket, page.files),
			nextPageToken: pageTokenFor(page),
			creds
		};
	}
	bucket.running = true;
	const started = Date.now();
	const follow = Boolean(token);
	const budget = follow ? 5000 : 2800;
	const hopCap = follow ? 80 : 24;
	let hops = 0;
	let failure = null;
	try {
	while (bucket.pending.length && Date.now() - started < budget && hops < hopCap) {
		if (filled()) break;
		const batch = bucket.pending.splice(0, 4);
		hops += batch.length;
		const pages = await Promise.all(batch.map((job) => listFolderPage(creds, job.id, job.token)));
		for (let i = 0; i < pages.length; i += 1) {
			const page = pages[i];
			const job = batch[i];
			if (!page?.ok) {
				if (page?.code === "auth" || page?.code === "captcha") {
					for (let j = batch.length - 1; j >= i; j -= 1) bucket.pending.unshift(batch[j]);
					return page;
				}
				job.fails = (Number(job.fails) || 0) + 1;
				if (job.fails < 2) bucket.pending.push(job);
				else {
					failure = page;
					bucket.done.add(job.id);
				}
				continue;
			}
			creds = page.creds || creds;
			if (!page.nextPageToken) bucket.done.add(job.id);
			else bucket.pending.push({ id: job.id, token: page.nextPageToken, fails: 0 });
			for (const file of page.files) rememberFile(bucket, file);
		}
	}
	} finally {
		bucket.running = false;
		if (hops) {
			if (!bucket.pending.length) void writeBucket(userId, bucket).catch(() => {});
			else scheduleSave(userId, bucket);
		}
	}
	const page = take();
	const nextPageToken = pageTokenFor(page);
	if (!page.files.length && failure && !bucket.byId.size) return failure;
	return {
		ok: true,
		files: withPlace(bucket, page.files),
		nextPageToken,
		creds
	};
}
async function listFiles(input) {
	if (input.scope === "all" || String(input.nameMatch || "").trim() || input.searchFilter || String(input.pageToken || "").startsWith("walk:")) return searchDeep(input);
	const wide = input.scope === "all" || input.scope === "star";
	const trash = input.scope === "trash";
	const searching = Boolean(String(input.nameMatch || "").trim() || input.searchFilter);
	const filters = {
		phase: { eq: "PHASE_TYPE_COMPLETE" },
		trashed: { eq: trash }
	};
	if (!searching) {
		if (input.filesOnly) filters.kind = { eq: "drive#file" };
		else if (!trash && input.scope !== "all" && (wide || input.onlyFolders)) filters.kind = { eq: input.onlyFolders ? "drive#folder" : "drive#file" };
		if (input.scope === "star") filters.system_tag = { in: "STAR" };
	}
	if (input.namePrefix && !searching) filters.name = { prefix: input.namePrefix };
	if (searching) {
		const word = String(input.nameMatch || "").trim();
		if (word) filters.name = { match: word };
		const pick = input.searchFilter;
		if (pick === "star") filters.system_tag = { in: "STAR" };
		else if (pick === "image") filters.category = { in: "IMAGE" };
		else if (pick === "video") filters.category = { in: "VIDEO" };
		else if (pick === "folder") filters.kind = { eq: "drive#folder" };
		else if (pick === "pornhub" || pick === "share" || pick === "telegram" || pick === "upload") filters.category = { in: pick.toUpperCase() };
	}
	const limit = Math.min(100, Math.max(1, Number(input.limit) || (input.scope === "star" ? 100 : 48)));
	const bursts = Math.min(4, Math.max(1, Number(input.pages) || 1));
	let pageToken = input.pageToken ?? "";
	let creds = input.creds;
	if (!creds?.accessToken) return fail("auth", "登入已過期，請重新登入。");
	const files = [];
	const seen = /* @__PURE__ */ new Set();
	const thumbSize = input.thumb === "none" ? "" : input.thumb === "small" ? "SIZE_SMALL" : input.thumb === "large" ? "SIZE_LARGE" : "SIZE_MEDIUM";
	for (let hop = 0; hop < bursts; hop += 1) {
		const params = {
			limit: String(limit),
			with_audit: "true",
			filters: JSON.stringify(filters)
		};
		if (thumbSize) params.thumbnail_size = thumbSize;
		if (pageToken) params.page_token = pageToken;
		if (searching) params.parent_id = input.inFolder && input.parentId ? input.parentId : "*";
		else if (wide || trash || input.anywhere) params.parent_id = "*";
		else if (input.parentId) params.parent_id = input.parentId;
		const result = await driveGet(creds, "/drive/v1/files", "GET:/drive/v1/files", params);
		if (!result || typeof result !== "object") return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds });
		if ("ok" in result) return result;
		if (!result.creds) return fail("api", "讀取雲端檔案失敗，請稍後再試。", { creds });
		creds = result.creds;
		const mapped = Array.isArray(result.body.files) ? result.body.files.map(mapFile).filter(Boolean) : [];
		const onlyFiles = !searching && input.scope === "all" ? mapped.filter((file) => file.kind === "drive#file") : mapped;
		const batch = !searching && input.scope === "all" && onlyFiles.length ? onlyFiles : mapped;
		for (const file of batch) {
			if (!file || seen.has(file.id)) continue;
			if (input.scope === "star") file.starred = true;
			seen.add(file.id);
			files.push(file);
		}
		pageToken = str(result.body.next_page_token);
		if (!pageToken) break;
	}
	if (!searching && input.scope === "all" && !files.length && !pageToken) {
		const root = await listFiles({
			...input,
			scope: "folder",
			parentId: "",
			pageToken: ""
		});
		if (!root?.ok) return root;
		return { ...root, nextPageToken: "" };
	}
	return {
		ok: true,
		files,
		nextPageToken: pageToken,
		creds
	};
}
async function fileThumb(input) {
	let creds = input.creds;
	if (!creds?.accessToken) return fail("auth", "登入已過期，請重新登入。");
	const skip = String(input.skip || "");
	const sizes = skip ? ["SIZE_SMALL"] : ["SIZE_MEDIUM", "SIZE_SMALL"];
	for (const size of sizes) {
		const result = await driveGet(creds, `/drive/v1/files/${encodeURIComponent(input.fileId)}`, `GET:/drive/v1/files/${input.fileId}`, { thumbnail_size: size });
		if (!result || typeof result !== "object") return fail("api", "讀不到縮圖。", { creds });
		if ("ok" in result) return result;
		creds = result.creds || creds;
		const link = realThumb(thumbOf(result.body || {}));
		if (link && link !== skip) return { ok: true, thumbnailLink: link, creds };
	}
	return { ok: true, thumbnailLink: "", creds };
}
async function fetchFile(creds, fileId, usage, opts) {
	const params = opts?.skipThumb ? {} : { thumbnail_size: "SIZE_LARGE" };
	if (usage) params.usage = usage;
	return driveGet(creds, `/drive/v1/files/${encodeURIComponent(fileId)}`, `GET:/drive/v1/files/${fileId}`, params);
}
async function fileDetail(input) {
	const played = await fetchFile(input.creds, input.fileId, "PLAY");
	if ("ok" in played) return played;
	const file = mapFile(played.body) ?? blankFile(input.fileId);
	const choices = collectChoices(played.body, file);
	let creds = played.creds;
	if (!choices.some((choice) => isFastDownload(choice.url))) {
		const fetched = await fetchFile(creds, input.fileId, "FETCH");
		if (!("ok" in fetched)) {
			creds = fetched.creds;
			for (const extra of collectChoices(fetched.body, file)) if (!choices.some((item) => item.url === extra.url)) choices.push(extra);
			const fetchedFile = mapFile(fetched.body);
			if (fetchedFile) {
				if (!file.name) file.name = fetchedFile.name;
				if (!file.thumbnailLink) file.thumbnailLink = fetchedFile.thumbnailLink;
			}
		}
	}
	preferPotPlayer(choices);
	if (!file.name && !choices.length) return fail("api", "找不到這部影片。", { creds });
	if (choices.some((choice) => choice.duration)) file.duration = Math.max(file.duration, ...choices.map((choice) => choice.duration));
	const thumb = str(asRecord(played.body)?.thumbnail_link);
	if (thumb) file.thumbnailLink = thumb;
	return {
		ok: true,
		file,
		choices,
		creds
	};
}
function shareProblem(status) {
	const value = status.toUpperCase();
	if (!value || value === "OK" || value === "NORMAL") return "";
	if (value.includes("PASS_CODE")) return "這條分享需要密碼。";
	if (value.includes("EXPIRED") || value.includes("DELETED") || value.includes("NOT_FOUND")) return "分享已經失效。";
	if (value.includes("SENSITIVE")) return "這條分享暫時不能打開。";
	return "";
}
function takeShare(body, creds, shareId, tokenFallback) {
	const row = asRecord(body);
	const token = str(row?.pass_code_token) || tokenFallback;
	const files = Array.isArray(body.files) ? body.files.map(mapFile).filter((file) => Boolean(file)) : [];
	const problem = shareProblem(str(row?.share_status));
	if (problem && !files.length) return fail("api", problem, { creds });
	return {
		ok: true,
		shareId,
		passCodeToken: token,
		files,
		nextPageToken: str(body.next_page_token),
		creds
	};
}
async function openShare(input) {
	const result = await driveGet(input.creds, "/drive/v1/share", "GET:/drive/v1/share", {
		share_id: input.shareId,
		pass_code: input.passCode ?? "",
		parent_id: input.parentId ?? "",
		page_token: input.pageToken ?? "",
		thumbnail_size: "SIZE_LARGE",
		limit: "40"
	});
	if ("ok" in result) return result;
	return takeShare(result.body, result.creds, input.shareId, input.passCodeToken ?? "");
}
async function listShare(input) {
	const parentId = input.parentId ?? "";
	const path = parentId ? "/drive/v1/share/detail" : "/drive/v1/share";
	const result = await driveGet(input.creds, path, `GET:${path}`, {
		share_id: input.shareId,
		pass_code_token: input.passCodeToken ?? "",
		pass_code: input.passCode ?? "",
		parent_id: parentId,
		page_token: input.pageToken ?? "",
		thumbnail_size: "SIZE_LARGE",
		limit: "40"
	});
	if ("ok" in result) return result;
	return takeShare(result.body, result.creds, input.shareId, input.passCodeToken ?? "");
}
async function shareFile(input) {
	const result = await driveGet(input.creds, "/drive/v1/share/file_info", "GET:/drive/v1/share/file_info", {
		share_id: input.shareId,
		file_id: input.fileId,
		pass_code_token: input.passCodeToken,
		thumbnail_size: "SIZE_LARGE"
	});
	if ("ok" in result) return result;
	const nested = asRecord(asRecord(result.body)?.file);
	const source = nested ?? result.body;
	const file = mapFile(source) ?? mapFile(result.body) ?? blankFile(input.fileId);
	const choices = collectChoices(source, file);
	if (nested) {
		for (const extra of collectChoices(result.body, file)) if (!choices.some((item) => item.url === extra.url)) choices.push(extra);
	}
	preferPotPlayer(choices);
	if (!choices.length) return fail("api", "這部分享影片暫時不能播放。", { creds: result.creds });
	return {
		ok: true,
		file,
		choices,
		creds: result.creds
	};
}
function restoredFiles(body) {
	const rows = [];
	const push = (row) => {
		const item = asRecord(row);
		if (!item) return;
		const id = str(item.id) || str(item.file_id);
		if (!id) return;
		rows.push({ id, parentId: str(item.parent_id) });
	};
	const root = asRecord(body) || {};
	if (Array.isArray(root.files)) root.files.forEach(push);
	if (Array.isArray(root.list)) root.list.forEach(push);
	push(root.file);
	return rows.filter((item) => item.id);
}
async function peekFolder(creds, parentId) {
	const result = await driveGet(creds, "/drive/v1/files", "GET:/drive/v1/files", {
		thumbnail_size: "SIZE_SMALL",
		limit: "100",
		parent_id: parentId || "",
		with_audit: "true",
		order: "modified_time desc",
		filters: JSON.stringify({ phase: { eq: "PHASE_TYPE_COMPLETE" }, trashed: { eq: false } })
	});
	if (!result || typeof result !== "object" || "ok" in result) return { creds, rows: [] };
	const rows = (Array.isArray(result.body.files) ? result.body.files : []).map((item) => {
		const row = asRecord(item);
		return { id: str(row?.id), name: str(row?.name), kind: str(row?.kind) };
	}).filter((item) => item.id);
	return { creds: result.creds || creds, rows };
}
function isDumpFolder(name) {
	return /^(my pack|我的轉存|我的转存|轉存|转存|离线下载|離線下載)$/i.test(name.trim());
}
async function saveShare(input) {
	const fileIds = input.fileIds.slice(0, 100);
	if (!fileIds.length) return fail("api", "沒有可以儲存的檔案。");
	const parentId = String(input.parentId || "");
	const shareIds = new Set(fileIds);
	let creds = input.creds;
	let rootBefore = new Set();
	let dumpId = "";
	let dumpBefore = new Set();
	if (parentId) {
		const root = await peekFolder(creds, "");
		creds = root.creds;
		rootBefore = new Set(root.rows.map((item) => item.id));
		const dump = root.rows.find((item) => item.kind === "drive#folder" && item.id !== parentId && isDumpFolder(item.name));
		if (dump) {
			dumpId = dump.id;
			const inner = await peekFolder(creds, dump.id);
			creds = inner.creds;
			dumpBefore = new Set(inner.rows.map((item) => item.id));
		}
	}
	const result = await drivePost(creds, "/drive/v1/share/restore", "POST:/drive/v1/share/restore", {
		share_id: input.shareId,
		pass_code_token: input.passCodeToken,
		file_ids: fileIds,
		ancestor_ids: [],
		parent_id: parentId,
		to: { parent_id: parentId }
	}, "沒有存進雲端。");
	if (!result.ok || !parentId) return result;
	creds = result.creds || creds;
	let arrived = [];
	for (let attempt = 0; attempt < 4; attempt += 1) {
		const root = await peekFolder(creds, "");
		creds = root.creds;
		const freshRoot = root.rows.map((item) => item.id).filter((id) => !rootBefore.has(id) && !shareIds.has(id) && id !== parentId);
		let freshDump = [];
		if (dumpId) {
			const inner = await peekFolder(creds, dumpId);
			creds = inner.creds;
			freshDump = inner.rows.map((item) => item.id).filter((id) => !dumpBefore.has(id) && !shareIds.has(id));
		}
		arrived = [...freshRoot, ...freshDump];
		if (arrived.length) break;
		await new Promise((resolve) => setTimeout(resolve, 700));
	}
	const fromBody = restoredFiles(result.body).filter((item) => item.id && !shareIds.has(item.id) && item.id !== parentId && item.parentId !== parentId).map((item) => item.id);
	const ids = [...new Set([...fromBody, ...arrived])].slice(0, 100);
	if (!ids.length) return { ...result, creds, message: "已保存到預設資料夾" };
	const moved = await moveFiles({ creds, fileIds: ids, parentId });
	if (!moved.ok) return moved;
	return { ...result, creds: moved.creds || creds, message: "已保存到預設資料夾" };
}
async function putTorrent(ticket, bytes) {
	const endpoint = String(ticket.endpoint || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
	const host = endpoint.startsWith(`${ticket.bucket}.`) ? endpoint : `${ticket.bucket}.${endpoint}`;
	const date = new Date().toUTCString();
	const contentType = "application/octet-stream";
	const canonical = `x-oss-date:${date}\nx-oss-security-token:${ticket.securityToken}\n`;
	const resource = `/${ticket.bucket}/${ticket.key}`;
	const signature = createHmac("sha1", ticket.accessKeySecret).update(`PUT\n\n${contentType}\n\n${canonical}${resource}`).digest("base64");
	const path = String(ticket.key).split("/").map(encodeURIComponent).join("/");
	const res = await fetch(`https://${host}/${path}`, {
		method: "PUT",
		headers: {
			authorization: `OSS ${ticket.accessKeyId}:${signature}`,
			"x-oss-date": date,
			"x-oss-security-token": ticket.securityToken,
			"content-type": contentType
		},
		body: bytes
	});
	return res.ok;
}
async function saveTorrent(input) {
	const name = String(input.name || "file.torrent").replace(/[\\/]/g, "_").slice(0, 255);
	if (!/\.torrent$/i.test(name)) return fail("api", "這不是 torrent 檔。");
	const raw = Buffer.from(String(input.content || ""), "base64");
	if (!raw.length || raw.length > 8 * 1024 * 1024) return fail("api", "torrent 檔是空的，或超過 8MB。");
	const parentId = String(input.parentId || "");
	const base = {
		kind: "drive#file",
		name,
		size: raw.length,
		parent_id: parentId,
		folder_type: "DOWNLOAD"
	};
	let result = await drivePost(input.creds, "/drive/v1/files", "POST:/drive/v1/files", {
		...base,
		upload_type: "UPLOAD_TYPE_FORM"
	}, "PikPak 沒有接受這個 torrent。", "POST", "https://api-drive.mypikpak.net");
	if (!result.ok) {
		const again = await drivePost(result.creds || input.creds, "/drive/v1/files", "POST:/drive/v1/files", {
			...base,
			upload_type: "UPLOAD_TYPE_RESUMABLE",
			objProvider: { provider: "UPLOAD_TYPE_UNKNOWN" }
		}, "PikPak 沒有接受這個 torrent。");
		if (again.ok || !/（.+）/.test(result.message || "")) result = again;
	}
	if (!result.ok) return result;
	const form = asRecord(result.body?.form);
	const url = str(form?.url);
	if (url) {
		const body = new FormData();
		const parts = asRecord(form?.multi_parts) || {};
		for (const [key, value] of Object.entries(parts)) if (value != null) body.append(key, String(value));
		body.append("file", new Blob([raw], { type: "application/x-bittorrent" }), name);
		const posted = await fetch(url, { method: str(form?.method) || "POST", body });
		if (!posted.ok) return fail("api", "torrent 沒有送到 PikPak。", { creds: result.creds });
	} else {
		const params = asRecord(asRecord(result.body?.resumable)?.params);
		const ticket = {
			accessKeyId: str(params?.access_key_id),
			accessKeySecret: str(params?.access_key_secret),
			securityToken: str(params?.security_token),
			bucket: str(params?.bucket),
			endpoint: str(params?.endpoint),
			key: str(params?.key)
		};
		if (!ticket.key || !await putTorrent(ticket, raw)) return fail("api", "torrent 沒有送到 PikPak。", { creds: result.creds });
	}
	const task = mapTask(result.body?.task);
	return {
		ok: true,
		creds: result.creds,
		task,
		name,
		message: parentId ? "已保存到預設資料夾" : "已保存到 PikPak"
	};
}
function blankFile(id) {
	return {
		id,
		name: "",
		kind: "drive#file",
		size: 0,
		modifiedTime: "",
		thumbnailLink: "",
		category: "",
		mimeType: "",
		extension: "",
		duration: 0,
		width: 0,
		height: 0,
		starred: false
	};
}
async function about(creds) {
	const result = await driveGet(creds, "/drive/v1/about", "GET:/drive/v1/about", {});
	if ("ok" in result) return result;
	const quotaRow = asRecord(result.body.quota);
	return {
		ok: true,
		quota: {
			used: num(quotaRow?.usage),
			limit: num(quotaRow?.limit),
			unlimited: Boolean(quotaRow?.is_unlimited)
		},
		name: str(result.body.name),
		creds: result.creds
	};
}
function mapTask(item) {
	const row = asRecord(item);
	if (!row) return null;
	const id = str(row.id);
	if (!id) return null;
	const file = asRecord(row.reference_resource) || asRecord(row.file);
	const params = asRecord(row.params);
	return {
		id,
		fileId: str(row.file_id) || str(file?.id),
		name: str(row.file_name) || str(row.name) || str(file?.name) || "未命名",
		size: num(row.file_size) || num(file?.size),
		phase: str(row.phase),
		progress: Math.max(0, Math.min(100, num(row.progress))),
		message: str(row.message),
		url: str(params?.url) || str(params?.file_url) || str(row.url),
		createdTime: str(row.created_time),
		updatedTime: str(row.updated_time) || str(row.modified_time)
	};
}
async function beginUpload(input) {
	const name = String(input.name || "").trim();
	const gcid = String(input.gcid || "").trim().toUpperCase();
	const size = Number(input.size);
	if (!name || name.length > 255 || /[\\/]/.test(name)) return fail("api", "這個名稱不能用。");
	if (!/^[A-F0-9]{40}$/.test(gcid)) return fail("api", "GCID 不正確。");
	if (!Number.isFinite(size) || size < 0) return fail("api", "檔案大小不正確。");
	const payload = {
		kind: "drive#file",
		name,
		parent_id: input.parentId || "",
		folder_type: "NORMAL",
		size,
		hash: gcid,
		upload_type: "UPLOAD_TYPE_RESUMABLE",
		objProvider: { provider: "UPLOAD_TYPE_UNKNOWN" }
	};
	let result = await drivePost(input.creds, "/drive/v1/files", "POST:/drive/v1/files", payload, "PikPak 沒有接受這個上傳。", "POST", "https://api-drive.mypikpak.net");
	if (!result.ok) {
		const again = await drivePost(result.creds || input.creds, "/drive/v1/files", "POST:/drive/v1/files", payload, "PikPak 沒有接受這個上傳。");
		if (again.ok || !/（.+）/.test(result.message || "")) result = again;
	}
	if (!result.ok) return result;
	const file = asRecord(result.body?.file) || result.body;
	const phase = str(file?.phase);
	const fileId = str(file?.id);
	const resumable = asRecord(result.body?.resumable);
	const params = asRecord(resumable?.params);
	if (fileId && (phase === "PHASE_TYPE_COMPLETE" || !params)) {
		return {
			ok: true,
			instant: true,
			fileId,
			name: str(file?.name) || name,
			creds: result.creds
		};
	}
	const oss = {
		accessKeyId: str(params?.access_key_id),
		accessKeySecret: str(params?.access_key_secret),
		securityToken: str(params?.security_token),
		bucket: str(params?.bucket),
		endpoint: str(params?.endpoint),
		key: str(params?.key)
	};
	if (!oss.accessKeyId || !oss.accessKeySecret || !oss.securityToken || !oss.bucket || !oss.endpoint || !oss.key) {
		return fail("api", "PikPak 沒有給出分片上傳位址。", { creds: result.creds });
	}
	return {
		ok: true,
		instant: false,
		fileId,
		name: str(file?.name) || name,
		oss,
		creds: result.creds
	};
}
async function listCompleted(creds, pageToken, limit) {
	const params = {
		type: "offline",
		limit: String(Math.min(100, Math.max(1, Number(limit) || 50))),
		thumbnail_size: "SIZE_SMALL",
		page_token: pageToken || ""
	};
	let result = await driveGet(creds, "/drive/v1/tasks", "GET:/drive/v1/tasks", {
		...params,
		filters: JSON.stringify({ phase: { eq: "PHASE_TYPE_COMPLETE" } })
	});
	if ("ok" in result) result = await driveGet(creds, "/drive/v1/tasks", "GET:/drive/v1/tasks", params);
	if ("ok" in result) return result;
	const items = (Array.isArray(result.body.tasks) ? result.body.tasks : []).map(mapTask).filter((item) => item && item.phase === "PHASE_TYPE_COMPLETE");
	return {
		ok: true,
		creds: result.creds,
		items,
		nextPageToken: str(result.body.next_page_token)
	};
}
function offlineUrl(value) {
	const url = String(value || "").trim();
	if (url.length < 8 || url.length > 8000) return "";
	if (/^(magnet:|https?:\/\/|ftp:\/\/|ed2k:\/\/)/i.test(url)) return url;
	return "";
}
async function saveOffline(input) {
	const urls = [...new Set(String(input.url || "").split(/\s+/).map(offlineUrl).filter(Boolean))].slice(0, 20);
	if (!urls.length) return fail("api", "請貼上磁力或下載連結。");
	const parentId = String(input.parentId || "");
	let creds = input.creds;
	const tasks = [];
	let message = "";
	for (const url of urls) {
		const payload = {
			kind: "drive#file",
			parent_id: parentId,
			name: "",
			upload_type: "UPLOAD_TYPE_URL",
			url: { url },
			folder_type: parentId ? "" : "DOWNLOAD"
		};
		let result = await drivePost(creds, "/drive/v1/files", "POST:/drive/v1/files", payload, "PikPak 沒有接受這個連結。", "POST", "https://api-drive.mypikpak.net");
		if (!result.ok) {
			const again = await drivePost(result.creds || creds, "/drive/v1/files", "POST:/drive/v1/files", payload, "PikPak 沒有接受這個連結。");
			if (again.ok || !/（.+）/.test(result.message || "")) result = again;
		}
		if (result.creds) creds = result.creds;
		if (!result.ok) {
			message = result.message || "PikPak 沒有接受這個連結。";
			if (result.code === "auth" || result.code === "captcha") return { ...result, creds, tasks };
			continue;
		}
		const task = mapTask(result.body?.task) || mapTask(result.body) || {
			id: `pending:${url.slice(0, 96)}`,
			fileId: "",
			name: url,
			size: 0,
			phase: "PHASE_TYPE_PENDING",
			progress: 0,
			message: "已送出",
			createdTime: "",
			updatedTime: ""
		};
		tasks.push(task);
	}
	if (!tasks.length) return fail("api", message || "PikPak 沒有接受這個連結。", { creds });
	return { ok: true, creds, tasks, message };
}
async function listOffline(creds) {
	const params = {
		type: "offline",
		limit: "100",
		thumbnail_size: "SIZE_SMALL"
	};
	const result = await driveGet(creds, "/drive/v1/tasks", "GET:/drive/v1/tasks", params);
	if ("ok" in result) return result;
	const items = (Array.isArray(result.body.tasks) ? result.body.tasks : []).map(mapTask).filter(Boolean);
	items.sort((a, b) => String(b.updatedTime || b.createdTime).localeCompare(String(a.updatedTime || a.createdTime)));
	return {
		ok: true,
		creds: result.creds,
		items
	};
}
async function cancelOffline(input) {
	const ids = [...new Set((input.taskIds || []).map((id) => String(id || "").trim()).filter((id) => id && !id.startsWith("pending:")))].slice(0, 20);
	if (!ids.length) return { ok: true, creds: input.creds };
	const payload = { task_ids: ids, delete_files: true };
	let result = await drivePost(input.creds, "/drive/v1/tasks:delete", "POST:/drive/v1/tasks:delete", payload, "沒有取消保存。", "POST", "https://api-drive.mypikpak.net");
	if (!result.ok) {
		const again = await drivePost(result.creds || input.creds, "/drive/v1/tasks:delete", "POST:/drive/v1/tasks:delete", payload, "沒有取消保存。");
		if (again.ok) result = again;
		else {
			const query = `${ids.map((id) => `task_ids=${encodeURIComponent(id)}`).join("&")}&delete_files=true`;
			const deleted = await drivePost(again.creds || result.creds || input.creds, `/drive/v1/tasks?${query}`, "DELETE:/drive/v1/tasks", {}, "沒有取消保存。", "DELETE");
			if (deleted.ok) result = deleted;
		}
	}
	if (!result.ok) return result;
	return { ok: true, creds: result.creds };
}
function unwrapNode(body) {
	const row = asRecord(body) || {};
	const data = asRecord(row.data);
	if (data && (data.url || data.supported_languages || data.source_language || data.quota)) return data;
	return row;
}
async function subsrelayNodeGet(accessToken, gcid) {
	let lastError = null;
	for (const host of SUBSRELAY_HOSTS) {
		try {
			const res = await fetch(`${host}/subsrelay/v1/node?gcid=${encodeURIComponent(gcid)}`, {
				method: "GET",
				cache: "no-store",
				headers: {
					Authorization: `Bearer ${accessToken}`,
					Accept: "application/json"
				},
				signal: AbortSignal.timeout(15e3)
			});
			return { res, body: await readBody(res) };
		} catch (error) {
			lastError = error;
		}
	}
	throw lastError || new Error("network");
}
async function aiSubtitleNode(input) {
	const gcid = fileGcid({ hash: input.gcid });
	if (!gcid) return fail("api", "這部影片沒有 GCID，不能開 AI 字幕。");
	const ready = await ensureAccess(input.creds);
	if ("ok" in ready) return ready;
	let current = ready.creds;
	let round;
	try {
		round = await subsrelayNodeGet(current.accessToken, gcid);
	} catch {
		return fail("api", "連不到 PikPak AI 字幕服務，請檢查網路或代理設定。", { creds: current });
	}
	if (isAuthProblem(round.res.status, round.body)) {
		const refreshed = await refreshAccess({
			...current,
			accessExpiresAt: 0
		});
		if ("ok" in refreshed) return refreshed;
		current = refreshed.creds;
		try {
			round = await subsrelayNodeGet(current.accessToken, gcid);
		} catch {
			return fail("api", "連不到 PikPak AI 字幕服務，請檢查網路或代理設定。", { creds: current });
		}
	}
	if (!round.res.ok || !round.body || round.body.error) {
		const errCode = str(round.body?.error);
		const errDesc = str(round.body?.error_description) || str(round.body?.message);
		const authLost = isAuthProblem(round.res.status, round.body);
		return fail(
			authLost ? "auth" : "api",
			humanizeSubsrelayError({
				code: errCode,
				description: errDesc,
				status: round.res.status,
				inSession: false
			}),
			{ creds: current }
		);
	}
	const data = unwrapNode(round.body);
	const quota = asRecord(data.quota);
	if (quota?.exceeded === true) {
		const when = str(quota.next_reset_time);
		return fail("api", when ? `AI 字幕額度已用完，${when} 之後再試。` : "AI 字幕額度已用完。", { creds: current });
	}
	const rawUrl = str(data.url);
	const normalizedUrl = normalizeNodeUrl(rawUrl);
	if (!rawUrl || !normalizedUrl) {
		return fail("api", rawUrl ? `PikPak 回傳的 AI 字幕節點無法使用（${rawUrl.slice(0, 80)}）。` : "PikPak 沒有給這部影片的 AI 字幕節點。", { creds: current });
	}
	const languages = Array.isArray(data.supported_languages) ? data.supported_languages.flatMap((item) => {
		const row = asRecord(item);
		const code = str(row?.code) || str(item);
		if (!code) return [];
		return [{ code: code.slice(0, 32), name: str(row?.name).slice(0, 80) }];
	}).slice(0, 80) : [];
	return {
		ok: true,
		creds: current,
		url: normalizedUrl,
		gcid,
		sourceLanguage: str(data.source_language).slice(0, 32),
		languages,
		quota: quota ? {
			exceeded: false,
			limit: num(quota.limit),
			usage: num(quota.usage),
			nextResetTime: str(quota.next_reset_time)
		} : null
	};
}

export {
  login,
  listFiles,
  fileThumb,
  fileDetail,
  originalLinks,
  isFastDownload,
  chooseOriginal,
  about,
  setStar,
  openShare,
  listShare,
  shareFile,
  saveShare,
  saveTorrent,
  renameFile,
  createFolder,
  trashFiles,
  untrashFiles,
  purgeFiles,
  copyFiles,
  moveFiles,
  listCompleted,
  beginUpload,
  saveOffline,
  listOffline,
  cancelOffline,
  aiSubtitleNode
};
