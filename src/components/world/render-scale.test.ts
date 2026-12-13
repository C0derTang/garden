import { describe, expect, it } from "vitest";

import { worldRenderScale } from "./render-scale";

const phone = { width: 390, height: 844 };

describe("worldRenderScale", () => {
  it("limits the internal density of a touch phone in either orientation", () => {
    for (const screen of [phone, { width: 844, height: 390 }]) {
      const scale = worldRenderScale([screen.width * 2, screen.height * 2], 2, screen, true);
      expect(scale).toBe(0.625);
      expect(scale * 2).toBe(1.25);
    }
    // A smaller visible canvas (browser chrome) retains the same CSS brush scale.
    expect(worldRenderScale([780, 1320], 2, phone, true)).toBe(0.625);
    expect(worldRenderScale([585, 1266], 1.5, phone, true)).toBeCloseTo(1.25 / 1.5);
  });

  it("never enlarges low-density or texture-limited surfaces", () => {
    for (const dpr of [0.5, 1, 1.25]) {
      expect(worldRenderScale([390 * dpr, 844 * dpr], dpr, phone, true)).toBe(1);
    }
  });

  it("keeps desktop and tablet quality even in narrow windows", () => {
    const size = [780, 1688] as const;
    expect(worldRenderScale(size, 2, phone, false)).toBe(1);
    expect(worldRenderScale(size, 2, { width: 768, height: 1024 }, true)).toBe(1);
    expect(worldRenderScale(size, 2, undefined, true)).toBe(1);
  });

  it("retains the original area ceiling even if the display reports a small screen", () => {
    for (const coarse of [false, true]) {
      expect(worldRenderScale([3000, 2000], 2, phone, coarse)).toBe(Math.sqrt(1_900_000 / 6_000_000));
    }
  });
});
