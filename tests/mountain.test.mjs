import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import * as THREE from 'three';

register('./resolve-ts.mjs', import.meta.url);
const { createMountain, cliffWindow } = await import('../src/worlds/Mountain.ts');
const { placeRoute, routeSpan } = await import('../src/worlds/Route.ts');

const ids = ['earth', 'moon', 'mars', 'io', 'pluto', 'titan'];
const load = id => JSON.parse(readFileSync(new URL(`../src/worlds/${id}.json`, import.meta.url), 'utf8'));

test('the rock kit files exist with the exact names the code asks for', () => {
  const src = readFileSync(new URL('../src/worlds/Rocks.ts', import.meta.url), 'utf8');
  const files = readdirSync(new URL('../public/models', import.meta.url));
  const asked = [...src.matchAll(/'([A-Za-z]+\.glb)'/g)].map(m => m[1]);
  assert.equal(asked.length, 4);
  for (const f of asked) assert.ok(files.includes(f), `${f} (Pages paths are case-sensitive)`);
});

for (const id of ids) test(`${id}: a wide face, and every stone on it`, () => {
  const world = load(id);
  const {base} = routeSpan(world, world.terrain.height);
  const m = createMountain(world, base);
  const route = placeRoute(world, m.mesh, m.summit, m.profile.lean);
  // The face reaches far past the climber's ~1.2 m reach on each side of the line.
  const mid = route.rows[Math.round(route.last / 2)][0].pos;
  const pos = m.mesh.geometry.attributes.position;
  let left = Infinity, right = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - mid.y) > .5) continue;
    left = Math.min(left, pos.getX(i)); right = Math.max(right, pos.getX(i));
  }
  const spine = route.spine[Math.round(route.last / 2)];
  assert.ok(spine - left >= 12 * 1.2 && right - spine >= 12 * 1.2, `face ${left.toFixed(1)}..${right.toFixed(1)} around ${spine.toFixed(1)}`);
  // Each stone sits on the rock: a ray back into the face meets it just behind the stone.
  const ray = new THREE.Raycaster();
  for (const s of route.stones) {
    cliffWindow(m.mesh, s.pos.y, 1, 1);
    ray.set(new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z + 5), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(m.mesh)[0];
    assert.ok(hit, `stone ${s.index} has rock behind it`);
    assert.ok(Math.abs(hit.point.z + .06 - s.pos.z) < .02, `stone ${s.index} is on the surface`);
  }
});

test('Everest has four ice traverses with independent holds and a shared exit',async()=>{
  const {stance}=await import('../src/worlds/Route.ts');
  const {crossing}=await import('../src/worlds/Traverse.ts');
  const w=load('earth'), span=routeSpan(w,w.terrain.height);
  const m=createMountain(w,span.base);
  const route=placeRoute(w,m.mesh,m.summit,m.profile.lean);
  const stride=w.hazard.checkpointSteps;
  const forks=route.rows.map((_,i)=>i).filter(i=>crossing(i,route.last,stride));
  assert.deepEqual(forks,[7,43,79,115]);
  for(const start of forks){
    const exit=start-7+stride;
    for(const row of [start,exit]) assert.deepEqual(stance(route,row),stance(route,row,0,stride));
    for(let row=start;row<exit;row++){
      const main=stance(route,row);
      assert.ok(main.every(i=>i<route.ridgeCount));
      const ice=stance(route,row,0,stride);
      const next=stance(route,row+1,0,stride);
      for(let i=0;i<4;i++) assert.ok(route.stones[ice[i]].pos.distanceTo(route.stones[next[i]].pos)<2);
      if(row===start+13) assert.ok(route.stones[ice[2]].pos.x-route.stones[main[2]].pos.x>3);
    }
  }
});
