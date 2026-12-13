import { describe, expect, it } from "vitest";
import { projectToNdc } from "./camera";
import { bedExtent, gardenFovY, gardenPose, gardenViewProjection, panReach } from "./garden-camera";
import { bedAt, bedCountFor, spotPosition } from "./layout";

const beds = (n: number) => Array.from({ length: bedCountFor(n) }, (_, i) => bedAt(i));
const view = (w: number, h: number, n: number, pan = 0) => {
  const aspect = w / h;
  return gardenViewProjection(w, h, gardenPose({ journey: 0, pan, extent: bedExtent(beds(n)) }, aspect, gardenFovY(aspect)));
};
const onScreen = (m: Float32Array, n: number) =>
  Array.from({ length: n }, (_, i) => projectToNdc(m, spotPosition(i + 1).position)).filter((p) => p && Math.abs(p[0]) < 1 && Math.abs(p[1]) < 1).length;

describe("garden camera", () => {
  it("fits every plant on a wide screen", () => {
    for (const n of [1, 12, 24, 48]) expect(onScreen(view(1440, 900, n), n), `${n} plants`).toBe(n);
  });
  it("frames one bed closely on a phone, and can walk to every other", () => {
    expect(onScreen(view(390, 844, 12), 12)).toBe(12);
    const extent = bedExtent(beds(48));
    const reach = panReach(extent, 390 / 844);
    expect(reach).toBeGreaterThan(0);
    const seen = new Set<number>();
    for (let step = 0; step <= 8; step += 1) {
      const pan = -reach + (2 * reach * step) / 8;
      const m = view(390, 844, 48, pan);
      for (let i = 0; i < 48; i += 1) {
        const p = projectToNdc(m, spotPosition(i + 1).position);
        if (p && Math.abs(p[0]) < 1 && Math.abs(p[1]) < 1) seen.add(i);
      }
    }
    expect(seen.size).toBe(48);
  });
  it("keeps the lake in view behind the beds", () => {
    const m = view(390, 844, 12);
    const lake = projectToNdc(m, [0, -0.35, -30]);
    expect(lake && lake[1]).toBeGreaterThan(0);
    expect(lake && lake[1]).toBeLessThan(1);
  });
});
