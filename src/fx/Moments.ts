import type { FlashGate } from './Trip';

/**
 * Short trip moments on top of the stage levels, each a 0..1 envelope:
 * - rewind: a fall plays back like tape — one negative flash (through the flash
 *   gate), a VHS tear and reversed phosphor trails;
 * - exhale: a slow soft wave out from the climber as a rest ledge is reached;
 * - bloom: the trip blooms outward from the climber at the summit, or from the
 *   middle of the screen on landing on a new world, then settles.
 * Pure state: no three.js, nothing allocated per frame.
 */
export const REWIND_SEC = .9, EXHALE_SEC = 1.8, BLOOM_SEC = 2.4, NEGATIVE_SEC = .12;

export class Moments {
  /** Seconds since each moment began; Infinity when idle. */
  private rewindAge = Infinity;
  private exhaleAge = Infinity;
  private bloomAge = Infinity;
  private negativeLit = false;
  /** Where the bloom comes from: 0 the climber, 1 the middle of the screen. */
  bloomCentre = 0;

  rewind(now: number, gate: FlashGate) {
    this.rewindAge = 0;
    this.negativeLit = gate.allow(now);
  }
  exhale() { this.exhaleAge = 0; }
  bloom(fromCentre: boolean) { this.bloomAge = 0; this.bloomCentre = fromCentre ? 1 : 0; }

  update(dt: number) {
    this.rewindAge += dt;
    this.exhaleAge += dt;
    this.bloomAge += dt;
  }

  /** The tape effects: up fast, out over the rest of the rewind. */
  get rewindLevel() {
    const t = this.rewindAge / REWIND_SEC;
    return t >= 1 ? 0 : Math.min(1, t * 8) * (1 - t) * (1 - t);
  }
  /** True for the one negative frame-run at the start of a rewind, if the gate allowed it. */
  get negative() { return this.negativeLit && this.rewindAge < NEGATIVE_SEC; }
  /** 0..1 as the exhale wave travels out; 0 when idle. */
  get exhaleLevel() { const t = this.exhaleAge / EXHALE_SEC; return t >= 1 ? 0 : t; }
  /** 0..1 as the bloom front travels out; 0 when idle. */
  get bloomLevel() { const t = this.bloomAge / BLOOM_SEC; return t >= 1 ? 0 : t; }
  reset() { this.rewindAge = this.exhaleAge = this.bloomAge = Infinity; this.negativeLit = false; }
}
