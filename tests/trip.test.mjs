import test from 'node:test';
import assert from 'node:assert/strict';
import { trips } from '../src/worlds/tripPresets.ts';
import { ORANGE } from '../src/ui/brand.ts';

function lab(hex) {
  const [r,g,b]=hex.slice(1).match(/../g).map(x=>{
    const c=parseInt(x,16)/255;
    return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  });
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,
    1.9779984951*l-2.428592205*m+.4505937099*s,
    .0259040371*l+.7827717662*m-.808675766*s];
}

test('all 48 palette entries clear the suit in OKLab',()=>{
  const suit=lab(ORANGE);
  assert.equal(Object.keys(trips).length,12);
  for(const p of Object.values(trips)){
    assert.equal(p.palette.length,4);
    for(const hex of p.palette){
      const distance=Math.hypot(...lab(hex).map((v,i)=>v-suit[i]));
      assert.ok(distance>.12,p.id+' '+hex+' '+distance);
    }
  }
});

import { classify } from '../src/input/Touch.ts';
import { Target } from '../src/ui/Target.ts';
import { Encounter, nextStep, catchSeconds } from '../src/hazards/Encounter.ts';
import { PerspectiveCamera } from 'three';
import earth from '../src/worlds/earth.json' with {type:'json'};
import moon from '../src/worlds/moon.json' with {type:'json'};

test('gesture boundaries in CSS pixels and milliseconds',()=>{
  assert.equal(classify(199,13,0),'tap');
  assert.equal(classify(199,14,0),'ignore');
  assert.equal(classify(200,0,0),'hold');
  assert.equal(classify(1200,0,0),'hold');
  assert.equal(classify(80,0,-31),'ignore');
  assert.equal(classify(80,0,-32),'swipe');
  assert.equal(classify(80,0,32),'ignore');
  assert.equal(classify(80,40,-32),'ignore');
});

test('pulse and gap arc leave the projected centre and CSS radius unchanged',()=>{
  globalThis.innerHeight=844;
  for(const width of [300,390,720]){
    globalThis.innerWidth=width;
    const target=new Target(new PerspectiveCamera());
    const r=Math.max(29,Math.min(41,width*.087));
    for(const value of [0,.5,1]){
      target.gap(value>0);
      target.draw(121,230,{value,onBreath:value===1,open:value>0},false,.016);
      for(const side of [-1,1]){
        assert.ok(target.hit(121+side*(r-.001),230));
        assert.ok(!target.hit(121,230+side*(r+.001)));
      }
    }
    target.hide();
    assert.equal(target.hit(121,230),false);
  }
});

test('gaps skip one row without skipping a rest and lunar catches last longer',()=>{
  for(const w of [earth,moon]){
    const interval=w.hazard.checkpointSteps;
    let row=0, gaps=0;
    while(row<100){
      const next=nextStep(row,100,interval);
      if(next.gap) gaps++;
      assert.equal(next.row-row,next.gap?2:1);
      if((row+1)%interval===0) assert.equal(next.row,row+1);
      row=next.row;
    }
    assert.ok(gaps>0);
  }
  assert.ok(catchSeconds(1,.17)>catchSeconds(1,.3));
});

test('every encounter warns first and only unbraced force knocks the climber off',()=>{
  for(const h of [...earth.hazards,...moon.hazards,{...earth.hazards[0],kind:'tremor'}]){
    assert.ok(h.warning>=1 && h.warning<=2);
    const e=new Encounter([h]);
    e.tick(h.delay+.001,false);
    assert.ok(e.warning && e.message);
    assert.equal(e.tick(h.warning,true),false);
    assert.equal(e.active,h.kind);
    assert.equal(e.tick(.01,false),['gust','tremor'].includes(h.kind));
    e.tick(h.duration,false);
    assert.equal(e.active,undefined);
  }
});
