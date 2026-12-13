"use client";
import { useState } from "react";
import { deleteEntry } from "@/lib/garden/actions";
import { catalog, peonySteps, type FlowerType } from "@/lib/garden/catalog";
import { timeLabel, type Entry } from "@/lib/garden/model";
import { moodLabel, moodPick, moodSwatches } from "@/lib/garden/moods";
import { EntryForm } from "./entry-form";
import { Flower } from "./flower";
import { MediaView } from "./media-view";
import { SongPlayer } from "./music/song-player";

export const KindArt = ({ type }: { type: FlowerType }) => (
  <span className="kind-art"><Flower crop type={type} seed={3} growth={catalog[type].target} target={catalog[type].target} bloomed /></span>
);

function Contents({ entry: { type_key: type, payload } }: { entry: Entry }) {
  const mood = type === "hydrangea" ? moodPick(payload) : null;
  return (
    <>
      {type === "daisy" && <p className="asked">{payload.question}</p>}
      {type === "peony" && <p className="asked">{peonySteps[Number(payload.step) - 1]?.name}</p>}
      {type === "cactus" && <p>You showed up.</p>}
      {mood && <div className="swatches">{moodSwatches(mood).map((m) => <i key={m.key} style={{ background: m.color }} />)}<span>{moodLabel(mood)}</span></div>}
      {type === "sunflower" && payload.path && <MediaView path={payload.path} kind="photo" alt={payload.text} />}
      {type === "bluebell" && payload.path && <MediaView path={payload.path} kind="voice" />}
      {type === "tulip" && <SongPlayer title={payload.title!} artist={payload.artist!} url={payload.url!} />}
      {(payload.text ?? payload.note) && <p className="words">{payload.text ?? payload.note}</p>}
    </>
  );
}

export function EntryCard({ entry, timeZone, spotify, onChanged, onDeleted, date }: {
  entry: Entry; timeZone: string; spotify: boolean; onChanged: (entry: Entry) => void; onDeleted: (id: string) => void;
  /** Shown before the time where entries are not already grouped by day. */ date?: string;
}) {
  const [mode, setMode] = useState<"read" | "edit" | "delete">("read");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setBusy(true);
    setError(null);
    const result = await deleteEntry(entry.id).catch(() => ({ ok: false as const, error: "That didn’t go through. Try again." }));
    setBusy(false);
    if (result.ok) onDeleted(entry.id);
    else setError(result.error);
  }
  return (
    <li className="entry">
      <div className="entry-head">
        <KindArt type={entry.type_key} />
        <div><h3>{catalog[entry.type_key].name}</h3><p className="soft small"><time dateTime={entry.created_at}>{date && `${date}, `}{timeLabel(entry.created_at, timeZone)}</time></p></div>
        {mode === "read" && (
          <div className="row" style={{ gap: 0, flexWrap: "nowrap", marginRight: "-0.5rem" }}>
            {entry.type_key !== "cactus" && <button type="button" className="btn plain" onClick={() => setMode("edit")}>Edit</button>}
            <button type="button" className="btn plain" onClick={() => setMode("delete")}>Delete</button>
          </div>
        )}
      </div>
      {mode === "edit" ? (
        <EntryForm type={entry.type_key} spotify={spotify} entry={entry} onCancel={() => setMode("read")} onSaved={(next) => { onChanged(next); setMode("read"); }} />
      ) : <Contents entry={entry} />}
      {mode === "delete" && (
        <div className="stack tight" role="group" aria-label="Delete this entry">
          <p>Delete this entry for good? Your flower keeps its growth.</p>
          <div className="row">
            <button type="button" className="btn danger" disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete entry"}</button>
            <button type="button" className="btn quiet" disabled={busy} onClick={() => setMode("read")}>Keep it</button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}
    </li>
  );
}
