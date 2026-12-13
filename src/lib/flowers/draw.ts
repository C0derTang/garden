/**
 * Draws a flower as flat SVG shapes. Pure and deterministic: the same seed
 * always gives the same plant, on the server and in the browser, and a plant
 * keeps its lean, colour and petal count as it grows.
 *
 * The box is 120 wide and 200 tall with the soil line at y = 200.
 */
import type { FlowerType } from "@/lib/garden/catalog";
import { streamFor, type Random } from "./random";

export type Shape = { d: string; fill?: string; stroke?: string; width?: number };
export type Stage = "seedling" | "leafy" | "bud" | "bloom";
export type FlowerSpec = {
  type: FlowerType;
  seed: number;
  growth: number;
  target: number;
  bloomed: boolean;
  /** Hydrangea colours from the latest mood. */
  colors?: readonly string[];
  /** A dandelion whose intention came true: its seeds have flown. */
  fulfilled?: boolean;
};
type Tones = readonly [deep: string, main: string, light: string];
type Point = readonly [number, number];

export function stageOf({ growth, target, bloomed }: Pick<FlowerSpec, "growth" | "target" | "bloomed">): Stage {
  if (bloomed) return "bloom";
  const t = growth / target;
  return t < 0.34 ? "seedling" : t < 0.67 ? "leafy" : "bud";
}

const palettes: Record<FlowerType, readonly Tones[]> = {
  rose: [["#a81f3d", "#dd3f5b", "#f58a96"], ["#c2506b", "#f08aa0", "#fcc6cf"], ["#c9762f", "#f4a45c", "#fdd3a4"], ["#b9a37c", "#f6ead2", "#fffaf0"]],
  marigold: [["#c8560b", "#f28a16", "#ffc044"], ["#b8380f", "#e8601c", "#ffa13c"], ["#cf8a05", "#f8bd1e", "#ffe27a"]],
  snapdragon: [["#a42a66", "#de5b95", "#f9b0cc"], ["#c24a2a", "#f3835a", "#fdc99a"], ["#7c3f9e", "#ad74cf", "#dcbcf0"], ["#c79a1d", "#f7d24c", "#fff0ae"]],
  daisy: [["#b9c9d6", "#ffffff", "#ffffff"], ["#d9a9bb", "#fff1f5", "#ffffff"]],
  hydrangea: [["#3f67b5", "#6f9be0", "#b3cef5"], ["#8a4fa8", "#b987d6", "#e2c5f1"], ["#c2527f", "#ec8bb0", "#fbcbdd"], ["#3b8f8d", "#74c4bd", "#c0e9e2"]],
  sunflower: [["#d88407", "#fbb917", "#ffdc5e"], ["#b9540e", "#ec8a1a", "#ffc252"]],
  bluebell: [["#3b4aa8", "#6676d9", "#a9b5f5"], ["#6a3fa6", "#9270d1", "#c9b4ee"]],
  tulip: [["#b3262b", "#e64a43", "#ff9c86"], ["#c27a0c", "#f6b62e", "#ffe08a"], ["#8b2d78", "#c15aae", "#ecaadd"], ["#c8557a", "#f59ab2", "#ffd3dc"]],
  cactus: [["#1f6b52", "#37946f", "#7cc79b"], ["#3f7338", "#669f4e", "#a9cf83"]],
  "forget-me-not": [["#2f76b8", "#62aae6", "#b5dafa"], ["#5565c0", "#8d9eea", "#ccd5fb"]],
  dandelion: [["#d09a06", "#fbcf23", "#ffec85"]],
  peony: [["#bf3f74", "#ef85ac", "#fdc6d8"], ["#c8687a", "#f9b3b9", "#ffe1e0"], ["#9c1f4b", "#d64576", "#f391b0"], ["#c5b394", "#fbf1e2", "#ffffff"]],
  moonflower: [["#9fb0d8", "#f3f4ff", "#ffffff"], ["#a794cf", "#ece4fb", "#ffffff"]],
};
/** The colour that stands for a flower in lists and labels. */
export const flowerColor = (type: FlowerType) => palettes[type][0]![type === "daisy" || type === "moonflower" ? 0 : 1];

const TAU = Math.PI * 2;
const n = (v: number) => (Math.round(v * 10) / 10).toString();
const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
const polar = (x: number, y: number, r: number, a: number): Point => [x + Math.sin(a) * r, y - Math.cos(a) * r];
const between = (r: Random, lo: number, hi: number) => lo + r() * (hi - lo);

