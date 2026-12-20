import { spring } from './hud';

/**
 * The Flow multiplier as one big wobbling number (×2, ×3, ×4) beside the climber's
 * HUD. It springs on a tier up and shatters on a reset. Never takes a touch.
 * Hidden at ×1 with no Flow; still under Reduce Motion.
 */
export class FlowMeter {
  readonly element=document.createElement('div');
  private readonly digits=document.createElement('b');
  private shown=-1;
  private age=9;
  private time=0;
  private breaking=0;
  constructor(container:HTMLElement){
    this.element.className='flow-meter';
    this.element.setAttribute('role','status');
    this.element.append(this.digits);
    this.element.hidden=true;
    container.append(this.element);
  }
  /** Each frame: tier 1-4, Flow count, on screen or not. */
  update(dt:number,tier:number,flow:number,visible:boolean,vivid:boolean){
    this.time+=dt;
    this.age+=dt;
    this.breaking=Math.max(0,this.breaking-dt);
    if(!this.breaking) this.digits.style.opacity='';
    const on=visible && (tier>1 || flow>0 || this.breaking>0);
    if(this.element.hidden===on) this.element.hidden=!on;
    if(this.shown!==tier){
      if(tier>this.shown && this.shown>0) this.age=0;
      this.shown=tier;
      this.digits.textContent='×'+tier;
      this.element.dataset.tier=String(tier);
      this.element.setAttribute('aria-label','Flow ×'+tier);
    }
    if(!on) return;
    if(!vivid){ this.digits.style.transform=''; return; }
    const pop=spring(this.age);
    const wobble=Math.sin(this.time*2.6)*(2+tier);
    this.digits.style.transform='rotate('+wobble.toFixed(1)+'deg) scale('+(1+.55*pop+.03*Math.sin(this.time*5)).toFixed(3)+')';
  }
  /** A reset: the number breaks into shards that fly apart. */
  shatter(vivid:boolean){
    if(!vivid || this.element.hidden) return;
    const text=this.digits.textContent??'';
    this.breaking=.52;
    this.digits.style.opacity='0'; // the whole number is gone; only its shards fly
    for(let i=0;i<6;i++){
      const shard=document.createElement('i');
      shard.textContent=text;
      shard.style.clipPath='polygon(50% 50%,'+[0,1,2].map(k=>{const a=(i+k*.5)/6*Math.PI*2;return (50+60*Math.cos(a)).toFixed(0)+'% '+(50+60*Math.sin(a)).toFixed(0)+'%';}).join(',')+')';
      this.element.append(shard);
      const a=i/6*Math.PI*2;
      shard.animate([{transform:'translate(0,0) rotate(0)',opacity:1},
        {transform:'translate('+Math.cos(a)*46+'px,'+Math.sin(a)*46+'px) rotate('+(i%2?40:-40)+'deg)',opacity:0}],
        {duration:520,easing:'cubic-bezier(.2,.7,.4,1)'}).onfinish=()=>shard.remove();
    }
  }
}
