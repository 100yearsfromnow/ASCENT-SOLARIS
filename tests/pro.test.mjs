import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

test('Pro limb placement is a setting, off by default', () => {
  const ui = read('ui/Expedition.ts');
  assert.match(ui, /pro=read\('pro'\)==='yes'/, 'off unless the player turned it on');
  assert.match(ui, /'Pro: place limbs · '/);
});

test('without Pro, drags take no limb, stones are standard edges and hints name the three controls', () => {
  const game = read('game/Game.ts');
  assert.match(game, /const hint='Tap to climb · Hold to brace · Swipe up to leap';/);
  // Taking a limb needs Pro.
  assert.match(game, /private get handsFree\(\)\{[^}]*this\.pro &&/);
  // Every stone feels like an edge out of Pro (and out of classic).
  assert.match(game, /this\.pro \|\| this\.classic \|\| kind==='summit' \|\| kind==='ledge' \? kind : 'edge'/);
  // The simple stride and the balance read stones through feel(); only Pro's limbMove
  // and classic's advance read the real kind.
  const body = name => { const i = game.indexOf('private ' + name); return game.slice(i, game.indexOf('\n  private ', i + 1)); };
  for (const name of ['stride(', 'weigh(']) {
    const uses = [...body(name).matchAll(/HOLDS\[([^\]]+)\]/g)];
    assert.ok(uses.length, name);
    for (const u of uses) assert.match(u[1], /^this\.feel\(/, `${name} ${u[1]}`);
  }
  assert.match(game, /!this\.pro && !this\.training \? \(a\.resting\?\(this\.discovery \|\| a\.message\(\)\):danger \|\| hint\)/);
});
