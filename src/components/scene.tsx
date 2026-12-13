import type { ReactNode } from "react";

/** Sky, sun and distant hills, with the garden plot standing on the meadow. */
export function Scene({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  return (
    <div className="scene">
      <header className="sky">
        <span className="sun" aria-hidden="true" />
        {heading}
      </header>
      <div className="stage">
        <svg className="far" viewBox="0 0 400 90" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 52Q60 8 130 36T268 26T400 46V90H0Z" />
        </svg>
        {children}
      </div>
    </div>
  );
}
