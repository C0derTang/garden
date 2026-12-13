import { catalog, isFlowerType, type FlowerType } from "./catalog";
import { moodPick, moodSwatches } from "./moods";

export type Plant = {
  id: string;
  type_key: FlowerType;
  position: number;
  seed: number;
  growth: number;
  planted_at: string;
  bloomed_at: string | null;
  intention: string | null;
  fulfilled_at: string | null;
};
export type Entry = {
  id: string;
  plant_id: string;
  type_key: FlowerType;
  entry_day: string;
  payload: Record<string, string>;
  created_at: string;
  updated_at: string;
};
export type GardenState = {
  garden: { user_id: string; name: string; time_zone: string; share_token: string | null; created_at: string };
  garden_day: string;
  next_rollover_at: string;
  moonflower_open: boolean;
  plants: Plant[];
  /** Kinds of entry already written today. */
  today: FlowerType[];
  /** Latest mood per hydrangea. */
  moods: Record<string, Record<string, string>>;
  entry_count: number;
  days_written: number;
  current_streak: number;
  longest_streak: number;
};
export type Written = { entry: Entry; plant: Plant; grew: boolean; bloomed: boolean };
export type SharedGarden = { name: string; plants: { type_key: FlowerType; seed: number; growth: number; bloomed: boolean }[] };
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export const growingPlant = (plants: readonly Plant[], type: FlowerType) => plants.find((p) => p.type_key === type && !p.bloomed_at) ?? null;

/** What to draw for a plant. */
export function plantSpec(plant: Plant, mood?: Record<string, string>) {
  const pick = plant.type_key === "hydrangea" && mood ? moodPick(mood) : null;
  return {
    type: plant.type_key,
    seed: plant.seed,
    growth: plant.growth,
    target: catalog[plant.type_key].target,
    bloomed: !!plant.bloomed_at,
    fulfilled: !!plant.fulfilled_at,
    colors: pick ? moodSwatches(pick).map((m) => m.color) : undefined,
  };
}

/** "3 of 5" in words the flower understands. */
export function growthLabel(plant: Pick<Plant, "type_key" | "growth" | "bloomed_at" | "fulfilled_at">): string {
  if (plant.fulfilled_at) return "Wish come true";
  if (plant.bloomed_at) return "In bloom";
  return `${plant.growth} of ${catalog[plant.type_key].target}`;
}

/** Growing plants first, then blooms, newest first in each. */
export function gardenOrder(plants: readonly Plant[]): Plant[] {
  return [...plants].sort((a, b) => Number(!!a.bloomed_at) - Number(!!b.bloomed_at) || b.position - a.position);
}

export function parseShared(value: unknown): SharedGarden | null {
  if (!value || typeof value !== "object") return null;
  const { name, plants } = value as { name?: unknown; plants?: unknown };
  if (typeof name !== "string" || !Array.isArray(plants)) return null;
  return { name, plants: plants.filter((p) => isFlowerType(p?.type_key)) };
}

/** A garden day ("2026-12-12") as words, without shifting it through a time zone. */
export function dayLabel(day: string, today: string): string {
  const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
  const ago = Math.round((at(today) - at(day)) / 86_400_000);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }) }).format(at(day));
}
export const timeLabel = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(iso));
