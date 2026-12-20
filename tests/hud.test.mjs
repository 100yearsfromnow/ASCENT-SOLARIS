import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {pose,spring,count} from '../src/ui/hud.ts';
import {PerspectiveCamera} from 'three';

register('./resolve-ts.mjs', import.meta.url);
const {Target} = await import('../src/ui/Target.ts');

test('letter waves are deterministic, staggered, and bounded during play',()=>{
  for(const kind of ['tap','gold','slip','summit']){
    for(let i=0;i<25;i++){
      const args=[1.25,i,1.7,1.625,kind,.4,true];
      const p=pose(...args);
      assert.deepEqual(p,pose(...args));
      for(const offset of [p.x,p.y]){
        assert.ok(Number.isInteger(offset/1.625));
        assert.ok(Math.abs(offset)<=3*1.625);
      }
    }
  }
  assert.equal(spring(-.01),0);
  assert.equal(spring(2),0);
  assert.ok(spring(.09)>0 && spring(.32)<0);
  assert.ok(pose(1,0,1,1,'summit',.1,false).scale>1.4);
  assert.equal(pose(1,8,1,1,'summit',.1,false).scale,1);
});

test('counter reaches both positive and negative readings without overshooting',()=>{
  for(const [a,b] of [[0,45],[990,1034],[-39,-44],[1,-7],[90,10]]){
    const direction=Math.sign(b-a);
    assert.equal(count(a,b,0),a);
    for(let i=1;i<=32;i++){
      assert.ok(direction*(count(a,b,i/100)-count(a,b,(i-1)/100))>=0);
    }
    assert.equal(count(a,b,.32),b);
  }
});

test('one timing ring stays on layer one with a stable hit area',()=>{
  globalThis.innerWidth=390;
  globalThis.innerHeight=844;
  const target=new Target(new PerspectiveCamera());
  for(const vivid of [true,false]){
    for(const value of [.1,.5,.81,.82,.99]){
      target.tick(.05,vivid);
      target.draw(115,220,{value,onBreath:value>=.82,open:value>.35},false,.05);
      assert.ok(target.hit(148,220));
      assert.ok(!target.hit(149,220));
      assert.equal(target.ring.children.length,0);
      assert.equal(target.ring.layers.mask,2);
    }
    target.burst();
    target.tick(.04,vivid);
    assert.equal(target.sparks.visible,vivid);
    target.tick(.4,vivid);
    assert.ok(!target.sparks.visible);
  }
});

test('stamina stays a single open arc and shrinks with energy',async()=>{
  const {SuitRing}=await import('../src/suit/SuitRing.ts');
  const suit=new SuitRing();
  assert.equal(suit.object.children.length,1);
  const geometry=suit.object.children[0].geometry;
  suit.update(.1,{value:.6},100);
  const full=geometry.drawRange.count;
  assert.ok(full>0 && full<geometry.index.count);
  suit.update(.1,{value:.6},50);
  assert.ok(Math.abs(geometry.drawRange.count-full/2)<=6);
});
