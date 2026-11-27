import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { MistRoot } from "@/components/mist/MistApp";
import { MagnetDock } from "@/components/magnet-dock";
import { SettingsHub } from "@/components/settings-hub";
import { ShelfApp } from "@/components/shelf-app";
import { useMist } from "@/lib/mist/store";
import { withAppPrefix } from "@/lib/prefix";
import { useRealm } from "@/lib/realm";
import { installSideRouter } from "@/lib/side-buttons";
import { useShelf } from "@/lib/shelf";

export const Route = createFileRoute("/")({ component: MythicalApp });

function MythicalApp() {
  installSideRouter();
  const realm = useRealm((s) => s.realm);
  const theme = useShelf((s) => s.theme);

  useEffect(() => {
    const next = theme ?? "dark";
    document.documentElement.dataset.theme = next;
    if (useMist.getState().theme !== next) useMist.getState().setTheme(next);
  }, [theme]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("realm");
    if (requested !== "phoenix" && requested !== "chimera") return;
    const apply = () => useRealm.getState().setRealm(requested);
    const persist = (useRealm as typeof useRealm & {
      persist?: { hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
    }).persist;
    if (!persist || persist.hasHydrated()) {
      apply();
      return;
    }
    return persist.onFinishHydration(apply);
  }, []);

  useEffect(() => {
    const phoenix = realm === "phoenix";
    document.title = phoenix ? "Phoenix" : "Chimera";
    const icon = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (icon) {
      icon.type = "image/png";
      icon.href = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.png");
    }
  }, [realm]);

  return (
    <div className="relative h-dvh overflow-hidden">
      <div className={`realm-pane absolute inset-0 ${realm === "phoenix" ? "is-on" : ""}`} inert={realm !== "phoenix"} aria-hidden={realm !== "phoenix"}>
        <ShelfApp />
      </div>
      <div className={`realm-chimera realm-pane absolute inset-0 ${realm === "chimera" ? "is-on" : ""}`} inert={realm !== "chimera"} aria-hidden={realm !== "chimera"}>
        <MistRoot />
      </div>
      <MagnetDock />
      <SettingsHub />
    </div>
  );
}
