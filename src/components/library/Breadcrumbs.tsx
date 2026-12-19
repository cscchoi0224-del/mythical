import type { CarryHit, Crumb } from "@/lib/library/types";

type BreadcrumbsProps = {
  trail: Crumb[];
  view: string;
  carry: CarryHit | null;
  onCrumb: (index: number) => void;
};

export function Breadcrumbs({ trail, view, carry, onCrumb }: BreadcrumbsProps) {
  const last = trail.length - 1;
  return (
    <div className="flex min-w-0 basis-full items-center sm:basis-auto sm:flex-1">
      <div className="path-bar" aria-label="路徑">
      {trail.map((crumb, index) => {
        const here = index === last;
        const drop = carry?.overMode === "crumb" && carry.overIndex === index;
        return (
          <button
            key={`${crumb.id}-${index}`}
            type="button"
            className={`path-crumb${here ? " is-here" : ""}${drop ? " is-drop" : ""}`}
            data-crumb={view === "folder" ? "" : undefined}
            data-crumb-id={crumb.id}
            data-crumb-index={index}
            data-crumb-name={crumb.name}
            aria-current={here ? "page" : undefined}
            onClick={() => onCrumb(index)}
          >
            {crumb.name}
          </button>
        );
      })}
      </div>
    </div>
  );
}
