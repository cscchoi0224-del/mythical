import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Creds, Pin } from "@/lib/pikpak/types";

export type SortKey = "new" | "name" | "size" | "score";
export type CardSize = "sm" | "md" | "lg";
export type FileKind = "all" | "video" | "image";
export type ThemeName = "dark" | "light";
export type AccentName = "brass" | "amber" | "glacier" | "emerald" | "rose" | "silver";
export type TyndallMode = "drift" | "static" | "off";
export type StartView = "home" | "local" | "folder" | "tags" | "star" | "pins";
export type HomeLane = "rec" | "all" | "cloud" | "local" | "discover";
export type RailMode = "remember" | "open" | "collapsed";
export type ClickMode = "play" | "select";
export type Level = "low" | "mid" | "high" | "ultra";

const LOGIN_KEY = "pianxia-login";

export function readLogin(): { username: string; password: string } | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(LOGIN_KEY);
    if (!raw) return null;
    const row = JSON.parse(raw) as { username?: string; password?: string };
    if (!row.username || !row.password) return null;
    return { username: row.username, password: row.password };
  } catch {
    return null;
  }
}

export function writeLogin(login: { username: string; password: string }) {
  localStorage.setItem(LOGIN_KEY, JSON.stringify(login));
}

export function clearLogin() {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(LOGIN_KEY);
}

export type PictureProfile = {
  id: string;
  name: string;
  pictureEnabled: boolean;
  nvidiaSr: boolean;
  nvidiaHdr: boolean;
  openHdr: boolean;
  dlss5: boolean;
  dlaa: boolean;
  dlssNeural: boolean;
  dlssScale: "100" | "75" | "50";
  dlssPasses: "1" | "2" | "3" | "4";
  dlssStrength: "low" | "mid" | "high";
  dlssNetwork: "a" | "b";
  dlssMask: boolean;
  fullscreen: boolean;
  sharpen: "off" | "cas" | "unsharp" | "adaptive" | "adaptive-sharpen";
  sharpenLevel: Level;
  denoise: "off" | "hqdn3d" | "anime4k" | "nlmeans" | "nlmeans-lite";
  denoiseLevel: Level;
  deband: "off" | Level;
  closeOnEnd: boolean;
  autoplay: boolean;
  interpolate: boolean;
  renderer: "gpu-next" | "gpu";
  gpuApi: "d3d11" | "vulkan" | "opengl";
  scale: "sharp" | "ewa" | "sharper" | "soft" | "plain" | "bilinear" | "spline36" | "lanczos" | "ewa_lanczos" | "ewa_lanczossharp" | "mitchell" | "nnedi3";
  shader: "off" | "light" | "strong" | Level | "artcnn" | "artcnn-ds" | "artcnn-ds-32" | "anime4k" | "krig" | "cfl" | "ssim" | "ravu";
};

export type ExportableShelfSettings = {
  sorts: Record<string, SortKey>;
  pins: Pin[];
  theme: ThemeName;
  accent: AccentName;
  tyndallMode: TyndallMode;
  cardGlow: boolean;
  cardHover: boolean;
  smoothScroll: boolean;
  reduceMotion: boolean;
  startView: StartView;
  startHomeLane: HomeLane;
  railMode: RailMode;
  railOpen: boolean;
  showCardDuration: boolean;
  showCardSize: boolean;
  showCardTag: boolean;
  showCardStar: boolean;
  clickMode: ClickMode;
  hoverPrefetch: boolean;
  privacyBlurOnBlur: boolean;
  privacyBossKey: boolean;
  learnRecommend: boolean;
  rememberProgress: boolean;
  defaultSort: SortKey;
  cardSize: CardSize;
  fileKind: FileKind;
  pictureEnabled: boolean;
  nvidiaSr: boolean;
  nvidiaHdr: boolean;
  openHdr: boolean;
  dlss5: boolean;
  dlaa: boolean;
  dlssNeural: boolean;
  dlssScale: "100" | "75" | "50";
  dlssPasses: "1" | "2" | "3" | "4";
  dlssStrength: "low" | "mid" | "high";
  dlssNetwork: "a" | "b";
  dlssMask: boolean;
  fullscreen: boolean;
  sharpen: "off" | "cas" | "unsharp" | "adaptive" | "adaptive-sharpen";
  sharpenLevel: Level;
  denoise: "off" | "hqdn3d" | "anime4k" | "nlmeans" | "nlmeans-lite";
  denoiseLevel: Level;
  deband: "off" | Level;
  closeOnEnd: boolean;
  autoplay: boolean;
  interpolate: boolean;
  renderer: "gpu-next" | "gpu";
  gpuApi: "d3d11" | "vulkan" | "opengl";
  scale: PictureProfile["scale"];
  shader: PictureProfile["shader"];
  pictureProfiles: PictureProfile[];
  activePicture: string;
  saveFolder: { id: string; name: string } | null;
};

