export interface Hazard {
  kind:'gust'|'tremor'|'shadow'|'ray';
  label?:string;
  delay:number;
  warning:number;
  duration:number;
}

/** Separate warning and impact clocks so changing altitude cannot skip a cue. */
export class Encounter {
  private elapsed=0;
  private index=0;
  private list:Hazard[];
  constructor(list:Hazard[]){ this.list=list; }
  get event(){ return this.list[this.index]; }
  get warning(){ return !!this.event && this.elapsed>=this.event.delay && !this.active; }
  get remaining(){
    return this.event ? this.event.delay+this.event.warning+this.event.duration-this.elapsed : 0;
  }
  get active(){ return this.event && this.remaining<=this.event.duration ? this.event.kind : undefined; }
  get force(){ return this.active==='gust'||this.active==='tremor'; }
  /** 0..1 through the warning before the next hazard, or -1: the trip's warning spike follows it. */
  get omen(){
    if(!this.warning) return -1;
    return Math.min(1,Math.max(0,1-(this.remaining-this.event.duration)/this.event.warning));
  }
  get message(){
    if(!this.active && !this.warning) return '';
    if(this.event.label) return this.event.label + (this.event.kind==="gust" || this.event.kind==="tremor" ? " · Hold to brace" : this.warning ? " ahead" : "");
    switch(this.event.kind){
      case 'gust': return this.warning?'Wind rising · Hold to brace':'Gust · Keep holding';
      case 'tremor': return this.warning?'Tremor coming · Hold to brace':'Tremor · Keep holding';
      case 'shadow': return this.warning?'Black shadow ahead':'Shadow · Hold hidden';
      case 'ray': return this.warning?'Cosmic ray incoming':'Cosmic ray';
    }
  }
  tick(dt:number,braced:boolean){
    if(!this.event) return false;
    this.elapsed+=dt;
    if(this.remaining<=0){
      this.elapsed=0;
      this.index=(this.index+1)%this.list.length;
    }
    return this.force && !braced;
  }
}

export function nextStep(row:number,last:number,interval:number){
  // Jump over one row halfway between ledges. Leave the summit approach intact.
  const gap=row%interval===Math.floor(interval/2) && row+5<last;
  return {gap,row:Math.min(last,row+(gap?2:1))};
}
export function catchSeconds(seconds:number,gravity:number){
  return seconds*(gravity<.3?1.65:1);
}
