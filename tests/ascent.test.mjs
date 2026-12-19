import test from 'node:test';
import assert from 'node:assert/strict';
import { Ascent } from '../src/hazards/Ascent.ts';
import { Breath } from '../src/suit/Breath.ts';
import earth from '../src/worlds/earth.json' with { type:'json' };
import moon from '../src/worlds/moon.json' with { type:'json' };

function route(w){
  return new Ascent(w.hazard,w.summitM,Math.ceil(w.summitM*w.climb.exposure/w.climb.metresPerRow));
}
test('timing window includes the perfect interval, with a closed phase',()=>{
  const b=new Breath();
  assert.equal(b.open,false);
  b.update(.5);assert.ok(b.open&&!b.onBreath);
  b.update(.4);assert.ok(b.open&&b.onBreath);
  b.update(.9);assert.equal(b.open,false);
});
for(const w of [earth,moon]){
  test(w.world+' has mandatory rest stops with persistent recovery',()=>{
    const a=route(w);
    let count=0;
    for(let i=1;i<=a.last;i++){
      a.land(i);
      if(a.resting){ count++; a.tick(a.restLeft,false); }
    }
    assert.equal(count,w===earth?16:11);
    const b=route(w);
    b.energy=30;b.land(w.hazard.checkpointSteps);b.tick(1,false);
    assert.ok(b.resting && b.energy>30 && b.energy<100);
    const c=route(w);
    c.resume(b.step,b.snapshot());
    assert.equal(c.restLeft,b.restLeft);
    c.tick(c.restLeft,false);
    assert.equal(c.energy,100);
    assert.equal(c.resting,false);
  });
}
test('a loaded brittle stone has three safe seconds without concurrent gusts',()=>{
  const a=route(earth);
  a.started=true;
  a.windClock=8;
  a.land(150);
  a.brittle=true;
  assert.equal(a.tick(2.9,false),undefined);
  assert.equal(a.warning,false);
  assert.equal(a.tick(.11,false),'crumble');
  a.recover(148,true);
  assert.equal(a.step,148);
  assert.equal(a.checkpoint,144);
  assert.equal(a.brittle,false);
});
test('stepping off a brittle stone resets its clock',()=>{
  const a=route(earth);
  a.started=true;
  a.land(150);
  a.brittle=true;
  a.tick(2,true);
  a.brittle=false;
  a.tick(.1,true);
  a.brittle=true;
  assert.equal(a.tick(2.9,true),undefined);
});
test('wind affects only Everest and warnings precede the gust',()=>{
  for(const w of [earth,moon]){
    const a=route(w);
    a.started=true;a.land(w===earth?160:103);
    a.tick(6.5,true);
    assert.equal(a.warning,w===earth);
    assert.equal(a.gust,false);
    a.tick(1,true);
    assert.equal(a.attempt(true,false),w===earth?'gust':undefined);
  }
});
test('a safer rhythm costs less energy and the death zone is harder',()=>{
  const a=route(earth);
  a.land(80);a.attempt(true,false);const perfect=100-a.energy;
  a.energy=100;a.attempt(false,false);const normal=100-a.energy;
  a.energy=100;a.attempt(false,false,1.35);const crimp=100-a.energy;
  a.energy=100;a.land(185);a.attempt(false,false);
  assert.ok(100-a.energy>normal && crimp>normal && normal>perfect);
  a.energy=1;
  assert.equal(a.attempt(true,false),'exhausted');
});
test('star thresholds are inclusive and falls break a clean run',()=>{
  const a=route(earth);
  a.moves=10;a.perfect=9;assert.equal(a.stars,3);
  a.perfect=8;assert.equal(a.stars,2);
  a.falls=1;assert.equal(a.stars,1);
});
