import type { Breath } from '../suit/Breath';

/** Draw and hit-test the same projected hold in CSS pixels. */
export class Target {
  readonly element=document.createElement('div');
  private x=0;
  private y=0;
  private radius=0;
  private missTime=0;
  constructor(container: HTMLElement) {
    this.element.className='target';
    this.element.setAttribute('aria-hidden','true');
    container.appendChild(this.element);
    this.hide();
  }
  hide(){ this.element.hidden=true; }
  hit(x:number,y:number){
    return !this.element.hidden && Math.hypot(x-this.x,y-this.y)<=this.radius;
  }
  miss(){this.missTime=.22;}
  draw(x:number,y:number,b:Breath,blocked:boolean,dt:number){
    this.element.hidden=false;
    this.x=x;this.y=y;
    this.radius=Math.max(29,Math.min(41,innerWidth*.087));
    const size=2*this.radius;
    this.missTime=Math.max(0,this.missTime-dt);
    const style=this.element.style;
    style.width=style.height=size+'px';
    style.transform='translate3d('+Math.round(x-this.radius)+'px,'+Math.round(y-this.radius)+'px,0)';
    style.setProperty('--pulse',String(1.25-b.value*.49));
    this.element.dataset.phase=this.missTime?'miss':blocked?'wind':b.onBreath?'perfect':b.open?'open':'wait';
  }
}
