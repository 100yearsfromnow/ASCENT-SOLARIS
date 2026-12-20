import { palette } from './Sticker';

/**
 * Trip wipes between screens, in the destination's palette: the new screen is
 * already in place and the wipe peels off it. Drawn into a tiny canvas that CSS
 * upscales with sharp pixels; it never takes a touch. One ImageData, reused.
 */
export type WipeKind='melt'|'iris'|'sort'|'tear'|'zoom';
export const WIPES:readonly WipeKind[]=['melt','iris','sort','tear'];
const W=72;

const hash=(n:number)=>{ const s=Math.sin(n*127.1)*43758.5453; return s-Math.floor(s); };

/**
 * Whether the pixel at (x,y) in 0..1 is still covered at progress p (0 all covered,
 * 1 clear), and the palette index it shows. Pure: tested without a DOM.
 */
export function cover(kind:WipeKind,x:number,y:number,p:number,aspect:number):number{
  switch(kind){
    case 'melt':{ // columns drip off the bottom at their own speed
      const col=Math.floor(x*W), drop=p*1.9-.6*hash(col);
      return y<drop?-1:Math.floor(col/3+y*10)%4;
    }
    case 'iris':{ // a kaleidoscope iris opens from the middle
      const dx=(x-.5)*aspect, dy=y-.5, r=Math.hypot(dx,dy);
      const a=Math.abs(((Math.atan2(dy,dx)/Math.PI*3)%1+1)%1-.5); // folded six ways
      const edge=p*1.25*(1+.35*a);
      return r<edge?-1:((Math.floor(r*14-a*4+p*6)%4)+4)%4;
    }
    case 'sort':{ // rows sorted light to dark, each row sliding away at its own pace
      const row=Math.floor(y*W/aspect/2), reach=p*2.1-.9*hash(row+7);
      return x<reach?-1:Math.min(3,Math.floor((x-reach)/Math.max(.05,1-reach)*4));
    }
    case 'tear':{ // bands tear sideways in alternate directions with a chromatic edge
      const band=Math.floor(y*24), dir=band%2?1:-1, slide=p*(1.4+.6*hash(band+3))*dir;
      const u=x-slide;
      if(u<0 || u>1) return -1;
      return Math.abs(u-(dir>0?0:1))<.04?(dir>0?1:2):(band+Math.floor(u*3))%4;
    }
    case 'zoom':{ // a fractal zoom into the plinth mountain: nested peaks falling past
      const dx=(x-.5)*aspect, dy=y-.6;
      const m=Math.max(-dy+1.6*Math.abs(dx),dy*1.4)+1e-4; // a triangle, apex up
      const hole=Math.pow(2,p*8)/128-.008;
      if(m<hole) return -1;
      return ((Math.floor(Math.log2(m)*1.5-p*9)%4)+4)%4;
    }
  }
}

export class Wipe {
  readonly canvas=document.createElement('canvas');
  private readonly ctx:CanvasRenderingContext2D;
  private image?:ImageData;
  private kind:WipeKind='melt';
  private start=0;
  private running=false;
  private next=0;
  private readonly rgb=new Uint8Array(12);
  constructor(container:HTMLElement){
    this.canvas.className='wipe';
    this.canvas.setAttribute('aria-hidden','true');
    this.canvas.hidden=true;
    this.ctx=this.canvas.getContext('2d')!;
    container.append(this.canvas);
  }
  private get quiet(){ return document.body.classList.contains('quiet') || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  /** The next of the four kinds, in turn. */
  nextKind(){ return WIPES[this.next++%WIPES.length]; }
  get still(){ return this.quiet; }
  /** Play a wipe over the screen just put in place; the next of the four kinds if none is named. */
  play(kind?:WipeKind){
    if(this.quiet) return;
    this.kind=kind ?? this.nextKind();
    palette().forEach((hex,i)=>{
      const n=parseInt(hex.replace('#','').padEnd(6,'0').slice(0,6),16);
      this.rgb[i*3]=n>>16; this.rgb[i*3+1]=n>>8&255; this.rgb[i*3+2]=n&255;
    });
    const h=Math.max(1,Math.round(W*innerHeight/Math.max(1,innerWidth)));
    if(this.canvas.width!==W || this.canvas.height!==h){ this.canvas.width=W; this.canvas.height=h; this.image=undefined; }
    this.image??=this.ctx.createImageData(W,h);
    this.start=performance.now();
    this.canvas.hidden=false;
    this.draw(0);
    if(!this.running){ this.running=true; requestAnimationFrame(this.frame); }
  }
  private readonly frame=(now:number)=>{
    const p=(now-this.start)/(this.kind==='zoom'?900:620);
    if(p>=1){ this.canvas.hidden=true; this.running=false; return; }
    this.draw(p);
    requestAnimationFrame(this.frame);
  };
  private draw(p:number){
    const img=this.image!, d=img.data, w=img.width, h=img.height, aspect=w/h;
    const e=1-(1-p)*(1-p); // ease out: the cover leaves quickly, then lingers at the edges
    for(let j=0,o=0;j<h;j++) for(let i=0;i<w;i++,o+=4){
      const k=cover(this.kind,(i+.5)/w,(j+.5)/h,e,aspect);
      if(k<0){ d[o+3]=0; continue; }
      d[o]=this.rgb[k*3]; d[o+1]=this.rgb[k*3+1]; d[o+2]=this.rgb[k*3+2]; d[o+3]=255;
    }
    this.ctx.putImageData(img,0,0);
  }
}
