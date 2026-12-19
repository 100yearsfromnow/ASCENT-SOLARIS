import test from 'node:test';
import assert from 'node:assert/strict';
import { Ascent } from '../src/hazards/Ascent.ts';
import { Event } from '../src/hazards/Events.ts';
import { Breath } from '../src/suit/Breath.ts';
import { Reach, leapRows } from '../src/climber/Reach.ts';
import { body, stance, HANDS_ABOVE } from '../src/worlds/Route.ts';
import { worlds, flatRoute } from './worlds.mjs';

const byId = Object.fromEntries(worlds.map(w => [w.id, w]));
const ascent = w => new Ascent(w.hazard, w.summitM, flatRoute(w).last);
const none = () => false;

test('the breath opens, has a gold peak, and closes', () => {
  const b = new Breath();
  assert.equal(b.open, false);
  b.update(.5); assert.ok(b.open && !b.onBreath);
  b.update(.4); assert.ok(b.open && b.onBreath);
  b.update(.9); assert.equal(b.open, false);
});

for (const w of worlds) {
  test(w.world + ': every rest ledge is mandatory and recovery survives a reload', () => {
    const a = ascent(w), every = w.hazard.checkpointSteps;
    let count = 0;
    for (let i = 1; i <= a.last; i++) {
      a.land(i);
      if (a.resting) { count++; a.tick(a.restLeft, false); }
    }
    assert.equal(count, Math.floor((a.last - 1) / every));
    const b = ascent(w);
    b.energy = 30; b.land(every); b.tick(1, false);
    assert.ok(b.resting && b.energy > 30 && b.energy < 100);
    const c = ascent(w);
    c.resume(b.step, b.snapshot());
    assert.equal(c.restLeft, b.restLeft);
    c.tick(c.restLeft, false);
    assert.equal(c.energy, 100);
    assert.equal(c.resting, false);
  });
}

test('a crumbling stone holds for breakSec, and stepping off resets it', () => {
  const w = byId.venus, a = ascent(w);
  a.started = true;
  a.land(9);
  a.brittle = true;
  assert.equal(a.tick(a.breakSec - .1, false), undefined);
  assert.equal(a.tick(.11, false), 'crumble');
  a.recover(9);
  assert.equal(a.checkpoint, 9 - 9 % w.hazard.checkpointSteps);
  assert.equal(a.brittle, false);
  a.brittle = true; a.tick(1, true);
  a.brittle = false; a.tick(.1, true);
  a.brittle = true;
  assert.equal(a.tick(a.breakSec - .1, true), undefined);
});

test('gold saves stamina; far, leaping and death-zone moves cost more', () => {
  const w = byId.earth, a = ascent(w);
  const cost = (beat, rows, leap, step = 10, scale = 1) => {
    a.energy = 100; a.land(step); a.attempt(beat, rows, leap, scale); return 100 - a.energy;
  };
  const normal = cost(false, 1, false);
  assert.ok(cost(true, 1, false) < normal);
  assert.ok(cost(false, 2, false) > normal);
  assert.ok(cost(true, 3, true) > cost(true, 2, false));
  assert.ok(cost(false, 1, false, 10, 1.35) > normal);
  assert.ok(cost(false, 1, false, a.last - 2) > normal); // Everest's death zone
  a.energy = 1;
  assert.equal(a.attempt(true, 1, false), 'exhausted');
});

test('stars: 90% gold for three, any fall for one', () => {
  const a = ascent(byId.earth);
  a.moves = 10; a.perfect = 9; assert.equal(a.stars, 3);
  a.perfect = 8; assert.equal(a.stars, 2);
  a.falls = 1; assert.equal(a.stars, 1);
});

test('timed dangers warn before they strike, and pause while you rest', () => {
  for (const w of worlds) {
    const rules = w.danger.event;
    if (!rules || rules.kind === 'sunline') continue;
    const e = new Event(rules), high = (rules.fromM ?? 0) + 1;
    const calm = rules.everySec - rules.lastsSec - rules.warnSec;
    assert.equal(e.update(calm - .05, high, true, 10), undefined, w.id);
    assert.equal(e.update(.1, high, true, 10), 'warn', w.id);
    assert.ok(e.warning && !e.active);
    assert.equal(e.update(rules.warnSec, high, true, 10), 'start', w.id);
    assert.ok(e.active && e.alert);
    e.update(.1, high, false, 10); // a rest ledge
    assert.equal(e.clock, 0);
    assert.ok(!e.alert);
    if (rules.fromM) {
      e.update(calm + .1, rules.fromM - 1, true, 10);
      assert.equal(e.clock, 0, w.id + ' starts above ' + rules.fromM + ' m');
    }
  }
});

