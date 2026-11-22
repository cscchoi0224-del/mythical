import { cn } from "@/lib/utils";

const sizeClass = {
  sm: "size-9 text-sm",
  md: "size-12 text-base",
  lg: "size-20 text-3xl",
} as const;

const dotClass = {
  sm: "size-2.5",
  md: "size-3",
  lg: "size-4",
} as const;

export function Avatar({
  name,
  size = "md",
  online = false,
  tone = "default",
}: {
  name: string;
  size?: keyof typeof sizeClass;
  online?: boolean;
  tone?: "default" | "inverse";
}) {
  const ch = [...name].find((c) => c.trim() && c !== "・" && c !== "·") ?? "霧";
  return (
    <span
      className={cn(
        "relative inline-grid shrink-0 place-items-center rounded-full font-semibold",
        tone === "inverse" ? "bg-call-ink text-call" : "bg-brass text-on-mint",
        sizeClass[size],
      )}
    >
      <span aria-hidden="true">{ch}</span>
      <span className="sr-only">{name}</span>
      {online ? (
        <span
          className={cn(
            "absolute right-0 bottom-0 rounded-full bg-mint ring-2 ring-panel",
            dotClass[size],
          )}
          aria-hidden="true"
        />
      ) : null}
    </span>
  );
}
