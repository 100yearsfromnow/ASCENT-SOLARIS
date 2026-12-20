import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {STAGES, stageAt, TripCurve, FlashGate, Inversion, FLASH_GAP, BEAT, omen} from '../src/fx/Trip.ts';
import {Encounter} from '../src/hazards/Encounter.ts';

// The fastest flash rate in a list of flash start times, in flashes per second.
const rate=times=>Math.max(0,...times.slice(1).map((t,i)=>1/(t-times[i])));
const input=(o={})=>({progress:0,flow:0,resting:false,summit:false,breath:0,omen:-1,full:false,...o});
// Run the curve through enough breaths for any stage change to land on a beat and settle.
function settle(curve,o,seconds=5){
  for(let t=0;t<seconds;t+=1/60) curve.update(1/60,input({...o,breath:(1-Math.cos(t*Math.PI*2/1.8))/2}));
  return curve;
}

test('stage boundaries: CLEAR, BUZZ, TRIP, PEAK at 0, 25, 55 and 85 % of the route',()=>{
  assert.deepEqual(STAGES.map(s=>s.name),['CLEAR','BUZZ','TRIP','PEAK']);
  for(const [p,stage] of [[0,0],[.2499,0],[.25,1],[.5499,1],[.55,2],[.8499,2],[.85,3],[1,3]]) assert.equal(stageAt(p),stage,String(p));
  assert.equal(TripCurve.wanted({progress:.1,flow:0,resting:false,summit:true}),3,'the summit is PEAK');
  assert.equal(TripCurve.wanted({progress:.6,flow:0,resting:true,summit:false}),1,'resting eases one stage down');
  assert.equal(TripCurve.wanted({progress:.1,flow:0,resting:true,summit:false}),0);
  assert.equal(TripCurve.wanted({progress:.3,flow:4,resting:false,summit:false}),2,'Flow lifts one stage');
});

test('each stage matches its brief',()=>{
  const [clear,buzz,trip,peak]=STAGES;
  assert.equal(clear.vision,0); assert.ok(clear.tint<=.15); assert.equal(clear.warp,0);
  assert.ok(buzz.tint<=.35 && buzz.vision>0 && buzz.vision<.5 && buzz.ripple===0);
  assert.ok(trip.tint<=.6 && trip.vision===1 && trip.ripple>0);
  assert.equal(peak.warp,1);
});

test('intensity is not locked to max outside full-psych',()=>{
  const curve=settle(new TripCurve(),{progress:.1});
  assert.equal(curve.stage,0);
  assert.ok(curve.tint<.2 && curve.vision===0 && curve.warp===0 && curve.ripple===0);
  settle(curve,{progress:.4});
  assert.ok(curve.tint<.5 && curve.vision<.5 && curve.warp<.5);
  const full=settle(new TripCurve(),{progress:.1,full:true});
  assert.ok([full.tint,full.vision,full.warp,full.ripple].every(v=>v===1),'full-psych forces max');
  const renderer=readFileSync(new URL('../src/fx/PixelRenderer.ts',import.meta.url),'utf8');
  assert.doesNotMatch(renderer,/u\.vision\.value\s*=\s*1\b/);
  assert.doesNotMatch(renderer,/maxIntensity/);
  assert.match(renderer,/u\.vision\.value=trip\.vision/);
  assert.match(renderer,/u\.tint\.value=trip\.tint/);
});

test('a stage change waits for the beat, then eases in',()=>{
  const curve=settle(new TripCurve(),{progress:.1});
  for(let i=0;i<30;i++) curve.update(1/60,input({progress:.6,breath:.2}));
  assert.equal(curve.stage,0,'no change off the beat');
  curve.update(1/60,input({progress:.6,breath:BEAT}));
  assert.equal(curve.stage,2);
  assert.ok(curve.vision<.2,'eases in, no jump');
  for(let i=0;i<60;i++) curve.update(1/60,input({progress:.6,breath:.9}));
  assert.equal(curve.vision,1);
});

test('the hazard spike rises through the warning and is gone at impact',()=>{
  assert.equal(omen(-1),0);
  assert.equal(omen(0),0);
  assert.ok(omen(.6)>.95);
  assert.equal(omen(1),0);
  const e=new Encounter([{kind:'shadow',delay:1,warning:1.5,duration:1}]);
  assert.equal(e.omen,-1);
  e.tick(1.75,false);
  assert.ok(Math.abs(e.omen-.5)<1e-9);
  e.tick(1,false);
  assert.equal(e.omen,-1,'none during the hazard itself');
});

test('full-screen flashes stay under 3 per second',()=>{
  const gate=new FlashGate(), inversion=new Inversion();
  const edges=[];
  // Worst case: the inversion is asked to toggle every frame for ten seconds.
  for(let f=0;f<600;f++){
    const now=f/60, before=inversion.value;
    if(inversion.update(f%2===0,now,gate)!==before) edges.push(now);
  }
  assert.ok(edges.length>20);
  assert.ok(rate(edges)<3,`${rate(edges).toFixed(2)} flashes a second`);
  for(const t of edges) assert.ok(edges.filter(u=>u>=t && u<t+1).length<=3);
  assert.ok(FLASH_GAP>1/3);
});

test('the Moon\'s warning flash and shadow together stay under 3 flashes per second',()=>{
  const e=new Encounter([{kind:'shadow',delay:4,warning:1.5,duration:1.3},{kind:'ray',delay:3,warning:1.4,duration:.32}]);
  const gate=new FlashGate(), inversion=new Inversion();
  const flashes=[]; let rayOn=false;
  for(let f=0;f<60*60;f++){
    const now=f/60;
    e.tick(1/60,true);
    const o=e.omen;
    const want=e.active==='shadow' || e.warning && e.event.kind==='shadow' && o>.55 && o<.67;
    const before=inversion.value;
    if(inversion.update(want,now,gate)!==before) flashes.push(now);
    const ray=e.active==='ray';
    if(ray && !rayOn){ rayOn=true; if(gate.allow(now)) flashes.push(now); }
    if(!ray) rayOn=false;
  }
  assert.ok(flashes.length>20);
  assert.ok(rate(flashes)<3,`${rate(flashes).toFixed(2)} flashes a second`);
});

test('one signature per world: one distortion mode and one vision, nothing stacked', async () => {
  const { trips } = await import('../src/worlds/tripPresets.ts');
  const fs = await import('node:fs');
  const frag = fs.readFileSync(new URL('../src/fx/trip.frag', import.meta.url), 'utf8');
  const vis = fs.readFileSync(new URL('../src/fx/visions.glsl', import.meta.url), 'utf8');
  const shaders = Object.values(trips).map(t => t.shader);
  assert.equal(new Set(shaders).size, shaders.length, 'every world has its own mode');
  for (const t of Object.values(trips)) {
    assert.equal(typeof t.shader, 'string');
    assert.ok(!('maxIntensity' in t) && !('baseIntensity' in t), 'no intensity lock left in presets');
  }
  // The vision is chosen by one if/else-if chain per mode: each mode appears once as a branch.
  for (let m = 1; m <= shaders.length; m++) {
    const branches = vis.match(new RegExp(`mode==${m}\\b`, 'g')) ?? [];
    assert.ok(branches.length <= 1, `mode ${m} has ${branches.length} vision branches`);
  }
  // Exactly one vision layer: apparition() is applied once in the composite.
  assert.equal((frag.match(/apparition\(/g) ?? []).length, 1);
});
