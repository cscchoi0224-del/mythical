import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { useShelf, type Level, type PictureProfile } from "@/lib/shelf";

const LEVEL_OPTIONS: [Level, string][] = [
  ["low", "輕度"],
  ["mid", "標準"],
  ["high", "強化"],
  ["ultra", "極致"],
];

const DEBAND_OPTIONS: [PictureProfile["deband"], string][] = [
  ["off", "關閉"],
  ["low", "輕度"],
  ["mid", "標準"],
  ["high", "強化"],
  ["ultra", "極致"],
];

const SHARPEN_OPTIONS: [PictureProfile["sharpen"], string][] = [
  ["off", "關閉"],
  ["cas", "CAS 銳化（HDR 相容）"],
  ["adaptive-sharpen", "自適應銳化（GLSL）"],
  ["adaptive", "輕柔銳化"],
  ["unsharp", "標準銳化"],
];

const DENOISE_OPTIONS: [PictureProfile["denoise"], string][] = [
  ["off", "關閉"],
  ["hqdn3d", "快速降噪（hqdn3d）"],
  ["anime4k", "動漫輕降噪"],
  ["nlmeans", "高品質降噪（nlmeans）"],
];

const SHADER_OPTIONS: [PictureProfile["shader"], string][] = [
  ["off", "關閉"],
  ["artcnn", "ArtCNN 寫實增強（C4F16）"],
  ["artcnn-ds", "ArtCNN 去噪銳化（C4F16 DS）"],
  ["artcnn-ds-32", "ArtCNN 極致去噪銳化（C4F32 DS）"],
  ["anime4k", "Anime4K 動漫增強"],
  ["light", "輕度內建銳化"],
  ["strong", "強力內建銳化"],
];

const SCALE_OPTIONS: [PictureProfile["scale"], string][] = [
  ["sharp", "銳利（EWA Lanczos Sharp）"],
  ["ewa", "平衡（EWA Lanczos）"],
  ["spline36", "柔和（Spline36）"],
  ["lanczos", "經典（Lanczos）"],
  ["mitchell", "平滑（Mitchell）"],
  ["bilinear", "輕量（Bilinear）"],
];

function normalizeScale(scale: PictureProfile["scale"]): PictureProfile["scale"] {
  if (scale === "ewa_lanczossharp" || scale === "sharper") return "sharp";
  if (scale === "ewa_lanczos") return "ewa";
  if (scale === "soft") return "spline36";
  if (scale === "plain" || scale === "nnedi3") return "sharp";
  return SCALE_OPTIONS.some(([id]) => id === scale) ? scale : "sharp";
}

function normalizeShader(shader: PictureProfile["shader"]): PictureProfile["shader"] {
  if (shader === "low" || shader === "mid") return "light";
  if (shader === "high" || shader === "ultra") return "strong";
  return SHADER_OPTIONS.some(([id]) => id === shader) ? shader : "off";
}

function normalizeDenoise(denoise: PictureProfile["denoise"]): PictureProfile["denoise"] {
  return DENOISE_OPTIONS.some(([id]) => id === denoise) ? denoise : "off";
}

