/** Deterministic randomness: one flower seed gives many independent named streams. */
function mix32(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/** Both halves of a 53-bit seed matter, so close seeds still differ. */
export function seedHash(seed: number, stream: string): number {
  const safe = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % 2 ** 53 : 0;
  const lo = safe % 2 ** 32 >>> 0;
  const hi = Math.floor(safe / 2 ** 32) >>> 0;
  return mix32(mix32(lo ^ 0x9e3779b9) ^ mix32(hi + 0x7f4a7c15) ^ hashString(stream));
}
export type Random = () => number;
export function streamFor(seed: number, stream: string): Random {
  let state = seedHash(seed, stream);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
