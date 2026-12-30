import { useEffect, useState } from "react";
import { Check, ChevronLeft, X } from "lucide-react";
import { useAnimatedPresence } from "@/hooks/useAnimatedPresence";
import {
  AI_PREF_KEY,
  DEFAULT_TARGET,
  FALLBACK_LANGUAGES,
  languageLabel,
  readAiPref,
  writeAiPref,
  type AiLanguage,
  type AiMode,
} from "@/lib/pikpak/ai-subtitle";

export function AiSubtitlePopover({
  open,
  onClose,
  note = "",
  count = 0,
  detected = "",
  languages,
}: {
  open: boolean;
  onClose: () => void;
  note?: string;
  count?: number;
  detected?: string;
  languages?: AiLanguage[];
}) {
  const [mode, setMode] = useState<AiMode>("off");
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [picking, setPicking] = useState(false);
  const { mounted, visible } = useAnimatedPresence(open, 175);
  const choices = languages?.length ? languages : FALLBACK_LANGUAGES;

  useEffect(() => {
    const sync = () => {
      const pref = readAiPref();
      setMode(pref.mode);
      setTarget(pref.target || DEFAULT_TARGET);
    };
    sync();
    window.addEventListener(AI_PREF_KEY, sync);
    return () => window.removeEventListener(AI_PREF_KEY, sync);
  }, [open]);

  useEffect(() => {
    if (!open) setPicking(false);
  }, [open]);

  function choose(next: AiMode, nextTarget = target) {
    setMode(next);
    setTarget(nextTarget);
    setPicking(false);
    writeAiPref({ mode: next, target: nextTarget });
  }

  if (!mounted) return null;
  const detectedName = detected ? languageLabel(detected) : "";
  const statusText =
    mode === "off"
      ? "已關閉"
      : note ||
        (count > 0
          ? `已生成 ${count} 句${detectedName ? ` · ${detectedName}` : ""}`
          : mode === "translate"
            ? "正在連上 PikPak，準備翻譯"
            : "正在連上 PikPak，準備聽寫");

  return (
    <div
      className={`popover-panel absolute right-2 top-12 z-20 w-64 rounded-xl border border-white/15 bg-[#141210]/92 p-3 text-ivory${visible ? " is-on" : ""}`}
      role="dialog"
      aria-label="AI 字幕"
    >
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-medium">{picking ? "翻譯語言" : "AI 字幕"}</p>
        <button
          type="button"
          className="grid size-8 place-items-center text-mist"
          aria-label="關閉"
          onClick={() => (picking ? setPicking(false) : onClose())}
        >
          <X className="size-4" />
        </button>
      </div>
      <p className="mb-2 break-words text-xs text-brass">{statusText}</p>
      {picking ? (
        <div className="tab-pane-in max-h-48 overflow-y-auto">
          {choices.map((item) => (
            <button
              key={item.code}
              type="button"
              className="flex h-10 w-full items-center justify-between text-left text-sm"
              onClick={() => choose("translate", item.code)}
            >
              <span>{languageLabel(item.code, item.name)}</span>
              {item.code === target ? <Check className="size-4 text-brass" /> : null}
            </button>
          ))}
        </div>
      ) : (
        <div className="tab-pane-in text-sm">
          <button type="button" className="flex h-10 w-full items-center" onClick={() => choose("off")}>
            關閉
            {mode === "off" ? <Check className="ml-auto size-4 text-brass" /> : null}
          </button>
          <button type="button" className="flex h-10 w-full items-center" onClick={() => choose("detect")}>
            自動偵測語言
            {mode === "detect" ? <Check className="ml-auto size-4 text-brass" /> : null}
          </button>
          <button type="button" className="flex h-10 w-full items-center" onClick={() => choose("translate")}>
            自動翻譯
            {mode === "translate" ? <Check className="ml-auto size-4 text-brass" /> : null}
          </button>
          <button type="button" className="flex h-9 w-full items-center text-xs text-mist" onClick={() => setPicking(true)}>
            <span className="mr-2">└</span>
            {detectedName || "自動偵測"}
            <span className="mx-1">{">>"}</span>
            <span className="underline underline-offset-4">{languageLabel(target)}</span>
          </button>
        </div>
      )}
    </div>
  );
}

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
  const { mounted, visible } = useAnimatedPresence(open, 200);
  const choices = languages?.length ? languages : FALLBACK_LANGUAGES;
  const detectedName = detected ? languageLabel(detected) : "";

  useEffect(() => {
    if (!open) return;
    const pref = readAiPref();
    setMode(pref.mode);
    setTarget(pref.target || DEFAULT_TARGET);
    setPicking(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (picking) setPicking(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open, picking]);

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

  if (!mounted) return null;
  return (
    <div
      className={`sheet-full fixed inset-0 z-[70] flex flex-col bg-[#0e0e0e] text-[#f2f2f2]${visible ? " is-on" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="AI 字幕"
    >
      <div className="flex h-14 items-center gap-2 px-2">
        <button type="button" className="grid size-11 place-items-center" aria-label="返回" onClick={() => (picking ? setPicking(false) : onClose())}>
          <ChevronLeft className="size-6" />
        </button>
        <h2 className="text-[17px] font-medium">{picking ? "翻譯語言" : "AI 字幕"}</h2>
      </div>
      {picking ? (
        <div className="tab-pane-in min-h-0 flex-1 overflow-y-auto px-5 pb-8">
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
        <div className="tab-pane-in px-5 pt-6">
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
  const [active, setActive] = useState(false);
  const [label, setLabel] = useState("關閉");
  useEffect(() => {
    const sync = () => {
      const pref = readAiPref();
      setActive(pref.mode !== "off");
      setLabel(pref.mode === "off" ? "關閉" : pref.mode === "detect" ? "自動偵測語言" : `自動翻譯 · ${languageLabel(pref.target)}`);
    };
    sync();
    window.addEventListener(AI_PREF_KEY, sync);
    return () => window.removeEventListener(AI_PREF_KEY, sync);
  }, [open]);
  return (
    <div className="py-2.5">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 rounded-lg py-0.5 text-left text-ivory"
        onClick={() => setOpen(true)}
      >
        <span className="font-medium text-ivory">AI 字幕</span>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${active ? "glass-select text-brass" : "border-line bg-ink/50 text-mist"}`}>
          {label}
        </span>
      </button>
      <AiSubtitleSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
