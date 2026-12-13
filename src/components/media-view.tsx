"use client";
import { useEffect, useState } from "react";
import { stopVoicePlayback } from "@/lib/media/use-voice-recorder";
import { privateUrl } from "@/lib/media/photo";

/** The person's own photo or voice memo, through a short-lived private link. */
export function MediaView({ path, kind, alt }: { path: string; kind: "photo" | "voice"; alt?: string }) {
  const [attempt, setAttempt] = useState(0);
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    privateUrl(path).then((value) => live && setUrl(value), () => live && setUrl(null));
    return () => { live = false; };
  }, [path, attempt]);
  if (url === undefined) return <p className="soft small">Loading…</p>;
  if (url === null)
    return <p className="small">This {kind === "photo" ? "photo" : "memo"} didn’t load. <button type="button" className="btn plain" onClick={() => { setUrl(undefined); setAttempt(attempt + 1); }}>Try again</button></p>;
  return kind === "photo" ? (
    // Private signed links must not pass through the image optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    <img className="photo" src={url} alt={alt || "Your photo"} loading="lazy" onError={() => setUrl(null)} />
  ) : (
    <audio controls preload="metadata" src={url} data-garden-voice onPlay={(event) => stopVoicePlayback(event.currentTarget)} onError={() => setUrl(null)} />
  );
}
