import test from 'node:test';
import assert from 'node:assert/strict';
import {voices,phrase,musicLevel} from '../src/audio/WorldMusic.ts';
import {trips} from '../src/worlds/tripPresets.ts';

test('every world has its own playable two-breath motif',()=>{
  assert.deepEqual(Object.keys(voices).sort(),Object.keys(trips).sort());
  const rhythms=new Set();
  for(const voice of Object.values(voices)){
    assert.match(voice.pattern,/^[.1-5]{16}$/);
    rhythms.add(voice.pattern.replace(/[1-5]/g,'x'));
    assert.ok(voice.glide>0 && voice.answer>0 && voice.decay>0);
    assert.ok(phrase(voice,0,0,false));
    for(let tick=0;tick<16;tick++){
      const note=phrase(voice,tick,1,true);
      assert.deepEqual(note,phrase(voice,tick+16,1,true));
      if(voice.pattern[tick]==='.') assert.equal(note,undefined);
      else assert.ok(note.index>=0 && note.index<5);
    }
  }
  assert.equal(rhythms.size,12);
});

test('height widens the stereo field and flow strengthens the response',()=>{
  for(const voice of Object.values(voices)){
    const foot=phrase(voice,0,0,false);
    const summit=phrase(voice,0,1,false);
    assert.ok(Math.abs(foot.pan)<Math.abs(summit.pan));
    assert.ok(foot.echo<summit.echo && summit.echo<phrase(voice,0,1,true).echo);
    assert.deepEqual(summit,phrase(voice,0,2,false));
    const second=voice.pattern.slice(8).search(/[1-5]/);
    assert.ok(second>=0 && phrase(voice,8+second,1,false).pan>0);
  }
});

test('warnings take priority over resting, with normal gain on release',()=>{
  assert.equal(musicLevel(true,true),musicLevel(true,false));
  assert.ok(musicLevel(true,false)<musicLevel(false,true));
  assert.ok(musicLevel(false,true)<musicLevel(false,false));
  assert.equal(musicLevel(false,false),1);
});

test('each score answers the recurring call with a distinct phrase and leaves room for the world motif',async()=>{
  const {refrain}=await import('../src/audio/WorldMusic.ts');
  const answers=new Set();
  for(const id of Object.keys(trips)){
    const line=Array.from({length:128},(_,i)=>refrain(id,i));
    assert.deepEqual(line.slice(0,64),line.slice(64));
    assert.ok(line.slice(32,64).every(n=>n===undefined));
    assert.equal(line[0]-voices[id].shift,62);
    answers.add(line.slice(16,32).map(n=>n?n-voices[id].shift:0).join(','));
  }
  assert.equal(answers.size,12);
});
