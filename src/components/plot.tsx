"use client";
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { streamFor } from "@/lib/flowers/random";
import { facing, FLOWER_W, frame, plotRadius, project, rim, SOIL, spot } from "@/lib/flowers/plot";
import type { FlowerSpec } from "@/lib/flowers/draw";
import { Flower } from "./flower";

export type PlotPlant = { key: string; spec: FlowerSpec; label: string; tag?: string; open?: boolean };
const Still = memo(Flower);

/**
 * The whole garden on one round plot. Drag sideways, or use the turn buttons,
 * to walk around it. Plants are buttons when `onOpen` is given.
 */
export function Plot({ plants, onOpen, front }: { plants: readonly PlotPlant[]; onOpen?: (key: string) => void; /** A plant to face on arrival. */ front?: string }) {
  const radius = plotRadius(plants.length);
  const box = useMemo(() => frame(radius), [radius]);
  const spots = useMemo(() => plants.map((p, i) => spot(i, p.spec.seed)), [plants]);
  const start = useMemo(() => {
    const i = plants.findIndex((p) => p.key === front);
    return i >= 0 ? facing(spots[i]!) : 0.5;
    // Only the first arrival chooses the view; later plants must not swing it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [angle, setAngle] = useState(start);
  const drag = useRef<{ x: number; from: number; moved: boolean; id: number } | null>(null);
  const tween = useRef(0);
  useEffect(() => () => cancelAnimationFrame(tween.current), []);

  function turn(by: number) {
    cancelAnimationFrame(tween.current);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = angle, began = performance.now();
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - began) / 450);
      setAngle(from + by * (1 - (1 - t) ** 3));
      if (t < 1) tween.current = requestAnimationFrame(step);
    };
    tween.current = requestAnimationFrame(step);
  }
  const down = (e: PointerEvent) => { cancelAnimationFrame(tween.current); drag.current = { x: e.clientX, from: angle, moved: false, id: e.pointerId }; };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId); }
    if (d.moved) setAngle(d.from - dx * (5 / e.currentTarget.clientWidth));
  };
  const up = () => setTimeout(() => (drag.current = null));
  const keys = (e: KeyboardEvent) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); turn(e.key === "ArrowLeft" ? 0.5 : -0.5); } };

  const placed = plants.map((plant, i) => ({ plant, ...project(spots[i]!, angle, radius) }));
  const pct = (v: number, o: number, size: number) => `${((v - o) / size) * 100}%`;
  const top = rim(radius, angle), base = rim(radius, angle, SOIL);
  // The soil shows between the rim's leftmost and rightmost points, in front.
  const left = top.reduce((m, p, i) => (p[0] < top[m]![0] ? i : m), 0), right = top.reduce((m, p, i) => (p[0] > top[m]![0] ? i : m), 0);
  const frontArc = (pts: typeof top) => { const out = []; for (let i = right; ; i = (i + 1) % pts.length) { out.push(pts[i]!); if (i === left) break; } return out; };
  const side = [...frontArc(top), ...frontArc(base).reverse()];
  const path = (pts: readonly (readonly [number, number])[]) => `M${pts.map(([x, y]) => `${x.toFixed(3)} ${y.toFixed(3)}`).join("L")}Z`;
  const tufts = useMemo(() => {
    const random = streamFor(plants.length + 7, "tufts");
    return Array.from({ length: Math.min(90, 14 + plants.length * 2) }, () => {
      const r = (radius - 0.35) * Math.sqrt(random()), a = random() * 2 * Math.PI;
      return { x: r * Math.cos(a), z: r * Math.sin(a), kind: random() };
    });
  }, [plants.length, radius]);

  return (
    <div className="plot-wrap">
      <div
        className="plot"
        style={{ aspectRatio: `${box.w} / ${box.h}`, minWidth: `${Math.round(Math.min(1400, 58 * radius))}px` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClickCapture={(e) => { if (drag.current?.moved) { e.preventDefault(); e.stopPropagation(); } }}
        onKeyDown={keys}
      >
        <svg className="plot-ground" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} aria-hidden="true">
          <ellipse className="plot-shadow" cx={0} cy={(top.reduce((m, p) => Math.max(m, p[1]), 0) + SOIL) * 0.92} rx={radius * 1.05} ry={radius * 0.16} />
          <path className="plot-soil" d={path(side)} />
          <path className="plot-strata" d={path(frontArc(rim(radius, angle, SOIL * 0.45)))} fill="none" />
          <path className="plot-grass" d={path(top)} />
          <path className="plot-lip" d={path(rim(radius - 0.12, angle))} fill="none" />
          {tufts.map((t, i) => {
            const p = project(t, angle, radius), s = 0.09 * p.k;
            return t.kind < 0.8
              ? <path key={i} className="plot-tuft" d={`M${p.sx - s} ${p.sy}q${s * 0.4} ${-s * 1.6} ${s * 0.2} ${-s * 2.4}M${p.sx} ${p.sy}l0 ${-s * 2.8}M${p.sx + s} ${p.sy}q${-s * 0.4} ${-s * 1.6} ${-s * 0.2} ${-s * 2.4}`} />
              : <ellipse key={i} className="plot-pebble" cx={p.sx} cy={p.sy} rx={s * 1.3} ry={s * 0.7} />;
          })}
          {placed.map(({ plant, sx, sy, k }) => <ellipse key={plant.key} className="plot-shade" cx={sx} cy={sy} rx={0.42 * k} ry={0.42 * k * 0.42} />)}
        </svg>
        {placed.map(({ plant, sx, sy, k, depth }) => {
          const style = { left: pct(sx, box.x, box.w), top: pct(sy, box.y, box.h), width: pct(FLOWER_W * k, 0, box.w), zIndex: Math.round((depth + radius) * 20) + 1, animationDelay: `${-(plant.spec.seed % 5000) / 1000}s` };
          const inner = <span className="sway"><Still {...plant.spec} /></span>;
          return onOpen
            ? <button type="button" key={plant.key} className="plot-plant" style={style} aria-label={plant.label} aria-expanded={plant.open} onClick={() => onOpen(plant.key)}>{inner}</button>
            : <div key={plant.key} className="plot-plant" style={style} role="img" aria-label={plant.label}>{inner}</div>;
        })}
        {/* Above every flower, so a plant in front never hides how far one behind has grown. */}
        {placed.map(({ plant, sx, sy }) => plant.tag && (
          <span key={plant.key} className="tag plot-tag" aria-hidden="true" style={{ left: pct(sx, box.x, box.w), top: pct(sy, box.y, box.h) }}>{plant.tag}</span>
        ))}
      </div>
      {plants.length > 0 && (
        <div className="plot-turn">
          <button type="button" className="icon-btn" aria-label="Turn the garden left" onClick={() => turn(0.6)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5" /></svg>
          </button>
          <span className="small">Drag to turn</span>
          <button type="button" className="icon-btn" aria-label="Turn the garden right" onClick={() => turn(-0.6)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4.5h-4.5" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}
