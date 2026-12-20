import { read } from '../game/Session';
import { trips } from '../worlds/tripPresets';
import { pose } from './hud';
import { CREAM, NIGHT, ORANGE } from './brand';

// Schematic flight path in campaign order. Planet positions are not to scale.
const stops = [
  ['Earth', '#438cf4'], ['Moon', '#c0c2cb'], ['Mars', '#f16b46'],
  ['Mercury', '#b99c88'], ['Venus', '#e9ac52'], ['Vesta', '#a3a3b7'],
  ['Io', '#ffc958'], ['Titan', '#eba147'], ['Iapetus', '#d1bba7'],
  ['Miranda', '#80bdb7'], ['Triton', '#91b6ee'], ['Pluto', '#eeb899'],
] as const;

const W=240, H=474, TOP=36; // TOP: room for the logo above the header

const RADII=[14,11,12,10,14,8,10,13,9,9,11,9];
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));

/**
 * Each world's trip shader, in miniature on its sphere: a value 0..1 from the
 * surface point (x, y in -1..1), its angle and radius, the light and the time.
 */
function pattern(i:number,x:number,y:number,l:number,t:number){
  const r=Math.hypot(x,y), a=Math.atan2(y,x);
  const s=(v:number)=>.5+.5*Math.sin(v);
  switch(i){
    case 0: return s(7*y+1.6*Math.sin(3*x+t)+t*1.4); // aurora bands
    case 1: return (l>.5)!==(Math.sin(5*y+3*Math.sin(2*x+t)-t)>0)?1:0; // solarized halves
    case 2: return s(22*r-3*t); // refracted rings
    case 3: return s(12*a+4*Math.sin(6*r-t)+t); // corona petals
    case 4: return s(9*x+3*Math.sin(6*y+t)+2*Math.sin(4*x-t)); // oil lenses
    case 5: { const g=[x*5+y*3-t,x*5-y*3,y*6+t*.5].map(v=>Math.abs(v-Math.round(v))); return Math.min(...g)<.12?1:.25; } // lattice
    case 6: return s(10*a+2*Math.sin(t+8*r))*s(16*r-3*t); // mandala
    case 7: return Math.abs(Math.sin(6*x+Math.sin(5*y+t))+Math.sin(6*y+Math.sin(4*x-t)))<.45?1:.2; // caustic net
    case 8: return (x+.25*Math.sin(t+2*y)>0)!==(Math.sin(30*r-2*t)>0)?1:0; // op-art polarity
    case 9: { const d=-Math.log(Math.max(.05,r)); return ((d*3+a/Math.PI+t*.7)%1+1)%1; } // tunnel steps
    case 10: return ((Math.floor(6*a/Math.PI+t*.4)*.37+r)%1); // prism shards
    default: return Math.abs(Math.sin(9*x+6*y+3*Math.sin(5*y+t)))<.2?1:.1; // glowing veins
  }
}

function position(i:number){
  return [40+80*(Math.floor(i/3)%2 ? 2-i%3 : i%3),100+74*Math.floor(i/3)];
}

/** Best stars on a world, 0 before its first summit. */
export function bestStars(id:string){
  try { return Math.max(0,Math.min(3,Number(JSON.parse(read('best:'+id) ?? '{}').stars) || 0)); } catch { return 0; }
}

/** A five-pixel star, centred at x, y. */
function star(c:CanvasRenderingContext2D,x:number,y:number,color:string){
  c.fillStyle=color;
  c.fillRect(x-.5,y-2.5,1,5);
  c.fillRect(x-2.5,y-.5,5,1);
  c.fillRect(x-1.5,y-1.5,3,3);
}

export class Atlas {
  private destination=0;
  private readonly chart=document.createElement('canvas');
  private readonly labels:{str:string;x:number;y:number;color:string;px:number}[]=[];
  private time=0;
  private last=-1;
  private flags=new Set<string>();
  private readonly globes=document.createElement('canvas');
  private readonly mark=document.createElement('canvas');
  get background(){return trips[stops[this.destination][0].toLowerCase()];}

