import { withAppPrefix } from "@/lib/prefix";
import { useRealm } from "@/lib/realm";

function warm(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
}

export function RealmSwitch({ size = "bar" }: { size?: "bar" | "hero" }) {
  const realm = useRealm((s) => s.realm);
  const toggle = useRealm((s) => s.toggle);
  const phoenix = realm === "phoenix";
  const name = phoenix ? "Phoenix" : "Chimera";
  const label = phoenix ? "Switch to Chimera" : "Switch to Phoenix";
  const icon = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.png");
  const other = withAppPrefix(phoenix ? "/chimera.png" : "/phoenix.png");
  const preload = () => warm(other);

  if (size === "hero") {
    return (
      <button type="button" onClick={toggle} onPointerEnter={preload} onFocus={preload} className="block text-left" aria-label={label} title={label}>
        <img src={icon} alt="" decoding="async" className="size-16 rounded-2xl" />
        <span className="mt-6 block font-display text-6xl leading-none text-ivory">{name}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      onPointerEnter={preload}
      onFocus={preload}
      className="flex min-w-0 items-center gap-2 rounded-lg text-left"
      aria-label={label}
      title={label}
    >
      <img src={icon} alt="" decoding="async" className="size-6 shrink-0 rounded-md" />
      <span className="truncate font-display text-lg leading-tight text-ivory">{name}</span>
    </button>
  );
}