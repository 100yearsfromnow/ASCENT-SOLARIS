import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Branches,branchStep,forks,paths,notes,journalStats} from '../src/game/Branches.ts';
import {trips} from '../src/worlds/tripPresets.ts';

test('three choices on each world with an attainable discovery after each',()=>{
  for(const id of Object.keys(trips)){
    const w=JSON.parse(readFileSync(new URL('../src/worlds/'+id+'.json',import.meta.url)));
    const last=Math.ceil(w.summitM*w.climb.exposure/w.climb.metresPerRow);
    const interval=w.hazard.checkpointSteps;
    const sites=forks(last,interval);
    assert.equal(new Set(sites).size,3);
    for(const site of sites){
      assert.equal(site%interval,0);
      assert.ok(site+interval<last-3);
      for(const [expected,path] of paths.entries()){
        let row=site,gaps=0;
        while(row<site+interval){
          const next=branchStep(path,row,last,interval);
          assert.equal(next.row-row,next.gap?2:1);
          gaps+=Number(next.gap);
          row=next.row;
        }
        assert.equal(row,site+interval);
        assert.equal(gaps,expected);
      }
    }
  }
});

test('a saved choice survives returning, with a pending fork left open',()=>{
  const b=new Branches(150,36,72,'Safe');
  assert.equal(b.next,72);
  b.choices.push('Extreme');
  const resumed=new Branches(150,36,75,b.choices.join(','));
  assert.equal(resumed.active,'Extreme');
  assert.equal(resumed.next,108);
  assert.equal(resumed.rewardAt(107),undefined);
  assert.equal(resumed.rewardAt(108),'Extreme');
  assert.equal(new Branches(150,36,0,'Safe').active,undefined);
  assert.equal(new Branches(150,36,36,'invalid').next,36);
});

test('each field note scores once, even after revisiting the same ledge',()=>{
  const found=new Set();
  assert.deepEqual(Object.keys(notes).sort(),Object.keys(trips).sort());
  assert.equal(new Set(Object.values(notes).flat()).size,36);
  for(const id of Object.keys(notes)) for(const path of paths){
    const key=id+'/'+path;
    found.add(key);
    const first=journalStats(found);
    found.add(key);
    assert.deepEqual(journalStats(found),first);
  }
  assert.deepEqual(journalStats(found),{points:72,rank:'Solaris'});
});