test('Mercury: dawn climbs at its own speed and catches a climber who waits', () => {
  const rules = byId.mercury.danger.event;
  const e = new Event(rules);
  e.place(10);
  assert.equal(e.lead(10), 1.5 + rules.lead);
  assert.equal(e.update(1, 0, false, 10), undefined);
  assert.equal(e.lead(10), 1.5 + rules.lead, 'paused while resting');
  let t = 0, edge;
  while (!(edge = e.update(.1, 0, true, 10)) && t < 60) t += .1;
  assert.equal(edge, 'caught');
  assert.ok(Math.abs(t - (1.5 + rules.lead) / rules.speed) < .25);
});

test('low gravity jumps further', () => {
  assert.equal(leapRows(9.81), 1);
  assert.ok(leapRows(byId.moon.gravity) > leapRows(byId.mars.gravity) || leapRows(byId.moon.gravity) === 4);
  assert.equal(leapRows(byId.miranda.gravity), 4);
});

for (const w of worlds) {
  test(w.world + ': the route can be climbed with the suggested moves, ledge to ledge', () => {
    const route = flatRoute(w), every = w.hazard.checkpointSteps;
    const reach = new Reach(route, w.gravity);
    let current = 0, grips = stance(route, 0), taps = 0;
    const handsX = () => (route.stones[grips[0]].pos.x + route.stones[grips[1]].pos.x) / 2;
    while (current < route.last && taps < 200) {
      const ledge = Math.min(route.last, current - current % every + every);
      reach.update(current, handsX(), ledge, none);
      const move = reach.suggest(handsX());
      assert.ok(move, 'a move from row ' + current);
      assert.ok(!move.leap, 'suggestions never need a leap');
      assert.ok(move.stone.row - HANDS_ABOVE <= ledge || move.stone.kind === 'summit', 'no move skips a ledge');
      grips = body(route, move.stone, none);
      current = move.stone.kind === 'summit' ? route.last : move.stone.row - HANDS_ABOVE;
      taps++;
    }
    assert.equal(current, route.last);
    assert.ok(taps >= 18 && taps <= 45, taps + ' taps');
  });
}

test('the body keeps hands either side and boots below, off broken stones', () => {
  const route = flatRoute(byId.venus);
  for (let r = HANDS_ABOVE + 1; r < route.last - 1; r++) {
    for (const stone of route.rows[r]) {
      const gone = i => i === route.rows[r - HANDS_ABOVE][0]?.index;
      const [lh, rh, lf, rf] = body(route, stone, gone).map(i => route.stones[i]);
      assert.ok(lh === stone || rh === stone);
      assert.ok(lh.pos.x <= rh.pos.x && lf.pos.x <= rf.pos.x);
      for (const s of [lf, rf]) {
        assert.equal(s.row, r - HANDS_ABOVE);
        if (route.rows[s.row].some(o => o.kind !== 'brittle' && !gone(o.index))) {
          assert.ok(s.kind !== 'brittle' && !gone(s.index), 'boots on a safe stone in row ' + s.row);
        }
      }
      const other = lh === stone ? rh : lh;
      if (other !== stone) assert.notEqual(other.kind, 'brittle');
    }
  }
});

test('reach respects ledges, broken stones and leaps', () => {
  const w = byId.moon, route = flatRoute(w), reach = new Reach(route, w.gravity);
  const every = w.hazard.checkpointSteps;
  const start = every - 2, x = route.spine[start + HANDS_ABOVE];
  reach.update(start, x, every, none);
  assert.ok(reach.moves.length > 0);
  for (const m of reach.moves) {
    assert.ok(m.stone.row - HANDS_ABOVE <= every, 'stops at the ledge');
    assert.equal(m.leap, m.rows > 2);
  }
  const gone = reach.moves[0].stone.index;
  reach.update(start, x, every, i => i === gone);
  assert.ok(!reach.moves.some(m => m.stone.index === gone));
  reach.update(0, route.spine[HANDS_ABOVE], every, none);
  assert.ok(reach.moves.some(m => m.leap), 'the Moon lets you leap past two rows');
  const risky = reach.suggest(route.spine[HANDS_ABOVE]);
  const safer = reach.suggest(route.spine[HANDS_ABOVE], s => s === risky.stone);
  assert.notEqual(safer?.stone, risky.stone, 'a stone about to be dangerous is avoided');
});
