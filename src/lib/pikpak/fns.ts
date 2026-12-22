import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const credsSchema = z.object({
  deviceId: z.string().regex(/^[a-f0-9]{32}$/i),
  userId: z.string().min(1).max(128),
  accessToken: z.string().min(10).max(12000),
  refreshToken: z.string().min(10).max(12000),
  accessExpiresAt: z.number(),
  captchaToken: z.string().max(12000),
  captchaExpiresAt: z.number(),
  captchaAction: z.string().max(200).optional(),
});

const loginSchema = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(200),
  deviceId: z.string().regex(/^[a-f0-9]{32}$/i),
  captchaToken: z.string().max(12000).optional(),
});

const listSchema = z.object({
  creds: credsSchema,
  parentId: z.string().max(128),
  pageToken: z.string().max(4000).optional(),
  scope: z.enum(["folder", "all", "star", "trash"]).optional(),
  pages: z.number().int().min(1).max(12).optional(),
  sample: z.boolean().optional(),
  order: z.enum(["modified_time desc", "name asc", "size desc"]).optional(),
  filesOnly: z.boolean().optional(),
  onlyFolders: z.boolean().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  thumb: z.enum(["none", "small", "medium", "large"]).optional(),
  nameMatch: z.string().max(200).optional(),
  searchFilter: z.enum(["star", "image", "video", "folder", "pornhub", "share", "telegram", "upload"]).optional(),
  inFolder: z.boolean().optional(),
});

const detailSchema = z.object({
  creds: credsSchema,
  fileId: z.string().min(1).max(128),
});

const thumbSchema = detailSchema.extend({
  skip: z.string().max(4000).optional(),
});

const originalsSchema = z.object({
  creds: credsSchema,
  fileIds: z.array(z.string().min(1).max(128)).min(1).max(40),
  file: z.boolean().optional(),
});

const starSchema = z.object({
  creds: credsSchema,
  fileId: z.string().min(1).max(128).optional(),
  fileIds: z.array(z.string().min(1).max(128)).max(100).optional(),
  starred: z.boolean(),
});

const shareSchema = z.object({
  creds: credsSchema,
  shareId: z.string().min(4).max(128),
  passCode: z.string().max(64).optional(),
  passCodeToken: z.string().max(4000).optional(),
  parentId: z.string().max(128).optional(),
  pageToken: z.string().max(4000).optional(),
});

const shareFileSchema = z.object({
  creds: credsSchema,
  shareId: z.string().min(4).max(128),
  fileId: z.string().min(1).max(128),
  passCodeToken: z.string().max(4000),
});

const shareSaveSchema = z.object({
  creds: credsSchema,
  shareId: z.string().min(4).max(128),
  passCodeToken: z.string().max(4000),
  fileIds: z.array(z.string().min(1).max(128)).min(1).max(100),
  parentId: z.string().max(128).optional(),
});

const renameSchema = z.object({
  creds: credsSchema,
  fileId: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
});

const mkdirSchema = z.object({
  creds: credsSchema,
  parentId: z.string().max(128),
  name: z.string().min(1).max(255),
});

const trashSchema = z.object({
  creds: credsSchema,
  fileIds: z.array(z.string().min(1).max(128)).min(1).max(100),
});

const moveSchema = z.object({
  creds: credsSchema,
  fileIds: z.array(z.string().min(1).max(128)).min(1).max(100),
  parentId: z.string().max(128),
});

export const pikpakLogin = createServerFn({ method: "POST" })
  .validator((input: unknown) => loginSchema.parse(input))
  .handler(async ({ data }) => {
    const { login } = await import("./wire.server");
    return login(data);
  });

export const pikpakList = createServerFn({ method: "POST" })
  .validator((input: unknown) => listSchema.parse(input))
  .handler(async ({ data }) => {
    const { listFiles } = await import("./wire.server");
    return listFiles(data);
  });

export const pikpakDetail = createServerFn({ method: "POST" })
  .validator((input: unknown) => detailSchema.parse(input))
  .handler(async ({ data }) => {
    const { fileDetail } = await import("./wire.server");
    return fileDetail(data);
  });

export const pikpakThumb = createServerFn({ method: "POST" })
  .validator((input: unknown) => thumbSchema.parse(input))
  .handler(async ({ data }) => {
    const { fileThumb } = await import("./wire.server");
    return fileThumb(data);
  });

export const pikpakOriginals = createServerFn({ method: "POST" })
  .validator((input: unknown) => originalsSchema.parse(input))
  .handler(async ({ data }) => {
    const { originalLinks } = await import("./wire.server");
    return originalLinks(data);
  });

export const pikpakAbout = createServerFn({ method: "POST" })
  .validator((input: unknown) => credsSchema.parse(input))
  .handler(async ({ data }) => {
    const { about } = await import("./wire.server");
    return about(data);
  });

export const pikpakStar = createServerFn({ method: "POST" })
  .validator((input: unknown) => starSchema.parse(input))
  .handler(async ({ data }) => {
    const { setStar } = await import("./wire.server");
    return setStar(data);
  });

