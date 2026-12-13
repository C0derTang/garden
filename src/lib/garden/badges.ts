import { flowerTypes } from "./catalog";
import type { GardenState } from "./model";

export type Badge = { id: string; name: string; how: string; progress: number; target: number; earned: boolean };

/** Badges are worked out from the garden itself, so there is nothing to keep in step. */
export function badges(state: Pick<GardenState, "plants" | "entry_count" | "days_written" | "longest_streak">): Badge[] {
  const blooms = state.plants.filter((p) => p.bloomed_at);
  const kinds = (list: typeof blooms) => new Set(list.map((p) => p.type_key)).size;
  const bloomed = (type: string) => blooms.filter((p) => p.type_key === type).length;
  const rows: [string, string, string, number, number][] = [
    ["first-seed", "First seed", "Write your first entry", state.entry_count, 1],
    ["first-bloom", "First bloom", "Grow a flower all the way", blooms.length, 1],
    ["week", "A week running", "Write 7 days in a row", state.longest_streak, 7],
    ["month", "A month running", "Write 30 days in a row", state.longest_streak, 30],
    ["hundred-days", "Hundred days", "Write on 100 different days", state.days_written, 100],
    ["ten-blooms", "Full bed", "Have 10 flowers in bloom", blooms.length, 10],
    ["fifty-blooms", "Meadow", "Have 50 flowers in bloom", blooms.length, 50],
    ["every-seed", "One of everything", "Plant all 13 kinds", kinds(state.plants), flowerTypes.length],
    ["every-bloom", "Botanist", "Bloom all 13 kinds", kinds(blooms), flowerTypes.length],
    ["wish", "Wish come true", "Fulfill a dandelion’s intention", state.plants.filter((p) => p.fulfilled_at).length, 1],
    ["goal", "Finisher", "Take a peony’s goal through all four steps", bloomed("peony"), 1],
    ["grateful", "Grateful", "Bloom 5 marigolds", bloomed("marigold"), 5],
  ];
  return rows.map(([id, name, how, value, target]) => ({ id, name, how, target, progress: Math.min(value, target), earned: value >= target }));
}
