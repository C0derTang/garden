import { draw, geometry, type GeometryOptions, type Gpu } from "vgpu";
import { expect, it, vi } from "vitest";
import { createStrokeBatch } from "./stroke-batch";
import type { WorldShadow } from "../world-layer";

vi.mock("vgpu", () => ({ geometry: vi.fn(() => ({})), draw: vi.fn() }));
vi.mock("./stroke.wgsl?import", () => ({ default: {} }));
vi.mock("./stroke-shadow.wgsl?import", () => ({ default: {} }));

it("shares ten ribbon corners while preserving every lit and shadow triangle", () => {
  createStrokeBatch({} as Gpu, [{
    kind: 1, origin: [0, 0, 0], axis: [0, 1, 0], normal: [0, 0, 1],
    width: 1, bend: 0.1, seed: 0, color: [1, 1, 1], extra: 0,
  }], { shadow: {} as WorldShadow, castShadows: true });

  expect(geometry).toHaveBeenCalledOnce();
  const mesh = vi.mocked(geometry).mock.results[0]!.value;
  expect(draw).toHaveBeenCalledTimes(2);
  for (const [, options] of vi.mocked(draw).mock.calls) expect(options.geometry).toBe(mesh);

  const { indices } = vi.mocked(geometry).mock.calls[0]![1] as GeometryOptions;
  expect(indices).toHaveLength(24);
  expect(new Set(indices).size).toBe(10);
  // Decode the indexed (u, v) pairs as in expandStroke. Compare each corner
  // to the original ordered triangles, including both shared edges.
  const corners = Array.from(indices!, i => [Math.floor(i / 2) / 4, i % 2 ? 1 : -1]);
  for (let segment = 0; segment < 4; segment++) {
    const a = segment / 4;
    const b = (segment + 1) / 4;
    expect(corners.slice(segment * 6, segment * 6 + 6)).toEqual([
      [a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1],
    ]);
  }
});
