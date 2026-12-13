"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fulfillDandelion, loadEntries } from "@/lib/garden/actions";
import { catalog, flowerTypes, isFlowerType, type FlowerType } from "@/lib/garden/catalog";
import { dayLabel, gardenOrder, growingPlant, growthLabel, plantSpec, type Entry, type GardenState, type Plant, type Written } from "@/lib/garden/model";
import { EntryCard, KindArt } from "./entry-card";
import { EntryForm } from "./entry-form";
import { Flower } from "./flower";
import { Panel } from "./panel";
import { Plot } from "./plot";
import { useGarden } from "./garden-shell";
import { Scene } from "./scene";

const go = (query: string, replace = false) => window.history[replace ? "replaceState" : "pushState"](null, "", `/garden${query}`);

/** The garden page: the lake behind it belongs to the shell; this adds the title, the panels and the flat garden where WebGPU is missing. */
export function GardenClient({ spotify }: { spotify: boolean }) {
  const garden = useGarden();
  const state = garden.state!;
  const setState = useCallback((next: (old: GardenState) => GardenState) => garden.setState((old) => old && next(old)), [garden]);
  const { refresh, world, setFocus, setOnOpen } = garden;
  const worldOn = world === "loading" || world === "ready";
  const [written, setWritten] = useState<Written | null>(null);
  const params = useSearchParams();
  const write = params.get("write");
  const type = isFlowerType(write) ? write : null;
  const plant = state.plants.find((p) => p.id === params.get("plant")) ?? null;
  const open = write !== null || !!plant;
  const opener = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setWritten(null);
    go("", true);
    requestAnimationFrame(() => opener.current?.focus());
  }, []);
  const openFrom = useCallback((query: string) => { opener.current = document.activeElement as HTMLElement; setWritten(null); go(query); }, []);
  // A tap on a flower in the lake opens it; the camera glides to the open flower, or to the one just written to.
  useEffect(() => { setOnOpen((id) => openFrom(`?plant=${id}`)); return () => setOnOpen(null); }, [setOnOpen, openFrom]);
  const focusId = plant?.id ?? written?.plant.id ?? null;
  useEffect(() => { setFocus(focusId); }, [setFocus, focusId]);
  useEffect(() => () => setFocus(null), [setFocus]);

  function onWritten(result: Written) {
    setWritten(result);
    setState((old) => ({
      ...old,
      plants: [...old.plants.filter((p) => p.id !== result.plant.id), result.plant],
      today: [...new Set([...old.today, result.entry.type_key])],
      moods: result.entry.type_key === "hydrangea" ? { ...old.moods, [result.plant.id]: result.entry.payload } : old.moods,
      entry_count: old.entry_count + 1,
    }));
    void refresh();
  }

  const plants = state.plants;
  // Oldest first, so a new plant takes the next spot and nothing else moves.
  const plotted = useMemo(
    () => [...state.plants].sort((a, b) => a.position - b.position).map((p) => ({
      key: p.id,
      spec: plantSpec(p, state.moods[p.id]),
      label: `${catalog[p.type_key].name}, ${growthLabel(p).toLowerCase()}`,
      tag: p.bloomed_at ? undefined : growthLabel(p),
      open: false,
    })),
    [state.plants, state.moods],
  );
  const shown = useMemo(() => plotted.map((p) => (p.key === plant?.id ? { ...p, open: true } : p)), [plotted, plant?.id]);
  const newest = gardenOrder(state.plants)[0];
  const growing = plants.filter((p) => !p.bloomed_at).length;
  const blooms = plants.length - growing;
  const heading = <><h1>{state.garden.name}</h1>{plants.length > 0 && <p>{[growing && `${growing} growing`, blooms && `${blooms} in bloom`].filter(Boolean).join(", ")}{state.current_streak > 1 && `. ${state.current_streak} days running`}</p>}</>;
  const empty = (
    <div className="empty">
      <Flower type="rose" seed={42} growth={1} target={5} bloomed={false} />
      <h2>Your first entry plants your first flower</h2>
      <p>Each kind of entry grows its own. Write on five different days and a rose blooms.</p>
      <button type="button" className="btn" onClick={() => openFrom("?write")}>Write your first entry</button>
    </div>
  );
  const title = written ? "Saved" : type ? catalog[type].entry : write !== null ? "What would you like to write?" : plant ? catalog[plant.type_key].name : "";

  return (
    <>
      <main id="main" className={worldOn ? "garden-over" : undefined}>
        {worldOn ? (
          <>
            <header className="world-head">{heading}</header>
            {plants.length === 0 && <div className="world-empty glass">{empty}</div>}
            {world === "loading" && <p className="world-loading" role="status">Painting your garden…</p>}
          </>
        ) : (
          <Scene heading={heading}>{plants.length === 0 ? empty : <Plot plants={shown} front={newest?.id} onOpen={(id) => openFrom(`?plant=${id}`)} />}</Scene>
        )}
      </main>
      {open && (
        <Panel title={title} peek={worldOn && !!plant && write === null && !written} onClose={close} onBack={type && !written ? () => go("?write", true) : undefined}>
          {written ? <Saved world={worldOn} written={written} mood={state.moods[written.plant.id]} onDone={close} onAnother={() => { setWritten(null); go("?write", true); }} />
            : type ? <EntryForm key={type} type={type} spotify={spotify} state={state} plant={growingPlant(state.plants, type)} onSaved={onWritten} />
            : write !== null ? <KindPicker state={state} onPick={(t) => go(`?write=${t}`)} />
            : plant ? <PlantView key={plant.id} world={worldOn} plant={plant} state={state} spotify={spotify} onWrite={() => go(`?write=${plant.type_key}`)} onPlant={(next) => setState((old) => ({ ...old, plants: old.plants.map((p) => (p.id === next.id ? next : p)) }))} onEntries={refresh} />
            : null}
        </Panel>
      )}
    </>
  );
}