  update(dt:number,vivid:boolean){
    this.time+=dt;
    const frame=vivid?Math.floor(this.time*24):0;
    if(this.last===frame) return;
    this.last=frame;
    const c=this.canvas.getContext('2d')!;
    c.clearRect(0,0,W,H);
    c.drawImage(this.chart,0,0);
    this.planets(c,vivid?this.time:0);
    c.textAlign='center';
    for(const {str,x,y,color,px} of this.labels){
      c.font='bold '+px+'px "DejaVu Sans Mono",monospace';
      const step=c.measureText('M').width;
      let cx=x-(str.length-1)*step/2;
      for(let i=0;i<str.length;i++,cx+=step){
        if(str[i]===' ') continue;
        const dy=vivid?pose(this.time+y*.01,i,px>10?1.5:.66,1,'tap',5,false).y:0;
        c.fillStyle=NIGHT;c.fillText(str[i],cx+1,y+TOP+dy+1);
        c.fillStyle=color;c.fillText(str[i],cx,y+TOP+dy);
      }
    }
  }
  /** The twelve worlds, each in its trip palette with its shader on the sphere and a glow. */
  private planets(c:CanvasRenderingContext2D,t:number){
    const g=this.globes;
    if(g.width!==W){ g.width=W; g.height=H; }
    const gc=g.getContext('2d')!;
    const image=gc.createImageData(W,H);
    const data=image.data;
    stops.forEach(([name],i)=>{
      const [cx,cy0]=position(i), cy=cy0+TOP, r=RADII[i];
      const ink=trips[name.toLowerCase()].palette.map(rgb);
      const lit=i===this.destination || this.flags.has(name.toLowerCase());
      for(let dy=-r-4;dy<=r+4;dy++) for(let dx=-r-4;dx<=r+4;dx++){
        const d=Math.hypot(dx,dy), k=4*((cy+dy)*W+cx+dx);
        if(d>r){
          // The glow: a soft dithered halo in the world's brightest ink.
          const glow=(1-(d-r)/4.5)*((dx+dy)&1?.55:.85)*(lit?1:.6);
          if(glow<=0) continue;
          const [R,G,B]=ink[3];
          data[k]=R;data[k+1]=G;data[k+2]=B;data[k+3]=Math.max(data[k+3],Math.round(110*glow));
          continue;
        }
        const x=dx/r, y=dy/r, z=Math.sqrt(Math.max(0,1-x*x-y*y));
        const l=(z*.58-x*.57-y*.65+.2);
        const v=pattern(i,x,y,l,t);
        const tone=Math.max(0,Math.min(3,Math.floor(v*2.2+l*1.6+((dx+dy)&1)*.35)));
        const [R,G,B]=ink[[2,0,1,3][tone]];
        const shade=l<.1?.45:1;
        data[k]=R*shade;data[k+1]=G*shade;data[k+2]=B*shade;data[k+3]=lit?255:220;
      }
    });
    gc.putImageData(image,0,0);
    c.drawImage(g,0,0);
    // Summited worlds fly a tiny night flag with the mark.
    if(!this.mark.width){
      this.mark.width=9;this.mark.height=6;
      const m=this.mark.getContext('2d')!;
      m.fillStyle=NIGHT;m.fillRect(0,0,9,6);
      m.fillStyle=CREAM;m.beginPath();m.moveTo(4.5,1);m.lineTo(7,5);m.lineTo(2,5);m.fill();
      m.fillStyle=ORANGE;m.fillRect(1,3,7,1);
    }
    stops.forEach(([name],i)=>{
      if(!this.flags.has(name.toLowerCase())) return;
      const [x,y]=position(i);
      c.fillStyle=CREAM;c.fillRect(x+RADII[i]-2,y+TOP-RADII[i]-9,1,12);
      c.drawImage(this.mark,x+RADII[i]-1,y+TOP-RADII[i]-9);
    });
  }
  private ring=document.createElement('div');
  pick(x:number,y:number){
    const scale=Math.min(innerWidth/W,innerHeight/H);
    const u=(x-innerWidth/2)/scale+W/2;
    const v=(y-innerHeight/2)/scale+H/2-TOP;
    return stops.findIndex((_,i)=>{
      const [cx,cy]=position(i);
      return Math.abs(cx-u)<36 && Math.abs(cy+5-v)<35;
    });
  }
  readonly canvas=document.createElement('canvas');
  /** logo: the brand image, placed over the canvas above its header. */
  constructor(container: HTMLElement, private readonly logo: HTMLImageElement) {
    this.canvas.width=W;
    this.canvas.height=H;
    addEventListener('resize',()=>{ if(!this.canvas.hidden) this.place(); });
    this.canvas.className='atlas';
    this.canvas.hidden=true;
    this.canvas.setAttribute('aria-label','Solar system expedition route');
    this.ring.className='orbit';
    this.ring.hidden=true;
    container.append(this.canvas,this.ring);
  }

