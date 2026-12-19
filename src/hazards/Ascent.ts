export interface Conditions {
  /** Seconds a ledge takes to refill stamina. */
  restSec: number;
  /** Base cost of a move off the gold, in stamina. */
  energyCost: number;
  /** Below this altitude, moves are cheap. */
  staminaM: number;
  /** Above this altitude, some stones crumble (brittleChance of them, default .11). */
  brittleM?: number;
  brittleChance?: number;
  /** Above this altitude, moves cost a third more. */
  deathZoneM?: number;
  /** Seconds a crumbling stone holds. */
  breakSec?: number;
  /** A rest ledge every this many rows. */
  checkpointSteps: number;
}

export type Rock = 'normal' | 'rest';
export type Risk = 'gust' | 'crumble' | 'exhausted' | 'slip' | 'launch' | 'burn' | 'geyser' | 'sun';

/**
 * Stamina, rest ledges, crumbling stones and the score of one climb. All clocks
 * run in simulation time. A step is a row of stones: where the boots are.
 */
export class Ascent {
  energy = 100;
  restLeft = 0;
  idle = 0;
  /** A hand is on a crumbling stone; `crack` counts how long. */
  brittle = false;
  crack = 0;
  falls = 0;
  moves = 0;
  perfect = 0;
  step = 0;
  started = false;
  private note = '';
  private remaining = 0;

  constructor(readonly rules: Conditions, readonly height: number, readonly last: number) {}

  get resting() { return this.restLeft > 0; }
  get breakSec() { return this.rules.breakSec ?? 3; }
  altitude(step = this.step) { return this.height * step / this.last; }
  get high() { return this.altitude() >= (this.rules.deathZoneM ?? Infinity); }
  get checkpoint() { return this.step - this.step % this.rules.checkpointSteps; }
  get stars() { return this.falls ? 1 : this.moves && this.perfect >= .9 * this.moves ? 3 : 2; }

  rock(step: number): Rock {
    if (step === 0 || step === this.last) return 'normal';
    return step % this.rules.checkpointSteps === 0 ? 'rest' : 'normal';
  }

  private beginRest() { this.restLeft = this.rules.restSec; }

  resume(step: number, data?: string | null) {
    this.step = step;
    if (this.rock(step) === 'rest') this.beginRest();
    if (!data) return;
    try {
      const saved = JSON.parse(data);
      if (saved.step !== step) return;
      this.energy = Math.max(1, Math.min(100, Number(saved.energy) || 100));
      if (this.rock(step) === 'rest' && typeof saved.restLeft === 'number') {
        this.restLeft = Math.max(0, Math.min(this.rules.restSec, saved.restLeft));
      }
      this.moves = Math.max(0, Number(saved.moves) || 0);
      this.falls = Math.max(0, Number(saved.falls) || 0);
      this.perfect = Math.min(this.moves, Math.max(0, Number(saved.perfect) || 0));
    } catch { /* An old save can still be played. */ }
  }

  snapshot() {
    const { step, energy, moves, perfect, falls, restLeft } = this;
    return JSON.stringify({ step, energy, moves, perfect, falls, restLeft });
  }

  announce(text: string, seconds = 2.6) {
    this.note = text;
    this.remaining = seconds;
  }

  /**
   * Pay for a move before it happens. `rows`: how far the body climbs; `leap`:
   * both boots leave the rock; `scale` carries the stone's grip, the cold and the dose.
   */
  attempt(onBeat: boolean, rows: number, leap: boolean, scale = 1): Risk | undefined {
    const gentle = this.altitude() < this.rules.staminaM;
    const cost = (onBeat ? 2.6 : gentle ? 4 : this.rules.energyCost) * (rows > 1 ? 1.6 : 1) *
      (leap ? 1.3 : 1) * (this.high ? 1.3 : 1) * scale;
    if (cost >= this.energy) return 'exhausted';
    this.energy -= cost;
    this.idle = 0;
    this.moves++;
    if (onBeat) this.perfect++;
    this.started = true;
  }

  land(step: number) {
    const previous = this.altitude();
    this.step = step;
    this.idle = 0;
    const h = this.altitude(), r = this.rules;
    if (this.rock(step) === 'rest') this.beginRest();
    if (previous < r.staminaM && h >= r.staminaM && r.staminaM > 0) this.announce('Thinner air  ·  Gold saves stamina', 3);
    if (r.brittleM !== undefined && previous < r.brittleM && h >= r.brittleM) this.announce('Red stones crumble  ·  Keep moving', 3);
    if (r.deathZoneM !== undefined && previous < r.deathZoneM && h >= r.deathZoneM) this.announce('Death zone  ·  Moves cost more', 3);
  }

  /** Returns a risk when the climber comes off. `busy`: the body is moving. */
  tick(dt: number, busy: boolean): Risk | undefined {
    this.remaining -= dt;
    if (this.step === this.last) return;
    if (this.resting) {
      const duration = this.restLeft;
      this.restLeft = Math.max(0, duration - dt);
      this.energy += (100 - this.energy) * Math.min(1, dt / duration);
      if (!this.resting) {
        this.started = true;
        this.energy = 100;
      }
      return;
    }
    if (!this.brittle) this.crack = 0;
    if (!this.started) {
      if (!busy && !this.brittle) this.energy = Math.min(100, this.energy + dt * 16);
      return;
    }
    if (this.brittle) {
      this.crack += dt;
      if (this.crack >= this.breakSec) return 'crumble';
      return;
    }
    if (busy) return;
    this.idle += dt;
    if (this.idle > 1.4) this.energy = Math.min(100, this.energy + dt * (this.high ? 16 : 24));
  }

  recover(step: number) {
    this.step = step;
    this.idle = this.crack = 0;
    this.brittle = false;
    if (this.rock(step) === 'rest') {
      this.energy = Math.min(40, this.energy);
      this.beginRest();
    } else this.energy = Math.max(55, this.energy);
  }

  message() {
    if (this.resting) return 'Resting  ·  ' + Math.ceil(this.restLeft) + 's';
    if (this.brittle) return 'Crumbling  ·  ' + Math.ceil(this.breakSec - this.crack) + 's';
    if (this.energy < 26) return 'Low stamina  ·  Pause';
    if (this.remaining > 0) return this.note;
    return '';
  }
}