function KindPicker({ state, onPick }: { state: GardenState; onPick: (type: FlowerType) => void }) {
  return (
    <ul className="kinds">
      {flowerTypes.map((type) => {
        const plant = growingPlant(state.plants, type);
        const closed = type === "moonflower" && !state.moonflower_open;
        return (
          <li key={type}>
            <button type="button" className="kind" onClick={() => onPick(type)}>
              <KindArt type={type} />
              <span style={{ color: "inherit" }}><strong>{catalog[type].entry}</strong><span>{catalog[type].name}{plant ? `, ${growthLabel(plant)}` : ""}{closed && ". Opens at 10 p.m."}</span></span>
              {state.today.includes(type) && <span className="done">Today</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Saved({ world, written: { plant, grew, bloomed }, mood, onDone, onAnother }: { world: boolean; written: Written; mood?: Record<string, string>; onDone: () => void; onAnother: () => void }) {
  const { name, target } = catalog[plant.type_key];
  const left = target - plant.growth;
  const flower = name.toLowerCase();
  return (
    <div className="stack" role="status">
      {!world && <div className={`hero${grew ? " grew" : ""}`}><Flower {...plantSpec(plant, mood)} /></div>}
      <div className="stack tight">
        <h2>{bloomed ? `Your ${flower} is in bloom` : !grew ? "Added to today" : plant.growth === 1 ? `You planted a ${flower}` : `Your ${flower} grew`}</h2>
        <p>{bloomed ? (plant.type_key === "dandelion" ? "When your intention comes true, open this flower and let the seeds go." : "It stays in your garden for good.")
          : !grew ? `A ${flower} grows once a day. Come back tomorrow and it will grow again.`
          : plant.type_key === "peony" ? `${left} more ${left === 1 ? "step" : "steps"} until it blooms.` : `${left} more ${left === 1 ? "day" : "days"} of writing until it blooms. There’s no rush.`}</p>
      </div>
      <Meter plant={plant} />
      <div className="row">
        <button type="button" className="btn" style={{ flex: "1 1 auto" }} onClick={onDone}>Back to garden</button>
        <button type="button" className="btn quiet" style={{ flex: "1 1 auto" }} onClick={onAnother}>Write something else</button>
      </div>
    </div>
  );
}

const Meter = ({ plant }: { plant: Plant }) => (
  <div className="meter" aria-hidden="true">{Array.from({ length: catalog[plant.type_key].target }, (_, i) => <i key={i} className={i < plant.growth ? "on" : ""} />)}</div>
);

function PlantView({ world, plant, state, spotify, onWrite, onPlant, onEntries }: { world: boolean; plant: Plant; state: GardenState; spotify: boolean; onWrite: () => void; onPlant: (plant: Plant) => void; onEntries: () => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (last?: Entry) => {
    const result = await loadEntries({ plantId: plant.id, before: last && { at: last.created_at, id: last.id } }).catch(() => null);
    if (!result?.ok) return setError(result?.error ?? "Entries didn’t load. Check your connection and try again.");
    setError(null);
    setEntries((old) => [...(last ? (old ?? []) : []), ...result.data.entries]);
    setMore(result.data.more);
  }, [plant.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads this plant's entries once, after opening
  useEffect(() => void load(), [load]);

  async function fulfil() {
    setBusy(true);
    const result = await fulfillDandelion(plant.id).catch(() => null);
    setBusy(false);
    if (result?.ok) onPlant(result.data);
    else setError(result?.error ?? "That didn’t go through. Try again.");
  }
  return (
    <div className="stack">
      {/* The lake shows the flower itself, close up above the panel. */}
      {!world && <div className="hero"><Flower {...plantSpec(plant, state.moods[plant.id])} /></div>}
      {plant.intention && <p><span className="soft">Your intention: </span><strong>{plant.intention}</strong></p>}
      {plant.bloomed_at ? <p>{plant.fulfilled_at ? "Your intention came true, and the seeds have flown." : `In bloom since ${new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: state.garden.time_zone }).format(new Date(plant.bloomed_at))}.`}</p>
        : <div className="stack tight"><p>{growthLabel(plant)} {plant.type_key === "peony" ? "steps" : "days"}</p><Meter plant={plant} /></div>}
      {!plant.bloomed_at && <button type="button" className="btn" onClick={onWrite}>Add an entry</button>}
      {plant.type_key === "dandelion" && plant.bloomed_at && !plant.fulfilled_at && <button type="button" className="btn" disabled={busy} onClick={() => void fulfil()}>It came true: blow the seeds</button>}
      {error && <p className="error" role="alert">{error} <button type="button" className="btn plain" onClick={() => void load()}>Reload entries</button></p>}
      {entries === null && !error && <p className="soft">Loading entries…</p>}
      {entries?.length === 0 && <p className="soft">No entries left on this flower.</p>}
      {entries && entries.length > 0 && (
        <ul>
          {entries.map((entry) => (
            <EntryCard key={entry.id} entry={entry} timeZone={state.garden.time_zone} spotify={spotify} date={dayLabel(entry.entry_day, state.garden_day)}
              onChanged={(next) => { setEntries((old) => old!.map((e) => (e.id === next.id ? next : e))); onEntries(); }}
              onDeleted={(id) => { setEntries((old) => old!.filter((e) => e.id !== id)); onEntries(); }} />
          ))}
        </ul>
      )}
      {more && entries && <button type="button" className="btn quiet" onClick={() => void load(entries.at(-1))}>Earlier entries</button>}
    </div>
  );
}
