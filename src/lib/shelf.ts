import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Creds, Pin } from "@/lib/pikpak/types";

export type SortKey = "new" | "name" | "size";
export type CardSize = "sm" | "md" | "lg";
export type ThemeName = "dark" | "light";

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

type Shelf = {
  deviceId: string;
  username: string;
  creds: Creds | null;
  sorts: Record<string, SortKey>;
  pins: Pin[];
  theme: ThemeName;
  defaultSort: SortKey;
  cardSize: CardSize;
  saveFolder: { id: string; name: string } | null;
  setSaveFolder: (saveFolder: { id: string; name: string } | null) => void;
  setDeviceId: (deviceId: string) => void;
  setSession: (username: string, creds: Creds) => void;
  setCreds: (creds: Creds) => void;
  setFolderSort: (key: string, sort: SortKey) => void;
  setTheme: (theme: ThemeName) => void;
  setDefaultSort: (defaultSort: SortKey) => void;
  setCardSize: (cardSize: CardSize) => void;
  addPins: (incoming: Pin[]) => void;
  removePin: (id: string) => void;
  renamePin: (id: string, name: string) => void;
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
      defaultSort: "new",
      cardSize: "lg",
      saveFolder: null,
      setSaveFolder: (saveFolder) => set({ saveFolder }),
      setDeviceId: (deviceId) => set({ deviceId }),
      setSession: (username, creds) => set({ username, creds, deviceId: creds.deviceId }),
      setCreds: (creds) => set({ creds }),
      setFolderSort: (key, sort) => set((state) => ({ sorts: { ...state.sorts, [key]: sort } })),
      setTheme: (theme) => set({ theme }),
      setDefaultSort: (defaultSort) => set({ defaultSort }),
      setCardSize: (cardSize) => set({ cardSize }),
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
      expire: () => set({ creds: null }),
      logout: () => {
        clearLogin();
        set({ creds: null, username: "" });
      },
    }),
    {
      name: "pianxia",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        deviceId: state.deviceId,
        username: state.username,
        creds: state.creds,
        sorts: state.sorts,
        pins: state.pins,
        theme: state.theme,
        defaultSort: state.defaultSort,
        cardSize: state.cardSize,
        saveFolder: state.saveFolder,
      }),
    },
  ),
);

export function preferredFolder(fallback = "") {
  const id = useShelf.getState().saveFolder?.id ?? "";
  return id || fallback;
}
