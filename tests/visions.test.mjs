import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trips} from '../src/worlds/tripPresets.ts';

test('all worlds use full colour and visions from the first frame',()=>{
  const renderer=readFileSync(new URL('../src/fx/PixelRenderer.ts',import.meta.url),'utf8');
  for(const world of Object.values(trips)) assert.equal(world.maxIntensity,1);
  assert.match(renderer,/u.vision.value=1;/);
  assert.match(renderer,/u.intensity.value=preset.maxIntensity;/);
  assert.doesNotMatch(renderer,/TripMode|poster-0|baseIntensity/);
});

test('all twelve apparitions use procedural geometry without extra reads or loops',()=>{
  const shader=readFileSync(new URL('../src/fx/visions.glsl',import.meta.url),'utf8');
  assert.doesNotMatch(shader,/\b(?:texture\w*|shifted|for|while)\s*\(/);
  const modes=Array.from(shader.matchAll(/mode==(\d+)/g),m=>Number(m[1]));
  assert.deepEqual(modes.sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i+1));
});