function TogglePill({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-colors ${on ? "glass-select" : "border-line bg-line/45"}`}
    >
      <span className={`switch-thumb block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/15 ${on ? "translate-x-5" : "translate-x-0"}`} />
    </button>
  );
}

function FeatureSwitchTile({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="surface-highlight flex items-center justify-between gap-3 rounded-xl border border-line/65 bg-ink/45 px-3.5 py-3">
      <span className="min-w-0 font-medium text-ivory">{label}</span>
      <TogglePill label={label} on={on} onChange={onChange} />
    </div>
  );
}

function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  className = "",
}: {
  label: string;
  value: T;
  onChange: (next: T) => void;
  options: [T, string][];
  className?: string;
}) {
  return (
    <label className={`block space-y-1.5 text-xs text-mist ${className}`}>
      <span className="block font-medium">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="h-10 w-full rounded-xl border border-line/80 bg-ink/70 px-3 text-sm text-ivory"
      >
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PictureSettings() {
  const pictureEnabled = useShelf((s) => s.pictureEnabled !== false);
  const nvidiaSr = useShelf((s) => s.nvidiaSr);
  const nvidiaHdr = useShelf((s) => s.nvidiaHdr);
  const deband = useShelf((s) => s.deband);
  const sharpen = useShelf((s) => s.sharpen);
  const sharpenLevel = useShelf((s) => s.sharpenLevel);
  const denoise = useShelf((s) => s.denoise);
  const denoiseLevel = useShelf((s) => s.denoiseLevel);
  const shader = useShelf((s) => s.shader);
  const scale = useShelf((s) => s.scale);

  const setPictureEnabled = useShelf((s) => s.setPictureEnabled);
  const setNvidiaSr = useShelf((s) => s.setNvidiaSr);
  const setNvidiaHdr = useShelf((s) => s.setNvidiaHdr);
  const setDeband = useShelf((s) => s.setDeband);
  const setSharpen = useShelf((s) => s.setSharpen);
  const setSharpenLevel = useShelf((s) => s.setSharpenLevel);
  const setDenoise = useShelf((s) => s.setDenoise);
  const setDenoiseLevel = useShelf((s) => s.setDenoiseLevel);
  const setShader = useShelf((s) => s.setShader);
  const setScale = useShelf((s) => s.setScale);

  const normScale = normalizeScale(scale);
  const normShader = normalizeShader(shader);
  const normDenoise = normalizeDenoise(denoise);

  const isHdrPreset =
    pictureEnabled &&
    nvidiaSr &&
    nvidiaHdr &&
    deband === "mid" &&
    sharpen === "off" &&
    normDenoise === "off" &&
    normShader === "off" &&
    normScale === "sharp";
  const isStandardPreset =
    pictureEnabled &&
    nvidiaSr &&
    !nvidiaHdr &&
    deband === "mid" &&
    sharpen === "off" &&
    normDenoise === "off" &&
    normShader === "off" &&
    normScale === "sharp";
  const isRawPreset = !pictureEnabled;

  const activePreset = isHdrPreset ? "hdr" : isStandardPreset ? "standard" : isRawPreset ? "raw" : null;
  const presetSlider = useSlidingIndicator(activePreset);

  function applyPreset(kind: "hdr" | "standard" | "raw") {
    if (kind === "raw") {
      setPictureEnabled(false);
      return;
    }
    setPictureEnabled(true);
    setNvidiaSr(true);
    setNvidiaHdr(kind === "hdr");
    setDeband("mid");
    setSharpen("off");
    setDenoise("off");
    setShader("off");
    setScale("sharp");
  }

  return (
    <section className="surface-highlight h-full rounded-2xl border border-line/80 bg-panel/75 p-4 backdrop-blur-md sm:p-5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-ivory">畫質增強</h2>
        <div className="flex shrink-0 items-center gap-2.5">
          <span className="text-xs font-medium text-mist">{pictureEnabled ? "已啟用" : "已停用"}</span>
          <TogglePill label="啟用畫質設定" on={pictureEnabled} onChange={setPictureEnabled} />
        </div>
      </div>

      <div
        ref={presetSlider.containerRef}
        role="tablist"
        aria-label="畫質預設"
        className="sliding-track mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-line/70 bg-ink/55 p-1"
        style={{ ["--pill-inset" as string]: "0.25rem", ["--pill-radius" as string]: "0.55rem" }}
      >
        <span className={presetSlider.indicatorClassName} style={presetSlider.indicatorStyle} aria-hidden="true" />
        <button
          ref={presetSlider.registerItem("hdr")}
          type="button"
          role="tab"
          aria-selected={isHdrPreset}
          onClick={() => applyPreset("hdr")}
          className={`sliding-tab h-9 rounded-lg px-2 text-xs ${isHdrPreset ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
        >
          超分 + HDR
        </button>
        <button
          ref={presetSlider.registerItem("standard")}
          type="button"
          role="tab"
          aria-selected={isStandardPreset}
          onClick={() => applyPreset("standard")}
          className={`sliding-tab h-9 rounded-lg px-2 text-xs ${isStandardPreset ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
        >
          標準超分
        </button>
        <button
          ref={presetSlider.registerItem("raw")}
          type="button"
          role="tab"
          aria-selected={isRawPreset}
          onClick={() => applyPreset("raw")}
          className={`sliding-tab h-9 rounded-lg px-2 text-xs ${isRawPreset ? "font-semibold text-brass" : "text-mist hover:text-ivory"}`}
        >
          純淨原畫
        </button>
      </div>

      {pictureEnabled ? (
        <div className="tab-pane-in mt-5 space-y-5">
          <div className="space-y-2.5 border-t border-line/60 pt-4">
            <p className="text-[11px] font-medium tracking-wider text-mist uppercase">NVIDIA 硬體強化</p>
            <FeatureSwitchTile
              label="NVIDIA 超分（RTX VSR）"
              on={nvidiaSr}
              onChange={setNvidiaSr}
            />
            <FeatureSwitchTile
              label="NVIDIA HDR（RTX Video HDR）"
              on={nvidiaHdr}
              onChange={setNvidiaHdr}
            />
          </div>

          <div className="space-y-3 border-t border-line/60 pt-4">
            <p className="text-[11px] font-medium tracking-wider text-mist uppercase">後處理與著色器</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SelectField label="去色帶" value={deband} onChange={setDeband} options={DEBAND_OPTIONS} />
              <SelectField label="縮放演算法" value={normScale} onChange={setScale} options={SCALE_OPTIONS} />
              <SelectField label="銳化" value={sharpen} onChange={setSharpen} options={SHARPEN_OPTIONS} />
              {sharpen !== "off" ? (
                <SelectField label="銳化強度" value={sharpenLevel} onChange={setSharpenLevel} options={LEVEL_OPTIONS} />
              ) : null}
              <SelectField label="降噪" value={normDenoise} onChange={setDenoise} options={DENOISE_OPTIONS} />
              {normDenoise !== "off" ? (
                <SelectField label="降噪強度" value={denoiseLevel} onChange={setDenoiseLevel} options={LEVEL_OPTIONS} />
              ) : null}
              <SelectField
                label="GLSL 畫質著色器"
                value={normShader}
                onChange={setShader}
                options={SHADER_OPTIONS}
                className={sharpen === "off" && normDenoise === "off" ? "sm:col-span-2" : ""}
              />
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
