import { applyAppearanceToDom } from "./appearance.ts";
import { readHand, readRatings, readSlidePref, readStars, replaceRatings, writeHand, writeSlidePref, writeStars } from "./library/prefs.ts";
import { useMist } from "./mist/store.ts";
import type { Pin } from "./pikpak/types.ts";
import {
  useShelf,
  type AccentName,
  type CardSize,
  type ClickMode,
  type ExportableShelfSettings,
  type FileKind,
  type HomeLane,
  type Level,
  type PictureProfile,
  type RailMode,
  type SortKey,
  type StartView,
  type ThemeName,
  type TyndallMode,
} from "./shelf.ts";

const VALID_THEMES = new Set<ThemeName>(["dark", "light"]);
const VALID_ACCENTS = new Set<AccentName>(["brass", "amber", "glacier", "emerald", "rose", "silver"]);
const VALID_TYNDALL = new Set<TyndallMode>(["drift", "static", "off"]);
const VALID_START_VIEWS = new Set<StartView>(["home", "local", "folder", "tags", "star", "pins"]);
const VALID_HOME_LANES = new Set<HomeLane>(["rec", "all", "cloud", "local", "discover"]);
const VALID_RAIL_MODES = new Set<RailMode>(["remember", "open", "collapsed"]);
const VALID_CLICK_MODES = new Set<ClickMode>(["play", "select"]);
const VALID_SORTS = new Set<SortKey>(["new", "name", "size", "score"]);
const VALID_CARD_SIZES = new Set<CardSize>(["sm", "md", "lg"]);
const VALID_FILE_KINDS = new Set<FileKind>(["all", "video", "image"]);
const VALID_LEVELS = new Set<Level>(["low", "mid", "high", "ultra"]);
const VALID_DLSS_SCALE = new Set(["100", "75", "50"]);
const VALID_DLSS_PASSES = new Set(["1", "2", "3", "4"]);
const VALID_DLSS_STRENGTH = new Set(["low", "mid", "high"]);
const VALID_DLSS_NETWORK = new Set(["a", "b"]);
const VALID_SHARPEN = new Set(["off", "cas", "unsharp", "adaptive", "adaptive-sharpen"]);
const VALID_DENOISE = new Set(["off", "hqdn3d", "anime4k", "nlmeans", "nlmeans-lite"]);
const VALID_DEBAND = new Set(["off", "low", "mid", "high", "ultra"]);
const VALID_RENDERER = new Set(["gpu-next", "gpu"]);
const VALID_GPU_API = new Set(["d3d11", "vulkan", "opengl"]);
const VALID_SCALE = new Set([
  "sharp", "ewa", "sharper", "soft", "plain", "bilinear",
  "spline36", "lanczos", "ewa_lanczos", "ewa_lanczossharp", "mitchell", "nnedi3",
]);
const VALID_SHADER = new Set([
  "off", "light", "strong", "low", "mid", "high", "ultra",
  "artcnn", "artcnn-ds", "artcnn-ds-32", "anime4k", "krig", "cfl", "ssim", "ravu",
]);

export type SettingsBackupFile = {
  app: "mythical";
  schemaVersion: 1;
  exportedAt: string;
  phoenix: ExportableShelfSettings;
  chimera: {
    theme: "light" | "dark";
    compact: boolean;
    frame: "sm" | "md" | "lg";
    listWidth: number;
    showPreview: boolean;
  };
  library: {
    slide: { auto: boolean; pace: "fast" | "mid" | "slow" };
    handOrder: Record<string, string[]>;
    ratings: Record<string, number>;
    stars: Record<string, boolean>;
  };
};

function pickEnum<T extends string>(value: unknown, set: Set<T>): T | undefined {
  return typeof value === "string" && set.has(value as T) ? (value as T) : undefined;
}

function sanitizeSorts(raw: unknown): Record<string, SortKey> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, SortKey> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const sort = pickEnum(v, VALID_SORTS);
    if (k && sort) out[k] = sort;
  }
  return out;
}

function sanitizePins(raw: unknown): Pin[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Pin[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const name = typeof row.name === "string" ? row.name : "";
    const kind = row.kind === "drive#folder" ? "drive#folder" : row.kind === "drive#file" ? "drive#file" : null;
    if (!id || !name || !kind) continue;
    out.push({
      id,
      name,
      kind,
      category: typeof row.category === "string" ? row.category : "",
      mimeType: typeof row.mimeType === "string" ? row.mimeType : "",
      extension: typeof row.extension === "string" ? row.extension : "",
    });
  }
  return out;
}

