import { describe, expect, it } from "vitest";
import { catalog, flowerTypes } from "@/lib/garden/catalog";
import { drawFlower, stageOf } from "./draw";
import { seedHash } from "./random";

describe("drawFlower", () => {
  it.each(flowerTypes)("%s draws every growth step, the same each time, without bad numbers", (type) => {
    const target = catalog[type].target;
    for (const seed of [0, 1, 2 ** 32, 2 ** 53 - 1, 987654321])
      for (let growth = 1; growth <= target; growth += 1) {
        const spec = { type, seed, growth, target, bloomed: growth === target };
        const shapes = drawFlower(spec);
        expect(shapes.length).toBeGreaterThan(2);
        expect(drawFlower(spec)).toEqual(shapes);
        expect(JSON.stringify(shapes)).not.toMatch(/NaN|Infinity|undefined/);
      }
  });
  it.each(flowerTypes)("two %s seeds look different", (type) => {
    const target = catalog[type].target;
    const at = (seed: number) => JSON.stringify(drawFlower({ type, seed, growth: target, target, bloomed: true }));
    expect(at(11)).not.toBe(at(12));
  });
  it("uses both halves of the seed", () => expect(seedHash(5, "a")).not.toBe(seedHash(5 + 2 ** 40, "a")));
  it("moves through every stage", () => {
    const stages = [1, 2, 3, 4].map((growth) => stageOf({ growth, target: 5, bloomed: false }));
    expect(new Set(stages)).toEqual(new Set(["seedling", "leafy", "bud"]));
    expect(stageOf({ growth: 5, target: 5, bloomed: true })).toBe("bloom");
  });
});
