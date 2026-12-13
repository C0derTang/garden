"use client";
import { useState } from "react";
import { parseSongLink } from "@/lib/music/song-link";

/** Nothing loads from Spotify until it is asked for. */
export function SongPlayer({ title, artist, url }: { title: string; artist: string; url: string }) {
  const [open, setOpen] = useState(false);
  const link = parseSongLink(url);
  return (
    <div className="song">
      <div><h3>{title}</h3><p className="soft">{artist}</p></div>
      {open && link.kind === "spotify" && (
        <iframe src={link.embedUrl} title={`Spotify player: ${title}, ${artist}`} height="152" loading="lazy" allow="encrypted-media; fullscreen; picture-in-picture" referrerPolicy="no-referrer" />
      )}
      <div className="row">
        {link.kind === "spotify" && <button type="button" className="btn quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close player" : "Play here"}</button>}
        {link.kind !== "invalid" && <a href={link.originalUrl} target="_blank" rel="noopener noreferrer">Open song<span className="sr"> in a new tab</span></a>}
      </div>
    </div>
  );
}
