import {
  clock,
  draw,
  effect,
  frameLoop,
  geometry,
  init,
  sampler,
  surface,
  target,
  type Draw,
  type FrameLoopHandle,
  type Geometry,
  type Gpu,
  type Surface,
  type Target,
} from "vgpu";
import { invert, lookAt, multiply, orthographic, perspective } from "@/lib/world/camera";
import { bedExtent, gardenFovY, gardenPose, panReach, withDrift } from "@/lib/world/garden-camera";
import { PLOT_GLOW, plotGlowDisplay, plotGlowLevel, sceneExposure } from "@/lib/world/glow";
import type { FocusTarget } from "@/lib/world/journey";
import { bedEdgingRocks, buildMountainMesh, buildRockMesh, shoreRocks } from "@/lib/world/landforms";
import { WATER_LEVEL, bedAt, bedCountFor, layoutPlantingSpots, type Bed, type PlantingSpot, type Vec3 } from "@/lib/world/layout";
import { pickOnScreen, type FlowerAnchor, type PickResult } from "@/lib/world/picking";
import { buildBedMesh, buildFarShoreStrokes, buildGroundMesh, buildMeadowStrokes, buildNearShoreStrokes, type MeshData } from "@/lib/world/scenery";
import { skyClock, skyStateAt } from "@/lib/world/solar";
import { worldLightingFor } from "@/lib/world/sky-palette";
import blurShader from "./post/blur.wgsl";
import brightShader from "./post/bright.wgsl";
import compositeShader from "./post/composite.wgsl";
import kuwaharaShader from "./post/kuwahara.wgsl";
import prepShader from "./post/prep.wgsl";
import tensorShader from "./post/tensor.wgsl";
import bedShader from "./shaders/bed.wgsl";
import groundShader from "./shaders/ground.wgsl";
import markerShader from "./shaders/marker.wgsl";
import mountainShader from "./shaders/mountain.wgsl";
import motesShader from "./shaders/motes.wgsl";
import rockShader from "./shaders/rock.wgsl";
import skyShader from "./shaders/sky.wgsl";
import waterShader from "./shaders/water.wgsl";
import { maxDprFor, watchDeviceLoss } from "./device-loss";
import { FramePressure } from "./frame-pressure";
import { worldRenderScale } from "./render-scale";
import { createStrokeBatch, type StrokeBatch } from "./strokes/stroke-batch";
import type { WorldFrameContext, WorldLayer, WorldLight, WorldShadow, WorldUniforms } from "./world-layer";

const HDR: GPUTextureFormat = "rgba16float";
const MOTE_COUNT = 70;
const FOG_DENSITY = 0.0022;
const SHADOW_SIZE = 2048;
/** Ground area (centre and half extent) covered by the key light's shadow map. */
const SHADOW_CENTER: Vec3 = [0, 0, 3];
const SHADOW_EXTENT = 30;
const CLICK_SLOP_PX = 6;
/** World units walked sideways for a drag across the whole canvas. */
const PAN_PER_WIDTH = 7;
const RGB_ONLY: ("r" | "g" | "b")[] = ["r", "g", "b"];

export interface WorldSceneState {
  readonly spotCapacity: number;
  /** Empty marker drawing and picking only; defaults to enabled. */
  readonly plantingTargets?: boolean;
  readonly occupiedSpots: readonly number[];
  readonly flowers: readonly FlowerAnchor[];
  readonly layers: readonly WorldLayer[];
  /** Fixed sky time; null follows the live clock. */
  readonly time: Date | null;
  /** The gardener's own time zone: the sky shows their time of day. */
  readonly timeZone: string;
  readonly reducedMotion: boolean;
  /** The camera glides to this flower (and back when it becomes null). */
  readonly focus?: FocusTarget | null;
  /** Where (world x) the camera first stands, e.g. the newest plant's bed; the garden's middle by default. */
  readonly home?: number;
  /** Stop painting new frames once the camera has settled. The last frame stays on the canvas. */
  readonly paused?: boolean;
}

/** Per-frame camera handed to DOM overlays (e.g. floating labels). */
export interface WorldView {
  readonly viewProjection: Float32Array;
  readonly eye?: Vec3;
  /** Canvas size in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** The displayed plot-glow level for the sky, relative to daylight: 1 by day, quieter at night. */
  readonly glow?: number;
}

