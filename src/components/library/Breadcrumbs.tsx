import { Fragment, memo } from "react";
import { ChevronRight } from "lucide-react";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import type { Crumb } from "@/lib/library/types";

type BreadcrumbsProps = {
  trail: Crumb[];
  view: string;
  onCrumb: (index: number) => void;
};

export const Breadcrumbs = memo(function Breadcrumbs({ trail, view, onCrumb }: BreadcrumbsProps) {
  const last = trail.length - 1;
  const activeKey = last >= 0 ? `${trail[last].id}-${last}` : null;
  const trailSig = trail.map((c) => `${c.id}:${c.name}`).join("/");
  const slider = useSlidingIndicator<HTMLElement>(activeKey, trailSig);

  return (
    <div className="flex min-w-0 basis-full items-center sm:basis-auto sm:flex-1">
      <nav ref={slider.containerRef} className="path-bar sliding-track" aria-label="路徑">
        <span className={slider.indicatorClassName} style={slider.indicatorStyle} aria-hidden="true" />
        {trail.map((crumb, index) => {
          const key = `${crumb.id}-${index}`;
          const here = index === last;
          return (
            <Fragment key={key}>
              {index > 0 ? (
                <ChevronRight
                  className="crumb-enter relative z-[1] size-3.5 shrink-0 text-faint/80"
                  aria-hidden="true"
                />
              ) : null}
              <button
                ref={slider.registerItem(key)}
                type="button"
                className={`path-crumb sliding-tab${here ? " is-here" : ""}${index > 0 ? " crumb-enter" : ""}`}
                data-crumb={view === "folder" ? "" : undefined}
                data-crumb-id={crumb.id}
                data-crumb-index={index}
                data-crumb-name={crumb.name}
                aria-current={here ? "page" : undefined}
                onClick={() => onCrumb(index)}
              >
                {crumb.name}
              </button>
            </Fragment>
          );
        })}
      </nav>
    </div>
  );
});
