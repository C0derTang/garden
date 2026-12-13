import { describe, expect, it } from "vitest";

import { FramePressure } from "./frame-pressure";

function draw(pressure: FramePressure, count: number, ...intervals: number[]) {
  let changes = 0;
  for (let i = 0; i < count; ++i) {
    if (pressure.sample(intervals[i % intervals.length]!)) ++changes;
  }
  return changes;
}

describe("FramePressure", () => {
  it("leaves steady refresh rates and a jittery 30 Hz cap alone", () => {
    const pressure = new FramePressure();
    for (const fps of [120, 60, 48, 40, 30]) draw(pressure, 300, 1 / fps);
    draw(pressure, 600, 0.029, 0.035, 0.036);
    expect(pressure.reduced).toBe(false);
  });

  it("ignores startup delays, isolated hitches and a single bad window", () => {
    const pressure = new FramePressure();
    draw(pressure, 16, 1 / 16);
    for (let i = 0; i < 10; ++i) {
      draw(pressure, 30, 1 / 30);
      draw(pressure, 1, 0.2);
    }
    draw(pressure, 16, 1 / 16);
    draw(pressure, 300, 1 / 60);
    expect(pressure.reduced).toBe(false);
  });

  it("responds once to sustained slow or uneven rendering and stays put", () => {
    for (const intervals of [[1 / 25], [0.12], [1 / 60, 1 / 30]]) {
      const pressure = new FramePressure();
      expect(draw(pressure, 180, ...intervals)).toBe(1);
      pressure.resetSamples();
      expect(draw(pressure, 600, 1 / 60)).toBe(0);
      expect(draw(pressure, 180, ...intervals)).toBe(0);
      expect(pressure.reduced).toBe(true);
      expect(new FramePressure().reduced).toBe(false);
    }
  });

  it("discards partial evidence across interruptions", () => {
    const pressure = new FramePressure();
    for (const gap of [0, -1, NaN, Infinity, 0.5]) {
      draw(pressure, 40, 1 / 16);
      pressure.sample(gap);
    }
    draw(pressure, 40, 1 / 16);
    pressure.resetSamples();
    draw(pressure, 40, 1 / 16);
    expect(pressure.reduced).toBe(false);
    expect(draw(pressure, 24, 1 / 16)).toBe(1);
  });
});
