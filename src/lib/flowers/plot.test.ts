import { describe, expect, it } from "vitest";
import { facing, frame, plotRadius, project, spot } from "./plot";

describe("garden plot", () => {
  it("gives each plant a fixed spot that newer plants never move", () => {
    expect(spot(3, 42)).toEqual(spot(3, 42));
    const radius = plotRadius(40);
    for (let i = 0; i < 40; i += 1) {
      const { x, z } = spot(i, i * 7);
      expect(Math.hypot(x, z)).toBeLessThan(radius - 0.5);
    }
  });
  it("keeps plants apart", () => {
    const spots = Array.from({ length: 60 }, (_, i) => spot(i, i));
    let closest = Infinity;
    for (const a of spots) for (const b of spots) if (a !== b) closest = Math.min(closest, Math.hypot(a.x - b.x, a.z - b.z));
    expect(closest).toBeGreaterThan(0.35);
  });
  it("draws nearer plants larger and lower", () => {
    const near = project({ x: 0, z: 1 }, 0, 3), far = project({ x: 0, z: -1 }, 0, 3);
    expect(near.k).toBeGreaterThan(far.k);
    expect(near.sy).toBeGreaterThan(far.sy);
    expect(near.depth).toBeGreaterThan(far.depth);
  });
  it("turns a chosen plant to the front", () => {
    const s = spot(9, 1);
    const p = project(s, facing(s), 4);
    expect(p.depth).toBeGreaterThan(Math.hypot(s.x, s.z) * 0.9);
  });
  it("fits every plant inside the picture at any angle", () => {
    const radius = plotRadius(30), box = frame(radius);
    for (let a = 0; a < 6.3; a += 0.4)
      for (let i = 0; i < 30; i += 1) {
        const p = project(spot(i, i), a, radius);
        expect(p.sx).toBeGreaterThan(box.x);
        expect(p.sx).toBeLessThan(box.x + box.w);
        expect(p.sy).toBeLessThan(box.y + box.h);
      }
  });
});
