import test from 'node:test';
import assert from 'node:assert/strict';
import { worlds } from './worlds.mjs';

const ORANGE = /#ff5500/i;
const hexes = value => JSON.stringify(value).match(/#[0-9a-f]{6}/gi) ?? [];

test('twelve worlds, each with a unique id and chapter', () => {
  assert.equal(worlds.length, 12);
  assert.deepEqual(worlds.map(w => w.id),
    ['earth', 'moon', 'mars', 'mercury', 'venus', 'vesta', 'io', 'titan', 'iapetus', 'miranda', 'triton', 'pluto']);
  assert.equal(new Set(worlds.map(w => w.chapter)).size, 12);
});

test('walls alternate sides, starting on the right', () => {
  worlds.forEach((w, i) => assert.equal(w.side, i % 2 ? -1 : 1, w.id));
});

test('the climber orange belongs to no world', () => {
  for (const w of worlds) for (const h of hexes(w)) assert.ok(!ORANGE.test(h), w.id + ' uses ' + h);
});

test('the Sun shrinks with distance', () => {
  const au = { mercury: .39, venus: .72, earth: 1, moon: 1, mars: 1.52, vesta: 2.36, io: 5.2, titan: 9.5,
    iapetus: 9.5, miranda: 19.2, triton: 30, pluto: 39.5 };
  const order = [...worlds].sort((a, b) => au[a.id] - au[b.id]);
  for (let i = 1; i < order.length; i++) assert.ok(order[i].sunScale <= order[i - 1].sunScale, order[i].id);
  assert.ok(worlds.find(w => w.id === 'mercury').sunScale > 2);
  assert.ok(worlds.find(w => w.id === 'pluto').sunScale < .05);
});

test('each world tells its part of the story and names its danger', () => {
  for (const w of worlds) {
    assert.ok(w.opening.length > 20, w.id);
    assert.ok(w.ending.length >= 1 && w.ending.every(p => p.length > 10), w.id);
    assert.ok(w.danger.line.length > 5 && w.danger.icon, w.id);
  }
  assert.match(worlds.at(-1).ending.join(' '), /Home/);
});

test('zones climb from 0 m, and every zone offers stones', () => {
  for (const w of worlds) {
    assert.equal(w.zones[0].fromM, 0, w.id);
    for (let i = 1; i < w.zones.length; i++) assert.ok(w.zones[i].fromM > w.zones[i - 1].fromM, w.id);
    for (const z of w.zones) assert.ok(Object.values(z.stones).some(v => v > 0), w.id + ' ' + z.name);
  }
});

test('gravity and air follow the planetary science', () => {
  const g = Object.fromEntries(worlds.map(w => [w.id, w.gravity]));
  assert.ok(g.earth > g.venus && g.venus > g.mars && g.mars >= g.mercury - .01);
  assert.ok(g.miranda < g.iapetus && g.iapetus < g.vesta && g.vesta < g.pluto);
  const airless = worlds.filter(w => w.sky.ground === 'plains').map(w => w.id);
  for (const id of ['moon', 'mercury', 'vesta', 'iapetus', 'miranda']) assert.ok(airless.includes(id), id);
  for (const id of ['earth', 'mars', 'venus', 'titan']) assert.ok(!airless.includes(id), id);
});
