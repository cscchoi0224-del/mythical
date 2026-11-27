import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type MistState = {
  theme: "light" | "dark";
  compact: boolean;
  frame: "sm" | "md" | "lg";
  listWidth: number;
  showPreview: boolean;
  setTheme: (theme: "light" | "dark") => void;
  setCompact: (compact: boolean) => void;
  setFrame: (frame: "sm" | "md" | "lg") => void;
  setListWidth: (listWidth: number) => void;
  setShowPreview: (on: boolean) => void;
};

const memoryStorage = {
  getItem: (name: string) => (typeof window === "undefined" ? null : localStorage.getItem(name)),
  setItem: (name: string, value: string) => {
    if (typeof window !== "undefined") localStorage.setItem(name, value);
  },
  removeItem: (name: string) => {
    if (typeof window !== "undefined") localStorage.removeItem(name);
  },
};

export const useMist = create<MistState>()(
  persist(
    (set) => ({
      theme: "dark",
      compact: false,
      frame: "md",
      listWidth: 384,
      showPreview: true,
      setTheme: (theme) => set({ theme }),
      setCompact: (compact) => set({ compact }),
      setFrame: (frame) => set({ frame }),
      setListWidth: (listWidth) => set({ listWidth }),
      setShowPreview: (showPreview) => set({ showPreview }),
    }),
    {
      name: "mist-v1",
      skipHydration: true,
      storage: createJSONStorage(() => memoryStorage),
      partialize: (s) => ({
        theme: s.theme,
        compact: s.compact,
        frame: s.frame,
        listWidth: s.listWidth,
        showPreview: s.showPreview,
      }),
      merge: (persisted, current) => {
        if (!persisted || typeof persisted !== "object") return current;
        const p = persisted as Partial<MistState>;
        return {
          ...current,
          theme: p.theme === "dark" ? "dark" : p.theme === "light" ? "light" : current.theme,
          compact: typeof p.compact === "boolean" ? p.compact : current.compact,
          frame: p.frame === "sm" || p.frame === "lg" ? p.frame : "md",
          listWidth: typeof p.listWidth === "number" && p.listWidth >= 220 && p.listWidth <= 760 ? p.listWidth : 384,
          showPreview: typeof p.showPreview === "boolean" ? p.showPreview : current.showPreview,
        };
      },
    },
  ),
);
