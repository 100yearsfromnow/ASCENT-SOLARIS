/**
 * Internal resolution settings. Low 270 and Medium 480 (the default) are the short
 * side in internal pixels; High is the device's own resolution, capped at 1080.
 * Auto measures the first two seconds of a climb and picks one.
 */
export type Quality='low'|'medium'|'high';
export type QualitySetting=Quality|'auto';
export const QUALITIES:readonly QualitySetting[]=['auto','low','medium','high'];

export function shortSide(q:Quality,cssShort:number,dpr:number){
  return q==='low'?270:q==='medium'?480:Math.max(480,Math.min(1080,Math.round(cssShort*dpr)));
}

/** Particles in the one instanced system at each quality: 4,000 at Medium. */
export const PARTICLES:Record<Quality,number>={low:1500,medium:4000,high:8000};

/** The benchmark lasts this long, in seconds of climbing. */
export const BENCH_SEC=2;

/**
 * From the benchmark's mean frame time at Medium, in ms: drop to Low below about
 * 45 fps, rise to High when there is room to spare (over about 100 fps).
 */
export function pick(meanMs:number):Quality{
  return meanMs>22?'low':meanMs<10?'high':'medium';
}

/** Averages frame times, ignoring the first few (shader compiles, loads). */
export class Bench {
  private time=0;
  private frames=0;
  private skip=10;
  done=false;
  /** Feed one frame; returns the pick once two seconds have been measured. */
  add(dt:number):Quality|undefined{
    if(this.done) return;
    if(this.skip>0){ this.skip--; return; }
    this.time+=dt;
    this.frames++;
    if(this.time<BENCH_SEC) return;
    this.done=true;
    return pick(this.time*1000/this.frames);
  }
}
