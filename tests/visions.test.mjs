import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trips} from '../src/worlds/tripPresets.ts';

test('visions and distortion follow the trip curve, never a fixed level',()=>{
  const renderer=readFileSync(new URL('../src/fx/PixelRenderer.ts',import.meta.url),'utf8');
  const shader=readFileSync(new URL('../src/fx/trip.frag',import.meta.url),'utf8');
  for(const world of Object.values(trips)) assert.ok(world.palette.length===4 && world.shader);
  assert.match(renderer,/u.vision.value=trip.vision;/);
  assert.match(renderer,/u.warp.value=trip.warp;/);
  // One vision and one distortion mode per world: the stacked arrival warp and finale overlay are gone.
  assert.doesNotMatch(shader,/\b(?:arrival|finale|intensity)\b/);
});

test('visions stay off the wall, which keeps its shape',()=>{
  const shader=readFileSync(new URL('../src/fx/trip.frag',import.meta.url),'utf8');
  const visions=readFileSync(new URL('../src/fx/visions.glsl',import.meta.url),'utf8');
  assert.match(visions,/sky\*vision\*farMix/);
  assert.match(shader,/vec3 wall=mix\(raw,tone,min\(\.7,/);
  assert.match(shader,/\.0034\*strength\*min\(1\.,/,'the wall ripple is capped (and eased in the clarity bubble)');
});

test('all twelve apparitions use procedural geometry without extra reads or loops',()=>{
  const shader=readFileSync(new URL('../src/fx/visions.glsl',import.meta.url),'utf8');
  assert.doesNotMatch(shader,/\b(?:texture\w*|shifted|for|while)\s*\(/);
  const modes=Array.from(shader.matchAll(/mode==(\d+)/g),m=>Number(m[1]));
  assert.deepEqual(modes.sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i+1));
});

test('no silhouettes: no wanderer() and no human or climber-shaped figure in any vision',()=>{
  const shader=readFileSync(new URL('../src/fx/visions.glsl',import.meta.url),'utf8');
  const frag=readFileSync(new URL('../src/fx/trip.frag',import.meta.url),'utf8');
  for(const text of [shader,frag]){
    assert.doesNotMatch(text,/wanderer/);
    const source=text.replace(/\/\/.*$/gm,''); // code only, not comments
    assert.doesNotMatch(source,/\b(?:silhouette|helmet|climber|party|doubles)\b/i);
  }
});
