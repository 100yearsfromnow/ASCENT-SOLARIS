import * as THREE from 'three';
import { zoneAt } from '../worlds/Route';
import type { World, Zone } from '../worlds/World';

/** The suit keeps you comfortable down to this feels-like temperature, °C... */
const COLD_OK = -15;
/** ...and up to this; past them the hands go numb or the suit overheats. */
const HEAT_OK = 60;
const RANGE = 30; // degrees past the limit to full stress (in vacuum, twice this)
const SOAK = 1/14; // how quickly the suit gives in, per second
const NUMB = .7;

/**
 * Temperature and wind where the climber is, from the world's zones, and how
 * the suit copes. Stress runs from -1 (frozen) through 0 to +1 (overheated).
 * Standing still soaks it in; climbing warms cold hands; a ledge resets it.
 */
export class Climate {
  temperature = 0;
  wind = 0;
  /** Wind chill, or the bare temperature where there is no air. */
  feels = 0;
  stress = 0;
  zone = 0;
  private readonly vacuum: boolean;
  private readonly cold: number;
  private readonly heat: number;

  constructor(private readonly world: World) {
    this.vacuum = world.sky.ground === 'plains';
    // No air: far less heat is lost, so the suit copes with much colder rock.
    this.cold = world.suit?.coldC ?? (this.vacuum ? COLD_OK - 105 : COLD_OK);
    this.heat = world.suit?.heatC ?? HEAT_OK;
    this.at(0);
  }

  get current(): Zone { return this.world.zones[this.zone]; }

  /** Numb hands or an overheating suit: only gold timing holds. */
  get numb(): boolean { return Math.abs(this.stress) >= NUMB; }

  /** Move cost from fighting the cold or heat. */
  get cost(): number { return 1 + .6*Math.max(0, Math.abs(this.stress) - .2); }

  /** Read the conditions at an altitude; gusts add to the wind. Returns true on entering a new zone. */
  at(metres: number, gust = 0): boolean {
    const zones = this.world.zones;
    const i = zoneAt(zones, metres);
    const a = zones[i], b = zones[i+1];
    // Air changes temperature gradually with height; bare rock in vacuum is either
    // in sunlight or in shadow, so it changes only where the next zone begins.
    const k = !b ? 0 : this.vacuum ? THREE.MathUtils.smoothstep(metres, b.fromM - 150, b.fromM)
      : THREE.MathUtils.clamp((metres - a.fromM)/(b.fromM - a.fromM), 0, 1);
    this.temperature = b ? THREE.MathUtils.lerp(a.temperatureC, b.temperatureC, k) : a.temperatureC;
    this.wind = (b ? THREE.MathUtils.lerp(a.windKmh, b.windKmh, k) : a.windKmh) + gust;
    const t = this.temperature, v = Math.pow(Math.max(this.wind, 4.8), .16);
    // Wind chill (Environment Canada), for cold air with some wind.
    this.feels = !this.vacuum && t <= 10 && this.wind > 4.8 ? 13.12 + .6215*t - 11.37*v + .3965*t*v : t;
    const changed = i !== this.zone;
    this.zone = i;
    return changed;
  }

  /** The stress the suit is drifting toward. */
  get pull(): number {
    const range = this.vacuum ? 2*RANGE : RANGE;
    if (this.feels < this.cold) return -Math.min(1, (this.cold - this.feels)/range);
    if (this.feels > this.heat) return Math.min(1, (this.feels - this.heat)/range);
    return 0;
  }

  update(dt: number, resting: boolean): void {
    if (resting) { this.stress *= Math.max(0, 1 - dt*1.5); return; }
    this.stress += (this.pull - this.stress)*Math.min(1, dt*SOAK);
  }

  /** Each move pumps warm blood to the hands. */
  moved(): void {
    if (this.stress < 0) this.stress = Math.min(0, this.stress + .035);
  }

  /** "-18 °C", or the feels-like temperature when wind makes it much colder. */
  label(): string {
    const t = Math.round(this.temperature), f = Math.round(this.feels);
    const sign = (n: number) => (n < 0 ? '−' + -n : String(n)) + '°C';
    return f < t - 4 ? sign(t) + ' (' + sign(f) + ')' : sign(t);
  }
}
