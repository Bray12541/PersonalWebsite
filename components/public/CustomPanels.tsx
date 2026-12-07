/* eslint-disable @next/next/no-img-element */

import { SquareTerminal } from "lucide-react";

import { safeImage } from "@/lib/image-source";
import type { CustomPanel } from "@/lib/site-design";

function slug(title: string) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 24) || "panel"
  );
}

/** The owner's own panels, added in Personal Control → Customize. */
export function CustomPanels({ panels }: { panels: CustomPanel[] }) {
  return (
    <div className="dashboard-row-custom">
      {panels.map((panel) => {
        const image = panel.imageUrl ? safeImage(panel.imageUrl, "") : "";
        return (
          <section
            key={panel.id}
            id={`panel-${panel.id}`}
            className="dashboard-card motion-lift flex flex-col overflow-hidden p-5"
          >
            <div className="flex items-center gap-3">
              <span className="term-card-icon">
                <SquareTerminal className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="term-heading truncate">
                  <span aria-hidden="true" className="term-accent">
                    $
                  </span>
                  {panel.title}
                </h2>
                <p className="term-label t-hacker mt-1">{`// ${slug(panel.title)}`}</p>
              </div>
            </div>

            {image ? (
              <img
                src={image}
                alt=""
                loading="lazy"
                className="mt-4 max-h-64 w-full rounded-sm border border-[color:var(--term-line-soft)] object-cover"
              />
            ) : null}

            {panel.body ? (
              <p className="mt-4 whitespace-pre-line break-words font-mono text-[11.5px] leading-[1.8] text-[color:var(--term-body)]">
                {panel.body}
              </p>
            ) : null}

            {panel.linkUrl ? (
              <a
                href={panel.linkUrl}
                target={panel.linkUrl.startsWith("/") ? undefined : "_blank"}
                rel="noopener noreferrer"
                className="term-button mt-4 self-start"
              >
                <span aria-hidden="true" className="t-hacker">&gt;</span>
                {panel.linkLabel || "open"}
              </a>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
