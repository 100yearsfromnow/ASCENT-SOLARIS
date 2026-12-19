/** The suit ring's warning icons, one per kind of danger. */
export type Icon = 'gust' | 'frost' | 'dust' | 'sun' | 'heat' | 'leap' | 'lava' | 'rain' | 'drift' | 'fall' | 'geyser' | 'dark' | 'flare' | 'crack';

/**
 * A world's timed danger:
 * - gust: a move during the gust is blown off the rock;
 * - dust: a storm hides every stone but the suggested one;
 * - lava: one side of the face bursts; hands on that side burn;
 * - rain: wet stones hold only on gold;
 * - geyser: a vent under one stone erupts; a hand on it is blown off;
 * - sunline: dawn climbs the face from below; stay above it.
 */
export type EventKind = 'gust' | 'dust' | 'lava' | 'rain' | 'geyser' | 'sunline';

export interface EventRules {
  kind: EventKind;
  /** The event begins above this altitude, metres. */
  fromM?: number;
  /** One cycle: calm, then the warning, then the event itself. */
  everySec: number;
  warnSec: number;
  lastsSec: number;
  /** sunline: rows the dawn climbs per second, and the head start it gives, in rows. */
  speed?: number;
  lead?: number;
}

/**
 * The clock of a world's timed danger. Pauses (back to calm) while the climb
 * hasn't started, below fromM, on a rest ledge and on a crumbling stone, so two
 * dangers never stack. The sunline instead climbs steadily behind you.
 */
export class Event {
  clock = 0;
  /** lava: the side that bursts, -1 left or 1 right. geyser: the stone that erupts. */
  target = 0;
  /** sunline: the row dawn has reached. */
  sun = -Infinity;

  constructor(readonly rules: EventRules) {}

  get kind(): EventKind { return this.rules.kind; }
  private get start(): number { return this.rules.everySec - this.rules.lastsSec; }
  get active(): boolean { return this.kind !== 'sunline' && this.clock >= this.start; }
  get warning(): boolean { return this.kind !== 'sunline' && !this.active && this.clock >= this.start - this.rules.warnSec; }
  /** Warning or active: worth an icon on the ring. */
  get alert(): boolean { return this.warning || this.active; }
  /** Seconds until it starts, while warning. */
  get countdown(): number { return Math.ceil(this.start - this.clock); }

  /** Rows dawn is below the hips, for the ring and the tape; negative once it has caught you. */
  lead(step: number): number { return step + 1.5 - this.sun; }

  /** Set dawn a head start below a row, after a start, a resume or a fall. */
  place(step: number): void {
    this.sun = step - (this.rules.lead ?? 5);
    this.clock = 0;
  }

  /**
   * Advance the clock. `on`: the climb is underway and nothing else is
   * happening. Returns 'warn' or 'start' on the frame each begins.
   */
  update(dt: number, metres: number, on: boolean, step: number): 'warn' | 'start' | 'caught' | undefined {
    const r = this.rules;
    if (this.kind === 'sunline') {
      if (!on) return;
      this.sun += dt * (r.speed ?? .4);
      if (this.lead(step) <= 0) return 'caught';
      return;
    }
    if (!on || metres < (r.fromM ?? 0)) { this.clock = 0; return; }
    const warned = this.warning, active = this.active;
    this.clock = (this.clock + dt) % r.everySec;
    if (!active && this.active) return 'start';
    if (!warned && this.warning) return 'warn';
  }
}