function sanitizePictureProfiles(raw: unknown): PictureProfile[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: PictureProfile[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const name = typeof row.name === "string" ? row.name.trim().slice(0, 40) : "";
    if (!id || !name) continue;
    out.push({
      id,
      name,
      pictureEnabled: typeof row.pictureEnabled === "boolean" ? row.pictureEnabled : true,
      nvidiaSr: typeof row.nvidiaSr === "boolean" ? row.nvidiaSr : true,
      nvidiaHdr: Boolean(row.nvidiaHdr),
      openHdr: Boolean(row.openHdr),
      dlss5: Boolean(row.dlss5),
      dlaa: typeof row.dlaa === "boolean" ? row.dlaa : true,
      dlssNeural: typeof row.dlssNeural === "boolean" ? row.dlssNeural : true,
      dlssScale: (pickEnum(row.dlssScale, VALID_DLSS_SCALE) ?? "100") as PictureProfile["dlssScale"],
      dlssPasses: (pickEnum(row.dlssPasses, VALID_DLSS_PASSES) ?? "1") as PictureProfile["dlssPasses"],
      dlssStrength: (pickEnum(row.dlssStrength, VALID_DLSS_STRENGTH) ?? "mid") as PictureProfile["dlssStrength"],
      dlssNetwork: (pickEnum(row.dlssNetwork, VALID_DLSS_NETWORK) ?? "a") as PictureProfile["dlssNetwork"],
      dlssMask: Boolean(row.dlssMask),
      fullscreen: typeof row.fullscreen === "boolean" ? row.fullscreen : true,
      sharpen: (pickEnum(row.sharpen, VALID_SHARPEN) ?? "off") as PictureProfile["sharpen"],
      sharpenLevel: pickEnum(row.sharpenLevel, VALID_LEVELS) ?? "mid",
      denoise: (pickEnum(row.denoise, VALID_DENOISE) ?? "off") as PictureProfile["denoise"],
      denoiseLevel: pickEnum(row.denoiseLevel, VALID_LEVELS) ?? "mid",
      deband: (pickEnum(row.deband, VALID_DEBAND) ?? "mid") as PictureProfile["deband"],
      closeOnEnd: Boolean(row.closeOnEnd),
      autoplay: typeof row.autoplay === "boolean" ? row.autoplay : true,
      interpolate: typeof row.interpolate === "boolean" ? row.interpolate : true,
      renderer: (pickEnum(row.renderer, VALID_RENDERER) ?? "gpu-next") as PictureProfile["renderer"],
      gpuApi: (pickEnum(row.gpuApi, VALID_GPU_API) ?? "d3d11") as PictureProfile["gpuApi"],
      scale: (pickEnum(row.scale, VALID_SCALE) ?? "sharp") as PictureProfile["scale"],
      shader: (pickEnum(row.shader, VALID_SHADER) ?? "off") as PictureProfile["shader"],
    });
  }
  return out;
}

