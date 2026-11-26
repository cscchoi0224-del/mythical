import { create } from "zustand";

type SaveItem = { kind: "magnet" | "share"; url: string };

type MagnetQueue = {
  item: SaveItem | null;
  nonce: number;
  push: (url: string) => void;
  pushShare: (url: string) => void;
  clear: () => void;
};

let folderId = "";

export function setMagnetFolder(id: string) {
  folderId = id;
}

export function magnetFolder() {
  return folderId;
}

export const useMagnetQueue = create<MagnetQueue>((set) => ({
  item: null,
  nonce: 0,
  push: (url) => set((state) => ({ item: { kind: "magnet", url: url.trim() }, nonce: state.nonce + 1 })),
  pushShare: (url) => set((state) => ({ item: { kind: "share", url: url.trim() }, nonce: state.nonce + 1 })),
  clear: () => set({ item: null }),
}));