function circle(x: number, y: number, r: number): string {
  return `M${p(x - r, y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;
}
/** A petal from (x, y) pointing along `a` (0 is up). `tip` 0 is round, 1 is pointed. */
function petal(x: number, y: number, a: number, length: number, width: number, tip = 0.2): string {
  const at = (along: number, side: number): Point => [
    x + Math.sin(a) * along + Math.cos(a) * side,
    y - Math.cos(a) * along + Math.sin(a) * side,
  ];
  const w = width / 2;
  const far = length * (1 - tip * 0.35);
  const k = w * (1 - tip);
  const c = (u: Point, v: Point, e: Point) => `C${p(...u)} ${p(...v)} ${p(...e)}`;
  return `M${p(x, y)}${c(at(length * 0.2, -w), at(far * 0.55, -w * 1.15), at(far * 0.82, -w * 0.8 * (1 - tip * 0.4)))}${c(at(length, -k * 0.7), at(length, -k * 0.35), at(length, 0))}${c(at(length, k * 0.35), at(length, k * 0.7), at(far * 0.82, w * 0.8 * (1 - tip * 0.4)))}${c(at(far * 0.55, w * 1.15), at(length * 0.2, w), [x, y])}Z`;
}

const greens: readonly Tones[] = [["#256b43", "#3f9159", "#79bd7d"], ["#3a6f35", "#5b9748", "#98c471"], ["#1f6958", "#378f76", "#78c0a3"]];

type Stem = { d: string; at: (t: number) => Point; angle: (t: number) => number; top: Point };
function stem(height: number, lean: number, bend: number): Stem {
  const a: Point = [60, 200], b: Point = [60 + bend, 200 - height * 0.5], c: Point = [60 + lean, 200 - height];
  return {
    d: `M${p(...a)}Q${p(...b)} ${p(...c)}`,
    at: (t) => [0, 1].map((i) => (1 - t) ** 2 * a[i]! + 2 * (1 - t) * t * b[i]! + t * t * c[i]!) as unknown as Point,
    angle: (t) => {
      const dx = 2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]);
      const dy = 2 * (1 - t) * (b[1] - a[1]) + 2 * t * (c[1] - b[1]);
      return Math.atan2(dx, -dy);
    },
    top: c,
  };
}

/** Full height, leaf shape and leaf count for each stalked flower. */
const habits: Record<Exclude<FlowerType, "cactus">, { height: number; leaf: [length: number, width: number, tip: number]; leaves: number; basal?: boolean }> = {
  rose: { height: 128, leaf: [24, 15, 0.6], leaves: 4 },
  marigold: { height: 98, leaf: [24, 9, 0.8], leaves: 5 },
  snapdragon: { height: 96, leaf: [26, 8, 0.9], leaves: 5 },
  daisy: { height: 122, leaf: [26, 9, 0.5], leaves: 3, basal: true },
  hydrangea: { height: 100, leaf: [36, 24, 0.7], leaves: 4 },
  sunflower: { height: 146, leaf: [36, 24, 0.8], leaves: 4 },
  bluebell: { height: 126, leaf: [62, 9, 0.9], leaves: 4, basal: true },
  tulip: { height: 116, leaf: [72, 17, 0.9], leaves: 3, basal: true },
  "forget-me-not": { height: 78, leaf: [26, 10, 0.5], leaves: 5 },
  dandelion: { height: 116, leaf: [42, 13, 0.8], leaves: 5, basal: true },
  peony: { height: 100, leaf: [34, 15, 0.8], leaves: 4 },
  moonflower: { height: 124, leaf: [26, 25, 0.7], leaves: 5 },
};

function ring(out: Shape[], x: number, y: number, count: number, length: number, width: number, tip: number, fill: string, edge: string, r: Random, turn = 0, wobble = 0.08) {
  let d = "";
  for (let i = 0; i < count; i += 1) d += petal(x, y, turn + (i / count) * TAU + between(r, -wobble, wobble), length * between(r, 0.92, 1.05), width, tip);
  out.push({ d, fill, stroke: edge, width: 0.8 });
}

function floret(x: number, y: number, size: number, petals: number, turn: number): string {
  let d = "";
  for (let i = 0; i < petals; i += 1) d += petal(x, y, turn + (i / petals) * TAU, size, size * 0.95, 0);
  return d;
}

type Head = (out: Shape[], x: number, y: number, t: Tones, r: Random, green: Tones, spec: FlowerSpec, stalk: Stem) => void;

const heads: Record<Exclude<FlowerType, "cactus">, Head> = {
  rose(out, x, y, t, r, g) {
    ring(out, x, y + 6, 5, 27, 10, 0.9, g[1], g[0], r, Math.PI / 5);
    ring(out, x, y, 5, 29, 30, 0, t[1], t[0], r, between(r, 0, 1));
    ring(out, x, y, 5, 22, 24, 0, t[2], t[0], r, between(r, 0, 1));
    ring(out, x, y, 4, 15, 18, 0, t[1], t[0], r, between(r, 0, 1));
    out.push({ d: circle(x, y, 7.5), fill: t[0] });
    const s = between(r, 0, TAU);
    let d = `M${p(...polar(x, y, 1, s))}`;
    for (let i = 1; i <= 14; i += 1) d += `L${p(...polar(x, y, 1 + i * 0.42, s + i * 0.75))}`;
    out.push({ d, stroke: t[2], width: 1.4 });
  },
  marigold(out, x, y, t, r) {
    const turn = r();
    ring(out, x, y, 15, 27, 11, 0, t[1], t[0], r, turn, 0.12);
    ring(out, x, y, 13, 21, 10, 0, t[2], t[0], r, turn + 0.2, 0.12);
    ring(out, x, y, 11, 15, 8, 0, t[1], t[0], r, turn + 0.5, 0.12);
    ring(out, x, y, 8, 9, 6, 0, t[2], t[0], r, turn, 0.12);
    out.push({ d: circle(x, y, 2.6), fill: t[0] });
  },
  snapdragon(out, x, y, t, r, g) {
    out.push({ d: `M${p(x, y + 6)}L${p(x, y - 52)}`, stroke: g[1], width: 3 });
    const rows = 8;
    // From the tip down, so open florets overlap the buds above them.
    for (let i = rows - 1; i >= 0; i -= 1) {
      const size = 6 + (1 - i / rows) * 8;
      const cy = y + 14 - i * 9.6;
      const order = i % 2 ? [-0.85, 0.85] : [-1.05, 1.05, 0];
      for (const side of i >= rows - 2 ? [0] : order) {
        const fx = x + side * size * 0.72 + between(r, -0.8, 0.8);
        out.push({ d: petal(fx, cy + 4, side * 0.4, size * 1.2, size * 1.25, 0), fill: t[1], stroke: t[0], width: 0.8 });
        if (i < 5) out.push({ d: petal(fx, cy, Math.PI - side * 0.5, size * 0.85, size * 1.2, 0), fill: t[2], stroke: t[0], width: 0.8 });
      }
    }
  },
  daisy(out, x, y, t, r) {
    const count = Math.round(between(r, 15, 21));
    ring(out, x, y, count, 29, 8, 0.1, t[1], t[0], r, r(), 0.05);
    out.push({ d: circle(x, y, 9), fill: "#f6b81f", stroke: "#cf8608", width: 0.9 }, { d: circle(x - 2, y - 2.4, 4.6), fill: "#ffd55c" });
  },
  hydrangea(out, x, y, t, r, _g, spec) {
    const colors = spec.colors?.length ? spec.colors : [t[1], t[2], t[1]];
    out.push({ d: circle(x, y, 27), fill: spec.colors?.[0] ?? t[0] }, { d: circle(x, y, 27), fill: "#16324a22" });
    for (let i = 0; i < 30; i += 1) {
      const a = i * 2.39996;
      const [fx, fy] = polar(x, y, 29 * Math.sqrt((i + 0.5) / 30), a);
      const fill = colors[Math.floor(r() * colors.length)]!;
      out.push({ d: floret(fx, fy, between(r, 6.4, 7.8), 4, r() * 2), fill, stroke: "#ffffff88", width: 0.7 }, { d: circle(fx, fy, 1.3), fill: "#fffbe0" });
    }
  },
  sunflower(out, x, y, t, r) {
    const count = Math.round(between(r, 16, 20));
    ring(out, x, y, count, 37, 12, 0.85, t[1], t[0], r, 0.1, 0.06);
    ring(out, x, y, count, 31, 10, 0.85, t[2], t[0], r, 0.1 + Math.PI / count, 0.06);
    out.push({ d: circle(x, y, 15), fill: "#4c2a16" });
    let dots = "";
    for (let i = 4; i < 46; i += 1) dots += circle(...polar(x, y, 13.4 * Math.sqrt(i / 46), i * 2.39996), 0.9);
    out.push({ d: dots, fill: "#a5682f" });
  },
  bluebell(out, x, y, t, r, g, _spec, stalk) {
    const side = stalk.top[0] >= 60 ? -1 : 1;
    const tip: Point = [x + side * 40, y + 12];
    out.push({ d: `M${p(x, y)}Q${p(x + side * 18, y - 24)} ${p(...tip)}`, stroke: g[1], width: 2.6 });
    for (let i = 0; i < 5; i += 1) {
      const k = i / 4;
      const bx = x + side * (2 * k * (1 - k) * 18 + k * k * 40), by = y - 2 * k * (1 - k) * 24 + k * k * 12;
      const s = between(r, 0.92, 1.08) * (1.12 - k * 0.35);
      const w = 7 * s, h = 20 * s, top = by + 5;
      out.push(
        { d: `M${p(bx, by)}L${p(bx, top + 2)}`, stroke: g[1], width: 1.4 },
        { d: `M${p(bx - w * 0.5, top)}C${p(bx - w, top + h * 0.5)} ${p(bx - w * 0.8, top + h * 0.7)} ${p(bx - w * 1.3, top + h)}L${p(bx - w * 0.45, top + h * 0.84)}L${p(bx, top + h * 1.06)}L${p(bx + w * 0.45, top + h * 0.84)}L${p(bx + w * 1.3, top + h)}C${p(bx + w * 0.8, top + h * 0.7)} ${p(bx + w, top + h * 0.5)} ${p(bx + w * 0.5, top)}Q${p(bx, top - 5 * s)} ${p(bx - w * 0.5, top)}Z`, fill: t[i % 2 ? 1 : 2], stroke: t[0], width: 0.9 },
      );
    }
  },
  tulip(out, x, y, t, r) {
    const s = between(r, 0.94, 1.08);
    const base = y + 18;
    out.push(
      { d: petal(x, base, -0.3, 47 * s, 22, 0.75) + petal(x, base, 0.3, 47 * s, 22, 0.75), fill: t[0] },
      { d: petal(x - 2, base, -0.2, 43 * s, 27, 0.7), fill: t[1], stroke: t[0], width: 0.8 },
      { d: petal(x + 2, base, 0.2, 43 * s, 27, 0.7), fill: t[1], stroke: t[0], width: 0.8 },
      { d: petal(x, base + 1, between(r, -0.05, 0.05), 40 * s, 25, 0.6), fill: t[2], stroke: t[0], width: 0.8 },
    );
  },
  "forget-me-not"(out, x, y, t, r, g) {
    const tips: Point[] = [[0, -12], [-19, -5], [19, -7], [-11, 9], [12, 10], [-29, 11], [29, 9], [0, 2]];
    out.push({ d: tips.map(([dx, dy]) => `M${p(x, y + 26)}Q${p(x + dx * 0.4, y + 14)} ${p(x + dx, y + dy)}`).join(""), stroke: g[1], width: 1.7 });
    for (const [dx, dy] of tips) {
      const fx = x + dx + between(r, -2, 2), fy = y + dy + between(r, -2, 2);
      out.push({ d: floret(fx, fy, between(r, 8.2, 10), 5, r()), fill: t[1], stroke: t[0], width: 0.8 }, { d: circle(fx, fy, 2.9), fill: "#ffffff" }, { d: circle(fx, fy, 1.9), fill: "#f9c22b" });
    }
  },
  dandelion(out, x, y, _t, r, g, spec) {
    const left = spec.fulfilled ? 7 : 46;
    const spokes: string[] = [], tufts: string[] = [];
    for (let i = 0; i < left; i += 1) {
      const a = i * 2.39996 + (spec.fulfilled ? r() : 0);
      const reach = spec.fulfilled ? between(r, 24, 31) : 31 * Math.sqrt((i + 6) / 52);
      const [tx, ty] = polar(x, y, reach, a);
      spokes.push(`M${p(...polar(x, y, 4, a))}L${p(tx, ty)}`);
      for (const k of [-0.8, -0.4, 0, 0.4, 0.8]) tufts.push(`M${p(tx, ty)}L${p(...polar(tx, ty, 5, a + k))}`);
    }
    if (!spec.fulfilled) out.push({ d: circle(x, y, 33), fill: "#ffffff55" });
    out.push({ d: spokes.join(""), stroke: "#a8b8ae", width: 0.6 }, { d: tufts.join(""), stroke: "#ffffff", width: 0.9 }, { d: circle(x, y, 4.6), fill: "#a08a58", stroke: g[0], width: 0.6 });
  },
  peony(out, x, y, t, r) {
    ring(out, x, y + 2, 8, 33, 24, 0, t[1], t[0], r, r(), 0.15);
    ring(out, x, y + 1, 8, 26, 20, 0, t[2], t[0], r, r(), 0.15);
    ring(out, x, y, 7, 19, 17, 0, t[1], t[0], r, r(), 0.2);
    ring(out, x, y, 6, 12, 13, 0, t[2], t[0], r, r(), 0.2);
    let d = "";
    for (let i = 0; i < 7; i += 1) d += circle(...polar(x, y, between(r, 1, 5), i * 2.4), 1.3);
    out.push({ d, fill: "#f3b72b" });
  },
  moonflower(out, x, y, t, r, g) {
    const turn = r();
    let edge = "";
    for (let i = 0; i < 5; i += 1) {
      const a = turn + (i / 5) * TAU, b = turn + ((i + 1) / 5) * TAU;
      edge += `${i ? "" : `M${p(...polar(x, y, 31, a))}`}C${p(...polar(x, y, 37, a + 0.35))} ${p(...polar(x, y, 37, b - 0.35))} ${p(...polar(x, y, 31, b))}`;
    }
    out.push({ d: `${edge}Z`, fill: t[1], stroke: t[0], width: 1 });
    let star = "";
    for (let i = 0; i < 5; i += 1) star += petal(x, y, turn + (i / 5) * TAU, 30, 9, 1);
    out.push({ d: star, fill: t[0] + "66" }, { d: circle(x, y, 5.4), fill: "#f7e39a", stroke: g[2], width: 1 });
  },
};

function bud(out: Shape[], type: FlowerType, x: number, y: number, a: number, t: Tones, g: Tones) {
  const big = type === "peony" || type === "sunflower" || type === "hydrangea";
  const size = big ? 24 : type === "tulip" ? 34 : 21;
  const width = big ? 23 : 15;
  if (type === "forget-me-not" || type === "snapdragon" || type === "bluebell") {
    for (const [dx, dy] of [[0, -10], [-7, 0], [7, -2], [-3, 9], [5, 8]]) out.push({ d: petal(x + dx!, y + dy!, dx! * 0.07, 11, 8, 0.4), fill: t[1], stroke: g[0], width: 0.8 });
    return;
  }
  out.push(
    { d: petal(x, y, a, size, width, 0.5), fill: type === "moonflower" || type === "daisy" ? t[0] : t[1], stroke: t[0], width: 0.8 },
    { d: petal(x, y + 1, a - 0.42, size * 0.68, width * 0.6, 0.9) + petal(x, y + 1, a + 0.42, size * 0.68, width * 0.6, 0.9), fill: g[1], stroke: g[0], width: 0.8 },
  );
}

function cactus(out: Shape[], spec: FlowerSpec, t: Tones, r: Random) {
  const k = spec.bloomed ? 1 : 0.3 + 0.62 * (spec.growth / spec.target);
  const body = (x: number, base: number, w: number, h: number) => {
    const top = base - h, q = w / 2;
    out.push({ d: `M${p(x - q * 0.82, base)}C${p(x - q * 1.12, base - h * 0.5)} ${p(x - q, top)} ${p(x, top)}C${p(x + q, top)} ${p(x + q * 1.12, base - h * 0.5)} ${p(x + q * 0.82, base)}Z`, fill: t[1], stroke: t[0], width: 1 });
    let ribs = "", spines = "";
    for (const s of [-0.5, 0, 0.5]) {
      ribs += `M${p(x + s * q * 1.5, base - 2)}Q${p(x + s * q * 1.8, base - h * 0.55)} ${p(x + s * q * 0.7, top + h * 0.08)}`;
      for (let y = base - 12; y > top + 10; y -= 13) spines += `M${p(x + s * q * 1.6 - 3, y - 2)}l6 4m0 -4l-6 4`;
    }
    out.push({ d: ribs, stroke: t[0], width: 1.1 }, { d: spines, stroke: "#fdf6d8", width: 1 });
    return top;
  };
  const side = r() < 0.5 ? -1 : 1;
  const arms = k > 0.6;
  if (arms) {
    body(60 + side * 31 * k, 178, 18 * k, 46 * k);
    out.push({ d: `M${p(60 + side * 18 * k, 172)}L${p(60 + side * 31 * k, 174)}`, stroke: t[1], width: 10 * k });
  }
  const top = body(60, 200, 44 * k * between(r, 0.92, 1.08), 112 * k);
  if (spec.bloomed) {
    const pink: Tones = r() < 0.6 ? ["#b92c69", "#f0609b", "#ffb3d0"] : ["#c9560f", "#ff9a3c", "#ffd793"];
    for (const [x, y, s] of [[60, top + 1, 1], [60 + side * 31, 133, 0.62]] as const) {
      ring(out, x, y, 8, 17 * s, 9 * s, 0.7, pink[1], pink[0], r, 0, 0.05);
      ring(out, x, y, 7, 11 * s, 7 * s, 0.7, pink[2], pink[0], r, 0.3, 0.05);
      out.push({ d: circle(x, y, 3.2 * s), fill: "#ffe06b" });
    }
  }
}

export function drawFlower(spec: FlowerSpec): Shape[] {
  const out: Shape[] = [];
  const body = streamFor(spec.seed, "body"), head = streamFor(spec.seed, "head"), color = streamFor(spec.seed, "color");
  const options = palettes[spec.type];
  const tones = options[Math.floor(color() * options.length)]!;
  const green = greens[Math.floor(color() * greens.length)]!;
  if (spec.type === "cactus") {
    cactus(out, spec, tones, body);
    return out;
  }
  const habit = habits[spec.type];
  const stage = stageOf(spec);
  const t = spec.bloomed ? 1 : Math.min(1, spec.growth / spec.target);
  const tall = habit.height * between(body, 0.9, 1.06);
  const height = stage === "bloom" ? tall : 44 + (tall - 44) * t * 0.85;
  const lean = (spec.type === "bluebell" ? -Math.sign(body() - 0.5) * 12 : between(body, -9, 9)) * (height / tall), bend = between(body, -13, 13) * (height / tall);
  const stalk = stem(height, lean, bend);
  const scale = stage === "seedling" ? 0.85 : stage === "leafy" ? 0.95 : 1;
  const [length, width, tip] = habit.leaf;
  const count = stage === "seedling" ? 2 : habit.leaves;

  if (spec.type === "moonflower" && stage !== "seedling") {
    const [a, b] = [stalk.at(0.35), stalk.at(0.7)];
    out.push({ d: `M${p(...a)}q16 -4 15 -15q-1 -8 -8 -5M${p(...b)}q-15 -3 -15 -13q1 -7 7 -4`, stroke: green[2], width: 1.4 });
  }
  const leaves: Shape[] = [];
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 ? 1 : -1;
    const at = habit.basal ? 0.02 : 0.16 + (i / Math.max(count, 1)) * 0.62;
    const [x, y] = stalk.at(at);
    const upright = habit.basal && length > 50;
    const a = side * (upright ? between(body, 0.16, 0.4) : between(body, 0.85, 1.2));
    const size = scale * between(body, 0.86, 1.1) * (habit.basal ? 1 - i * 0.08 : 1 - i * 0.07);
    leaves.push({ d: petal(x, habit.basal ? 200 : y, a, length * size, width * size, tip), fill: green[i % 2 ? 1 : 2], stroke: green[0], width: 0.9 });
    const vein = polar(x, habit.basal ? 200 : y, length * size * 0.8, a);
    leaves.push({ d: `M${p(x, habit.basal ? 200 : y)}L${p(...vein)}`, stroke: green[0], width: 0.7 });
  }
  out.push(...leaves, { d: stalk.d, stroke: green[1], width: spec.type === "sunflower" || spec.type === "peony" ? 5 : 3.4 });

  const [x, y] = stalk.top;
  if (stage === "bloom") heads[spec.type](out, x, y, tones, head, green, spec, stalk);
  else if (stage === "bud") bud(out, spec.type, x, y + 3, stalk.angle(1), tones, green);
  else out.push({ d: petal(x, y + 2, stalk.angle(1) - 0.35, 13 * scale + 3, 7, 0.7) + petal(x, y + 2, stalk.angle(1) + 0.35, 13 * scale + 3, 7, 0.7), fill: green[2], stroke: green[0], width: 0.8 });
  return out;
}
