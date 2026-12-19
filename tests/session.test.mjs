import test from 'node:test';
import assert from 'node:assert/strict';
import {Session,clock,settings} from '../src/game/Session.ts';

test('one buffered action keeps its timing and a leap can replace a tap',()=>{
  const s=new Session();
  s.queue(false,.96);
  s.queue(false,.12);
  assert.deepEqual(s.take(),{swipe:false,timing:.96});
  s.queue(false,.2);
  s.queue(true,.83);
  s.queue(false,.4);
  assert.deepEqual(s.take(),{swipe:true,timing:.83});
  assert.equal(s.take(),undefined);
});

test('streak milestones, expiry and personal longest',()=>{
  const s=new Session();
  for(const [n,label] of [[3,'Harmony'],[5,'Flow'],[10,'Echo'],[15,'In sync'],[20,'Transcendence']]){
    while(s.streak<n) s.move(true);
    assert.ok(s.badge.includes(label));
  }
  s.tick(8);
  assert.equal(s.flow,0);
  s.move(false);
  assert.equal(s.badge,'');
  assert.equal(s.longest,20);
});

test('resume restores stats without replaying actions or temporary protection',()=>{
  const s=new Session();
  s.move(true);s.tick(75.8);s.catches++;s.assisted=true;
  s.queue(true,1);s.grace=1;
  const r=new Session(s.snapshot());
  assert.equal(clock(r.seconds),'1:15');
  assert.equal(r.catches,1);
  assert.equal(r.longest,1);
  assert.equal(r.assisted,true);
  assert.equal(r.take(),undefined);
  assert.equal(r.grace,0);
  assert.equal(new Session('broken').seconds,0);
});

test('relaxed removes leap timing and extends recovery',()=>{
  assert.equal(settings.Relaxed.leap,0);
  assert.ok(settings.Relaxed.catch>settings.Standard.catch);
  assert.ok(settings.Standard.catch>settings.Extreme.catch);
});
