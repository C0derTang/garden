"use client";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { projectToNdc } from "@/lib/world/camera";
import { spotCapacityFor, spotPosition } from "@/lib/world/layout";
import { catalog } from "@/lib/garden/catalog";
import { growthLabel, type Plant } from "@/lib/garden/model";
import { moodPick, moodSwatches } from "@/lib/garden/moods";
import type { FlowerLayer, WorldFlower } from "./flowers/flower-layer";
import type { WorldRenderer, WorldSceneState, WorldView } from "./renderer";

export type WorldStatus = "loading" | "ready" | "unsupported" | "failed";

/** What the world draws for a plant: its stored spot, seed and share of growth. */
export function worldFlower(plant: Plant, mood?: Record<string, string>): WorldFlower {
  const target = catalog[plant.type_key].target;
  const pick = plant.type_key === "hydrangea" && mood ? moodPick(mood) : null;
  return {
    id: plant.id,
    position: spotPosition(plant.position).position,
    spec: {
      type: plant.type_key,
      seed: plant.seed,
      growth: plant.bloomed_at ? 1 : Math.min(0.999, plant.growth / target),
      ...(pick ? { moodColors: moodSwatches(pick).map((m) => m.color) } : {}),
      // A bloomed dandelion holds its seed puff until its intention comes true.
      puff: plant.type_key === "dandelion" && !!plant.bloomed_at && !plant.fulfilled_at,
    },
  };
}

type Props = {
  plants: readonly Plant[];
  timeZone: string;
  moods: Record<string, Record<string, string>>;
  /** The plant the camera glides to. */
  focusId: string | null;
  /** Leave out for a garden that can only be looked at. */
  onOpen?: (id: string) => void;
  /** The plant to start beside. */
  homeId?: string;
  onStatus?: (status: WorldStatus) => void;
  /** Behind another page: the last frame stays, nothing moves and nothing takes a tap. */
  paused?: boolean;
  /** Names the garden for screen readers. */
  label?: string;
};

/**
 * The painted lakeside garden, filling its container. The renderer and its
 * shaders load after the page, so the first paint never waits for them. When
 * WebGPU is missing or stops it renders nothing and reports it; the page shows
 * the flat garden instead.
 */
