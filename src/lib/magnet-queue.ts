import { create } from "zustand";
import { persist } from "zustand/middleware";

type SaveItem =
  | { kind: "magnet"; url: string; ask?: boolean }
  | { kind: "share"; url: string }
  | { kind: "torrent"; url: ""; key: string; id: number; name: string };

type MagnetQueue = {
  item: SaveItem | null;
  nonce: number;
  push: (url: string) => void;
  pushAsk: (url: string) => void;
  pushShare: (url: string) => void;
  pushTorrent: (key: string, id: number, name: string) => void;
  clear: () => void;
};

let folderId = "";

export function setMagnetFolder(id: string) {
  folderId = id;
}

export function magnetFolder() {
  return folderId;
}

export const useMagnetQueue = create<MagnetQueue>()(
  persist(
    (set) => ({
      item: null,
      nonce: 0,
      push: (url) => set((state) => ({ item: { kind: "magnet", url: url.trim() }, nonce: state.nonce + 1 })),
      pushAsk: (url) => set((state) => ({ item: { kind: "magnet", url: url.trim(), ask: true }, nonce: state.nonce + 1 })),
      pushShare: (url) => set((state) => ({ item: { kind: "share", url: url.trim() }, nonce: state.nonce + 1 })),
      pushTorrent: (key, id, name) => set((state) => ({ item: { kind: "torrent", url: "", key, id, name }, nonce: state.nonce + 1 })),
      clear: () => set({ item: null }),
    }),
    { name: "mythical-magnet-queue", partialize: (state) => ({ item: state.item, nonce: state.nonce }) },
  ),
);
