import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WorldEntry} from '../src/fx/WorldEntry.ts';
import {trips} from '../src/worlds/tripPresets.ts';

test('entry timing starts with the first visible frame and ignores physics step caps',()=>{
  for(const atlas of [false,true]){
    const entry=new WorldEntry(atlas);
    const seconds=atlas?1:3;
    assert.equal(entry.progress(110),0);
    assert.equal(entry.progress(110+seconds/2),.5);
    assert.equal(entry.progress(110+seconds),1);
    assert.equal(entry.progress(200),1);
  }
});

test('the lamp clicks once even if a frame skips the ignition point',()=>{
  const entry=new WorldEntry();
  assert.equal(entry.lampClick(.17),false);
  assert.equal(entry.lampClick(.23),true);
  assert.equal(entry.lampClick(.5),false);
  assert.equal(new WorldEntry().lampClick(1),false);
});

test('entry modes share the trip shader order, with a separate quiet fade',()=>{
  const read=file=>readFileSync(new URL('../src/fx/'+file,import.meta.url),'utf8');
  const modes=read('PixelRenderer.ts').match(/const modes=\[([^\]]+)\]/)[1].match(/'[^']+'/g);
  const shader=read('entry.glsl');
  assert.deepEqual(modes.slice(1),Object.values(trips).map(p=>"'"+p.shader+"'"));
  assert.match(shader,/if\(entryMode<0\) return scene\*smoothstep/);
  for(let i=1;i<=12;i++) assert.ok(shader.includes('entryMode=='+i+')'));
});
