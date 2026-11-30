import type { CarryHit, Crumb } from "@/lib/library/types";

type BreadcrumbsProps = {
  trail: Crumb[];
  view: string;
  carry: CarryHit | null;
  onCrumb: (index: number) => void;
};

export function Breadcrumbs({ trail, view, carry, onCrumb }: BreadcrumbsProps) {
  return (
    <div className="flex min-w-0 basis-full items-center gap-1 text-sm sm:basis-auto sm:flex-1">
      {trail.map((crumb, index) => (
        <button
          key={`${crumb.id}-${index}`}
          type="button"
          className={`max-w-40 truncate rounded-md px-1 ${carry?.overMode === "crumb" && carry.overIndex === index ? "bg-brass/40 text-ivory" : "text-mist"}`}
          data-crumb={view === "folder" ? "" : undefined}
          data-crumb-id={crumb.id}
          data-crumb-index={index}
          data-crumb-name={crumb.name}
          onClick={() => onCrumb(index)}
        >
          {index ? " / " : ""}
          {crumb.name}
        </button>
      ))}
    </div>
  );
}
