"use client";
export default function AppError({ retry }: { retry: () => void }) {
  return <main id="main" className="page"><div className="stack"><h1>Your garden didn’t load</h1><p>Nothing is lost. Check your connection and try again.</p><p><button type="button" className="btn" onClick={() => retry()}>Try again</button></p></div></main>;
}
