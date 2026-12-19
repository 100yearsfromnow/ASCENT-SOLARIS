/** Seconds for one full breath, in and out. Will come from the world later. */
const PERIOD = 3.2;
/** Lungs fuller than this count as "on the breath" (about a third of each cycle). */
const ON_THRESHOLD = 0.7;

/** The suit's breathing pulse. Moves made on the breath are steady; off it, they slip. */
export class Breath {
  private time = 0;
  /** 0 = empty lungs, 1 = full. */
  value = 0;

  update(dt: number): void {
    this.time = (this.time + dt) % PERIOD;
    this.value = (1 - Math.cos((this.time / PERIOD) * Math.PI * 2)) / 2;
  }

  get onBreath(): boolean {
    return this.value >= ON_THRESHOLD;
  }
}
