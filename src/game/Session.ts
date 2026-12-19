export type Difficulty='Relaxed'|'Standard'|'Extreme';
export const settings={
  Relaxed:{leap:0,cost:.62,grace:.55,catch:1.8},
  Standard:{leap:.32,cost:.8,grace:.24,catch:1.3},
  Extreme:{leap:.82,cost:1,grace:0,catch:1}
};

export function read(key:string){
  try{return localStorage.getItem('solaris:'+key);}catch{return null;}
}
export function store(key:string,value:string|null){
  try{
    if(value===null) localStorage.removeItem('solaris:'+key);
    else localStorage.setItem('solaris:'+key,value);
  }catch{ /* Storage can be disabled. */ }
}

export function clock(t:number){
  return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
}

export class Session {
  seconds=0;
  streak=0;
  longest=0;
  catches=0;
  flow=0;
  grace=0;
  assisted=false;
  queued?:{swipe:boolean; timing:number};
  constructor(snapshot?:string|null){
    if(!snapshot) return;
    try{
      const stats=JSON.parse(snapshot);
      for(const k of ['seconds','longest','catches','streak'] as const)
        if(Number.isFinite(stats[k]) && stats[k]>=0) this[k]=stats[k];
      this.assisted=stats.assisted===true;
    }catch{ /* Legacy save */ }
  }
  snapshot(){
    const {seconds,longest,catches,streak,assisted}=this;
    return JSON.stringify({seconds,longest,catches,streak,assisted});
  }
  move(gold:boolean){
    this.streak=gold?this.streak+1:0;
    this.longest=Math.max(this.longest,this.streak);
    if(this.streak && this.streak%20===0) this.flow=8;
  }
  tick(dt:number){
    this.seconds+=dt;
    this.grace=Math.max(0,this.grace-dt);
    this.flow=Math.max(0,this.flow-dt);
  }
  queue(swipe:boolean,timing:number){
    // One pending move only. A deliberate leap may replace a queued tap.
    if(!this.queued || swipe && !this.queued.swipe) this.queued={swipe,timing};
  }
  take(){
    const pending=this.queued;
    this.queued=undefined;
    return pending;
  }
  get badge(){
    if(this.flow>0) return 'Transcendence · '+Math.ceil(this.flow)+'s';
    const n=this.streak;
    if(n<3) return '';
    return n+'×  '+(n>=15?'In sync':n>=10?'Echo':n>=5?'Flow':'Harmony');
  }
}