type Shelf = ExportableShelfSettings & {
  deviceId: string;
  username: string;
  creds: Creds | null;
  setSaveFolder: (saveFolder: { id: string; name: string } | null) => void;
  setDeviceId: (deviceId: string) => void;
  setSession: (username: string, creds: Creds) => void;
  setCreds: (creds: Creds) => void;
  setFolderSort: (key: string, sort: SortKey) => void;
  setTheme: (theme: ThemeName) => void;
  setAccent: (accent: AccentName) => void;
  setTyndallMode: (tyndallMode: TyndallMode) => void;
  setCardGlow: (cardGlow: boolean) => void;
  setCardHover: (cardHover: boolean) => void;
  setSmoothScroll: (smoothScroll: boolean) => void;
  setReduceMotion: (reduceMotion: boolean) => void;
  setStartView: (startView: StartView) => void;
  setStartHomeLane: (startHomeLane: HomeLane) => void;
  setRailMode: (railMode: RailMode) => void;
  setRailOpen: (railOpen: boolean) => void;
  setShowCardDuration: (showCardDuration: boolean) => void;
  setShowCardSize: (showCardSize: boolean) => void;
  setShowCardTag: (showCardTag: boolean) => void;
  setShowCardStar: (showCardStar: boolean) => void;
  setClickMode: (clickMode: ClickMode) => void;
  setHoverPrefetch: (hoverPrefetch: boolean) => void;
  setPrivacyBlurOnBlur: (privacyBlurOnBlur: boolean) => void;
  setPrivacyBossKey: (privacyBossKey: boolean) => void;
  setLearnRecommend: (learnRecommend: boolean) => void;
  setRememberProgress: (rememberProgress: boolean) => void;
  setDefaultSort: (defaultSort: SortKey) => void;
  setCardSize: (cardSize: CardSize) => void;
  setFileKind: (fileKind: FileKind) => void;
  setPictureEnabled: (pictureEnabled: boolean) => void;
  setNvidiaSr: (nvidiaSr: boolean) => void;
  setNvidiaHdr: (nvidiaHdr: boolean) => void;
  setOpenHdr: (openHdr: boolean) => void;
  setDlss5: (dlss5: boolean) => void;
  setDlaa: (dlaa: boolean) => void;
  setDlssNeural: (dlssNeural: boolean) => void;
  setDlssScale: (dlssScale: Shelf["dlssScale"]) => void;
  setDlssPasses: (dlssPasses: Shelf["dlssPasses"]) => void;
  setDlssStrength: (dlssStrength: Shelf["dlssStrength"]) => void;
  setDlssNetwork: (dlssNetwork: Shelf["dlssNetwork"]) => void;
  setDlssMask: (dlssMask: boolean) => void;
  setFullscreen: (fullscreen: boolean) => void;
  setSharpen: (sharpen: Shelf["sharpen"]) => void;
  setSharpenLevel: (sharpenLevel: Level) => void;
  setDenoise: (denoise: Shelf["denoise"]) => void;
  setDenoiseLevel: (denoiseLevel: Level) => void;
  setDeband: (deband: Shelf["deband"]) => void;
  setCloseOnEnd: (closeOnEnd: boolean) => void;
  setAutoplay: (autoplay: boolean) => void;
  setInterpolate: (interpolate: boolean) => void;
  setRenderer: (renderer: Shelf["renderer"]) => void;
  setGpuApi: (gpuApi: Shelf["gpuApi"]) => void;
  setScale: (scale: Shelf["scale"]) => void;
  setShader: (shader: Shelf["shader"]) => void;
  savePicture: (name: string) => void;
  applyPicture: (id: string) => void;
  deletePicture: (id: string) => void;
  addPins: (incoming: Pin[]) => void;
  removePin: (id: string) => void;
  renamePin: (id: string, name: string) => void;
  importSettings: (patch: Partial<ExportableShelfSettings>) => void;
  expire: () => void;
  logout: () => void;
};

