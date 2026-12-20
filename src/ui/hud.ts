export type Kick='tap'|'gold'|'slip'|'summit';

export function spring(age:number){
  return age<0 || age>1.2 ? 0 : 1.73*Math.exp(-6*age)*Math.sin(12*age);
}

/** Time is in seconds. Snap translations to the internal pixel grid. */
export function pose(t:number,i:number,amp:number,pixel:number,kick:Kick,age:number,playing:boolean){
  const wave=spring(age-i*.018);
  const power=kick==='summit'?12:kick==='gold'?4:2;
  const limit=playing?3:16;
  const snap=(n:number)=>Math.max(-limit,Math.min(limit,Math.round(n)))*pixel;
  return {
    x:kick==='slip'?snap(2.7*wave):0,
    y:snap(amp*Math.sin(t*2.4+i*.55)-power*wave),
    angle:amp*.6*Math.sin(t*1.7+i*.9)+power*wave,
    scale:1+wave*(kick==='summit'?.58:.16),
    lit:wave>.22
  };
}

export function count(from:number,to:number,t:number){
  const k=1-(1-Math.max(0,Math.min(1,t/.32)))**3;
  return Math.round(from+(to-from)*k);
}

/** Retain words for wrapping and original text for assistive technology. */
class Line {
  private face=document.createElement('span');
  private glyphs:HTMLElement[]=[];
  private text='';
  private pressed=false;
  private tilt=0;
  private release=-2;
  private time=0;
  private calm=false;
  private changed:number[]=[];
  private counters:{from:number;to:number;slots:HTMLElement[];start:number;last:string}[]=[];
  private readonly button:boolean;

  private readonly host:HTMLElement;
  private readonly phase:number;
  get connected(){ return this.host.isConnected; }
  constructor(host:HTMLElement,phase:number){
    this.host=host;
    this.phase=phase;
    this.button=host.matches('button,a');
    if(!this.button) return;
    host.addEventListener('pointerdown',e=>{
      const box=host.getBoundingClientRect();
      this.tilt=8*((e.clientX-box.left)/box.width-.5);
      this.pressed=true;
    });
    const up=()=>{
      if(this.pressed) this.release=this.time;
      this.pressed=false;
    };
    for(const event of ['pointerup','pointercancel','pointerleave','blur']) host.addEventListener(event,up);
  }

  private sync(){
    const root=this.host;
    const old=this.text;
    this.text=root.textContent??'';
    this.glyphs=[];
    this.changed=[];
    this.counters=[];
    this.calm=false;
    this.face=document.createElement('span');
    this.face.className='hud-face';
    const icon=root.querySelector('svg');
    if(icon) this.face.append(icon);
    else {
      if(!this.text) return;
      const unit=root.querySelector('.unit')?.textContent??'';
      let index=0;
      for(const part of this.text.split(/(\s+)/u)){
        if(!part) continue;
        if(/^\s/.test(part)){ this.face.append(part); index+=part.length; continue; }
        const word=document.createElement('span');
        word.className='hud-word';
        for(const ch of part){
          const g=document.createElement('span');
          if(index>=this.text.length-unit.length) g.className='unit';
          g.textContent=ch;
          this.changed.push(old[index]!==ch && /\d/.test(ch)?this.time:-2);
          word.append(g);
          this.glyphs.push(g);
          index+=ch.length;
        }
        this.face.append(word);
      }
    }
    if(root.classList.contains('caption') && this.text.includes('°C')){
      const digits=/[−-]?[0-9][0-9,]*/g;
      const values=(s:string)=>s.replace(/\s/g,'').match(digits)??[];
      const before=old.includes('°C')?values(old):['0'];
      const compact=this.text.replace(/\s/g,'');
      let j=0;
      for(const m of compact.matchAll(digits)){
        const parse=(v:string)=>Number(v.replaceAll(',','').replace('−','-'));
        const from=parse(before[j++]??m[0]), to=parse(m[0]);
        if(from!==to && Number.isFinite(from)){
          const slots=this.glyphs.slice(m.index,m.index+m[0].length);
          this.counters.push({from,to,slots,start:this.time,last:''});
        }
      }
    }
    if(!root.classList.contains('sound') || root.classList.contains('atlas-button')){
      root.setAttribute('aria-label',this.text);
      this.face.setAttribute('aria-hidden','true');
    }
    root.replaceChildren(this.face);
  }

