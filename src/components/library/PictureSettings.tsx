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
  ["artcnn", "ArtCNN 寫實增強"],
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

function SwitchRow({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3 text-ivory">
        <span>{label}</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={label}
          onClick={() => onChange(!on)}
          className={`flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 ${on ? "glass-select" : "border-line bg-panel-2"}`}
        >
          <span className={`block size-5 rounded-full bg-[#f6f1e8] transition-transform duration-200 ${on ? "translate-x-5" : "translate-x-0"}`} />
        </button>
      </div>
      {hint ? <p className="text-xs leading-relaxed text-mist">{hint}</p> : null}
    </div>
  );
}

function SelectRow<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (next: T) => void;
  options: [T, string][];
}) {
  return (
    <label className="block text-mist">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 h-11 w-full rounded-lg border border-line bg-ink px-3 text-ivory"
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
  const interpolate = useShelf((s) => s.interpolate);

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
    <div className="space-y-4">
      <SwitchRow
        label="啟用畫質設定"
        hint={
          pictureEnabled
            ? interpolate
              ? "已啟用畫質處理，會與 SVP 補幀一同套用（修改後下次播放自動生效）。"
              : "已啟用畫質處理（修改後下次播放自動生效）。"
            : "已暫停超分、NVIDIA HDR 與畫質濾鏡，僅保留原畫播放（SVP 補幀不受影響）。"
        }
        on={pictureEnabled}
        onChange={setPictureEnabled}
      />

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => applyPreset("hdr")}
          className={`h-9 rounded-lg px-2 text-xs ${isHdrPreset ? "glass-select font-semibold text-brass" : "border border-line bg-ink text-ivory"}`}
        >
          超分 + HDR
        </button>
        <button
          type="button"
          onClick={() => applyPreset("standard")}
          className={`h-9 rounded-lg px-2 text-xs ${isStandardPreset ? "glass-select font-semibold text-brass" : "border border-line bg-ink text-ivory"}`}
        >
          標準超分
        </button>
        <button
          type="button"
          onClick={() => applyPreset("raw")}
          className={`h-9 rounded-lg px-2 text-xs ${isRawPreset ? "glass-select font-semibold text-brass" : "border border-line bg-ink text-ivory"}`}
        >
          純淨原畫
        </button>
      </div>

      {pictureEnabled ? (
        <div className="space-y-4 border-t border-line pt-4">
          <SwitchRow
            label="NVIDIA 超分（RTX VSR）"
            hint="僅在畫面尺寸大於來源解析度時放大，4K 來源不重複放大。"
            on={nvidiaSr}
            onChange={setNvidiaSr}
          />
          <SwitchRow
            label="NVIDIA HDR（RTX Video HDR）"
            hint="開啟時播放會自動連動開啟 Windows HDR，並可與 NVIDIA 超分及 SVP 補幀一同啟動（需 RTX 顯卡與支援 HDR 螢幕）。"
            on={nvidiaHdr}
            onChange={setNvidiaHdr}
          />
          <SelectRow
            label="去色帶"
            value={deband}
            onChange={setDeband}
            options={DEBAND_OPTIONS}
          />
          <SelectRow
            label="銳化"
            value={sharpen}
            onChange={setSharpen}
            options={SHARPEN_OPTIONS}
          />
          {sharpen !== "off" ? (
            <SelectRow
              label="銳化強度"
              value={sharpenLevel}
              onChange={setSharpenLevel}
              options={LEVEL_OPTIONS}
            />
          ) : null}
          <SelectRow
            label="降噪"
            value={normDenoise}
            onChange={setDenoise}
            options={DENOISE_OPTIONS}
          />
          {normDenoise !== "off" ? (
            <SelectRow
              label="降噪強度"
              value={denoiseLevel}
              onChange={setDenoiseLevel}
              options={LEVEL_OPTIONS}
            />
          ) : null}
          <SelectRow
            label="GLSL 畫質著色器"
            value={normShader}
            onChange={setShader}
            options={SHADER_OPTIONS}
          />
          <SelectRow
            label="縮放演算法"
            value={normScale}
            onChange={setScale}
            options={SCALE_OPTIONS}
          />
        </div>
      ) : null}
    </div>
  );
}
