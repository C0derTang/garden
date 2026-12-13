import type { ReactNode } from "react";

/** Sky, sun and terraces. Children are the plants, one grid cell each. */
export function Scene({ heading, children, rows }: { heading: ReactNode; children: ReactNode; rows: number }) {
  return (
    <div className="scene">
      <header className="sky">
        <span className="sun" aria-hidden="true" />
        {heading}
        <svg className="far" viewBox="0 0 400 90" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 52Q60 8 130 36T268 26T400 46V90H0Z" />
        </svg>
      </header>
      <div className="field-beds">
        <div className="terraces" aria-hidden="true">
          {Array.from({ length: Math.min(rows, 400) }, (_, i) => <i key={i} style={{ top: `calc(var(--bed) * ${i} + var(--bed) * 0.62)` }} />)}
        </div>
        {children}
      </div>
    </div>
  );
}