  hide() {
    this.ring.hidden=this.canvas.hidden=true;
    this.logo.hidden=true;
  }

  /** Centre the logo in the room at the top of the canvas as it is fitted to the screen. */
  private place() {
    const scale=Math.min(innerWidth/W,innerHeight/H);
    const [x,y]=position(this.destination);
    Object.assign(this.ring.style,{left:innerWidth/2+(x-W/2)*scale+'px',
      top:innerHeight/2+(y+TOP-H/2)*scale+'px',width:40*scale+'px',height:40*scale+'px'});
    const size=Math.min(56,TOP*1.45*scale);
    const top=(innerHeight-H*scale)/2+(TOP+8)*scale/2;
    Object.assign(this.logo.style,{top:Math.round(top-size/2)+'px',width:size+'px',height:size+'px'});
  }

  show(flags:Set<string>, destination:number) {
    this.destination=destination;
    this.flags=flags;
    this.ring.hidden=this.canvas.hidden=false;
    this.logo.hidden=false;
    this.place();
    this.labels.length=0;
    this.chart.width=W;
    this.chart.height=H;
    const c=this.chart.getContext('2d')!;
    const cream=CREAM, cyan='#86edff';
    const fill=(color:string,x:number,y:number,w=1,h=1)=>{
      c.fillStyle=color;c.fillRect(x,y,w,h);
    };
    const label=(str:string,x:number,y:number,color:string,px=8)=>{
      this.labels.push({str,x,y,color,px});
    };
    c.save();
    fill('#070b1c55',0,0,W,H);
    let seed=237;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<970;i++) {
      const x=random()*W, y=random()*H;
      const bright=Math.abs(y-TOP-1.6*x-46)<35;
      fill(bright?'#526189':i%9?'#202844':'#8d96a9',Math.floor(x),Math.floor(y));
    }
    c.translate(0,TOP);
    label('A S C E N T   / /   S O L A R I S',120,24,cream,7);
    label('SOLAR ATLAS',120,47,cream,19);
    label(flags.size+' / 12  FLAGS PLANTED',120,63,'#a7b6d0');
    const pos=position;
    for(let i=1;i<12;i++){
      const [x,y]=pos(i-1), [a,b]=pos(i);
      c.beginPath();c.moveTo(x,y);
      if(x===a) c.bezierCurveTo(x+(x>120?40:-40),y+18,a+(x>120?40:-40),b-18,a,b);
      else c.quadraticCurveTo((x+a)/2,y-22,a,b);
      c.strokeStyle=i===destination?cyan:'#465477';c.lineWidth=1;c.setLineDash(i===destination?[]:[2,3]);c.stroke();
    }
    c.setLineDash([]);
    stops.forEach(([name],i)=>{
      const [x,y]=pos(i);
      if(i===destination){
        c.strokeStyle=cyan;c.beginPath();c.arc(x,y,19,0,Math.PI*2);c.stroke();
      }
      label(name.toUpperCase(),x,y+29,i===destination?cyan:cream);
      // The best summit's stars, as three tiny pixel stars under the name.
      const stars=bestStars(name.toLowerCase());
      if(stars) for(let k=0;k<3;k++) star(c,x-8+k*8,y+37,k<stars?'#ffdf81':'#465477');
    });
    fill('#3f4867',24,364,192,1);
    label('NEXT   /   '+stops[destination][0].toUpperCase(),120,384,cyan,9);
    label('TAP A WORLD TO FLY',120,406,cream,12);
    label('Tap below the map for the next peak',120,426,'#afb9d0',7);
    c.restore();
    this.last=-1;
    this.update(0,false);
    // Canvas text can't wait for a web font: draw again once the interface font is in.
    const font='bold 8px "DejaVu Sans Mono"';
    if(!document.fonts.check(font)) void document.fonts.load(font).then(()=>{
      if(!this.canvas.hidden && document.fonts.check(font)) this.show(flags,destination);
    });
  }
}
