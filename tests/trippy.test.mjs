import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('./resolve-ts.mjs', import.meta.url);

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const { between, distanceKm, BODIES, MOON_KM } = await import('../src/fx/Journey.ts');
const { Moments, REWIND_SEC, BLOOM_SEC } = await import('../src/fx/Moments.ts');
const { FlashGate } = await import('../src/fx/Trip.ts');
const { cover, WIPES } = await import('../src/ui/Wipe.ts');

test('the rover passes the real bodies in order, and the real distance',()=>{
  assert.deepEqual(between(1,1),[]);                                     // Earth and the Moon
  assert.deepEqual(between(1,5.2,['Earth','Io']).map(b=>b.name),['Mars','Asteroid belt','Jupiter']);
  assert.deepEqual(between(5.2,1,['Io','Earth']).map(b=>b.name),['Asteroid belt','Mars']);
  assert.deepEqual(between(1,9.58,['Earth','Titan']).map(b=>b.kind),['planet','belt','jupiter','saturn']);
  assert.deepEqual(between(1.52,1,['Mars','Moon']).map(b=>b.name),['Earth']);
  assert.ok(!between(1,1.52,['Earth','Mars']).length,'Mars is not passed on the way to Mars');
  assert.equal(distanceKm(1,1),MOON_KM);
  assert.equal(distanceKm(1,1.52),Math.round(.52*149_597_871));
  const order=BODIES.map(b=>b.au);
  assert.deepEqual(order,[...order].sort((a,b)=>a-b));
});

test('moments: the rewind flash obeys the gate, and every envelope ends',()=>{
  const gate=new FlashGate(), m=new Moments();
  m.rewind(10,gate);
  assert.ok(m.negative);
  const second=new Moments();
  second.rewind(10.05,gate); // inside the gate's gap: tape effects only, no flash
  assert.ok(!second.negative);
  m.update(.2);
  assert.ok(m.rewindLevel>0 && !m.negative);
  m.update(REWIND_SEC);
  assert.equal(m.rewindLevel,0);
  m.exhale(); m.bloom(true);
  m.update(.5);
  assert.ok(m.exhaleLevel>0 && m.bloomLevel>0 && m.bloomCentre===1);
  m.update(BLOOM_SEC);
  assert.equal(m.exhaleLevel+m.bloomLevel,0);
});

test('every wipe starts fully covered and ends clear',()=>{
  for(const kind of [...WIPES,'zoom']) for(const aspect of [.46,1]){
    for(let j=0;j<20;j++) for(let i=0;i<20;i++){
      const x=(i+.5)/20, y=(j+.5)/20;
      const k=cover(kind,x,y,0,aspect);
      assert.ok(k>=0 && k<4,kind+' covered at the start');
      assert.equal(cover(kind,x,y,1,aspect),-1,kind+' clear at the end');
    }
  }
});

test('menus: holographic stickers, panels, wobbling words, still under Reduce Motion',()=>{
  const css=read('ui/session.css');
  for(const part of ['conic-gradient(from var(--foil)','@keyframes shine','@keyframes drift','.expedition::before','.expedition::after','repeating-linear-gradient','.wipe'])
    assert.ok(css.includes(part),part);
  // Every animation sits behind the reduce-motion query and the quiet switch.
  const motion=css.slice(css.indexOf('@media(prefers-reduced-motion:no-preference){\n  body:not(.quiet) :is('));
  assert.ok(motion.includes('animation:drift') && motion.includes('animation:shine'));
  assert.ok(/button > span \{[^}]*color:var\(--cream\)/.test(css),'cream labels');
  assert.ok(/linear-gradient\(var\(--night\),var\(--night\)\) padding-box/.test(css),'night plates');
  const hud=read('ui/hud.ts');
  assert.ok(hud.includes(":scope > div:not(.lines)"),'the line buttons keep their icons');
  const ui=read('ui/Expedition.ts');
  assert.ok(ui.includes("'zoom'") && ui.includes('this.wipe.play('));
  const sticker=read('ui/Sticker.ts');
  assert.ok(!/button'\)\?\.style|button\.style/.test(sticker),'the button (hit area) is never transformed');
});

test('the trip shader keeps rewind, exhale and summit bloom without a second landing effect',()=>{
  const frag=read('fx/trip.frag');
  for(const u of ['rewind','negFlash','exhale','bloom','bloomAt']) assert.ok(frag.includes(u),u);
  const game=read('game/Game.ts');
  assert.ok(game.includes('this.moments.rewind(performance.now()/1000,this.flashGate)'),'the rewind flash goes through the gate');
  assert.ok(game.includes('this.moments.bloom(false)') && !game.includes('this.moments.bloom(true)') && game.includes('this.moments.exhale()'));
});
