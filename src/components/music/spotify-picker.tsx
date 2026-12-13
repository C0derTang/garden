"use client";
import { useEffect, useRef, useState } from "react";
import type { SpotifyPage, SpotifyTrack } from "@/lib/music/spotify-types";

/** Searches only when asked. The caller hides this where Spotify is not set up. */
export function SpotifyPicker({ onChoose }: { onChoose: (track: SpotifyTrack) => void }) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SpotifyPage | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | string>("idle");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const q = query.trim();
  const ready = Array.from(q).length >= 2 && Array.from(q).length <= 100;

  async function search() {
    if (!ready) return;
    active.current?.abort();
    const controller = (active.current = new AbortController());
    const timeout = setTimeout(() => controller.abort(), 12000);
    setStatus("loading");
    setResult(null);
    try {
      const response = await fetch(`/api/music/search?${new URLSearchParams({ q, page: "0" })}`, { cache: "no-store", signal: controller.signal });
      const body = await response.json();
      if (active.current !== controller) return;
      if (!response.ok || !Array.isArray(body.tracks)) throw new Error("search");
      setResult(body);
      setStatus(body.tracks.length ? "idle" : "No songs found. Try other words, or fill in the song yourself.");
    } catch {
      if (active.current === controller) setStatus("Spotify search isn’t answering. Fill in the song yourself, or try again.");
    } finally {
      clearTimeout(timeout);
    }
  }
  return (
    <div className="stack tight">
      <label className="field">
        Find a song on Spotify
        <input className="input" type="search" enterKeyHint="search" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
      </label>
      <button type="button" className="btn quiet" disabled={!ready || status === "loading"} onClick={() => void search()}>{status === "loading" ? "Searching…" : "Search"}</button>
      <p role="status" className="small">{status === "idle" || status === "loading" ? "" : status}</p>
      {result && (
        <ul>
          {result.tracks.filter((t) => t.selectable).slice(0, 6).map((track) => (
            <li className="track" key={track.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {track.image ? <img src={track.image} alt="" width="48" height="48" loading="lazy" referrerPolicy="no-referrer" /> : <span />}
              <span><strong>{track.title}</strong><br /><span className="soft small">{track.artist}</span></span>
              <button type="button" className="btn plain" aria-label={`Choose ${track.title} by ${track.artist}`} onClick={() => { setResult(null); onChoose(track); }}>Choose</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
