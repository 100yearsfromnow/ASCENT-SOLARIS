/**
 * The trip builds with the climb instead of running at full strength from the
 * first move. Four stages, the same on every world, are set by route progress
 * (and lifted one stage by Flow). Stage changes wait for the next beat, then ease
 * in. Each world keeps one vision and one distortion mode; this module only says
 * how strong each layer is.
 */
export interface Stage {
  name: 'CLEAR' | 'BUZZ' | 'TRIP' | 'PEAK';
  /** Route progress at which the stage starts. */
  from: number;
  /** Share of the world palette mixed into the scene (the wall keeps its light and dark shape). */
  tint: number;
  /** Opacity of the world's vision in the sky. */
  vision: number;
  /** Strength of the world's distortion mode in the sky and far background. */
  warp: number;
  /** Beat-synced ripple on the wall, capped in the shader so the rock stays readable. */
  ripple: number;
}

export const STAGES: readonly Stage[] = [
  { name: 'CLEAR', from: 0, tint: .1, vision: 0, warp: 0, ripple: 0 },
  { name: 'BUZZ', from: .25, tint: .35, vision: .3, warp: .25, ripple: 0 },
  { name: 'TRIP', from: .55, tint: .6, vision: 1, warp: .6, ripple: .6 },
  { name: 'PEAK', from: .85, tint: .85, vision: 1, warp: 1, ripple: 1 },
];

/** The stage for a share of the route climbed. */
export function stageAt(progress: number): number {
  let stage = 0;
  for (let i = 1; i < STAGES.length; i++) if (progress >= STAGES[i].from) stage = i;
  return stage;
}

/** The gold window of the breath: the beat everything lands on. */
export const BEAT = .82;
/** How long a stage change takes once it starts on a beat. */
export const TRANSITION = .6;
/** Shortest gap between two full-screen flashes: under 3 per second. */
export const FLASH_GAP = 1 / 2.9;

/** Lets a full-screen flash start only if the last one began at least FLASH_GAP ago. */
export class FlashGate {
  private last = -Infinity;
  allow(now: number): boolean {
    if (now - this.last < FLASH_GAP) return false;
    this.last = now;
    return true;
  }
}

/**
 * A screen-wide inversion (a shadow hazard, or the Moon's warning flash) whose
 * on and off edges each count as a flash and pass through the gate. A change
 * that comes too soon waits until the gate opens.
 */
export class Inversion {
  value = false;
  update(want: boolean, now: number, gate: FlashGate): boolean {
    if (want !== this.value && gate.allow(now)) this.value = want;
    return this.value;
  }
}

export interface TripInput {
  progress: number;
  /** Seconds of Flow left, 0 when none. */
  flow: number;
  resting: boolean;
  summit: boolean;
  /** 0..1 breath; the gold window is at BEAT and above. */
  breath: number;
  /** 0..1 through a hazard warning, or -1 when no hazard is coming. */
  omen: number;
  /** `?trip=full-psych`: every layer at full strength, whatever the stage. */
  full: boolean;
  /** Flow tier lift, in stages (eased by the caller); never past PEAK. */
  lift?: number;
}

type Level = 'tint' | 'vision' | 'warp' | 'ripple';
/** A level at a fractional stage, linear between neighbouring stages, held at PEAK. */
export function levelAt(key: Level, at: number): number {
  const x = Math.max(0, Math.min(STAGES.length - 1, at)), i = Math.min(STAGES.length - 2, Math.floor(x));
  return STAGES[i][key] + (STAGES[i + 1][key] - STAGES[i][key]) * (x - i);
}

/** The levels the renderer reads, eased between stages. */
export class TripCurve {
  /** The stage now shown, and the one the curve is easing toward. */
  stage = 0;
  private target = 0;
  private from = 0;
  private blend = 1;
  private armed = false;
  private wasOnBeat = false;
  /** Counts stage changes, for the HUD tick. */
  changes = 0;
  tint = STAGES[0].tint;
  vision = STAGES[0].vision;
  warp = STAGES[0].warp;
  ripple = STAGES[0].ripple;
  /** The beat pulse, 0..1: peaks on the gold window. */
  pulse = 0;
  /** The hazard spike, 0..1: rises through the warning, then falls back to the stage level. */
  spike = 0;

  /** The stage the inputs ask for: progress, lifted by Flow, eased down one while resting. */
  static wanted(i: Pick<TripInput, 'progress' | 'flow' | 'resting' | 'summit'>): number {
    if (i.summit) return STAGES.length - 1;
    let stage = stageAt(i.progress);
    if (i.flow > 0) stage = Math.min(STAGES.length - 1, stage + 1);
    if (i.resting) stage = Math.max(0, stage - 1);
    return stage;
  }

  update(dt: number, i: TripInput): void {
    const want = TripCurve.wanted(i);
    const onBeat = i.breath >= BEAT;
    if (want !== this.target) { this.target = want; this.armed = true; }
    // A change starts on the next beat (or at once when already on it).
    if (this.armed && onBeat && (!this.wasOnBeat || this.blend >= 1)) {
      this.from = this.stage;
      this.stage = this.target;
      this.blend = 0;
      this.armed = false;
      this.changes++;
    }
    this.wasOnBeat = onBeat;
    this.blend = Math.min(1, this.blend + dt / TRANSITION);
    const k = this.blend * this.blend * (3 - 2 * this.blend);
    const a = STAGES[this.from], b = STAGES[this.stage];
    this.tint = a.tint + (b.tint - a.tint) * k;
    this.vision = a.vision + (b.vision - a.vision) * k;
    this.warp = a.warp + (b.warp - a.warp) * k;
    this.ripple = a.ripple + (b.ripple - a.ripple) * k;
    // Flow lifts every level toward the next stages, never past PEAK.
    const lift = i.lift ?? 0;
    if (lift > 0) {
      const at = this.from + (this.stage - this.from) * k;
      this.tint += levelAt('tint', at + lift) - levelAt('tint', at);
      this.vision += levelAt('vision', at + lift) - levelAt('vision', at);
      this.warp += levelAt('warp', at + lift) - levelAt('warp', at);
      this.ripple += levelAt('ripple', at + lift) - levelAt('ripple', at);
    }
    // Strongest on the gold window, quiet between breaths.
    this.pulse = Math.max(0, (i.breath - .35) / (1 - .35)) ** 2;
    this.spike = omen(i.omen);
    if (i.full) this.tint = this.vision = this.warp = this.ripple = 1;
  }
}

/** A readable spike: rises over the first 40% of a warning, holds, and falls away before impact. */
export function omen(x: number): number {
  if (x < 0 || x > 1) return 0;
  const rise = Math.min(1, x / .4), fall = Math.min(1, (1 - x) / .15);
  return rise * rise * (3 - 2 * rise) * fall;
}