export interface WorldRendererCallbacks {
  onReady(): void;
  /** WebGPU (adapter/device) is unavailable in this browser. */
  onUnsupported(error: unknown): void;
  /** The world failed at run time (setup or a frame threw) on a capable browser. */
  onError(error: unknown): void;
  /** The GPU device was lost (driver reset, OS reclaim). The renderer has already disposed itself. */
  onLost(info: GPUDeviceLostInfo): void;
  onPick(result: PickResult): void;
  onFrame?(view: WorldView): void;
}

export interface WorldRenderer {
  update(state: WorldSceneState): void;
  /** Moves along the camera journey by `delta` (0 = overview .. 1 = among the beds). */
  travel(delta: number): void;
  /** Walks sideways along the beds by `delta` world units (clamped to the open beds). */
  pan(delta: number): void;
  dispose(): void;
}

const GROUND_ATTRIBUTES = { position: "float32x3", normal: "float32x3" } as const;
const BED_ATTRIBUTES = { position: "float32x3", normal: "float32x3", local: "float32x3" } as const;
const ROCK_ATTRIBUTES = { position: "float32x3", normal: "float32x3", tone: "float32x2" } as const;

function meshGeometry(gpu: Gpu, mesh: MeshData, attributes: Record<string, GPUVertexFormat>, label: string): Geometry {
  return geometry(gpu, { label, buffers: [{ data: mesh.vertices, stride: mesh.stride * 4, attributes }], indices: mesh.indices });
}

