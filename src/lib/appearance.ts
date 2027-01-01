import type { AccentName, ThemeName, TyndallMode } from "@/lib/shelf";

export type AccentOption = {
  id: AccentName;
  label: string;
  swatch: string;
  lightSwatch: string;
};

export const ACCENT_OPTIONS: AccentOption[] = [
  { id: "brass", label: "黃銅金", swatch: "#d4a15a", lightSwatch: "#6e6e6e" },
  { id: "amber", label: "琥珀金", swatch: "#f59e0b", lightSwatch: "#b45309" },
  { id: "glacier", label: "冰川藍", swatch: "#68b5f8", lightSwatch: "#1d6fb8" },
  { id: "emerald", label: "翡翠綠", swatch: "#4fd19b", lightSwatch: "#0f7b55" },
  { id: "rose", label: "玫瑰金", swatch: "#e891a6", lightSwatch: "#be3b62" },
  { id: "silver", label: "極簡銀", swatch: "#c8ced8", lightSwatch: "#4b5563" },
];

export type AppearanceInput = {
  theme?: ThemeName;
  accent?: AccentName;
  tyndallMode?: TyndallMode;
  cardGlow?: boolean;
  cardHover?: boolean;
  reduceMotion?: boolean;
};

export function applyAppearanceToDom(input: AppearanceInput) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = input.theme === "light" ? "light" : "dark";
  root.dataset.accent = ACCENT_OPTIONS.some((item) => item.id === input.accent) ? (input.accent as AccentName) : "brass";
  root.dataset.tyndall = input.tyndallMode === "static" || input.tyndallMode === "off" ? input.tyndallMode : "drift";
  root.dataset.cardGlow = input.cardGlow === false ? "off" : "on";
  root.dataset.cardHover = input.cardHover === false ? "off" : "on";
  root.dataset.motion = input.reduceMotion ? "reduced" : "normal";
}

export function isReducedMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.dataset.motion === "reduced") {
    return true;
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  return false;
}
