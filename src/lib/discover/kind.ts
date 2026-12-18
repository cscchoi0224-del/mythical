export type WorkKind = "censored" | "amateur" | "uncensored" | "fc2" | "korean" | "search";

export type Classified = {
  kind: WorkKind;
  code: string;
  query: boolean;
  reason: string;
  onePondo: boolean;
};

const AMATEUR_LABEL = /^(?:SIRO|STP|STN)-\d{2,6}$/i;
const PREFIXED = /^(\d{3})([A-Z]{2,12})-(\d{2,6})$/i;
const FC2_FULL = /^FC2-PPV-(\d{5,8})(?:-([A-Z0-9]+))?$/i;
const FC_SHORT = /^FC-(\d{4,8})$/i;
const HEYZO = /^HEYZO-\d{3,5}$/i;
const TOKYO = /^N\d{3,5}$/i;
const DATE_CODE = /^(?:\d{6}|\d{8})-\d{2,4}$/;
const LABELED = /^[A-Z]{2,12}-\d{2,6}$/i;
const KOREAN = /^(?:MIB|MIBD|MIKR)(?:-|\d)/i;

export function normalizeQuery(raw: string) {
  return raw.trim().replace(/[._\s]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").toUpperCase();
}

/** 依番號形狀判斷類型。不是番號就當成女優、片商或標籤搜尋。 */
export function classifyCode(raw: string, hint = ""): Classified {
  const code = normalizeQuery(raw);
  const clue = `${raw} ${hint}`.toLowerCase();
  const onePondo = /一本道|1pondo/.test(clue);
  if (!code) return { kind: "search", code: "", query: false, reason: "請輸入番號、女優、片商或標籤。", onePondo };
  if (KOREAN.test(code)) return { kind: "korean", code, query: false, reason: "韓國 MIB 不查日本來源。", onePondo };
  const fc2 = code.match(FC2_FULL);
  if (fc2) {
    const segmented = Boolean(fc2[2]);
    return {
      kind: "fc2",
      code: `FC2-PPV-${fc2[1]}`,
      query: !segmented,
      reason: segmented ? "帶分段後綴的 FC2 不查。" : "FC2 商品編號。",
      onePondo,
    };
  }
  const shortFc = code.match(FC_SHORT);
  if (shortFc) return { kind: "fc2", code: `FC2-PPV-${shortFc[1]}`, query: true, reason: "FC 短號，視為 FC2。", onePondo };
  const prefixed = code.match(PREFIXED);
  if (prefixed) {
    return { kind: "amateur", code: `${prefixed[2]}-${prefixed[3]}`, query: true, reason: `素人三位前綴 ${prefixed[1]}。`, onePondo };
  }
  if (AMATEUR_LABEL.test(code)) return { kind: "amateur", code, query: true, reason: "素人廠牌番號。", onePondo };
  if (HEYZO.test(code) || TOKYO.test(code) || DATE_CODE.test(code)) {
    return { kind: "uncensored", code, query: true, reason: "無碼番號。一本道只在有本地線索時才問官網。", onePondo };
  }
  if (LABELED.test(code)) return { kind: "censored", code, query: true, reason: "有碼廠牌番號。", onePondo };
  return { kind: "search", code: raw.trim(), query: true, reason: "不像番號，改以女優、片商或標籤搜尋。", onePondo };
}

const NOISE = /^(?:2160|1080|1440|720|480|360|HDR|SDR|FPS|WEB|DL|H264|H265|HEVC|X264|X265|AAC|MP4|MKV|AVI|VOL|PART|CLIP|SCENE|DISC|EP|OP|ED|PV|MV|HD|SD|FHD|UHD|BD|DVD)$/i;
const WORD = /^(?:VIDEO|MOVIE|MOV|VID|FILE|IMG|IMAGE|DSC|DSCF|PXL|SCREEN|REC|RECORD|SIGNAL|GOPR|PHOTO|PIC|CAPTURE|RENDER|CAM|PHONE|WA|WHATSAPP|TELEGRAM|MVI|MPG|MPEG|WMV|FLV|WEBM|SAMPLE|TRAILER|PREVIEW|INTRO|OUTRO|FINAL|COPY|TEST|PACK|RAW|BLENDER|ANIME|ANIM|OUTPUT|EXPORT|DOWNLOAD|TEMP|TMP)$/i;
const LABELED_RE = /(?:^|[^A-Z0-9])([A-Z]{2,6})-(\d{2,6})(?![A-Z0-9])/g;
const TIGHT_RE = /(?:^|[^A-Z0-9])([A-Z]{2,6})([\s.]?)(\d{3,6})(?![A-Z0-9])/g;

function maskDates(upper: string) {
  return upper
    .replace(/(?<![A-Z]{2,6}-)20\d{2}[-_.](?:0[1-9]|1[0-2])[-_.](?:0[1-9]|[12]\d|3[01])/g, " ")
    .replace(/(?<![A-Z]{2,6}-)(?:[01]\d|2[0-3])[-_.][0-5]\d[-_.][0-5]\d/g, " ");
}

function vowelCount(letters: string) {
  return letters.toUpperCase().match(/[AEIOUY]/g)?.length ?? 0;
}

/** 六個字母又有兩個以上母音，是創作者名字，不是廠牌縮寫。MyAnny、Aznyan。 */
function nameLike(letters: string) {
  return letters.length >= 6 && vowelCount(letters) >= 2;
}

function letterIndex(match: RegExpMatchArray) {
  const index = match.index ?? 0;
  return /[^A-Z0-9]/.test(match[0].charAt(0)) ? index + 1 : index;
}

/** D.Va-10 這類單字母縮寫加集數，不是廠牌番號。Artist.SSIS-001 仍算。 */
function dottedInitial(upper: string, at: number) {
  if (at < 2 || upper[at - 1] !== ".") return false;
  if (!/[A-Z]/.test(upper[at - 2])) return false;
  return at < 3 || /[^A-Z0-9]/.test(upper[at - 3]);
}

function usable(upper: string, match: RegExpMatchArray, letters: string, digits: string) {
  if (digits.length < 3) return false;
  if (NOISE.test(letters) || WORD.test(letters) || NOISE.test(digits) || nameLike(letters)) return false;
  if (dottedInitial(upper, letterIndex(match))) return false;
  return true;
}

/** 從檔名裡抽出番號。廠牌通常是 2–6 個字母；人名、雜湊、角色縮寫加集數不算。 */
export function codeInName(name: string) {
  const base = String(name || "").replace(/\.[a-z0-9]{2,8}$/i, " ");
  const fc2 = base.match(/FC2[\s._-]*PPV[\s._-]*(\d{5,8})/i) || base.match(/\bFC2[\s._-]*(\d{5,8})/i);
  if (fc2) return `FC2-PPV-${fc2[1]}`;
  const heyzo = base.match(/HEYZO[\s._-]*(\d{3,5})/i);
  if (heyzo) return `HEYZO-${heyzo[1]}`;
  const upper = maskDates(base.toUpperCase());
  LABELED_RE.lastIndex = 0;
  for (const labeled of upper.matchAll(LABELED_RE)) {
    if (!usable(upper, labeled, labeled[1], labeled[2])) continue;
    return `${labeled[1]}-${labeled[2]}`;
  }
  TIGHT_RE.lastIndex = 0;
  for (const tight of upper.matchAll(TIGHT_RE)) {
    if (!usable(upper, tight, tight[1], tight[3])) continue;
    const blob = tight[1] + tight[3];
    if (!tight[2] && /^[0-9A-F]+$/.test(blob)) continue;
    return `${tight[1]}-${tight[3]}`;
  }
  return "";
}

/** 長人名加編號，之前會被誤判成番號。 */
export function performerClipName(name: string) {
  if (codeInName(name)) return false;
  return /(?:^|[^A-Za-z0-9])[A-Za-z]{7,}[\s._-]*\d{2,6}(?!\d)/.test(String(name || ""));
}

/** 檔名開頭的 8 位雜湊，例如 dd54969d、ae158940。 */
export function hashClipName(name: string) {
  if (codeInName(name)) return false;
  return /(?:^|[^A-Za-z0-9])[A-Fa-f0-9]{8}(?![A-Za-z0-9])/.test(String(name || ""));
}

/** 角色縮寫加集數，例如 Xordel-D.Va-10-1080p。 */
export function dottedClipName(name: string) {
  return /(?:^|[^A-Za-z0-9])[A-Za-z]\.[A-Za-z]{2,6}-\d{2,6}(?![A-Za-z0-9])/.test(String(name || ""));
}

/** 錄影、截圖、手機匯出。日期不是番號。 */
export function datedClipName(name: string) {
  const text = String(name || "");
  return /20\d{2}[-_.](?:0[1-9]|1[0-2])[-_.](?:0[1-9]|[12]\d|3[01])/.test(text)
    || /(?:^|[^A-Za-z0-9])(?:video|vid|movie|mov|img|image|dsc|dscf|pxl|screen|rec|record|signal|gopr)[_\s.-]*20\d{2}/i.test(text);
}

/** 創作者名字加編號，例如 MyAnny-012、Aznyan 108。 */
function creatorClipName(name: string) {
  for (const match of String(name || "").matchAll(/(?:^|[^A-Za-z0-9])([A-Za-z]{6})[^A-Za-z0-9]{0,4}(\d{1,6})(?!\d)/g)) {
    if (nameLike(match[1] || "")) return true;
  }
  return false;
}

/** 不該自動當成 AV 的檔名。已經抽得到真正番號的不算。 */
export function falseAvName(name: string) {
  if (codeInName(name)) return false;
  return performerClipName(name) || hashClipName(name) || dottedClipName(name) || datedClipName(name) || creatorClipName(name);
}
