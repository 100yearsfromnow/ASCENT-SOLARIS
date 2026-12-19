/** The inner half of each bright interval is a perfect reach. */
export class Breath {
  private time = 0;
  value = 0;
  update(dt:number) {
    this.time=(this.time+dt)%1.8;
    this.value=(1-Math.cos(this.time*Math.PI/0.9))/2;
  }
  get open(){return this.value>=.35;}
  get onBreath(){return this.value>=.82;}
}
