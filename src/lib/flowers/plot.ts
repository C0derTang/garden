/**
 * The garden as a round plot seen from above and in front: plants sit on a
 * sunflower spiral in ground units, then turn and project into the picture.
 * Pure, so the server and browser draw the same scene.
 */
import { streamFor } from "./random";

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const SPREAD = 0.6; // ground units between neighbours, roughly
/** How flat the plot looks: 1 is straight down, 0 edge-on. */
export const TILT = 0.48;
/** A flower's width and height in ground units at the plot's centre. */
export const FLOWER_W = 1.3;
export const FLOWER_H = FLOWER_W * (204 / 120);
export const SOIL = 0.7;

export type Spot = { x: number; z: number };

/** Plant i of n (oldest first) on the spiral, nudged by its own seed. */
export function spot(i: number, seed: number): Spot {
  const r = SPREAD * Math.sqrt(i + 0.5);
  const a = i * GOLDEN;
  const random = streamFor(seed, "plot");
  const jitter = SPREAD * 0.22;
  return { x: r * Math.cos(a) + (random() - 0.5) * jitter, z: r * Math.sin(a) + (random() - 0.5) * jitter };
}
export const plotRadius = (n: number) => Math.max(2.2, SPREAD * Math.sqrt(n + 0.5) + 0.9);

export type Projected = { sx: number; sy: number; k: number; depth: number };
/** Turns a ground point by `angle` and projects it. Larger depth is nearer. */
export function project({ x, z }: Spot, angle: number, radius: number): Projected {
  const c = Math.cos(angle), s = Math.sin(angle);
  const X = x * c - z * s, Z = x * s + z * c;
  const k = (4 * radius) / (4 * radius - Z);
  return { sx: X * k, sy: Z * k * TILT, k, depth: Z };
}

/** The picture's box, the same at every angle because the plot is round. */
export function frame(radius: number) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < 96; i += 1) {
    const a = (i / 96) * 2 * Math.PI;
    const edge = project({ x: radius * Math.cos(a), z: radius * Math.sin(a) }, 0, radius);
    const inner = project({ x: (radius - 0.8) * Math.cos(a), z: (radius - 0.8) * Math.sin(a) }, 0, radius);
    minX = Math.min(minX, edge.sx);
    maxX = Math.max(maxX, edge.sx);
    minY = Math.min(minY, inner.sy - FLOWER_H * inner.k * 0.97);
    maxY = Math.max(maxY, edge.sy + SOIL * edge.k);
  }
  const pad = 0.25;
  return { x: minX - pad, y: minY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
}

/** The angle that brings a spot to the front, a little off-centre. */
export const facing = ({ x, z }: Spot) => Math.PI / 2 - Math.atan2(z, x) + 0.35;

/** The plot's rim as a closed path, for the top (lift 0) or the soil's base. */
export function rim(radius: number, angle: number, lift = 0) {
  return Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI;
    const p = project({ x: radius * Math.cos(a), z: radius * Math.sin(a) }, angle, radius);
    return [p.sx, p.sy + lift * p.k] as const;
  });
}