export function GardenWorld({ homeId, plants, timeZone, moods, focusId, onOpen, onStatus, paused = false, label = "Your garden" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef(new Map<string, HTMLElement>());
  const renderer = useRef<WorldRenderer | null>(null);
  const [layer, setLayer] = useState<FlowerLayer | null>(null);
  // Decided in the browser only: the server (Node has its own navigator) always renders "loading".
  const [status, setStatus] = useState<WorldStatus>("loading");
  const onOpenRef = useRef(onOpen);
  useEffect(() => { onOpenRef.current = onOpen; }, [onOpen]);
  useEffect(() => onStatus?.(status), [status, onStatus]);

  const flowers = useMemo(() => plants.map((p) => worldFlower(p, moods[p.id])), [plants, moods]);
  const anchorsRef = useRef<Map<string, { position: [number, number, number]; height: number }>>(new Map());
  const reduced = useReducedMotion();

  // Imported with the layer, so the page's first bundle stays small.
  const anchors = useMemo(() => (layer ? layerModule!.worldFlowerAnchors(flowers) : []), [layer, flowers]);
  useEffect(() => {
    anchorsRef.current = new Map(anchors.map((a) => [a.id, { position: a.position as [number, number, number], height: a.height ?? 1 }]));
  }, [anchors]);
  const scene = useMemo((): WorldSceneState | null => {
    if (!layer) return null;
    const focus = focusId ? anchors.find((a) => a.id === focusId) : undefined;
    return {
      spotCapacity: spotCapacityFor(plants.map((p) => p.position)),
      plantingTargets: false,
      occupiedSpots: plants.map((p) => p.position),
      flowers: anchors,
      layers: [layer],
      time: null,
      timeZone,
      reducedMotion: reduced,
      paused,
      home: homeId ? anchors.find((a) => a.id === homeId)?.position[0] : undefined,
      focus: focus ? { position: focus.position, height: focus.height ?? 1 } : null,
    };
  }, [layer, anchors, plants, focusId, reduced, timeZone, homeId, paused]);
  const sceneRef = useRef(scene);
  useEffect(() => { sceneRef.current = scene; }, [scene]);

  // A dandelion whose intention just came true lets its seeds go before its golden head shows.
  const waiting = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!layer) return;
    const now = new Set(plants.filter((p) => p.type_key === "dandelion" && p.bloomed_at && !p.fulfilled_at).map((p) => p.id));
    for (const id of waiting.current ?? []) if (!now.has(id) && plants.some((p) => p.id === id && p.fulfilled_at)) layer.blowSeeds(id);
    waiting.current = now;
    layer.setFlowers(flowers);
  }, [layer, flowers, plants]);
  useEffect(() => { if (scene) renderer.current?.update(scene); }, [scene]);

  // Load the flower layer, then start the renderer once.
  useEffect(() => {
    let cancelled = false;
    if (!("gpu" in navigator)) {
      queueMicrotask(() => !cancelled && setStatus("unsupported"));
      return () => { cancelled = true; };
    }
    void loadLayer().then((made) => !cancelled && setLayer(made), () => !cancelled && setStatus("failed"));
    return () => { cancelled = true; };
  }, []);
  const started = !!scene;
  useEffect(() => {
    if (!started || !canvas.current) return;
    let alive = true;
    let made: WorldRenderer | null = null;
    void import("./renderer").then(({ createWorldRenderer }) => {
      if (!alive || !canvas.current || !sceneRef.current) return;
      made = renderer.current = createWorldRenderer(canvas.current, sceneRef.current, {
        onReady: () => alive && setStatus("ready"),
        onUnsupported: () => alive && setStatus("unsupported"),
        onError: () => alive && setStatus("failed"),
        onLost: () => alive && setStatus("failed"),
        onPick: (result) => { if (result.kind === "flower") onOpenRef.current?.(result.id); },
        onFrame: (view) => placeTags(view, tags.current, anchorsRef.current),
      });
    }, () => alive && setStatus("failed"));
    return () => {
      alive = false;
      made?.dispose();
      renderer.current = null;
    };
  }, [started]);

  if (status === "unsupported" || status === "failed") return null;

  const keys = (event: KeyboardEvent) => {
    const r = renderer.current;
    if (!r || event.target !== event.currentTarget) return;
    const moves: Record<string, () => void> = { ArrowLeft: () => r.pan(-1), ArrowRight: () => r.pan(1), ArrowUp: () => r.travel(0.15), ArrowDown: () => r.travel(-0.15) };
    if (moves[event.key]) { event.preventDefault(); moves[event.key]!(); }
  };
  return (
    <div className="world" tabIndex={paused ? undefined : 0} role="group" inert={paused} aria-hidden={paused || undefined}
      aria-label={`${label} by the lake. Drag or use the arrow keys to look around.`} onKeyDown={keys} data-status={status}>
      <canvas ref={canvas} className="world-canvas" aria-hidden="true" />
      <div className="world-tags" aria-hidden="true">
        {plants.filter((p) => !p.bloomed_at).map((p) => (
          <span key={p.id} className="tag world-tag" ref={(el) => { if (el) tags.current.set(p.id, el); else tags.current.delete(p.id); }}>{growthLabel(p)}</span>
        ))}
      </div>
      <ul className="sr">
        {plants.map((p) => (
          <li key={p.id}>{onOpen ? <button type="button" onClick={() => onOpen(p.id)}>{catalog[p.type_key].name}, {growthLabel(p).toLowerCase()}</button> : `${catalog[p.type_key].name}, ${growthLabel(p).toLowerCase()}`}</li>
        ))}
      </ul>
    </div>
  );
}

let layerModule: typeof import("./flowers/flower-layer") | null = null;
async function loadLayer() {
  layerModule ??= await import("./flowers/flower-layer");
  return layerModule.createFlowerLayer();
}

/** Keeps each growing plant's tag just under its base, without re-rendering React every frame. */
function placeTags(view: WorldView, tags: Map<string, HTMLElement>, anchors: Map<string, { position: [number, number, number] }>) {
  for (const [id, el] of tags) {
    const anchor = anchors.get(id);
    const ndc = anchor && projectToNdc(view.viewProjection, anchor.position);
    if (!ndc || Math.abs(ndc[0]) > 1.05 || Math.abs(ndc[1]) > 1.05 || ndc[2] > 1) {
      el.style.visibility = "hidden";
      continue;
    }
    el.style.visibility = "";
    el.style.transform = `translate(${((ndc[0] + 1) / 2) * view.width}px, ${((1 - ndc[1]) / 2) * view.height + 4}px) translateX(-50%)`;
  }
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return reduced;
}