export const pikpakShareOpen = createServerFn({ method: "POST" })
  .validator((input: unknown) => shareSchema.parse(input))
  .handler(async ({ data }) => {
    const { openShare } = await import("./wire.server");
    return openShare(data);
  });

export const pikpakShareList = createServerFn({ method: "POST" })
  .validator((input: unknown) => shareSchema.parse(input))
  .handler(async ({ data }) => {
    const { listShare } = await import("./wire.server");
    return listShare(data);
  });

export const pikpakShareFile = createServerFn({ method: "POST" })
  .validator((input: unknown) => shareFileSchema.parse(input))
  .handler(async ({ data }) => {
    const { shareFile } = await import("./wire.server");
    return shareFile(data);
  });

export const pikpakShareSave = createServerFn({ method: "POST" })
  .validator((input: unknown) => shareSaveSchema.parse(input))
  .handler(async ({ data }) => {
    const { saveShare } = await import("./wire.server");
    return saveShare(data);
  });

const torrentSchema = z.object({
  creds: credsSchema,
  parentId: z.string().max(128),
  name: z.string().min(1).max(255),
  content: z.string().min(1).max(12_000_000),
});

export const pikpakTorrentSave = createServerFn({ method: "POST" })
  .validator((input: unknown) => torrentSchema.parse(input))
  .handler(async ({ data }) => {
    const { saveTorrent } = await import("./wire.server");
    return saveTorrent(data);
  });

export const pikpakRename = createServerFn({ method: "POST" })
  .validator((input: unknown) => renameSchema.parse(input))
  .handler(async ({ data }) => {
    const { renameFile } = await import("./wire.server");
    return renameFile(data);
  });

export const pikpakMkdir = createServerFn({ method: "POST" })
  .validator((input: unknown) => mkdirSchema.parse(input))
  .handler(async ({ data }) => {
    const { createFolder } = await import("./wire.server");
    return createFolder(data);
  });

export const pikpakTrash = createServerFn({ method: "POST" })
  .validator((input: unknown) => trashSchema.parse(input))
  .handler(async ({ data }) => {
    const { trashFiles } = await import("./wire.server");
    return trashFiles(data);
  });

export const pikpakUntrash = createServerFn({ method: "POST" })
  .validator((input: unknown) => trashSchema.parse(input))
  .handler(async ({ data }) => {
    const { untrashFiles } = await import("./wire.server");
    return untrashFiles(data);
  });

export const pikpakPurge = createServerFn({ method: "POST" })
  .validator((input: unknown) => trashSchema.parse(input))
  .handler(async ({ data }) => {
    const { purgeFiles } = await import("./wire.server");
    return purgeFiles(data);
  });

export const pikpakCopy = createServerFn({ method: "POST" })
  .validator((input: unknown) => moveSchema.parse(input))
  .handler(async ({ data }) => {
    const { copyFiles } = await import("./wire.server");
    return copyFiles(data);
  });

const uploadSchema = z.object({
  creds: credsSchema,
  parentId: z.string().max(128),
  name: z.string().min(1).max(255),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  gcid: z.string().regex(/^[a-fA-F0-9]{40}$/),
});

export const pikpakBeginUpload = createServerFn({ method: "POST" })
  .validator((input: unknown) => uploadSchema.parse(input))
  .handler(async ({ data }) => {
    const { beginUpload } = await import("./wire.server");
    return beginUpload(data);
  });

const offlineSaveSchema = z.object({
  creds: credsSchema,
  url: z.string().min(8).max(20000),
  parentId: z.string().max(128),
});

export const pikpakOfflineSave = createServerFn({ method: "POST" })
  .validator((input: unknown) => offlineSaveSchema.parse(input))
  .handler(async ({ data }) => {
    const { saveOffline } = await import("./wire.server");
    return saveOffline(data);
  });

export const pikpakOfflineList = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ creds: credsSchema }).parse(input))
  .handler(async ({ data }) => {
    const { listOffline } = await import("./wire.server");
    return listOffline(data.creds);
  });

export const pikpakOfflineCancel = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ creds: credsSchema, taskIds: z.array(z.string().min(1).max(128)).min(1).max(20) }).parse(input))
  .handler(async ({ data }) => {
    const { cancelOffline } = await import("./wire.server");
    return cancelOffline(data);
  });

export const pikpakMove = createServerFn({ method: "POST" })
  .validator((input: unknown) => moveSchema.parse(input))
  .handler(async ({ data }) => {
    const { moveFiles } = await import("./wire.server");
    return moveFiles(data);
  });

const aiNodeSchema = z.object({
  creds: credsSchema,
  gcid: z.string().regex(/^[a-fA-F0-9]{40}$/),
});

export const pikpakAiNode = createServerFn({ method: "POST" })
  .validator((input: unknown) => aiNodeSchema.parse(input))
  .handler(async ({ data }) => {
    const { aiSubtitleNode } = await import("./wire.server");
    return aiSubtitleNode(data);
  });
