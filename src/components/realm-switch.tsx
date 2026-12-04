import { withAppPrefix } from "@/lib/prefix";
import { useRealm } from "@/lib/realm";

export function RealmSwitch({ size = "bar" }: { size?: "bar" | "hero" }) {
  const realm = useRealm((s) => s.realm);
  const phoenix = realm === "phoenix";
  const name = phoenix ? "Phoenix" : "Chimera";
  const icon = withAppPrefix(phoenix ? "/phoenix.png" : "/chimera.png");

  if (size === "hero") {
    return (
      <div className="block text-left">
        <img src={icon} alt="" decoding="async" className="size-16 rounded-2xl" />
        <span className="mt-6 block font-display text-6xl leading-none text-ivory">{name}</span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2 text-left">
      <img src={icon} alt="" decoding="async" className="size-6 shrink-0 rounded-md" />
      <span className="truncate font-display text-lg leading-tight text-ivory">{name}</span>
    </div>
  );
}