function waterGeometry(gpu: Gpu): Geometry {
  const e = { minX: -260, maxX: 260, minZ: -160, maxZ: 6 };
  const vertices = new Float32Array([e.minX, 0, e.maxZ, e.maxX, 0, e.maxZ, e.maxX, 0, e.minZ, e.minX, 0, e.minZ]);
  return geometry(gpu, {
    label: "garden-world.water",
    buffers: [{ data: vertices, attributes: { position: "float32x3" } }],
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
}

/** Mirror matrix across the horizontal plane y = level (column-major). */
function mirrorY(level: number): Float32Array {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = -1;
  m[10] = 1;
  m[13] = 2 * level;
  m[15] = 1;
  return m;
}

const bedsFor = (capacity: number): Bed[] => Array.from({ length: bedCountFor(capacity) }, (_, index) => bedAt(index));

/** Starts the painted garden on `canvas`. Everything GPU-side is released by `dispose()`. */
export function createWorldRenderer(canvas: HTMLCanvasElement, initial: WorldSceneState, callbacks: WorldRendererCallbacks): WorldRenderer {
  let state = initial;
  let disposed = false;
  let gpu: Gpu | undefined;
  let loop: FrameLoopHandle | undefined;
  const cleanups: (() => void)[] = [];
  const setUpLayers = new Set<WorldLayer>();
  const readyLayers = new Set<WorldLayer>();

  const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0, downX: 0, downY: 0, down: false, dragged: false, touchY: 0, dragX: 0 };
  const journey = { target: 0, value: 0, panTarget: 0, pan: 0 };
  {
    const extent = bedExtent(bedsFor(initial.spotCapacity));
    const reach = panReach(extent, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const start = initial.home === undefined ? 0 : initial.home - (extent.minX + extent.maxX) / 2;
    journey.pan = journey.panTarget = Math.min(reach, Math.max(-reach, start));
  }
  // Glide toward a picked flower; the last target is kept so closing glides back from it.
  const focus: { value: number; target: FocusTarget | null } = { value: 0, target: null };
  const blocked = () => Boolean(state.paused || state.focus || focus.value > 0.02);
  let hovered: PickResult | null = null;
  const inverseViewProjection = new Float32Array(16);
  // The painted frame's camera, kept for picking between frames.
  const pickViewProjection = new Float32Array(16);
  let cameraReady = false;

  const emptySpotTargets = () => {
    if (state.plantingTargets === false) return [];
    const occupied = new Set(state.occupiedSpots);
    return layoutPlantingSpots(state.spotCapacity)
      .filter((spot: PlantingSpot) => !occupied.has(spot.spot))
      .map((spot) => ({ spot: spot.spot, position: spot.position }));
  };
  let emptySpots = emptySpotTargets();

  const pickAt = (clientX: number, clientY: number): PickResult | null => {
    if (!cameraReady) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    // Every plot has a generous on-screen target; the nearest plot to the pointer wins.
    const view = { viewProjection: pickViewProjection, width: rect.width, height: rect.height };
    return pickOnScreen(view, clientX - rect.left, clientY - rect.top, emptySpots, state.flowers);
  };

  const travel = (delta: number) => {
    journey.target = Math.min(1, Math.max(0, journey.target + delta));
  };
  // Sideways reach: just enough to bring every bed into view.
  const panLimit = () => panReach(bedExtent(bedsFor(state.spotCapacity)), canvas.clientWidth / Math.max(1, canvas.clientHeight));
  const pan = (delta: number) => {
    const limit = panLimit();
    journey.panTarget = Math.min(limit, Math.max(-limit, journey.panTarget + delta));
  };

  const onPointerMove = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    pointer.y = 1 - ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2;
    // A press only becomes a drag past the click slop, so a tap never nudges the camera.
    if (pointer.down && !pointer.dragged && Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > CLICK_SLOP_PX) pointer.dragged = true;
    if (pointer.dragged && !blocked()) {
      if (event.pointerType === "touch") {
        travel((pointer.touchY - event.clientY) / Math.max(rect.height, 1));
        pointer.touchY = event.clientY;
      }
      // Dragging sideways walks along the beds (the scene follows the finger).
      pan(((pointer.dragX - event.clientX) / Math.max(rect.width, 1)) * PAN_PER_WIDTH);
      pointer.dragX = event.clientX;
    }
    hovered = pickAt(event.clientX, event.clientY);
    canvas.style.cursor = hovered ? "pointer" : "";
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    pointer.down = true;
    pointer.dragged = false;
    pointer.downX = pointer.dragX = event.clientX;
    pointer.downY = pointer.touchY = event.clientY;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (!pointer.down) return;
    const dragged = pointer.dragged;
    pointer.down = false;
    pointer.dragged = false;
    if (dragged || blocked()) return;
    if (Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > CLICK_SLOP_PX) return;
    const result = pickAt(event.clientX, event.clientY);
    if (result) callbacks.onPick(result);
  };
  const onPointerLeave = () => {
    pointer.x = 0;
    pointer.y = 0;
    pointer.down = false;
    pointer.dragged = false;
    hovered = null;
    canvas.style.cursor = "";
  };
  const onWheel = (event: WheelEvent) => {
    if (blocked()) return;
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : 1;
    travel((event.deltaY * scale) / 1400);
    if (event.deltaX) pan((event.deltaX * scale) / 260);
  };
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("pointercancel", onPointerLeave);
  canvas.addEventListener("lostpointercapture", onPointerLeave);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  cleanups.push(() => {
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointerleave", onPointerLeave);
    canvas.removeEventListener("pointercancel", onPointerLeave);
    canvas.removeEventListener("lostpointercapture", onPointerLeave);
    canvas.removeEventListener("wheel", onWheel);
    canvas.style.cursor = "";
  });

  const fail = (error: unknown) => {
    if (disposed) return;
    dispose();
    callbacks.onError(error);
  };

  const start = async () => {
    let nextGpu: Gpu;
    try {
      nextGpu = await init();
    } catch (error) {
      // No adapter or device: this browser cannot paint the world.
      if (!disposed) {
        dispose();
        callbacks.onUnsupported(error);
      }
      return;
    }
    if (disposed) {
      nextGpu.dispose();
      return;
    }
    gpu = nextGpu;
    watchDeviceLoss(nextGpu, () => disposed, (info) => {
      dispose();
      callbacks.onLost(info);
    });
    // Keep the canvas backing store within the device's texture limit on very large screens.
    const largestSide = Math.max(canvas.clientWidth, canvas.clientHeight, globalThis.screen?.width ?? 0, globalThis.screen?.height ?? 0);
    const dprCap = maxDprFor(largestSide, nextGpu.gpu.limits.maxTextureDimension2D);
    const output: Surface = surface(gpu, canvas, { dpr: [Math.min(1, dprCap), dprCap], label: "garden-world" });
    const coarse = globalThis.matchMedia?.("(pointer: coarse)");
    const measureScale = () => worldRenderScale(output.size, output.dpr, globalThis.screen, coarse?.matches ?? false);
    const pressure = new FramePressure();
    let scale = measureScale();
    const full = (): [number, number] => [Math.max(1, Math.round(output.size[0] * scale)), Math.max(1, Math.round(output.size[1] * scale))];
    const half = (): [number, number] => {
      const [w, h] = full();
      return [Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))];
    };

    const scene: Target = target(gpu, { size: full(), format: HDR, depth: true, msaa: true, label: "garden-world.scene" });
    const mirror: Target = target(gpu, { size: half(), format: HDR, depth: true, label: "garden-world.mirror" });
    const glowA: Target = target(gpu, { size: half(), format: HDR, label: "garden-world.glow-a" });
    const glowB: Target = target(gpu, { size: half(), format: HDR, label: "garden-world.glow-b" });
    // The painterly chain matches the scene resolution.
    const prepped: Target = target(gpu, { size: full(), format: HDR, label: "garden-world.prep" });
    const structure: Target = target(gpu, { size: full(), format: HDR, label: "garden-world.tensor" });
    const structureBlur: Target = target(gpu, { size: full(), format: HDR, label: "garden-world.tensor-blur" });
    const painted: Target = target(gpu, { size: full(), format: HDR, label: "garden-world.paint" });
    const shadowMap: Target = target(gpu, { size: [SHADOW_SIZE, SHADOW_SIZE], format: "r8unorm", depth: "depth32float", label: "garden-world.shadow" });
    const linear = sampler(gpu, { minFilter: "linear", magFilter: "linear", addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge" });
    const shadowSampler = sampler(gpu, { compare: "less-equal", minFilter: "linear", magFilter: "linear", addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge" });
    const shadow: WorldShadow = { map: shadowMap, sampler: shadowSampler };
    const shadowBindings = { shadowMap, shadowSampler };

    const sky = draw(gpu, { shader: skyShader, vertices: 3, depth: false, label: "garden-world.sky" });
    const ground = draw(gpu, {
      shader: groundShader,
      geometry: meshGeometry(gpu, buildGroundMesh(18), GROUND_ATTRIBUTES, "garden-world.ground"),
      label: "garden-world.ground",
      set: shadowBindings,
    });
    const mountains = draw(gpu, {
      shader: mountainShader,
      geometry: meshGeometry(gpu, buildMountainMesh(), GROUND_ATTRIBUTES, "garden-world.mountains"),
      label: "garden-world.mountains",
    });
    const rocks = draw(gpu, {
      shader: rockShader,
      geometry: meshGeometry(gpu, buildRockMesh(shoreRocks()), ROCK_ATTRIBUTES, "garden-world.rocks"),
      label: "garden-world.rocks",
      set: shadowBindings,
    });
    const water = draw(gpu, { shader: waterShader, geometry: waterGeometry(gpu), label: "garden-world.water" });
    const motes = draw(gpu, {
      shader: motesShader,
      vertices: 6,
      instances: MOTE_COUNT,
      blend: "additive",
      writeMask: RGB_ONLY,
      depth: { write: false, compare: "less-equal" },
      label: "garden-world.motes",
    });
    const farShore = createStrokeBatch(gpu, buildFarShoreStrokes(), { label: "garden-world.far-shore", shadow });
    const nearShore = createStrokeBatch(gpu, buildNearShoreStrokes(), { label: "garden-world.near-shore", shadow, castShadows: true });

    // Bed-dependent pieces are rebuilt when beds open.
    let bedKey = "";
    let meadow: StrokeBatch | undefined;
    let beds: Draw | undefined;
    let bedGeometry: Geometry | undefined;
    let edging: Draw | undefined;
    let edgingGeometry: Geometry | undefined;
    let markers: Draw | undefined;
    let markerGeometry: Geometry | undefined;
    let markerCount = 0;
    let markerKey = "";

    const rebuildBeds = () => {
      const bedLayout = bedsFor(state.spotCapacity);
      const nextKey = bedLayout.map((bed) => `${bed.index}:${bed.center.join(",")}`).join(";");
      if (nextKey === bedKey) return;
      bedKey = nextKey;
      meadow?.dispose();
      beds?.dispose();
      bedGeometry?.destroy();
      edging?.dispose();
      edgingGeometry?.destroy();
      meadow = createStrokeBatch(gpu!, buildMeadowStrokes(bedLayout), { label: "garden-world.meadow", shadow });
      edgingGeometry = meshGeometry(gpu!, buildRockMesh(bedEdgingRocks(bedLayout)), ROCK_ATTRIBUTES, "garden-world.edging");
      edging = draw(gpu!, { shader: rockShader, geometry: edgingGeometry, label: "garden-world.edging", set: shadowBindings });
      bedGeometry = meshGeometry(gpu!, buildBedMesh(bedLayout), BED_ATTRIBUTES, "garden-world.beds");
      beds = draw(gpu!, {
        shader: bedShader,
        geometry: bedGeometry,
        depth: { write: true, compare: "less-equal", bias: -4, biasSlopeScale: -1 },
        label: "garden-world.beds",
        set: shadowBindings,
      });
    };

    const rebuildMarkers = () => {
      const key = emptySpots.map((spot) => `${spot.spot}:${spot.position.join(",")}`).join(";");
      if (key === markerKey) return;
      markerKey = key;
      markers?.dispose();
      markerGeometry?.destroy();
      markers = undefined;
      markerGeometry = undefined;
      markerCount = emptySpots.length;
      if (markerCount === 0) return;
      const data = new Float32Array(markerCount * 4);
      emptySpots.forEach((spot, i) => data.set([...spot.position, spot.spot], i * 4));
      markerGeometry = geometry(gpu!, { label: "garden-world.markers", buffers: [{ data, stepMode: "instance", attributes: { spot: "float32x4" } }] });
      markers = draw(gpu!, {
        shader: markerShader,
        geometry: markerGeometry,
        vertices: 6,
        blend: "additive",
        writeMask: RGB_ONLY,
        depth: { write: false, compare: "less-equal" },
        label: "garden-world.markers",
      });
    };

    rebuildBeds();
    rebuildMarkers();

    const bright = effect(gpu, brightShader, { label: "garden-world.bright" });
    const blurH = effect(gpu, blurShader, { label: "garden-world.blur-h" });
    const blurV = effect(gpu, blurShader, { label: "garden-world.blur-v" });
    const prep = effect(gpu, prepShader, { label: "garden-world.prep" });
    const tensor = effect(gpu, tensorShader, { label: "garden-world.tensor" });
    const tensorBlurH = effect(gpu, blurShader, { label: "garden-world.tensor-blur-h" });
    const tensorBlurV = effect(gpu, blurShader, { label: "garden-world.tensor-blur-v" });
    const kuwahara = effect(gpu, kuwaharaShader, { label: "garden-world.kuwahara" });
    const composite = effect(gpu, compositeShader, { label: "garden-world.composite" });

    const bind = () => {
      const [w, h] = scene.size;
      const [hw, hh] = glowA.size;
      water.set({ reflection: mirror, reflectionSampler: linear, water: { texel: [1 / w, 1 / h], distortion: 0.12, shore: 0 } });
      bright.set({ source: scene, sourceSampler: linear, params: { texel: [1 / w, 1 / h], threshold: 1.1, knee: 0.5 } });
      blurH.set({ source: glowA, sourceSampler: linear, params: { direction: [1.6 / hw, 0], pad: [0, 0] } });
      blurV.set({ source: glowB, sourceSampler: linear, params: { direction: [0, 1.6 / hh], pad: [0, 0] } });
      const pixel = output.dpr * scale;
      prep.set({ scene, linearSampler: linear, params: { texel: [1 / w, 1 / h], exposure: 1, pad: 0 } });
      tensor.set({ source: prepped, linearSampler: linear, params: { texel: [1 / w, 1 / h], pad: [0, 0] } });
      tensorBlurH.set({ source: structure, sourceSampler: linear, params: { direction: [(2 * pixel) / w, 0], pad: [0, 0] } });
      tensorBlurV.set({ source: structureBlur, sourceSampler: linear, params: { direction: [0, (2 * pixel) / h], pad: [0, 0] } });
      kuwahara.set({ source: prepped, tensor: structure, linearSampler: linear, params: { texel: [1 / w, 1 / h], radiusNear: 2.5 * pixel, radiusFar: 5.5 * pixel } });
      composite.set({
        paint: painted,
        scene,
        tensor: structure,
        glow: glowA,
        linearSampler: linear,
        params: { texel: [1 / output.size[0], 1 / output.size[1]], resolution: [output.size[0], output.size[1]], glowStrength: 0.7, exposure: 1, night: 0, grain: 1 },
      });
    };
    bind();

    const resetSamples = () => pressure.resetSamples();
    const resizeScene = () => {
      if (disposed) return;
      resetSamples();
      scale = measureScale() * (pressure.reduced ? 0.8 : 1);
      for (const t of [scene, prepped, structure, structureBlur, painted]) t.resize(full());
      for (const t of [mirror, glowA, glowB]) t.resize(half());
      bind();
    };
    document.addEventListener("visibilitychange", resetSamples);
    cleanups.push(() => document.removeEventListener("visibilitychange", resetSamples), output.onResize(resizeScene));

    await Promise.all([
      sky.compile(scene),
      sky.compile(mirror),
      ground.compile(scene),
      ground.compile(mirror),
      mountains.compile(scene),
      mountains.compile(mirror),
      rocks.compile(scene),
      rocks.compile(mirror),
      ...(edging ? [edging.compile(scene)] : []),
      water.compile(scene),
      motes.compile(scene),
      farShore.compile(scene),
      farShore.compile(mirror),
      nearShore.compile(scene),
      nearShore.compile(mirror),
      meadow!.compile(scene),
      ...(beds ? [beds.compile(scene)] : []),
      ...(markers ? [markers.compile(scene)] : []),
      bright.compile(glowA),
      blurH.compile(glowB),
      blurV.compile(glowA),
      prep.compile(prepped),
      tensor.compile(structure),
      tensorBlurH.compile(structureBlur),
      tensorBlurV.compile(structure),
      kuwahara.compile(painted),
      composite.compile(output),
    ]);
    if (disposed) return;

    const view = new Float32Array(16);
    const projection = new Float32Array(16);
    const viewProjection = new Float32Array(16);
    const mirrorView = new Float32Array(16);
    const mirrorViewProjection = new Float32Array(16);
    const mirrorInverse = new Float32Array(16);
    const reflect = mirrorY(WATER_LEVEL);
    const lightView = new Float32Array(16);
    const lightProjection = orthographic(-SHADOW_EXTENT, SHADOW_EXTENT, -SHADOW_EXTENT, SHADOW_EXTENT, 1, 220);
    const lightViewProjection = new Float32Array(16);

    const time = clock(gpu);
    let motionTime = 0;
    let previousLayers: readonly WorldLayer[] = [];

    const syncLayers = () => {
      if (state.layers === previousLayers) return;
      for (const layer of previousLayers) {
        if (!state.layers.includes(layer)) {
          layer.dispose?.();
          setUpLayers.delete(layer);
          readyLayers.delete(layer);
        }
      }
      previousLayers = state.layers;
      for (const layer of state.layers) {
        if (setUpLayers.has(layer)) continue;
        setUpLayers.add(layer);
        void Promise.resolve(layer.setup?.({ gpu: gpu!, sceneTarget: scene, mirrorTarget: mirror, shadow }))
          .then(() => {
            if (setUpLayers.has(layer)) readyLayers.add(layer);
          })
          .catch((error: unknown) => console.error("Garden world layer failed to set up", error));
      }
    };

    loop = frameLoop(gpu, (currentFrame) => {
      try {
        if (disposed) return;
        syncLayers();
        rebuildBeds();
        rebuildMarkers();

        const dt = Math.min(time.deltaTime, 0.1);
        const still = state.reducedMotion;
        if (!still) motionTime += dt;
        const follow = still ? 1 : Math.min(1, dt * 2.5);
        pointer.smoothX += ((still ? 0 : pointer.x) - pointer.smoothX) * follow;
        pointer.smoothY += ((still ? 0 : pointer.y) - pointer.smoothY) * follow;
        journey.value += (journey.target - journey.value) * (still ? 1 : Math.min(1, dt * 2));
        journey.pan += (journey.panTarget - journey.pan) * (still ? 1 : Math.min(1, dt * 3));
        if (state.focus) focus.target = state.focus;
        const focusGoal = state.focus ? 1 : 0;
        focus.value = still ? focusGoal : focus.value + (focusGoal - focus.value) * Math.min(1, dt * 3.2);
        if (Math.abs(focus.value - focusGoal) < 0.002) focus.value = focusGoal;
        if (!pressure.reduced) {
          if (state.paused || document.hidden || readyLayers.size < setUpLayers.size) {
            resetSamples();
          } else if (pressure.sample(time.deltaTime)) {
            // All casters and receivers bind the Target, so they follow its new depth texture.
            shadowMap.resize([SHADOW_SIZE / 2, SHADOW_SIZE / 2]);
            resizeScene();
          }
        }
        // Covered by another view: keep the settled frame and save the GPU.
        if (state.paused && focus.value === focusGoal && cameraReady) return;

        const [w, h] = scene.size;
        const aspect = output.size[0] / Math.max(output.size[1], 1);
        const fovY = gardenFovY(aspect);
        perspective(fovY, aspect, 0.1, 420, projection);
        const pose = gardenPose({ journey: journey.value, pan: journey.pan, extent: bedExtent(bedsFor(state.spotCapacity)), focus: focus.target, focusWeight: focus.value }, aspect, fovY);
        // Idle drift and pointer parallax settle while gliding to a flower.
        const settle = 1 - focus.value;
        const drifted = withDrift(pose, motionTime, settle);
        const eye: Vec3 = [drifted.eye[0] + pointer.smoothX * 0.6 * settle, drifted.eye[1] + pointer.smoothY * 0.2 * settle, drifted.eye[2]];
        const look: Vec3 = [drifted.look[0] + pointer.smoothX * 0.12 * settle, drifted.look[1] + pointer.smoothY * 0.06 * settle, drifted.look[2]];
        lookAt(eye, look, [0, 1, 0], view);
        multiply(projection, view, viewProjection);
        invert(viewProjection, inverseViewProjection);
        pickViewProjection.set(viewProjection);
        cameraReady = true;
        multiply(view, reflect, mirrorView);
        multiply(projection, mirrorView, mirrorViewProjection);
        invert(mirrorViewProjection, mirrorInverse);
        const right: Vec3 = [view[0]!, view[4]!, view[8]!];
        const up: Vec3 = [view[1]!, view[5]!, view[9]!];
        const mirroredEye: Vec3 = [eye[0], 2 * WATER_LEVEL - eye[1], eye[2]];

        const skyState = skyStateAt(skyClock(state.time ?? new Date(), state.timeZone));
        const lighting = worldLightingFor(skyState);
        // Layers advance their own simulations (compute) and may light the scene.
        let layerLight: WorldLight | null = null;
        for (const layer of state.layers) {
          if (!readyLayers.has(layer) || !layer.update) continue;
          const light = layer.update(currentFrame, { dt, reducedMotion: still, lighting, sky: skyState });
          if (light && !layerLight) layerLight = light;
        }
        const lightDir = lighting.lightDirection;
        const lightEye: Vec3 = [SHADOW_CENTER[0] + lightDir[0] * 100, SHADOW_CENTER[1] + lightDir[1] * 100, SHADOW_CENTER[2] + lightDir[2] * 100];
        lookAt(lightEye, SHADOW_CENTER, Math.abs(lightDir[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0], lightView);
        multiply(lightProjection, lightView, lightViewProjection);

        const world: WorldUniforms = {
          viewProjection,
          inverseViewProjection,
          lightViewProjection,
          eye,
          time: motionTime,
          lightDir: lighting.lightDirection,
          lightIntensity: lighting.lightIntensity,
          lightColor: lighting.lightColor,
          night: lighting.night,
          ambient: lighting.ambient,
          stars: lighting.stars,
          zenith: lighting.zenith,
          glow: lighting.glow,
          horizon: lighting.horizon,
          hoveredSpot: hovered?.kind === "spot" ? hovered.spot : 0,
          fog: lighting.fog,
          fogDensity: FOG_DENSITY,
          sunDir: lighting.sunDirection,
          aspect,
          moonDir: lighting.moonDirection,
          pixelScale: output.dpr,
          camRight: right,
          clipWater: 0,
          camUp: up,
          waterLevel: WATER_LEVEL,
          lamp: layerLight?.position ?? [0, 0, 0],
          lampLevel: layerLight?.level ?? 0,
          lampColor: layerLight?.color ?? [0, 0, 0],
          lampFalloff: layerLight?.falloff ?? 1,
          showDim: layerLight?.skyDim ?? 0,
          plotGlow: plotGlowLevel(lighting),
          plotBoost: PLOT_GLOW.hoverBoost,
          plotGrow: PLOT_GLOW.hoverGrow,
        };
        const mirrored: WorldUniforms = { ...world, viewProjection: mirrorViewProjection, inverseViewProjection: mirrorInverse, eye: mirroredEye, clipWater: 1 };
        const context: WorldFrameContext = {
          gpu: gpu!,
          viewProjection,
          eye,
          time: motionTime,
          reducedMotion: still,
          lighting,
          sky: skyState,
          hoveredFlowerId: hovered?.kind === "flower" ? hovered.id : null,
          world,
        };
        const mirroredContext: WorldFrameContext = { ...context, viewProjection: mirrorViewProjection, eye: mirroredEye, world: mirrored };

        // 0. Key-light shadow map (trees, reeds and the flowers cast; leaves are alpha-tested).
        nearShore.setWorld(world);
        currentFrame.pass({ target: shadowMap, clear: [1, 1, 1, 1], clearDepth: 1 }, (pass) => {
          nearShore.encodeShadow(pass);
          for (const layer of state.layers) if (readyLayers.has(layer)) layer.drawShadow?.(pass, context);
        });

        // 1. The lake's mirror image (sky, mountains, shores, stones and trees).
        for (const drawable of [sky, ground, mountains, rocks]) drawable.set({ world: mirrored });
        farShore.setWorld(mirrored);
        nearShore.setWorld(mirrored);
        currentFrame.pass({ target: mirror, clear: [0, 0, 0, 1], clearDepth: 1 }, (pass) => {
          pass.draw(sky);
          pass.draw(mountains);
          pass.draw(ground);
          pass.draw(rocks);
          farShore.encode(pass);
          nearShore.encode(pass);
          for (const layer of state.layers) if (readyLayers.has(layer)) layer.drawReflection?.(pass, mirroredContext);
        });

        // 2. The scene.
        for (const drawable of [sky, ground, mountains, rocks, water, motes, beds, edging, markers]) drawable?.set({ world });
        for (const batch of [farShore, nearShore, meadow]) batch?.setWorld(world);
        currentFrame.pass({ target: scene, clear: [0, 0, 0, 1], clearDepth: 1 }, (pass) => {
          pass.draw(sky);
          pass.draw(mountains);
          pass.draw(ground);
          pass.draw(water);
          pass.draw(rocks);
          if (beds) pass.draw(beds);
          if (edging) pass.draw(edging);
          farShore.encode(pass);
          nearShore.encode(pass);
          meadow?.encode(pass);
          for (const layer of state.layers) if (readyLayers.has(layer)) layer.draw(pass, context);
          if (markers && markerCount > 0) pass.draw(markers, { instances: markerCount, vertices: 6 });
          pass.draw(motes, { instances: MOTE_COUNT, vertices: 6 });
        });

        // 3. Glow, then the painterly chain.
        const exposure = sceneExposure(lighting);
        prep.set({ params: { texel: [1 / w, 1 / h], exposure, pad: 0 } });
        composite.set({
          params: {
            texel: [1 / output.size[0], 1 / output.size[1]],
            resolution: [output.size[0], output.size[1]],
            glowStrength: 0.55 + lighting.night * 0.35,
            exposure,
            night: lighting.night,
            grain: 1,
          },
        });
        currentFrame.pass({ target: glowA, clear: [0, 0, 0, 1] }, (pass) => pass.draw(bright));
        currentFrame.pass({ target: glowB, clear: [0, 0, 0, 1] }, (pass) => pass.draw(blurH));
        currentFrame.pass({ target: glowA, clear: [0, 0, 0, 1] }, (pass) => pass.draw(blurV));
        currentFrame.pass({ target: prepped, clear: [0, 0, 0, 1] }, (pass) => pass.draw(prep));
        currentFrame.pass({ target: structure, clear: [0, 0, 0, 1] }, (pass) => pass.draw(tensor));
        currentFrame.pass({ target: structureBlur, clear: [0, 0, 0, 1] }, (pass) => pass.draw(tensorBlurH));
        currentFrame.pass({ target: structure, clear: [0, 0, 0, 1] }, (pass) => pass.draw(tensorBlurV));
        currentFrame.pass({ target: painted, clear: [0, 0, 0, 1] }, (pass) => pass.draw(kuwahara));
        currentFrame.pass({ target: output, clear: [0, 0, 0, 1] }, (pass) => pass.draw(composite));

        callbacks.onFrame?.({ viewProjection, eye, width: canvas.clientWidth, height: canvas.clientHeight, glow: plotGlowDisplay(lighting) });
      } catch (error) {
        // A throwing tick ends the loop; dispose and report so the page can fall back.
        console.error("Garden world frame failed", error);
        queueMicrotask(() => fail(error));
      }
    });
    callbacks.onReady();
  };

  start().catch((error: unknown) => fail(error));

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const cleanup of cleanups.splice(0)) {
      try {
        cleanup();
      } catch {
        // Keep releasing the rest.
      }
    }
    loop?.stop();
    for (const layer of setUpLayers) {
      try {
        layer.dispose?.();
      } catch {
        // Layers own their own resources; keep going.
      }
    }
    setUpLayers.clear();
    readyLayers.clear();
    // Releases every target, draw, geometry and the surface created from this context.
    gpu?.dispose();
    gpu = undefined;
  }

  return {
    update(next) {
      state = next;
      if (blocked()) onPointerLeave();
      emptySpots = emptySpotTargets();
    },
    travel,
    pan,
    dispose,
  };
}