export const useShelf = create<Shelf>()(
  persist(
    (set) => ({
      deviceId: "",
      username: "",
      creds: null,
      sorts: {},
      pins: [],
      theme: "dark",
      accent: "brass",
      tyndallMode: "drift",
      cardGlow: true,
      cardHover: true,
      smoothScroll: true,
      reduceMotion: false,
      startView: "home",
      startHomeLane: "rec",
      railMode: "remember",
      railOpen: true,
      showCardDuration: true,
      showCardSize: true,
      showCardTag: true,
      showCardStar: true,
      clickMode: "play",
      hoverPrefetch: true,
      privacyBlurOnBlur: false,
      privacyBossKey: true,
      learnRecommend: true,
      rememberProgress: true,
      defaultSort: "new",
      cardSize: "lg",
      fileKind: "all",
      pictureEnabled: true,
      nvidiaSr: true,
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
      autoplay: true,
      interpolate: true,
      renderer: "gpu-next",
      gpuApi: "d3d11",
      scale: "sharp",
      shader: "off",
      pictureProfiles: [],
      activePicture: "",
      saveFolder: null,
      setSaveFolder: (saveFolder) => set({ saveFolder }),
      setDeviceId: (deviceId) => set({ deviceId }),
      setSession: (username, creds) => set({ username, creds, deviceId: creds.deviceId }),
      setCreds: (creds) => set({ creds }),
      setFolderSort: (key, sort) => set((state) => ({ sorts: { ...state.sorts, [key]: sort } })),
      setTheme: (theme) => set({ theme }),
      setAccent: (accent) => set({ accent }),
      setTyndallMode: (tyndallMode) => set({ tyndallMode }),
      setCardGlow: (cardGlow) => set({ cardGlow }),
      setCardHover: (cardHover) => set({ cardHover }),
      setSmoothScroll: (smoothScroll) => set({ smoothScroll }),
      setReduceMotion: (reduceMotion) => set({ reduceMotion }),
      setStartView: (startView) => set({ startView }),
      setStartHomeLane: (startHomeLane) => set({ startHomeLane }),
      setRailMode: (railMode) => set({ railMode }),
      setRailOpen: (railOpen) => set({ railOpen }),
      setShowCardDuration: (showCardDuration) => set({ showCardDuration }),
      setShowCardSize: (showCardSize) => set({ showCardSize }),
      setShowCardTag: (showCardTag) => set({ showCardTag }),
      setShowCardStar: (showCardStar) => set({ showCardStar }),
      setClickMode: (clickMode) => set({ clickMode }),
      setHoverPrefetch: (hoverPrefetch) => set({ hoverPrefetch }),
      setPrivacyBlurOnBlur: (privacyBlurOnBlur) => set({ privacyBlurOnBlur }),
      setPrivacyBossKey: (privacyBossKey) => set({ privacyBossKey }),
      setLearnRecommend: (learnRecommend) => set({ learnRecommend }),
      setRememberProgress: (rememberProgress) => set({ rememberProgress }),
      setDefaultSort: (defaultSort) => set({ defaultSort }),
      setCardSize: (cardSize) => set({ cardSize }),
      setFileKind: (fileKind) => set({ fileKind }),
      setPictureEnabled: (pictureEnabled) => set({ pictureEnabled }),
      setNvidiaSr: (nvidiaSr) => set({ nvidiaSr }),
      setNvidiaHdr: (nvidiaHdr) => set({ nvidiaHdr }),
      setOpenHdr: (openHdr) => set({ openHdr }),
      setDlss5: (dlss5) => set({ dlss5 }),
      setDlaa: (dlaa) => set(dlaa ? { dlaa, dlssScale: "100" } : { dlaa }),
      setDlssNeural: (dlssNeural) => set({ dlssNeural }),
      setDlssScale: (dlssScale) => set(dlssScale === "100" ? { dlssScale } : { dlssScale, dlaa: false }),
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
      setAutoplay: (autoplay) => set({ autoplay }),
      setInterpolate: (interpolate) => set({ interpolate }),
      setRenderer: (renderer) => set({ renderer }),
      setGpuApi: (gpuApi) => set({ gpuApi }),
      setScale: (scale) => set({ scale }),
      setShader: (shader) => set({ shader }),
      savePicture: (name) => set((state) => {
        const title = name.trim().slice(0, 40);
        if (!title) return state;
        const shot = pictureSnapshot(state);
        const found = state.pictureProfiles.find((item) => item.name === title);
        if (found) {
          return {
            pictureProfiles: state.pictureProfiles.map((item) => item.id === found.id ? { ...item, ...shot, name: title } : item),
            activePicture: found.id,
          };
        }
        const id = `p${Date.now().toString(36)}`;
        return {
          pictureProfiles: [...state.pictureProfiles, { id, name: title, ...shot }],
          activePicture: id,
        };
      }),
      applyPicture: (id) => set((state) => {
        if (!id) return { activePicture: "" };
        const profile = state.pictureProfiles.find((item) => item.id === id);
        if (!profile) return { activePicture: "" };
        const { id: _id, name: _name, ...shot } = profile;
        return { ...shot, activePicture: id };
      }),
      deletePicture: (id) => set((state) => ({
        pictureProfiles: state.pictureProfiles.filter((item) => item.id !== id),
        activePicture: state.activePicture === id ? "" : state.activePicture,
      })),
      addPins: (incoming) =>
        set((state) => {
          const next = state.pins.slice();
          for (const pin of incoming) {
            const index = next.findIndex((item) => item.id === pin.id);
            if (index >= 0) next[index] = pin;
            else next.push(pin);
          }
          return { pins: next };
        }),
      removePin: (id) => set((state) => ({ pins: state.pins.filter((pin) => pin.id !== id) })),
      renamePin: (id, name) =>
        set((state) => ({ pins: state.pins.map((pin) => (pin.id === id ? { ...pin, name } : pin)) })),
      importSettings: (patch) => set((state) => ({ ...state, ...patch })),
      expire: () => set({ creds: null }),
      logout: () => {
        clearLogin();
        set({ creds: null, username: "" });
      },
    }),
    {
      name: "pianxia",
      version: 4,
      migrate: (persisted, fromVersion) => {
        const base = persisted && typeof persisted === "object" ? (persisted as Record<string, unknown>) : {};
        return {
          ...base,
          ...(fromVersion < 2 ? { nvidiaSr: true, interpolate: true } : {}),
          pictureEnabled: typeof base.pictureEnabled === "boolean" ? base.pictureEnabled : true,
          accent: typeof base.accent === "string" ? base.accent : "brass",
          tyndallMode: typeof base.tyndallMode === "string" ? base.tyndallMode : "drift",
          cardGlow: typeof base.cardGlow === "boolean" ? base.cardGlow : true,
          cardHover: typeof base.cardHover === "boolean" ? base.cardHover : true,
          smoothScroll: typeof base.smoothScroll === "boolean" ? base.smoothScroll : true,
          reduceMotion: typeof base.reduceMotion === "boolean" ? base.reduceMotion : false,
          startView: typeof base.startView === "string" ? base.startView : "home",
          startHomeLane: typeof base.startHomeLane === "string" ? base.startHomeLane : "rec",
          railMode: typeof base.railMode === "string" ? base.railMode : "remember",
          railOpen: typeof base.railOpen === "boolean" ? base.railOpen : true,
          showCardDuration: typeof base.showCardDuration === "boolean" ? base.showCardDuration : true,
          showCardSize: typeof base.showCardSize === "boolean" ? base.showCardSize : true,
          showCardTag: typeof base.showCardTag === "boolean" ? base.showCardTag : true,
          showCardStar: typeof base.showCardStar === "boolean" ? base.showCardStar : true,
          clickMode: typeof base.clickMode === "string" ? base.clickMode : "play",
          hoverPrefetch: typeof base.hoverPrefetch === "boolean" ? base.hoverPrefetch : true,
          privacyBlurOnBlur: typeof base.privacyBlurOnBlur === "boolean" ? base.privacyBlurOnBlur : false,
          privacyBossKey: typeof base.privacyBossKey === "boolean" ? base.privacyBossKey : true,
          learnRecommend: typeof base.learnRecommend === "boolean" ? base.learnRecommend : true,
          rememberProgress: typeof base.rememberProgress === "boolean" ? base.rememberProgress : true,
        };
      },
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        deviceId: state.deviceId,
        username: state.username,
        creds: state.creds,
        sorts: state.sorts,
        pins: state.pins,
        theme: state.theme,
        accent: state.accent,
        tyndallMode: state.tyndallMode,
        cardGlow: state.cardGlow,
        cardHover: state.cardHover,
        smoothScroll: state.smoothScroll,
        reduceMotion: state.reduceMotion,
        startView: state.startView,
        startHomeLane: state.startHomeLane,
        railMode: state.railMode,
        railOpen: state.railOpen,
        showCardDuration: state.showCardDuration,
        showCardSize: state.showCardSize,
        showCardTag: state.showCardTag,
        showCardStar: state.showCardStar,
        clickMode: state.clickMode,
        hoverPrefetch: state.hoverPrefetch,
        privacyBlurOnBlur: state.privacyBlurOnBlur,
        privacyBossKey: state.privacyBossKey,
        learnRecommend: state.learnRecommend,
        rememberProgress: state.rememberProgress,
        defaultSort: state.defaultSort,
        cardSize: state.cardSize,
        fileKind: state.fileKind,
        pictureEnabled: state.pictureEnabled,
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
        autoplay: state.autoplay,
        interpolate: state.interpolate,
        renderer: state.renderer,
        gpuApi: state.gpuApi,
        scale: state.scale,
        shader: state.shader,
        pictureProfiles: state.pictureProfiles,
        activePicture: state.activePicture,
        saveFolder: state.saveFolder,
      }),
    },
  ),
);

