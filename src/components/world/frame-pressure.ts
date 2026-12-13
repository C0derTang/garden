/** Permit one quality reduction per renderer. A new GPU session starts at full quality. */
export class FramePressure {
  reduced = false;
  private settling = 1;
  private seconds = 0;
  private frames = 0;
  private fast = 0;
  private late = 0;
  private previousSlow = false;

  /** Ignore setup and the first second after a pause, visibility change or resize. */
  resetSamples() {
    this.settling = 1;
    this.seconds = this.frames = this.fast = this.late = 0;
    this.previousSlow = false;
  }

  /** Returns true only on transition. Intervals are wall time between frames. */
  sample(dt: number): boolean {
    if (this.reduced) return false;
    if (!(dt > 0 && dt <= 0.25)) {
      this.resetSamples();
      return false;
    }
    if (this.settling > 0) {
      this.settling -= dt;
      return false;
    }

    // Limit the influence of isolated stalls. A steady 30 Hz cap isn't pressure.
    this.seconds += Math.min(dt, 0.067);
    this.frames++;
    if (dt < 0.020) this.fast++;
    if (dt > 0.030) this.late++;
    if (this.seconds < 1) return false;

    // Below 27 fps, or frequent missed frames mixed with near-60 Hz rendering.
    const slow = this.frames < 27 * this.seconds ||
      (this.fast >= 0.2 * this.frames && this.late >= 0.3 * this.frames);
    this.reduced = slow && this.previousSlow;
    this.previousSlow = slow;
    this.seconds = this.frames = this.fast = this.late = 0;
    return this.reduced;
  }
}