  update(t:number,amp:number,pixel:number,kick:Kick,age:number,playing:boolean){
    const root=this.host;
    if(root.hidden && amp) return;
    this.time=t;
    if(root.firstChild!==this.face && root.firstChild) this.sync();
    if(!root.firstChild){
      if(root.hasAttribute('aria-label')) root.removeAttribute('aria-label');
      return;
    }
    for(let k=this.counters.length-1;k>=0;k--){
      const n=this.counters[k], elapsed=t-n.start;
      if(!amp || elapsed>=.32){
        for(const slot of n.slots) slot.removeAttribute('data-digit');
        this.counters.splice(k,1);
        continue;
      }
      const value=count(n.from,n.to,elapsed).toLocaleString('en-GB').replace('-','−');
      if(value===n.last || value.length>n.slots.length) continue;
      n.last=value;
      const formatted=value.padStart(n.slots.length);
      n.slots.forEach((slot,i)=>{
        if(slot.dataset.digit!==formatted[i]){
          slot.dataset.digit=formatted[i];
          this.changed[this.glyphs.indexOf(slot)]=t;
        }
      });
    }
    if(!amp){
      if(!this.calm){
        for(const g of this.glyphs){
          g.removeAttribute('style');
          delete g.dataset.flash;
        }
        this.face.removeAttribute('style');
        this.calm=true;
      }
      return;
    }
    this.calm=false;
    if(this.button){
      const rebound=spring(t-this.release);
      const phase=t*1.8+this.phase;
      const size=this.pressed?.86:1+.025*Math.sin(phase)+.14*rebound;
      const rotation=this.pressed?this.tilt:1.7*Math.sin(phase*.82)-this.tilt*rebound;
      this.face.style.transform='translateY('+Math.round(Math.sin(phase))*pixel+'px) rotate('+rotation+'deg) scale('+size+')';
    }
    for(let i=0;i<this.glyphs.length;i++){
      const g=this.glyphs[i];
      const effect=this.button?'tap':kick;
      const p=pose(t+this.phase,i,amp,pixel,effect,age,playing);
      const size=p.scale+.16*spring(t-this.changed[i]);
      g.style.transform='translate('+p.x+'px,'+p.y+'px) rotate('+p.angle.toFixed(1)+'deg) scale('+size.toFixed(2)+')';
      const color=p.lit && effect!=='tap'?(kick==='slip'?'#ff7381':'#ffdf81'):'';
      if(g.dataset.flash!==color){g.style.color=color;g.dataset.flash=color;}
    }
  }
}

/** The words on a menu screen: headings, copy, labels on the sticker plates. */
export const MENU_WORDS=':scope > small,:scope > h1,:scope > p,:scope > a,nav button > span,:scope > button > span,.lines b,:scope > div:not(.lines)';

export class Hud {
  private lines:Line[];
  private time=0;
  private last=-5;
  private kick:Kick='tap';
  private pixel=1;

  private readonly seen=new WeakSet<HTMLElement>();
  private dirty:HTMLElement[]=[];
  constructor(container:HTMLElement){
    const nodes=container.querySelectorAll<HTMLElement>('.hint,.caption,.streak,.story,.summit-title,button,a.card');
    this.lines=Array.from(nodes,(node,i)=>{ this.seen.add(node); return new Line(node,i*.77); });
    // Menu screens are built on demand: every word on them wobbles too.
    for(const root of container.querySelectorAll<HTMLElement>('.expedition,.session-controls')){
      new MutationObserver(()=>{ if(!this.dirty.includes(root)) this.dirty.push(root); }).observe(root,{childList:true});
      this.dirty.push(root);
    }
  }
  /** Give each new word host on a menu its own wobbling line; forget the ones taken off screen. */
  scan(root:HTMLElement){
    for(let i=this.lines.length-1;i>=0;i--) if(!this.lines[i].connected) this.lines.splice(i,1);
    for(const node of root.querySelectorAll<HTMLElement>(MENU_WORDS)){
      if(this.seen.has(node)) continue;
      this.seen.add(node);
      this.lines.push(new Line(node,this.lines.length*.77));
    }
  }
  resize(pixel:number){
    this.pixel=pixel;
    document.documentElement.style.setProperty('--pixel',pixel+'px');
  }
  fire(kick:Kick){this.kick=kick;this.last=this.time;}
  update(dt:number,vivid:boolean,playing:boolean,energy:number){
    this.time+=dt;
    while(this.dirty.length) this.scan(this.dirty.pop()!);
    if(!vivid) this.last=-5;
    const amp=vivid?(playing?.61+1.03*energy:1.16):0;
    for(const line of this.lines) line.update(this.time,amp,this.pixel,this.kick,this.time-this.last,playing);
  }
}
