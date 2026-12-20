/**
 * Flow and score. Each gold move adds 1 to Flow; an off-beat move, a slip or a
 * fall resets it. Flow sets the tier: x1 (0-4), x2 (5-11), x3 (12-19), x4 (20+).
 * Each tier makes moves about 12% faster, multiplies the score and lifts the trip
 * half a stage further (never past PEAK). A move scores 10 x the tier, a perfect
 * (gold) move double. Pure: no DOM, no three.js.
 */
export const TIER_FROM=[0,5,12,20] as const;
export const SPEEDUP=.12;
/** Stages the trip is lifted per tier above x1. */
export const LIFT_PER_TIER=.5;
/** Seconds a reset takes to ease the trip back to its altitude stage. */
export const EASE_BACK=.5;

export function tier(flow:number){
  return flow>=TIER_FROM[3]?4:flow>=TIER_FROM[2]?3:flow>=TIER_FROM[1]?2:1;
}
/** How much faster a move plays at this tier: 1, 1.12, 1.24, 1.36. */
export function moveSpeed(t:number){ return 1+SPEEDUP*(t-1); }
/** Trip lift in stages; the trip curve clamps it at PEAK. */
export function tripLift(t:number){ return LIFT_PER_TIER*(t-1); }
export function moveScore(t:number,perfect:boolean){ return 10*t*(perfect?2:1); }

/**
 * Stars from a score and the world's thresholds (`stars` in its JSON: the scores
 * for one, two and three stars). Reaching the summit is always worth one.
 */
export function starsFor(score:number,thresholds:readonly number[]){
  let n=1;
  for(let i=1;i<thresholds.length;i++) if(score>=thresholds[i]) n=i+1;
  return Math.min(3,n);
}

/** The best possible score over n moves, every one gold: what thresholds are set against. */
export function perfectScore(moves:number){
  let flow=0,total=0;
  for(let i=0;i<moves;i++){ total+=moveScore(tier(flow),true); flow++; }
  return total;
}

export type FlowEvent='none'|'up'|'reset';

export class Flow {
  count=0;
  best=0;
  score=0;
  moves=0;
  perfects=0;
  get tier(){ return tier(this.count); }
  get multiplier(){ return this.tier; }
  get perfectShare(){ return this.moves?this.perfects/this.moves:0; }

  /** One move: scored at the tier it was made in, then Flow grows on gold or resets. */
  move(gold:boolean):FlowEvent{
    const before=this.tier;
    this.moves++;
    this.score+=moveScore(before,gold);
    if(!gold) return this.reset();
    this.perfects++;
    this.count++;
    this.best=Math.max(this.best,this.count);
    return this.tier>before?'up':'none';
  }
  /** A slip, a fall or an off-beat move. */
  reset():FlowEvent{
    const had=this.count>0;
    this.count=0;
    return had?'reset':'none';
  }
  /** Resuming a saved climb keeps the score so far. */
  restore(data:{score?:number;moves?:number;perfects?:number;best?:number}){
    for(const k of ['score','moves','perfects','best'] as const){
      const v=data[k];
      if(typeof v==='number' && Number.isFinite(v) && v>=0) this[k]=v;
    }
  }
  snapshot(){ const {score,moves,perfects,best}=this; return {score,moves,perfects,best}; }
}

/** The trip's eased lift: rises with a tier, eases back to 0 over EASE_BACK seconds after a reset. */
export class Lift {
  value=0;
  private drop=0;
  update(dt:number,target:number){
    if(target>=this.value){ this.value=Math.min(target,this.value+dt*2); this.drop=0; return this.value; }
    if(!this.drop) this.drop=(this.value-target)/EASE_BACK;
    this.value=Math.max(target,this.value-this.drop*dt);
    if(this.value===target) this.drop=0;
    return this.value;
  }
}
