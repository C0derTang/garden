/**
 * The garden's camera without its idle drift and pointer parallax: a framing
 * that fits the open beds, a zoom toward them, a sideways walk and the glide
 * to a flower, blended in that order. The renderer adds the drift on top.
 */

import { lookAt, multiply, perspective } from "./camera";
import { blendPoses, focusPose, type FocusTarget, type JourneyPose } from "./journey";
import { BED_RADIUS, type Bed, type Vec3 } from "./layout";

const DEG = Math.PI / 180;
/** Where the horizon sits on screen (NDC, up is +1), and how far below the middle the beds sit. */
const HORIZON = 0.5;
const BEDS = 0.42;
/** On a narrow screen at most this much of the garden (half-width, world units) fits; the rest is a drag away. */
const PORTRAIT_REACH = 1.5;

/** Vertical field of view: wider on narrow screens so the garden keeps its width. */
export function gardenFovY(aspect: number): number {
  return Math.min(62 * DEG, Math.max(38 * DEG, 2 * Math.atan(Math.tan(24 * DEG) / Math.max(aspect, 0.01))));
}

export interface GardenExtent {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The ground the open beds cover. */
export function bedExtent(beds: readonly Bed[]): GardenExtent {
  if (beds.length === 0) return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  return {
    minX: Math.min(...beds.map((b) => b.center[0] - b.radius)),
    maxX: Math.max(...beds.map((b) => b.center[0] + b.radius)),
    minZ: Math.min(...beds.map((b) => b.center[2] - b.radius)),
    maxZ: Math.max(...beds.map((b) => b.center[2] + b.radius)),
  };
}

export interface GardenCameraState {
  /** Zoom toward the beds, 0 (the whole garden) .. 1 (close among them). */
  readonly journey: number;
  /** Sideways walk along the beds (world units). */
  readonly pan: number;
  readonly extent: GardenExtent;
  /** A flower the camera glides close to, and how far it has glided. */
  readonly focus?: FocusTarget | null;
  readonly focusWeight?: number;
}

/** How far sideways the camera may walk: just enough to reach every bed. */
export function panReach(extent: GardenExtent, aspect: number): number {
  const half = (extent.maxX - extent.minX) / 2;
  const seen = aspect < 1 ? Math.min(half + 0.4, PORTRAIT_REACH) : half + 0.4;
  return Math.max(0, half + 0.4 - seen);
}

/** Camera pose for a state, before drift and parallax. */
export function gardenPose(state: GardenCameraState, aspect: number, fovY: number): JourneyPose {
  const { extent } = state;
  const cx = (extent.minX + extent.maxX) / 2;
  const cz = (extent.minZ + extent.maxZ) / 2;
  const half = Math.max(BED_RADIUS + 0.6, (extent.maxX - extent.minX) / 2 + 0.4);
  const fit = aspect < 1 ? Math.min(half, PORTRAIT_REACH) : half;
  const tanH = Math.tan(fovY / 2) * aspect;
  // The front of the beds fits the width; depth adds a little more distance.
  const zoom = 1 - 0.42 * Math.min(1, Math.max(0, state.journey));
  const distance = Math.max(2.4, fit / tanH + (extent.maxZ - extent.minZ) * 0.2) * zoom;
  const reach = panReach(extent, aspect);
  const x = cx + Math.min(reach, Math.max(-reach, state.pan));
  // The horizon sits at the same height on every screen (the lake and hills above it),
  // and the eye rises until the beds' middle sits in the lower part of the frame.
  const tanV = Math.tan(fovY / 2);
  const down = Math.atan(HORIZON * tanV);
  const toBeds = down + Math.atan(BEDS * tanV);
  const eye: Vec3 = [x, 0.2 + distance * Math.tan(toBeds), cz + distance];
  const look: Vec3 = [x, eye[1] - 10 * Math.sin(down), eye[2] - 10 * Math.cos(down)];
  let pose: JourneyPose = { eye, look };
  const focus = state.focus && state.focusWeight ? Math.min(1, Math.max(0, state.focusWeight)) : 0;
  if (state.focus && focus > 0) pose = blendPoses(pose, focusPose(state.focus, aspect, fovY), focus);
  return pose;
}

/**
 * The idle drift the renderer adds to a pose at animation time `t`, scaled by
 * `settle`. Reduced motion freezes `t` at 0.
 */
export function idleDrift(t: number, settle: number): JourneyPose {
  return {
    eye: [Math.sin(t * 0.11) * 0.12 * settle, Math.sin(t * 0.07) * 0.04 * settle, 0],
    look: [Math.sin(t * 0.09 + 1) * 0.05 * settle, 0, 0],
  };
}

/** A pose with the idle drift added (as the renderer paints it, before pointer parallax). */
export function withDrift(pose: JourneyPose, t: number, settle: number): JourneyPose {
  const drift = idleDrift(t, settle);
  return {
    eye: [pose.eye[0] + drift.eye[0], pose.eye[1] + drift.eye[1], pose.eye[2] + drift.eye[2]],
    look: [pose.look[0] + drift.look[0], pose.look[1] + drift.look[1], pose.look[2] + drift.look[2]],
  };
}

/** View-projection of the garden camera for a canvas of `width` × `height`. */
export function gardenViewProjection(width: number, height: number, pose: JourneyPose): Float32Array {
  const aspect = width / Math.max(height, 1);
  return multiply(perspective(gardenFovY(aspect), aspect, 0.1, 420), lookAt(pose.eye as Vec3, pose.look as Vec3, [0, 1, 0]));
}
