import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Signal,SUMMIT_SECONDS} from '../src/fx/Signal.ts';
import {trips} from '../src/worlds/tripPresets.ts';

test('sky event is a single crossing even after a fall',()=>{
  const s=new Signal();
  s.update(1,.57);
  assert.equal(s.age,-1);
  s.update(.5,.58);
  s.update(8,.27);
  s.update(.5,.62);
  assert.equal(s.age,9);
  assert.ok(SUMMIT_SECONDS>=10 && SUMMIT_SECONDS<=15);
});

test('all twelve transmissions lead back to the exact opening on Earth',()=>{
  const worlds=Object.keys(trips).map(id=>JSON.parse(readFileSync(new URL('../src/worlds/'+id+'.json',import.meta.url))));
  assert.equal(new Set(worlds.map(w=>w.signal)).size,12);
  assert.ok(worlds.every(w=>w.signal?.length>0));
  assert.ok(worlds.at(-1).ending.join(' ').includes(worlds[0].opening));
});
