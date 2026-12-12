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

const NOISE = /^(?:2160|1080|1440|720|480|360|HDR|SDR|FPS|WEB|DL|H264|H265|HEVC|X264|X265|AAC|MP4|MKV|AVI)$/i;

/** 從檔名裡抽出番號。廠牌通常是 2–6 個字母；人名、雜湊前綴不算。 */
export function codeInName(name: string) {
  const base = String(name || "").replace(/\.[a-z0-9]{2,8}$/i, " ");
  const fc2 = base.match(/FC2[\s._-]*PPV[\s._-]*(\d{5,8})/i) || base.match(/\bFC2[\s._-]*(\d{5,8})/i);
  if (fc2) return `FC2-PPV-${fc2[1]}`;
  const heyzo = base.match(/HEYZO[\s._-]*(\d{3,5})/i);
  if (heyzo) return `HEYZO-${heyzo[1]}`;
  const upper = base.toUpperCase();
  const labeled = upper.match(/(?:^|[^A-Z0-9])([A-Z]{2,6})-(\d{2,6})(?![A-Z0-9])/);
  if (labeled && !NOISE.test(labeled[1])) return `${labeled[1]}-${labeled[2]}`;
  const tight = upper.match(/(?:^|[^A-Z0-9])([A-Z]{2,6})([\s._-]?)(\d{3,6})(?![A-Z0-9])/);
  if (tight && !NOISE.test(tight[1]) && !NOISE.test(tight[3])) {
    const blob = tight[1] + tight[3];
    if (!tight[2] && /^[0-9A-F]+$/.test(blob)) return "";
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