export function preferredFolder(fallback = "") {
  const id = useShelf.getState().saveFolder?.id ?? "";
  return id || fallback;
}

export function pictureSnapshot(state: {
  pictureEnabled?: boolean;
  nvidiaSr: boolean;
  nvidiaHdr: boolean;
  openHdr: boolean;
  dlss5: boolean;
  dlaa: boolean;
  dlssNeural: boolean;
  dlssScale: "100" | "75" | "50";
  dlssPasses: "1" | "2" | "3" | "4";
  dlssStrength: "low" | "mid" | "high";
  dlssNetwork: "a" | "b";
  dlssMask: boolean;
  fullscreen: boolean;
  sharpen: PictureProfile["sharpen"];
  sharpenLevel: Level;
  denoise: PictureProfile["denoise"];
  denoiseLevel: Level;
  deband: PictureProfile["deband"];
  closeOnEnd: boolean;
  autoplay: boolean;
  interpolate: boolean;
  renderer: PictureProfile["renderer"];
  gpuApi: PictureProfile["gpuApi"];
  scale: PictureProfile["scale"];
  shader: PictureProfile["shader"];
}) {
  return {
    pictureEnabled: state.pictureEnabled !== false,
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
    autoplay: state.autoplay !== false,
    interpolate: Boolean(state.interpolate),
    pictureRev: 2,
    renderer: state.renderer,
    gpuApi: state.gpuApi,
    scale: state.scale,
    shader: state.shader,
  };
}

export function picturePayloadFrom(state: Parameters<typeof pictureSnapshot>[0] & { rememberProgress?: boolean }) {
  const shot = pictureSnapshot(state);
  const enabled = shot.pictureEnabled !== false;
  const rememberProgress = state.rememberProgress !== false;
  if (!enabled) {
    return {
      ...shot,
      pictureEnabled: false,
      nvidiaSr: false,
      nvidiaHdr: false,
      superResolution: false,
      hdr: false,
      dlss5: false,
      sharpen: "off" as const,
      denoise: "off" as const,
      deband: "off" as const,
      scale: "plain" as const,
      shader: "off" as const,
      rememberProgress,
    };
  }
  return {
    ...shot,
    superResolution: shot.nvidiaSr,
    hdr: shot.nvidiaHdr,
    rememberProgress,
  };
}

export function picturePayload() {
  return picturePayloadFrom(useShelf.getState());
}