export function sanitizePhoenixPatch(raw: unknown): Partial<ExportableShelfSettings> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const patch: Partial<ExportableShelfSettings> = {};

  const sorts = sanitizeSorts(src.sorts);
  if (sorts) patch.sorts = sorts;
  const pins = sanitizePins(src.pins);
  if (pins) patch.pins = pins;

  const theme = pickEnum(src.theme, VALID_THEMES);
  if (theme) patch.theme = theme;
  const accent = pickEnum(src.accent, VALID_ACCENTS);
  if (accent) patch.accent = accent;
  const tyndallMode = pickEnum(src.tyndallMode, VALID_TYNDALL);
  if (tyndallMode) patch.tyndallMode = tyndallMode;
  const startView = pickEnum(src.startView, VALID_START_VIEWS);
  if (startView) patch.startView = startView;
  const startHomeLane = pickEnum(src.startHomeLane, VALID_HOME_LANES);
  if (startHomeLane) patch.startHomeLane = startHomeLane;
  const railMode = pickEnum(src.railMode, VALID_RAIL_MODES);
  if (railMode) patch.railMode = railMode;
  const clickMode = pickEnum(src.clickMode, VALID_CLICK_MODES);
  if (clickMode) patch.clickMode = clickMode;
  const defaultSort = pickEnum(src.defaultSort, VALID_SORTS);
  if (defaultSort) patch.defaultSort = defaultSort;
  const cardSize = pickEnum(src.cardSize, VALID_CARD_SIZES);
  if (cardSize) patch.cardSize = cardSize;
  const fileKind = pickEnum(src.fileKind, VALID_FILE_KINDS);
  if (fileKind) patch.fileKind = fileKind;

  const boolFields: Array<keyof ExportableShelfSettings> = [
    "cardGlow", "cardHover", "smoothScroll", "reduceMotion", "railOpen",
    "showCardDuration", "showCardSize", "showCardTag", "showCardStar",
    "hoverPrefetch", "privacyBlurOnBlur", "privacyBossKey", "learnRecommend", "rememberProgress",
    "pictureEnabled", "nvidiaSr", "nvidiaHdr", "openHdr", "dlss5", "dlaa", "dlssNeural", "dlssMask",
    "fullscreen", "closeOnEnd", "autoplay", "interpolate",
  ];
  for (const key of boolFields) {
    if (typeof src[key] === "boolean") {
      (patch as Record<string, unknown>)[key] = src[key];
    }
  }

  const dlssScale = pickEnum(src.dlssScale, VALID_DLSS_SCALE);
  if (dlssScale) patch.dlssScale = dlssScale as ExportableShelfSettings["dlssScale"];
  const dlssPasses = pickEnum(src.dlssPasses, VALID_DLSS_PASSES);
  if (dlssPasses) patch.dlssPasses = dlssPasses as ExportableShelfSettings["dlssPasses"];
  const dlssStrength = pickEnum(src.dlssStrength, VALID_DLSS_STRENGTH);
  if (dlssStrength) patch.dlssStrength = dlssStrength as ExportableShelfSettings["dlssStrength"];
  const dlssNetwork = pickEnum(src.dlssNetwork, VALID_DLSS_NETWORK);
  if (dlssNetwork) patch.dlssNetwork = dlssNetwork as ExportableShelfSettings["dlssNetwork"];
  const sharpen = pickEnum(src.sharpen, VALID_SHARPEN);
  if (sharpen) patch.sharpen = sharpen as ExportableShelfSettings["sharpen"];
  const sharpenLevel = pickEnum(src.sharpenLevel, VALID_LEVELS);
  if (sharpenLevel) patch.sharpenLevel = sharpenLevel;
  const denoise = pickEnum(src.denoise, VALID_DENOISE);
  if (denoise) patch.denoise = denoise as ExportableShelfSettings["denoise"];
  const denoiseLevel = pickEnum(src.denoiseLevel, VALID_LEVELS);
  if (denoiseLevel) patch.denoiseLevel = denoiseLevel;
  const deband = pickEnum(src.deband, VALID_DEBAND);
  if (deband) patch.deband = deband as ExportableShelfSettings["deband"];
  const renderer = pickEnum(src.renderer, VALID_RENDERER);
  if (renderer) patch.renderer = renderer as ExportableShelfSettings["renderer"];
  const gpuApi = pickEnum(src.gpuApi, VALID_GPU_API);
  if (gpuApi) patch.gpuApi = gpuApi as ExportableShelfSettings["gpuApi"];
  const scale = pickEnum(src.scale, VALID_SCALE);
  if (scale) patch.scale = scale as ExportableShelfSettings["scale"];
  const shader = pickEnum(src.shader, VALID_SHADER);
  if (shader) patch.shader = shader as ExportableShelfSettings["shader"];

  const profiles = sanitizePictureProfiles(src.pictureProfiles);
  if (profiles) patch.pictureProfiles = profiles;
  if (typeof src.activePicture === "string") patch.activePicture = src.activePicture;

  if (src.saveFolder === null) {
    patch.saveFolder = null;
  } else if (src.saveFolder && typeof src.saveFolder === "object") {
    const folder = src.saveFolder as Record<string, unknown>;
    if (typeof folder.id === "string" && typeof folder.name === "string" && folder.id.trim()) {
      patch.saveFolder = { id: folder.id.trim(), name: folder.name };
    }
  }

  return patch;
}

