"use client";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { Plant, SharedGarden } from "@/lib/garden/model";
import { Plot } from "./plot";
import { Scene } from "./scene";
import { GardenWorld } from "./world/garden-world";
import { catalog } from "@/lib/garden/catalog";

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A shared garden: the same painted lake, to look at only. Its sky follows the visitor's clock. */
export function SharedWorld({ garden, heading }: { garden: SharedGarden; heading: ReactNode }) {
  const timeZone = useSyncExternalStore(() => () => {}, zone, () => "UTC");
  // Plants arrive in planting order, which is their spot order.
  const plants = useMemo(
    (): Plant[] => garden.plants.map((p, i) => ({
      id: String(i), type_key: p.type_key, position: i + 1, seed: p.seed, growth: p.growth,
      planted_at: "", bloomed_at: p.bloomed ? "bloomed" : null, intention: null, fulfilled_at: null,
    })),
    [garden.plants],
  );
  const flat = (
    <Scene heading={heading}>
      {plants.length === 0 ? <p className="empty">Nothing planted yet.</p> : (
        <Plot plants={plants.map((p) => ({ key: p.id, spec: { type: p.type_key, seed: p.seed, growth: p.growth, target: catalog[p.type_key].target, bloomed: !!p.bloomed_at }, label: `${catalog[p.type_key].name}${p.bloomed_at ? " in bloom" : ", growing"}` }))} />
      )}
    </Scene>
  );
  return <GardenWorld plants={plants} timeZone={timeZone} moods={{}} openId={null} heading={heading} fallback={flat} />;
}
