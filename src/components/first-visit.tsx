"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { openGarden } from "@/lib/garden/actions";

/** Makes the garden with the time zone only the browser knows. */
export function FirstVisit() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const open = useCallback(() => openGarden(Intl.DateTimeFormat().resolvedOptions().timeZone).then((r) => (r.ok ? router.refresh() : setError(r.error))), [router]);
  useEffect(() => void open(), [open]);
  return (
    <main id="main" className="page">
      {error ? (
        <div className="stack" role="alert"><p>{error}</p><button type="button" className="btn" onClick={() => { setError(null); void open(); }}>Try again</button></div>
      ) : <p role="status">Preparing your garden…</p>}
    </main>
  );
}
