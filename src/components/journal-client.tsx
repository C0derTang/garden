"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { loadEntries } from "@/lib/garden/actions";
import { catalog, flowerTypes } from "@/lib/garden/catalog";
import { dayLabel, type Entry } from "@/lib/garden/model";
import { EntryCard } from "./entry-card";

export function JournalClient({ initial, today, timeZone, spotify }: { initial: { entries: Entry[]; more: boolean }; today: string; timeZone: string; spotify: boolean }) {
  const [{ entries, more }, setPage] = useState(initial);
  const [type, setType] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  async function load(kind: string, last?: Entry) {
    const id = ++request.current;
    setBusy(true);
    const result = await loadEntries({ type: kind, before: last && { at: last.created_at, id: last.id } }).catch(() => null);
    if (id !== request.current) return;
    setBusy(false);
    if (!result?.ok) return setError(result?.error ?? "Entries didn’t load. Check your connection and try again.");
    setError(null);
    setPage((old) => ({ entries: last ? [...old.entries, ...result.data.entries] : result.data.entries, more: result.data.more }));
  }
  const days = new Map<string, Entry[]>();
  for (const entry of entries) days.set(entry.entry_day, [...(days.get(entry.entry_day) ?? []), entry]);

  return (
    <>
      <header className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
        <h1 style={{ flex: "none" }}>Journal</h1>
        <label style={{ minWidth: 0, flex: "0 1 15rem" }}><span className="sr">Show</span>
          <select className="input" style={{ width: "100%", maxWidth: "15rem" }} value={type} onChange={(e) => { setType(e.target.value); void load(e.target.value); }}>
            <option value="">All entries</option>
            {flowerTypes.map((t) => <option key={t} value={t}>{catalog[t].entry}</option>)}
          </select>
        </label>
      </header>
      <div aria-busy={busy}>
        {entries.length === 0 && !busy && !error && (type ? <p>Nothing of this kind yet.</p> : <div className="stack"><p>Everything you write will be here, newest first.</p><p><Link className="btn" href="/garden?write">Write your first entry</Link></p></div>)}
        {[...days].map(([day, list]) => (
          <section key={day} aria-labelledby={`day-${day}`}>
            <h2 className="day" id={`day-${day}`}>{dayLabel(day, today)}</h2>
            <ul>{list.map((entry) => (
              <EntryCard key={entry.id} entry={entry} timeZone={timeZone} spotify={spotify}
                onChanged={(next) => setPage((old) => ({ ...old, entries: old.entries.map((e) => (e.id === next.id ? next : e)) }))}
                onDeleted={(id) => setPage((old) => ({ ...old, entries: old.entries.filter((e) => e.id !== id) }))} />
            ))}</ul>
          </section>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        {more && <button type="button" className="btn quiet wide" disabled={busy} onClick={() => void load(type, entries.at(-1))}>{busy ? "Loading…" : "Earlier entries"}</button>}
      </div>
    </>
  );
}
