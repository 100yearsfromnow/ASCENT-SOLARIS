import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLDS, slick, slipReason } from '../src/climber/Holds.ts';
import { balance, emptyBalance, keepHigher, limbCap } from '../src/climber/Body.ts';
import { classify, keyAction, DRAG } from '../src/input/Touch.ts';

const kinds = ['jug', 'edge', 'crimp', 'sloper', 'ice', 'brittle', 'ledge', 'summit'];

test('every stone kind has distinct, bounded properties', () => {
  for (const k of kinds) {
    const h = HOLDS[k];
    for (const v of [h.grip, h.stability, h.friction, h.reliability]) assert.ok(v >= 0 && v <= 1, k);
  }
  assert.ok(HOLDS.jug.grip > HOLDS.edge.grip && HOLDS.edge.grip > HOLDS.crimp.grip);
  assert.ok(HOLDS.ice.friction < HOLDS.sloper.friction && HOLDS.sloper.friction < HOLDS.edge.friction);
  assert.ok(HOLDS.brittle.reliability < .5 && kinds.filter(k => k !== 'brittle').every(k => HOLDS[k].reliability === 1));
  assert.equal(HOLDS.ice.texture, 'ice');
  assert.equal(HOLDS.brittle.texture, 'crumble');
});

test('the effort tables match the tuned values they replace', () => {
  const hand = { jug: .75, edge: 1, crimp: 1.35, sloper: 1.25, ice: 1.15, brittle: 1, ledge: .8, summit: .5 };
  const boot = { jug: .9, edge: .95, crimp: 1.15, sloper: 1.1, ice: 1.1, brittle: 1, ledge: .8, summit: 1 };
  const penalty = { jug: 0, edge: .05, ledge: 0, summit: -9, crimp: .15, sloper: .3, ice: .55, brittle: 1.6 };
  for (const k of kinds) {
    assert.equal(HOLDS[k].hand, hand[k], k);
    assert.equal(HOLDS[k].boot, boot[k], k);
    assert.equal(HOLDS[k].penalty, penalty[k], k);
  }
});

test('slick stones: ice always, warm slopers and numb hands for a hand only', () => {
  const calm = { numb: false, temperature: 0 }, warm = { numb: false, temperature: 20 }, numb = { numb: true, temperature: -30 };
  assert.ok(slick('ice', false, calm) && slick('ice', true, calm));
  assert.ok(!slick('sloper', true, calm) && slick('sloper', true, warm) && !slick('sloper', false, warm));
  assert.ok(slick('jug', true, numb) && !slick('jug', false, numb));
  assert.match(slipReason('ice', { ...calm, stress: 0 }), /Ice/);
  assert.match(slipReason('jug', { ...numb, stress: -1 }), /Numb/);
  assert.match(slipReason('jug', { numb: true, temperature: 70, stress: 1 }), /overheating/);
});

const stance = (lean = 0, top = 1.65, feetY = 0) => [
  { x: -.4 + lean, y: top }, { x: .4 + lean, y: top }, { x: -.35, y: feetY }, { x: .35, y: feetY },
];

test('a relaxed stance on good stones rests at about the old rate', () => {
  const b = balance(stance(), HOLDS.edge.stability, HOLDS.edge.grip, 1, emptyBalance());
  assert.ok(b.feet > .4 && b.feet < .6, 'feet ' + b.feet);
  assert.ok(b.rest > .85 && b.rest < 1.1, 'rest ' + b.rest);
  assert.ok(b.steady > .8);
});

test('weight, lean, stretch, holds and gravity change how the body rests', () => {
  const at = (p, footing = HOLDS.edge.stability, grip = HOLDS.edge.grip, g = 1) => balance(p, footing, grip, g, emptyBalance());
  const relaxed = at(stance());
  assert.ok(at(stance(.9)).rest < relaxed.rest && at(stance(.9)).steady < relaxed.steady, 'leaning out');
  assert.ok(at(stance(0, 2.6)).feet < relaxed.feet && at(stance(0, 2.6)).rest < relaxed.rest, 'stretched');
  assert.ok(at(stance(), HOLDS.edge.stability, HOLDS.crimp.grip).rest < relaxed.rest, 'crimps');
  assert.ok(at(stance(), HOLDS.edge.stability, HOLDS.jug.grip).rest > relaxed.rest, 'jugs');
  assert.ok(at(stance(), HOLDS.ice.stability).steady < relaxed.steady, 'boots on ice');
  assert.ok(at(stance(.9), undefined, undefined, .17).rest > at(stance(.9)).rest, 'the Moon');
  for (const b of [relaxed, at(stance(2, 3)), at(stance(), 0, 0, 1)]) {
    assert.ok(b.feet >= .12 && b.feet <= .72 && b.rest >= .25 && b.rest <= 1.25 && b.steady >= 0 && b.steady <= 1);
  }
});

test('no limb passes the next rest ledge', () => {
  assert.equal(limbCap(2, 13, 12, 195), 24);
  assert.equal(limbCap(3, 24, 12, 195), 36, 'from a ledge, the next one');
  assert.equal(limbCap(0, 13, 12, 195), 28);
  assert.equal(limbCap(1, 190, 12, 195), 195);
});

test('a stride never pulls a placed limb down, nor crosses it over', () => {
  // stone index = row*10 + column; x = column - 1
  const row = i => Math.floor(i / 10), x = i => i % 10 - 1;
  const out = [0, 0, 0, 0];
  const next = [70, 72, 41, 42]; // hands on row 7, boots on row 4
  assert.deepEqual(keepHigher(next, [60, 62, 30, 52], row, x, out), [70, 72, 41, 52], 'a high step stays');
  assert.deepEqual(keepHigher(next, [80, 62, 30, 32], row, x, out), [80, 72, 41, 42], 'a high hand stays');
  assert.deepEqual(keepHigher(next, [60, 62, 30, 50], row, x, out), [70, 72, 41, 42], 'kept boot would cross: both reset');
});

test('gestures: a limb drag starts past a small travel; taps, holds and swipes are unchanged', () => {
  assert.ok(DRAG < 14);
  assert.equal(classify(120, 3, 4), 'tap');
  assert.equal(classify(260, 2, 2), 'hold');
  assert.equal(classify(150, 0, -40), 'swipe');
  assert.equal(classify(150, 30, 5), 'ignore');
});

test('keys: one action per key, four limbs, no clash', () => {
  assert.deepEqual(keyAction('Space'), { action: 'climb' });
  assert.deepEqual(keyAction('ArrowUp'), { action: 'leap' });
  assert.deepEqual(keyAction('ShiftLeft'), { action: 'brace' });
  assert.deepEqual(keyAction('Escape'), { action: 'pause' });
  assert.deepEqual(['KeyQ', 'KeyE', 'KeyA', 'KeyD'].map(k => keyAction(k).limb), [0, 1, 2, 3]);
  assert.equal(keyAction('KeyZ'), undefined);
});

test('deliberate side swipes, downward recovery and a bounded leap charge',async()=>{
  const {charge}=await import('../src/worlds/Traverse.ts');
  assert.equal(classify(180,70,-12),'right');
  assert.equal(classify(180,-70,12),'left');
  assert.equal(classify(180,8,60),'down');
  assert.equal(classify(600,12,-62),'swipe');
  assert.equal(classify(100,40,30),'ignore');
  assert.deepEqual([449,450,750,1100,1101].map(charge),[false,true,true,true,false]);
});
