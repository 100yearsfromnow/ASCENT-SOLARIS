// Schematic flight path in campaign order. Planet positions are not to scale.
const stops = [
  ['Earth', '#438cf4'], ['Moon', '#c0c2cb'], ['Mars', '#f16b46'],
  ['Mercury', '#b99c88'], ['Venus', '#e9ac52'], ['Vesta', '#a3a3b7'],
  ['Io', '#ffc958'], ['Titan', '#eba147'], ['Iapetus', '#d1bba7'],
  ['Miranda', '#80bdb7'], ['Triton', '#91b6ee'], ['Pluto', '#eeb899'],
] as const;

export class Atlas {
  readonly canvas=document.createElement('canvas');
  constructor(container: HTMLElement) {
    this.canvas.width=240;
    this.canvas.height=438;
    this.canvas.className='atlas';
    this.canvas.hidden=true;
    this.canvas.setAttribute('aria-label','Solar system expedition route');
    container.appendChild(this.canvas);
  }

  show(flags:Set<string>, destination:number) {
    this.canvas.hidden=false;
    const c=this.canvas.getContext('2d')!;
    const cream='#fff1d1', cyan='#86edff';
    const fill=(color:string,x:number,y:number,w=1,h=1)=>{
      c.fillStyle=color;c.fillRect(x,y,w,h);
    };
    const label=(str:string,x:number,y:number,color:string,px=8)=>{
      c.fillStyle=color;c.font='bold '+px+'px "DejaVu Sans Mono",monospace';
      c.textAlign='center';c.fillText(str,x,y);
    };
    fill('#070b1c',0,0,240,438);
    let seed=237;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<900;i++) {
      const x=random()*240, y=random()*438;
      const bright=Math.abs(y-1.6*x-46)<35;
      fill(bright?'#526189':i%9?'#202844':'#8d96a9',Math.floor(x),Math.floor(y));
    }
    label('A S C E N T   / /   S O L A R I S',120,24,cyan,7);
    label('SOLAR ATLAS',120,47,cream,19);
    label(flags.size+' / 12  FLAGS PLANTED',120,63,'#a7b6d0');
    const pos=(i:number)=>[40+80*(Math.floor(i/3)%2 ? 2-i%3 : i%3),100+74*Math.floor(i/3)];
    for(let i=1;i<12;i++){
      const [x,y]=pos(i-1), [a,b]=pos(i);
      c.beginPath();c.moveTo(x,y);
      if(x===a) c.bezierCurveTo(x+(x>120?40:-40),y+18,a+(x>120?40:-40),b-18,a,b);
      else c.quadraticCurveTo((x+a)/2,y-22,a,b);
      c.strokeStyle=i===1?cyan:'#465477';c.lineWidth=1;c.setLineDash(i===1?[]:[2,3]);c.stroke();
    }
    c.setLineDash([]);
    stops.forEach(([name,tint],i)=>{
      const [x,y]=pos(i);
      const done=flags.has(name.toLowerCase());
      const r=[14,11,12,10,14,8,10,13,9,9,11,9][i];
      if(i===destination){
        c.strokeStyle=cyan;c.beginPath();c.arc(x,y,19,0,Math.PI*2);c.stroke();
      }
      c.globalAlpha=i<2?1:.65;
      for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++){
        const z=Math.sqrt(r*r-dx*dx-dy*dy);
        if(!Number.isFinite(z)) continue;
        const l=(z*.58-dx*.57-dy*.65)/r;
        const band=Math.sin(dy*.68+Math.sin(dx*.4)*.9+i);
        let color:string=tint;
        if(i===0 && band+Math.sin(dx*.51)>.7) color='#77d3ae';
        if(i===1 && Math.sin(dx*.64)*Math.cos(dy*.78)>.48) color='#868795';
        fill(color,x+dx,y+dy);
        if(l<.24) fill('#090e27cd',x+dx,y+dy);
        else if(l<.54 || band>.78) fill('#11143c55',x+dx,y+dy);
        else if(l>.92) fill('#fffbe144',x+dx,y+dy);
      }
      if(done){
        fill(cream,x+11,y-21,1,16);
        fill('#ff642b',x+12,y-21,10,6);
      }
      label(name.toUpperCase(),x,y+29,i===destination?cyan:cream);
      c.globalAlpha=1;
    });
    fill('#3f4867',24,364,192,1);
    label('ROVER   /   '+(destination?'EARTH → MOON':'MOON → EARTH'),120,384,cyan,9);
    label(destination?'TAP TO LAUNCH':'TAP TO RETURN',120,406,cream,12);
    label('Mars and beyond coming later',120,426,'#afb9d0',7);
  }
}
