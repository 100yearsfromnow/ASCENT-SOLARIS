import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
register('./resolve-ts.mjs', import.meta.url);

const { Flow, Lift, tier, moveSpeed, tripLift, moveScore, starsFor, perfectScore, EASE_BACK } = await import('../src/game/Flow.ts');
const { TripCurve, STAGES, levelAt } = await import('../src/fx/Trip.ts');
const { BREATH_SEC } = await import('../src/suit/Breath.ts');
const dir = new URL('../src/worlds/', import.meta.url);
const worlds = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));

test('tiers: x1 0-4, x2 5-11, x3 12-19, x4 20+',()=>{
  for(const [flow,t] of [[0,1],[4,1],[5,2],[11,2],[12,3],[19,3],[20,4],[99,4]]) assert.equal(tier(flow),t,String(flow));
  assert.deepEqual([1,2,3,4].map(moveSpeed).map(v=>+v.toFixed(2)),[1,1.12,1.24,1.36]);
  assert.deepEqual([1,2,3,4].map(tripLift),[0,.5,1,1.5]);
});

test('scoring: 10 x the multiplier, perfects double, at the tier the move was made in',()=>{
  assert.equal(moveScore(1,false),10);
  assert.equal(moveScore(3,false),30);
  assert.equal(moveScore(4,true),80);
  const f=new Flow();
  for(let i=0;i<5;i++) assert.equal(f.move(true),i===4?'up':'none'); // the fifth gold reaches x2
  assert.equal(f.score,5*20);
  assert.equal(f.tier,2);
  f.move(true);
  assert.equal(f.score,100+40);
  assert.equal(perfectScore(6),140);
});

test('resets: an off-beat move, a slip or a fall; the best Flow is kept',()=>{
  const f=new Flow();
  for(let i=0;i<12;i++) f.move(true);
  assert.equal(f.tier,3);
  assert.equal(f.move(false),'reset');      // off-beat: scored at x3, then Flow resets
  assert.equal(f.score,100+7*40+30);
  assert.equal(f.count,0);
  assert.equal(f.tier,1);
  assert.equal(f.best,12);
  assert.equal(f.reset(),'none');           // nothing left to break
  f.move(true);
  assert.equal(f.reset(),'reset');          // a slip or a fall
  assert.equal(+f.perfectShare.toFixed(3),+(13/14).toFixed(3));
});

test('the trip lift eases back to the altitude stage over 0.5 s, and never passes PEAK',()=>{
  const l=new Lift();
  for(let t=0;t<2;t+=.05) l.update(.05,1.5);
  assert.equal(l.value,1.5);
  let time=0;
  while(l.value>0){ l.update(.05,0); time+=.05; }
  assert.ok(Math.abs(time-EASE_BACK)<.051,'about half a second: '+time);
  const curve=new TripCurve();
  for(let i=0;i<60;i++) curve.update(.05,{progress:.9,flow:0,lift:1.5,resting:false,summit:false,breath:.9,omen:-1,full:false});
  const peak=STAGES[3];
  assert.ok(curve.tint<=peak.tint+1e-9 && curve.warp<=peak.warp+1e-9 && curve.vision<=peak.vision+1e-9);
  assert.equal(levelAt('warp',2.5),(STAGES[2].warp+STAGES[3].warp)/2);
  const low=new TripCurve();
  for(let i=0;i<60;i++) low.update(.05,{progress:0,flow:0,lift:.5,resting:false,summit:false,breath:.9,omen:-1,full:false});
  assert.ok(Math.abs(low.warp-levelAt('warp',.5))<1e-9,'half a stage further');
});

test('stars: one for the summit, then the world thresholds, inclusive',()=>{
  const t=[0,3000,6050];
  assert.equal(starsFor(0,t),1);
  assert.equal(starsFor(2999,t),1);
  assert.equal(starsFor(3000,t),2);
  assert.equal(starsFor(6050,t),3);
  assert.equal(starsFor(1e6,t),3);
  for(const w of worlds){
    assert.equal(w.scoreStars.length,3,w.id);
    assert.ok(w.scoreStars[0]<w.scoreStars[1] && w.scoreStars[1]<w.scoreStars[2],w.id);
  }
});

test('routes take 3-5 minutes with a rest ledge every 60-90 s',()=>{
  for(const w of worlds){
    const last=Math.ceil(w.summitM*w.climb.exposure/w.climb.metresPerRow);
    const every=w.hazard.checkpointSteps;
    const rests=Math.floor((last-1)/every);
    // One move a breath; each rest ledge holds the climber for its rest.
    const seconds=last*BREATH_SEC+rests*w.hazard.restSec;
    assert.ok(seconds>=180 && seconds<=300,w.id+': '+seconds+' s');
    assert.ok(every*BREATH_SEC>=60 && every*BREATH_SEC<=90,w.id+': a rest every '+every*BREATH_SEC+' s');
  }
});

test('the daily summit: a fixed seed per date, and today\'s best is shown',async()=>{
  globalThis.localStorage={store:{},getItem(k){return this.store[k]??null;},setItem(k,v){this.store[k]=String(v);}};
  const { Daily } = await import('../src/game/Daily.ts');
  const day=Date.UTC(2026,11,25,9), later=Date.UTC(2026,11,25,22), next=Date.UTC(2026,11,26,9);
  const a=new Daily(worlds,day), b=new Daily(worlds,later), c=new Daily(worlds,next);
  assert.equal(a.world.terrain.seed,b.world.terrain.seed);
  assert.notEqual(a.world.terrain.seed,c.world.terrain.seed);
  a.startStep(150,36);
  a.finish(a.world.summitM);
  a.score(4200);
  a.score(3100);
  assert.match(a.summary(),/Today's best  ·  4,200/);
  delete globalThis.localStorage;
});

test('the game shows Flow, saves the best per world and stars on the Atlas',()=>{
  const g=readFileSync(new URL('../src/game/Game.ts',import.meta.url),'utf8');
  assert.ok(g.includes("store(key,JSON.stringify({score:Math.max(best.score,this.flow.score),stars:Math.max(best.stars,stars)}))"));
  assert.ok(g.includes('this.flowBreak();\n    if(this.vivid) this.moments.rewind('),'a fall resets Flow');
  assert.ok(g.includes('1/moveSpeed(this.flow.tier)'),'moves play faster at higher tiers');
  const atlas=readFileSync(new URL('../src/ui/Atlas.ts',import.meta.url),'utf8');
  assert.ok(atlas.includes("read('best:'+id)"));
});
