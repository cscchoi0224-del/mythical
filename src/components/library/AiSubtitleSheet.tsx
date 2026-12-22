import { useEffect, useState } from "react";
import { Check, ChevronLeft } from "lucide-react";
import {
  DEFAULT_TARGET,
  FALLBACK_LANGUAGES,
  languageLabel,
  readAiPref,
  writeAiPref,
  type AiLanguage,
  type AiMode,
} from "@/lib/pikpak/ai-subtitle";

export function AiSubtitleSheet({
  open,
  onClose,
  detected = "",
  languages,
}: {
  open: boolean;
  onClose: () => void;
  detected?: string;
  languages?: AiLanguage[];
}) {
  const [mode, setMode] = useState<AiMode>("off");
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [picking, setPicking] = useState(false);
  const choices = languages?.length ? languages : FALLBACK_LANGUAGES;
  const detectedName = detected ? languageLabel(detected) : "";

  useEffect(() => {
    if (!open) return;
    const pref = readAiPref();
    setMode(pref.mode);
    setTarget(pref.target || DEFAULT_TARGET);
    setPicking(false);
  }, [open]);

  function choose(next: AiMode) {
    setMode(next);
    writeAiPref({ mode: next, target });
  }

  function chooseTarget(code: string) {
    setTarget(code);
    setMode("translate");
    writeAiPref({ mode: "translate", target: code });
    setPicking(false);
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#0e0e0e] text-[#f2f2f2]" role="dialog" aria-modal="true" aria-label="AI 字幕">
      <div className="flex h-14 items-center gap-2 px-2">
        <button type="button" className="grid size-11 place-items-center" aria-label="返回" onClick={() => (picking ? setPicking(false) : onClose())}>
          <ChevronLeft className="size-6" />
        </button>
        <h2 className="text-[17px] font-medium">{picking ? "翻譯語言" : "AI 字幕"}</h2>
      </div>
      {picking ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">
          {choices.map((item) => {
            const selected = item.code === target;
            return (
              <button key={item.code} type="button" className="flex h-14 w-full items-center justify-between border-b border-white/10 text-left text-[16px]" onClick={() => chooseTarget(item.code)}>
                <span>{languageLabel(item.code, item.name)}</span>
                {selected ? <Check className="size-5" /> : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="px-5 pt-6">
          <button type="button" className="flex h-16 w-full items-center text-left text-[17px]" onClick={() => choose("off")}>
            關閉
            {mode === "off" ? <Check className="ml-auto size-5" /> : null}
          </button>
          <button type="button" className="flex h-16 w-full items-center text-left text-[17px]" onClick={() => choose("detect")}>
            自動偵測語言
            {mode === "detect" ? <Check className="ml-auto size-5" /> : null}
          </button>
          <button type="button" className="flex h-16 w-full items-center text-left text-[17px]" onClick={() => choose("translate")}>
            自動翻譯
            {mode === "translate" ? <Check className="ml-auto size-5" /> : null}
          </button>
          <button type="button" className="flex h-12 w-full items-center pl-1 text-left text-[15px] text-[#9a9a9a]" onClick={() => setPicking(true)}>
            <span className="mr-2 text-[#6d6d6d]">└</span>
            <span>{detectedName || "自動偵測"}</span>
            <span className="mx-2">{">>"}</span>
            <span className="underline decoration-white/40 underline-offset-4">{languageLabel(target)}</span>
          </button>
          <div className="mt-4 border-t border-white/15 pt-5 text-[16px] text-[#d7d7d7]">
            已偵測語言 · {detectedName || "尚未偵測"}
          </div>
        </div>
      )}
    </div>
  );
}

export function AiSubtitleSetting() {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("關閉");
  useEffect(() => {
    const pref = readAiPref();
    setLabel(pref.mode === "off" ? "關閉" : pref.mode === "detect" ? "自動偵測語言" : `自動翻譯 → ${languageLabel(pref.target)}`);
  }, [open]);
  return (
    <div>
      <button type="button" className="flex h-11 w-full items-center justify-between text-left text-ivory" onClick={() => setOpen(true)}>
        <span>AI 字幕</span>
        <span className="text-mist">{label}</span>
      </button>
      <p className="pb-1 text-xs text-mist">PikPak 即時聽寫。自動翻譯預設成繁體中文。Windows 播放器用 ffmpeg 提前送音訊，瀏覽器播放會跟著畫面出字。</p>
      <AiSubtitleSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
