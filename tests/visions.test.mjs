import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {visionStrength} from '../src/fx/Vision.ts';

test('opening moves stay clear, with altitude and hazard increases bounded',()=>{
  for(let t=0;t<40;t+=.5){
    let previous=0;
    for(let i=0;i<=100;i++){
      const level=visionStrength(i/100,t,false,false);
      const danger=visionStrength(i/100,t,true,false);
      if(i<=6) assert.equal(level,0);
      assert.ok(previous<=level && level<=danger && danger<=1);
      assert.equal(visionStrength(i/100,t,false,true),1);
      previous=level;
    }
    assert.ok(previous>.8);
  }
});

test('mid-climb visions ebb and hazards lift their intensity',()=>{
  const at=t=>visionStrength(.45,t,false,false);
  assert.ok(at(1)>at(4));
  assert.ok(visionStrength(.45,4,true,false)>at(4));
});

test('all twelve apparitions use procedural geometry without extra reads or loops',()=>{
  const shader=readFileSync(new URL('../src/fx/visions.glsl',import.meta.url),'utf8');
  assert.doesNotMatch(shader,/\b(?:texture\w*|shifted|for|while)\s*\(/);
  const modes=Array.from(shader.matchAll(/mode==(\d+)/g),m=>Number(m[1]));
  assert.deepEqual(modes.sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i+1));
});
