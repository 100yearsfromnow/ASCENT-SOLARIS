/** Real seconds, independent of the physics step cap. Start only when visible. */
export class WorldEntry {
  readonly duration: number;
  private start?: number;
  private clicked=false;

  constructor(atlas=false){
    this.duration=atlas ? 1 : 3;
  }

  progress(now:number){
    this.start ??= now;
    return Math.min(1,Math.max(0,(now-this.start)/this.duration));
  }

  lampClick(progress:number){
    if(this.clicked || progress<.19 || progress>=1) return false;
    this.clicked=true;
    return true;
  }
}
