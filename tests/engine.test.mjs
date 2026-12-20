import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('./resolve-ts.mjs', import.meta.url);

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const { shortSide, pick, PARTICLES, Bench, QUALITIES } = await import('../src/fx/Quality.ts');

test('internal resolution: Low 270, Medium 480, High the device capped at 1080',()=>{
  assert.equal(shortSide('low',390,3),270);
  assert.equal(shortSide('medium',390,3),480);
  assert.equal(shortSide('high',390,3),1080);
  assert.equal(shortSide('high',390,2),780);
  assert.deepEqual([...QUALITIES],['auto','low','medium','high']);
  assert.equal(PARTICLES.medium,4000);
});

test('the two-second benchmark picks a quality from the mean frame time',()=>{
  assert.equal(pick(30),'low');
  assert.equal(pick(16.7),'medium');
  assert.equal(pick(8),'high');
  const bench=new Bench();
  let q;
  for(let i=0;i<10;i++) assert.equal(bench.add(.5),undefined); // warm-up frames are ignored
  for(let i=0;i<200 && !q;i++) q=bench.add(1/30);
  assert.equal(q,'low');
  assert.ok(bench.done);
});

test('one post chain after the trip; the clean overlay draws last',()=>{
  const r=read('fx/PixelRenderer.ts');
  assert.doesNotMatch(r,/NoiseEffect/,'keep lit faces free of post grain');
  for(const e of ['BloomEffect','ChromaticAberrationEffect','VignetteEffect','EffectPass']) assert.ok(r.includes(e),e);
  const trip=r.indexOf('r.render(this.quad,this.screen)'), post=r.indexOf('this.post!.render('), overlay=r.indexOf('camera.layers.set(1)');
  assert.ok(trip>0 && trip<post && post<overlay,'trip, then post, then the overlay');
  assert.ok(/chroma\.offset\.set\([^)]*k/.test(r),'aberration scales with the trip');
  assert.ok(JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).dependencies.postprocessing);
});

test('transitions: both screens rendered to targets and blended in one shader',()=>{
  const r=read('fx/PixelRenderer.ts'), frag=read('fx/present.frag');
  assert.ok(r.includes('frames=[buffer(true),buffer(true)]'));
  assert.ok(frag.includes('texture2D(current') && frag.includes('texture2D(previous'));
  for(let k=0;k<4;k++) assert.ok(frag.includes('kind=='+k));
  assert.ok(read('game/Game.ts').includes('this.ui.onView=kind=>this.pixel.transition('));
});

test('fog layers and crevice occlusion on the mountain; one particle system',()=>{
  const m=read('worlds/Mountain.ts');
  assert.ok(m.includes('for (int i = 0; i < 3; i++)') && m.includes('hazeY'));
  assert.ok(m.includes('occlusion * 1.2 * max(0., -vInfo.y)'));
  const g=read('game/Game.ts');
  assert.ok(!/Chalk|spindrift/.test(g+read('worlds/Level.ts')),'the old chalk and spindrift systems are gone');
  const p=read('fx/Particles.ts');
  for(const k of ['chalk','snow','dust','geyser','lava','ray','spark']) assert.ok(p.includes(k+':'),k);
  assert.ok(p.includes('InstancedBufferGeometry') && p.includes('addUpdateRange'));
  assert.ok(!/#ff5500|#f50/i.test(p),'no brand orange in the particles');
  assert.ok(g.includes("params.has('fps')"));
});
