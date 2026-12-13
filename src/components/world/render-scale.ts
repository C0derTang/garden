const RENDER_BUDGET = 1_900_000;
const PHONE_DPR = 1.25;

/** Scale the offscreen scene and paint passes, leaving the output canvas alone. */
export function worldRenderScale(
  [width, height]: readonly [number, number],
  dpr: number,
  screen: Pick<Screen, "width" | "height"> | undefined,
  coarsePointer: boolean,
): number {
  // Use the screen's short edge so rotating or resizing a window keeps its quality.
  const shortEdge = screen ? Math.min(screen.width, screen.height) : 0;
  const phone = coarsePointer && shortEdge > 0 && shortEdge <= 540;
  const areaScale = Math.sqrt(RENDER_BUDGET / Math.max(1, width * height));
  return Math.min(1, areaScale, phone ? PHONE_DPR / dpr : 1);
}