export function exportSettingsSnapshot(): SettingsBackupFile {
  const s = useShelf.getState();
  const m = useMist.getState();
  return {
    app: "mythical",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    phoenix: {
      sorts: s.sorts,
      pins: s.pins,
      theme: s.theme,
      accent: s.accent,
      tyndallMode: s.tyndallMode,
      cardGlow: s.cardGlow,
      cardHover: s.cardHover,
      smoothScroll: s.smoothScroll,
      reduceMotion: s.reduceMotion,
      startView: s.startView,
      startHomeLane: s.startHomeLane,
      railMode: s.railMode,
      railOpen: s.railOpen,
      showCardDuration: s.showCardDuration,
      showCardSize: s.showCardSize,
      showCardTag: s.showCardTag,
      showCardStar: s.showCardStar,
      clickMode: s.clickMode,
      hoverPrefetch: s.hoverPrefetch,
      privacyBlurOnBlur: s.privacyBlurOnBlur,
      privacyBossKey: s.privacyBossKey,
      learnRecommend: s.learnRecommend,
      rememberProgress: s.rememberProgress,
      defaultSort: s.defaultSort,
      cardSize: s.cardSize,
      fileKind: s.fileKind,
      pictureEnabled: s.pictureEnabled,
      nvidiaSr: s.nvidiaSr,
      nvidiaHdr: s.nvidiaHdr,
      openHdr: s.openHdr,
      dlss5: s.dlss5,
      dlaa: s.dlaa,
      dlssNeural: s.dlssNeural,
      dlssScale: s.dlssScale,
      dlssPasses: s.dlssPasses,
      dlssStrength: s.dlssStrength,
      dlssNetwork: s.dlssNetwork,
      dlssMask: s.dlssMask,
      fullscreen: s.fullscreen,
      sharpen: s.sharpen,
      sharpenLevel: s.sharpenLevel,
      denoise: s.denoise,
      denoiseLevel: s.denoiseLevel,
      deband: s.deband,
      closeOnEnd: s.closeOnEnd,
      autoplay: s.autoplay,
      interpolate: s.interpolate,
      renderer: s.renderer,
      gpuApi: s.gpuApi,
      scale: s.scale,
      shader: s.shader,
      pictureProfiles: s.pictureProfiles,
      activePicture: s.activePicture,
      saveFolder: s.saveFolder,
    },
    chimera: {
      theme: m.theme,
      compact: m.compact,
      frame: m.frame,
      listWidth: m.listWidth,
      showPreview: m.showPreview,
    },
    library: {
      slide: readSlidePref(),
      handOrder: readHand(),
      ratings: readRatings(),
      stars: readStars(),
    },
  };
}

export function importSettingsSnapshot(raw: unknown): { ok: boolean; message: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, message: "檔案格式無效，請選擇 Mythical 匯出的設定檔。" };
  }
  const doc = raw as Record<string, unknown>;
  if (doc.app !== "mythical" || !doc.phoenix || typeof doc.phoenix !== "object") {
    return { ok: false, message: "這不是有效的 Mythical 設定備份檔。" };
  }
  const phoenixPatch = sanitizePhoenixPatch(doc.phoenix);
  if (!Object.keys(phoenixPatch).length) {
    return { ok: false, message: "設定檔中沒有可還原的項目。" };
  }
  useShelf.getState().importSettings(phoenixPatch);

  if (doc.chimera && typeof doc.chimera === "object") {
    const c = doc.chimera as Record<string, unknown>;
    const mist = useMist.getState();
    if (c.theme === "light" || c.theme === "dark") mist.setTheme(c.theme);
    else if (phoenixPatch.theme) mist.setTheme(phoenixPatch.theme);
    if (typeof c.compact === "boolean") mist.setCompact(c.compact);
    if (c.frame === "sm" || c.frame === "md" || c.frame === "lg") mist.setFrame(c.frame);
    if (typeof c.listWidth === "number" && c.listWidth >= 220 && c.listWidth <= 760) mist.setListWidth(c.listWidth);
    if (typeof c.showPreview === "boolean") mist.setShowPreview(c.showPreview);
  } else if (phoenixPatch.theme) {
    useMist.getState().setTheme(phoenixPatch.theme);
  }

  if (doc.library && typeof doc.library === "object") {
    const lib = doc.library as Record<string, unknown>;
    if (lib.slide && typeof lib.slide === "object") {
      const slide = lib.slide as Record<string, unknown>;
      writeSlidePref(slide.auto !== false, typeof slide.pace === "string" ? slide.pace : "fast");
    }
    if (lib.handOrder && typeof lib.handOrder === "object" && !Array.isArray(lib.handOrder)) {
      const next: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(lib.handOrder as Record<string, unknown>)) {
        if (k && Array.isArray(v)) next[k] = v.map((id) => String(id)).filter(Boolean);
      }
      writeHand(next);
    }
    if (lib.ratings && typeof lib.ratings === "object" && !Array.isArray(lib.ratings)) {
      replaceRatings(lib.ratings as Record<string, number>);
    }
    if (lib.stars && typeof lib.stars === "object" && !Array.isArray(lib.stars)) {
      const nextStars: Record<string, boolean> = {};
      for (const [k, v] of Object.entries(lib.stars as Record<string, unknown>)) {
        if (k && typeof v === "boolean") nextStars[k] = v;
      }
      writeStars(nextStars);
    }
  }

  applyAppearanceToDom(useShelf.getState());
  const profilesCount = phoenixPatch.pictureProfiles?.length ?? 0;
  const pinsCount = phoenixPatch.pins?.length ?? 0;
  const details: string[] = [];
  if (profilesCount) details.push(`${profilesCount} 個畫質設定檔`);
  if (pinsCount) details.push(`${pinsCount} 個常用項目`);
  return {
    ok: true,
    message: details.length ? `已還原設定（含 ${details.join("、")}）。` : "已成功還原設定。",
  };
}
