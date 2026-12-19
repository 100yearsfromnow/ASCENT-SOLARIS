const modes=['world-trip','full-psych','poster-0'] as const;
type Mode=typeof modes[number];
const key='solaris:trip';

export class TripMode {
  private readonly button=document.createElement('button');
  private elapsed=0;
  private frames=0;
  private dropped=false;
  value:Mode='world-trip';

  constructor(container:HTMLElement){
    const query=new URLSearchParams(location.search).get('trip');
    let saved=null;
    try { saved=localStorage.getItem(key); } catch { /* private browsing */ }
    this.button.className='sound trip';
    this.button.onclick=()=>this.select(modes[(modes.indexOf(this.value)+1)%3]);
    this.select(modes.find(m=>m===query) ?? modes.find(m=>m===saved) ?? modes[0]);
    container.append(this.button);
  }

  private select(mode:Mode){
    this.value=mode;
    this.frames=this.elapsed=0;
    this.button.textContent=['◐','◉','○'][modes.indexOf(mode)];
    this.button.title='Trip effects · '+mode+' · cycle';
    this.button.setAttribute('aria-label',this.button.title);
    try { localStorage.setItem(key,mode); } catch { /* keep in memory */ }
  }

  sample(dt:number){
    if(this.dropped || this.value==='poster-0') return;
    if(document.hidden || dt>1){ this.frames=this.elapsed=0; return; }
    this.elapsed+=dt;
    this.frames++;
    if(this.elapsed<3) return;
    if(this.elapsed/this.frames>.022){
      this.dropped=true;
      this.select('poster-0');
    }
    this.frames=this.elapsed=0;
  }
}
