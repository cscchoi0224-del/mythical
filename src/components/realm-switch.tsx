import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { desktopBridge } from "@/lib/desktop";
import { withAppPrefix } from "@/lib/prefix";
import { useRealm, type Realm } from "@/lib/realm";

const REALMS: { id: Realm; label: string; icon: string }[] = [
  { id: "phoenix", label: "Phoenix", icon: "/phoenix.png" },
  { id: "chimera", label: "Chimera", icon: "/chimera.png" },
];

export function RealmSwitch({ size = "bar" }: { size?: "bar" | "hero" }) {
  const realm = useRealm((s) => s.realm);
  const setRealm = useRealm((s) => s.setRealm);
  const slider = useSlidingIndicator(realm, size);
  const phoenix = realm === "phoenix";
  const name = phoenix ? "Phoenix" : "Chimera";
  const icon = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.png");

  const choose = (target: Realm, el?: HTMLElement | null) => {
    const collapsed = Boolean(el?.closest(".shelf-rail:not(.is-open)"));
    const next: Realm = collapsed ? (realm === "phoenix" ? "chimera" : "phoenix") : target;
    if (next === realm) return;
    const bridge = desktopBridge()?.browserApp;
    if (bridge) {
      void bridge(next);
      return;
    }
    setRealm(next);
  };

  const pill = (
    <div
      ref={slider.containerRef}
      role="tablist"
      aria-label="切換領域"
      className="sliding-track realm-pill"
    >
      <span className={slider.indicatorClassName} style={slider.indicatorStyle} aria-hidden="true" />
      {REALMS.map((item) => {
        const active = realm === item.id;
        return (
          <button
            key={item.id}
            ref={slider.registerItem(item.id)}
            type="button"
            role="tab"
            aria-selected={active}
            title={item.label}
            className={`sliding-tab realm-pill-btn${active ? " is-on" : ""}`}
            onClick={(event) => choose(item.id, event.currentTarget)}
          >
            <img src={withAppPrefix(item.icon)} alt="" decoding="async" />
            <span className="realm-pill-label truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  if (size === "hero") {
    return (
      <div className="block space-y-5 text-left">
        <div>
          <img src={icon} alt="" decoding="async" className="size-16 rounded-2xl shadow-lg" />
          <span className="mt-6 block font-display text-6xl leading-none text-ivory">{name}</span>
        </div>
        {pill}
      </div>
    );
  }

  return pill;
}