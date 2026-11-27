import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Realm = "phoenix" | "chimera";

type RealmState = {
  realm: Realm;
  toggle: () => void;
  setRealm: (realm: Realm) => void;
};

function realmFromLocation(): Realm | null {
  if (typeof window === "undefined") return null;
  const requested = new URLSearchParams(window.location.search).get("realm");
  return requested === "phoenix" || requested === "chimera" ? requested : null;
}

export const useRealm = create<RealmState>()(
  persist(
    (set, get) => ({
      realm: realmFromLocation() ?? "phoenix",
      setRealm: (realm) => set({ realm }),
      toggle: () => set({ realm: get().realm === "phoenix" ? "chimera" : "phoenix" }),
    }),
    {
      name: "mythical-realm",
      merge: (persisted, current) => {
        const url = realmFromLocation();
        const stored = persisted && typeof persisted === "object" ? (persisted as { realm?: Realm }).realm : undefined;
        const realm = url ?? (stored === "chimera" || stored === "phoenix" ? stored : current.realm);
        return { ...current, realm };
      },
    },
  ),
);
