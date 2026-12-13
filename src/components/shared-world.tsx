"use client";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Plant, SharedGarden } from "@/lib/garden/model";
import { catalog, type FlowerType } from "@/lib/garden/catalog";
import { Plot } from "./plot";
import { Scene } from "./scene";
import { GardenWorld, type WorldStatus } from "./world/garden-world";

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const useZone = () => useSyncExternalStore(() => () => {}, zone, () => "UTC");

/** A lake to look at, with a title over its sky; the flat garden where WebGPU is missing. */
function LookOnly({ plants, heading, label, children }: { plants: Plant[]; heading: ReactNode; label: string; children?: ReactNode }) {
  const timeZone = useZone();
  const [status, setStatus] = useState<WorldStatus>("loading");
  if (status === "unsupported" || status === "failed") {
    return (
      <Scene heading={heading}>
        {plants.length > 0 && <Plot plants={plants.map((p) => ({ key: p.id, spec: { type: p.type_key, seed: p.seed, growth: p.growth, target: catalog[p.type_key].target, bloomed: !!p.bloomed_at }, label: `${catalog[p.type_key].name}${p.bloomed_at ? " in bloom" : ", growing"}` }))} />}
        {children}
      </Scene>
    );
  }
  return (
    <>
      <div className="backdrop"><GardenWorld plants={plants} timeZone={timeZone} moods={{}} focusId={null} onStatus={setStatus} label={label} /></div>
      <div className="lake-over">
        <header className="world-head">{heading}</header>
        {children}
      </div>
    </>
  );
}

/** A shared garden: the same painted lake, to look at only. Its sky follows the visitor's clock. */
export function SharedWorld({ garden, heading }: { garden: SharedGarden; heading: ReactNode }) {
  // Plants arrive in planting order, which is their spot order.
  const plants = useMemo(
    (): Plant[] => garden.plants.map((p, i) => ({
      id: String(i), type_key: p.type_key, position: i + 1, seed: p.seed, growth: p.growth,
      planted_at: "", bloomed_at: p.bloomed ? "bloomed" : null, intention: null, fulfilled_at: null,
    })),
    [garden.plants],
  );
  return <LookOnly plants={plants} heading={heading} label="A shared garden">{plants.length === 0 && <p className="world-loading">Nothing planted yet.</p>}</LookOnly>;
}

const SAMPLE: [FlowerType, number][] = [["rose", 11], ["sunflower", 4], ["hydrangea", 7], ["tulip", 19], ["daisy", 3], ["bluebell", 8], ["peony", 5], ["marigold", 21], ["snapdragon", 2], ["forget-me-not", 9], ["moonflower", 6]];  // One bed's worth, short of full: a full bed opens the next one, empty.

/** The landing page's lake: a garden in full bloom, as yours could be. */
export function SampleWorld({ children }: { children: ReactNode }) {
  const plants = useMemo((): Plant[] => SAMPLE.map(([type, seed], i) => ({
    id: `sample-${i}`, type_key: type, position: i + 1, seed, growth: catalog[type].target,
    planted_at: "", bloomed_at: "bloomed", intention: null, fulfilled_at: null,
  })), []);
  return <LookOnly plants={plants} heading={null} label="A sample garden">{children}</LookOnly>;
}
