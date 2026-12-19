import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trips} from '../src/worlds/tripPresets.ts';
import {Encounter,nextStep} from '../src/hazards/Encounter.ts';
import {Ascent} from '../src/hazards/Ascent.ts';

for(const preset of Object.values(trips)){
  test(preset.id+' has a complete expedition route with reachable ledges and warned encounters',()=>{
    const w=JSON.parse(readFileSync(new URL('../src/worlds/'+preset.id+'.json',import.meta.url)));
    assert.equal(w.id,preset.id);
    assert.ok(w.opening && w.ending.length>=2 && w.zones.length>=2);
    assert.equal(w.zones[0].fromM,0);
    assert.ok(Math.abs(w.gravity/9.81-preset.gravity)<.01);
    const last=Math.ceil(w.summitM*w.climb.exposure/w.climb.metresPerRow);
    assert.ok(last*w.climb.rowGap<w.terrain.height);
    const climb=new Ascent(w.hazard,w.summitM,last);
    let gaps=0;
    while(climb.step<last-3){
      const next=nextStep(climb.step,last,w.hazard.checkpointSteps);
      if(next.gap){
        assert.notEqual(climb.rock(climb.step+1),'rest');
        gaps++;
      }
      assert.equal(climb.attempt(true,next.gap),undefined);
      climb.land(next.row);
      if(climb.resting) climb.tick(w.hazard.restSec,false);
    }
    assert.ok(gaps>0);
    assert.ok(w.hazards.length);
    const e=new Encounter(w.hazards);
    for(const h of w.hazards){
      assert.ok(h.warning>=1 && h.warning<=2);
      e.tick(h.delay+.001,false);
      assert.ok(e.warning && e.message);
      assert.equal(e.tick(h.warning,true),false);
      assert.equal(e.active,h.kind);
      e.tick(h.duration,false);
    }
  });
}
