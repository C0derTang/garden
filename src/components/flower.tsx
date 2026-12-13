import { drawFlower, type FlowerSpec } from "@/lib/flowers/draw";
import type { FlowerType } from "@/lib/garden/catalog";

/** x, y and size of the square that frames each bloom, for seed 3. */
const heads: Record<FlowerType, [number, number, number]> = {
  rose: [26, 49, 72], marigold: [29, 79, 68], snapdragon: [24, 49, 76], daisy: [26, 55, 72], hydrangea: [25, 69, 72], sunflower: [27, 24, 72], bluebell: [30, 68, 74],
  tulip: [28, 60, 68], cactus: [10, 64, 100], "forget-me-not": [20, 98, 84], dandelion: [26, 55, 74], peony: [28, 72, 72], moonflower: [26, 48, 72],
};

/** Decorative unless given a label. Scales to its container's width. */
export function Flower({ label, className, crop, ...spec }: FlowerSpec & { label?: string; className?: string; /** Frames the head only. */ crop?: boolean }) {
  return (
    <svg className={className} viewBox={crop ? `${heads[spec.type].join(" ")} ${heads[spec.type][2]}` : "0 0 120 204"} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {drawFlower(spec).map((shape, i) => (
        <path key={i} d={shape.d} fill={shape.fill ?? "none"} stroke={shape.stroke} strokeWidth={shape.width} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}
