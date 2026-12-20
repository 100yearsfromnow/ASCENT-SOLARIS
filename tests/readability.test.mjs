import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { PerspectiveCamera, Color } from 'three';

globalThis.innerWidth = 390;
globalThis.innerHeight = 844;
register('./resolve-ts.mjs', import.meta.url);
const { Target } = await import('../src/ui/Target.ts');
const { CREAM, NIGHT, ORANGE } = await import('../src/ui/brand.ts');
const read = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

test('the brand colours are untouched', () => {
  assert.deepEqual([NIGHT, CREAM, ORANGE], ['#0B1023', '#FFF0D6', '#FF5500']);
});

test('the next hold: a cream core, a one-pixel night outline, a ring in the timing colour', () => {
  const target = new Target(new PerspectiveCamera());
  target.resize(new PerspectiveCamera(), 2);
  const colour = value => {
    target.draw(115, 220, {value, onBreath: value >= .82, open: value > .35}, false, .05);
    return target.ring.material.color.getHex();
  };
  assert.equal(colour(.9), 0xffdf81, 'gold');
  assert.equal(colour(.5), 0x99ffff, 'cyan');
  target.draw(115, 220, {value: .5, onBreath: false, open: true}, true, .05);
  assert.equal(target.ring.material.color.getHex(), 0xff7356, 'red when blocked');
  assert.ok(target.core.visible && target.outline.visible);
  assert.equal(target.core.material.color.getHex(), new Color(CREAM).getHex());
  assert.equal(target.outline.material.color.getHex(), new Color(NIGHT).getHex());
  const unit = target.unit;
  assert.ok(Math.abs((target.outline.scale.x - target.core.scale.x) / unit - 2) < 1e-6, 'outline one internal pixel wide');
  assert.ok(target.core.renderOrder > target.ring.renderOrder, 'drawn over everything else');
  target.hide();
  assert.ok(!target.core.visible);
});

test('the trip clears to 35% within about 24 art pixels of the climber and the next hold', () => {
  const frag = read('fx/trip.frag');
  assert.match(frag, /smoothstep\(14\.,24\.,length\(px-clearA\*viewport\)\/pixelScale\)/);
  assert.match(frag, /smoothstep\(14\.,24\.,length\(px-clearB\*viewport\)\/pixelScale\)/);
  assert.match(frag, /float strength=1\.-\.65\*bubble;/);
  assert.match(frag, /color=mix\(raw,color,strength\);/);
});

test('the suit hue stays between 15 and 30 degrees', () => {
  const rig = read('climber/Rig.ts');
  assert.match(rig, /hue = hue > 195\. \? 15\. : clamp\(hue, 15\., 30\.\);/);
});

test('HUD lines on night plates, the route label in the top HUD', () => {
  const css = read('ui/session.css');
  assert.match(css, /:is\(\.caption,\.hint,\.streak\) \.hud-face\{background:#0B1023cc/);
  assert.match(css, /\.streak \{pointer-events:none;top:calc\(7% \+ env\(safe-area-inset-top\) \+ 76px\)/);
});

test('choose-your-line: three icon buttons, SAFE / TECHNICAL / EXTREME, stamina as pips', () => {
  const ui = read('ui/Expedition.ts');
  assert.doesNotMatch(ui, /Choose your line/);
  assert.match(ui, /for\(let g=0;g<=i;g\+\+\)/, 'one, two or three gap symbols');
  assert.match(ui, /name\.textContent=path\.toUpperCase\(\)/);
  assert.match(ui, /for\(let k=0;k<4;k\+\+\)/, 'four pips');
});
