import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { badges } from "./badges";
import { catalog, flowerTypes } from "./catalog";
import { dayLabel, gardenOrder, growingPlant, growthLabel, parseShared, type Plant } from "./model";
import { questionFor, questions } from "./questions";

const plant = (over: Partial<Plant>): Plant => ({ id: "1", type_key: "rose", position: 1, seed: 1, growth: 1, planted_at: "", bloomed_at: null, intention: null, fulfilled_at: null, ...over });

it("uses the same bloom targets as the database", () => {
  const sql = readFileSync("db/migrations/0001_journal.sql", "utf8");
  for (const type of flowerTypes) expect(sql, type).toMatch(new RegExp(`'${type}',\\s*${catalog[type].target}\\b`));
});

describe("question of the day", () => {
  it("has 100 different questions the database will accept", () => {
    expect(questions).toHaveLength(100);
    expect(new Set(questions).size).toBe(100);
    for (const q of questions) {
      expect(q.endsWith("?") || q.endsWith("."), q).toBe(true);
      expect(q.length).toBeLessThanOrEqual(300);
    }
  });
  it("speaks to one person, not a couple", () => {
    for (const q of questions) expect(q).not.toMatch(/\b(partner|us|we|our|together|each other|relationship|date night)\b/i);
  });
  it("changes daily and does not repeat within 100 days", () => {
    const day = (i: number) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
    expect(new Set(Array.from({ length: 100 }, (_, i) => questionFor(day(i)))).size).toBe(100);
    expect(questionFor(day(100))).toBe(questionFor(day(0)));
  });
});

it("labels days without drifting across time zones", () => {
  expect(dayLabel("2026-12-12", "2026-12-12")).toBe("Today");
  expect(dayLabel("2026-12-31", "2027-01-01")).toBe("Yesterday");
  expect(dayLabel("2026-12-08", "2026-12-12")).toBe("Tuesday, December 8");
  expect(dayLabel("2025-12-08", "2026-12-12")).toContain("2025");
});

it("puts growing plants first and finds the one to write on", () => {
  const list = [plant({ id: "a", position: 3, bloomed_at: "x" }), plant({ id: "b", position: 1 }), plant({ id: "c", position: 2, type_key: "tulip" })];
  expect(gardenOrder(list).map((p) => p.id)).toEqual(["c", "b", "a"]);
  expect(growingPlant(list, "rose")?.id).toBe("b");
  expect(growingPlant(list, "daisy")).toBeNull();
  expect(growthLabel(list[1]!)).toBe("1 of 5");
});

it("earns badges from the garden alone", () => {
  const none = badges({ plants: [], entry_count: 0, days_written: 0, longest_streak: 0 });
  expect(none.some((b) => b.earned)).toBe(false);
  expect(new Set(none.map((b) => b.id)).size).toBe(none.length);
  const all = badges({
    plants: flowerTypes.flatMap((type_key, i) => Array.from({ length: 5 }, (_, j) => plant({ id: `${i}-${j}`, type_key, bloomed_at: "x", fulfilled_at: type_key === "dandelion" ? "x" : null }))),
    entry_count: 400, days_written: 100, longest_streak: 30,
  });
  expect(all.filter((b) => !b.earned)).toEqual([]);
  expect(all.every((b) => b.progress === b.target)).toBe(true);
});

it("drops plants it cannot draw from a shared garden", () => {
  expect(parseShared(null)).toBeNull();
  expect(parseShared({ name: "A", plants: [{ type_key: "rose", seed: 1, growth: 1, bloomed: false }, { type_key: "weed" }, null] })?.plants).toHaveLength(1);
});
