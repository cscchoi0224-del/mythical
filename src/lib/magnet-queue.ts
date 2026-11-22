import { create } from "zustand";

type MagnetQueue = {
  url: string;
  nonce: number;
  push: (url: string) => void;
  clear: () => void;
};

export const useMagnetQueue = create<MagnetQueue>((set) => ({
  url: "",
  nonce: 0,
  push: (url) => set((state) => ({ url: url.trim(), nonce: state.nonce + 1 })),
  clear: () => set({ url: "" }),
}));
