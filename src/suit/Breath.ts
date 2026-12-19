/** Seconds per breath. The music runs 8 steps per breath, so the peak lands on the downbeat. */
export const BREATH_SEC = 1.8;

/** The inner half of each bright interval is a perfect reach. */
export class Breath {
  private time = 0;
  value = 0;
  /** phase: 0..1 through the breath from the music clock (peak at 0.5), or undefined to run free. */
  update(dt:number, phase?:number) {
    this.time = phase === undefined ? (this.time+dt)%BREATH_SEC : phase*BREATH_SEC;
    this.value=(1-Math.cos(this.time*Math.PI*2/BREATH_SEC))/2;
  }
  get open(){return this.value>=.35;}
  get onBreath(){return this.value>=.82;}
}
