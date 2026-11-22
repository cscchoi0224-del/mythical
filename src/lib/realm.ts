import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Realm = "phoenix" | "chimera";

type RealmState = {
  realm: Realm;
  toggle: () => void;
  setRealm: (realm: Realm) => void;
};

export const useRealm = create<RealmState>()(
  persist(
    (set, get) => ({
      realm: "phoenix",
      setRealm: (realm) => set({ realm }),
      toggle: () => set({ realm: get().realm === "phoenix" ? "chimera" : "phoenix" }),
    }),
    { name: "mythical-realm" },
  ),
);
