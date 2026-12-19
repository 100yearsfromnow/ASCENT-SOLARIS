import test from 'node:test';
import assert from 'node:assert/strict';
import {lift,settle,dropFraction,chalkGravity} from '../src/climber/Motion.ts';

test('leap camera returns to the follow pose without overshoot',()=>{
  assert.equal(lift(0),0);
  assert.equal(lift(.5),1);
  assert.equal(lift(1),0);
  for(let i=0;i<=100;i++) assert.ok(lift(i/100)<=1);
});
test('fall holds back early then reaches the same endpoint on time',()=>{
  assert.equal(dropFraction(0),0);
  assert.ok(dropFraction(.5)<.25);
  assert.equal(dropFraction(1),1);
  for(let i=1;i<=100;i++) assert.ok(dropFraction(i/100)>dropFraction((i-1)/100));
});
test('landing flexes, rebounds and settles',()=>{
  assert.equal(settle(0),0);
  assert.ok(settle(.05)>0);
  assert.ok(settle(.17)<0);
  assert.ok(Math.abs(settle(.6))<.002);
});
test('lunar chalk acceleration is 17% of Earth',()=>{
  assert.equal(chalkGravity(.17),.17*chalkGravity(1));
});
