import * as THREE from 'three';
import { zoneAt } from '../worlds/Route';
import type { World } from '../worlds/World';

/** How a world's radiation plays: real dose rates, on a compressed clock. */
export interface RadiationRules {
  /** Real hours of exposure per second of play. */
  hoursPerSecond: number;
  /** The suit's dose budget for one climb, mSv. Past it, moves cost more. */
  limitMSv: number;
  /** Solar particle events, on worlds with no air or magnetic field to stop them. */
  flare?: {
    everySec: number;
    warnSec: number;
    lastsSec: number;
    /** Dose rate in the open during a flare, µSv/h. */
    rateUSvH: number;
    /** Share that gets through while braced still on the rock, the suit shield up. */
    braced: number;
  };
}

/**
 * Dose where the climber is. The background rate comes from the world's zones;
 * flares add a burst. A rest ledge is full shelter; holding still raises the
 * suit's shield; moving during a flare takes the full dose.
 */
export class Radiation {
  /** µSv/h reaching the climber right now. */
  rate = 0;
  /** mSv taken this climb. */
  dose = 0;
  clock = 0;
  readonly rules?: RadiationRules;
  private readonly vacuum: boolean;

  constructor(private readonly world: World) {
    this.rules = world.radiation;
    this.vacuum = world.sky.ground === 'plains';
  }

  /** 0 .. 1 of the dose budget, and more past it. */
  get load(): number { return this.rules ? this.dose / this.rules.limitMSv : 0; }
  get over(): boolean { return this.load >= 1; }
  /** Move cost from radiation fatigue. */
  get cost(): number { return 1 + .4*Math.min(1, this.load); }

  private get start(): number {
    const f = this.rules?.flare;
    return f ? f.everySec - f.lastsSec : Infinity;
  }
  get flaring(): boolean { return this.clock >= this.start; }
  get warning(): boolean { return !this.flaring && this.clock >= this.start - (this.rules?.flare?.warnSec ?? 0); }
  /** Seconds until the flare, while warning. */
  get countdown(): number { return Math.ceil(this.start - this.clock); }

  /** Background rate at an altitude, from the zones: gradual in air, sudden on bare rock. */
  background(metres: number): number {
    const zones = this.world.zones;
    const i = zoneAt(zones, metres);
    const a = zones[i].radiationUSvH ?? 0, next = zones[i+1];
    if (!next) return a;
    const k = this.vacuum ? THREE.MathUtils.smoothstep(metres, next.fromM - 150, next.fromM)
      : THREE.MathUtils.clamp((metres - zones[i].fromM)/(next.fromM - zones[i].fromM), 0, 1);
    return THREE.MathUtils.lerp(a, next.radiationUSvH ?? 0, k);
  }

  /** started: the climb is underway; moving: a limb is in motion; sheltered: on a rest ledge. */
  update(dt: number, metres: number, started: boolean, moving: boolean, sheltered: boolean): void {
    const r = this.rules;
    if (!r) return;
    const f = r.flare;
    if (f && started) this.clock = (this.clock + dt) % f.everySec;
    const burst = f && this.flaring ? f.rateUSvH * (sheltered ? 0 : moving ? 1 : f.braced) : 0;
    this.rate = this.background(metres) + burst;
    this.dose += this.rate * dt * r.hoursPerSecond / 1000;
  }

  /** "75 µSv" or "12 mSv", for the summit. */
  label(): string {
    if (this.dose < 1) return Math.round(this.dose*1000) + ' µSv';
    return (this.dose < 10 ? this.dose.toFixed(1) : String(Math.round(this.dose))) + ' mSv';
  }
}
