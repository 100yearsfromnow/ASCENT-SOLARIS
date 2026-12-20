import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./resolve-ts.mjs', import.meta.url);

const { Score }=await import('../src/audio/Score.ts');

class Param {
  value=1;
  setTargetAtTime(value){this.value=value;}
}
class Gain {
  gain=new Param();
  connect(node){return node;}
}
class Context extends EventTarget {
  state='suspended';
  currentTime=0;
  sampleRate=8;
  destination=new Gain();
  gains=[];
  constructor(){super();contexts.push(this);}
  createGain(){const node=new Gain();this.gains.push(node);return node;}
  createBiquadFilter(){return Object.assign(new Gain(),{frequency:new Param()});}
  createMediaElementSource(){return new Gain();}
  createBuffer(){return {getChannelData:()=>new Float32Array(16)};}
  resume(){
    if(!allowed) return Promise.reject(new Error('Autoplay blocked'));
    this.state='running';this.dispatchEvent(new Event('statechange'));return Promise.resolve();
  }
  suspend(){this.state='suspended';this.dispatchEvent(new Event('statechange'));return Promise.resolve();}
}
class Media extends EventTarget {
  paused=true;
  currentTime=0;
  calls=0;
  constructor(){super();media.push(this);}
  play(){
    this.calls++;
    if(!allowed) return Promise.reject(new Error('Autoplay blocked'));
    this.paused=false;this.dispatchEvent(new Event('playing'));return Promise.resolve();
  }
  pause(){
    if(this.paused) return;
    this.paused=true;this.dispatchEvent(new Event('pause'));
  }
}
let allowed,media,contexts,button,store;
function install(autoplay=false,muted=false){
  allowed=autoplay;media=[];contexts=[];store=new Map(muted?[['solaris:mute','1']]:[]);
  button={
    attrs:{},
    setAttribute(k,v){this.attrs[k]=v;},
    getAttribute(k){return this.attrs[k];},
    contains(node){return node===this;},
  };
  globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  globalThis.AudioContext=Context;
  globalThis.Audio=Media;
  globalThis.window={AudioContext:Context,setInterval(){}};
  globalThis.document=Object.assign(new EventTarget(),{hidden:false,createElement:()=>button});
  return new Score({appendChild(){}});
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('permitted autoplay starts one looping soundtrack on the title screen',async()=>{
  const score=install(true);
  await flush();
  assert.equal(media.length,1);
  assert.equal(media[0].paused,false);
  assert.equal(media[0].loop,true);
  assert.match(media[0].src,/audio\/ascent_polaris_soundtrack\.mp3$/);
  assert.equal(button.attrs['aria-label'],'Mute sound');
  assert.equal(contexts[0].gains[3].gain.value,0); // synthesised score bus
  assert.equal(contexts[0].gains[4].gain.value,.75); // recording bus
  media[0].currentTime=42;
  score.destination('mars',2);
  score.unlock();
  assert.equal(media[0].currentTime,42);
  assert.equal(media[0].calls,1);
  score.mix(.5,true,false);
  assert.equal(contexts[0].gains[2].gain.value,.28);
  score.mix(.5,false,false);
  assert.equal(contexts[0].gains[2].gain.value,1);
});

test('first speaker tap unlocks blocked autoplay, next tap mutes and remembers it',async()=>{
  install();
  await flush();
  assert.equal(button.attrs['aria-label'],'Start sound');
  allowed=true;button.onclick();
  await flush();
  assert.equal(media[0].paused,false);
  assert.equal(button.attrs['aria-label'],'Mute sound');
  assert.notEqual(store.get('solaris:mute'),'1');
  button.onclick();
  assert.equal(media[0].paused,true);
  assert.equal(store.get('solaris:mute'),'1');
  assert.equal(button.attrs['aria-label'],'Turn sound on');
  button.onclick();
  await flush();
  assert.equal(media[0].paused,false);
  assert.equal(media.length,1);
});

test('first non-speaker interaction unlocks sound; pause and hidden tabs preserve position',async()=>{
  const score=install();
  await flush();
  allowed=true;document.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(media[0].paused,false);
  media[0].currentTime=23;
  score.pause(true);
  assert.equal(media[0].paused,true);
  score.pause(false);
  await flush();
  assert.equal(media[0].currentTime,23);
  assert.equal(media[0].paused,false);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(media[0].paused,true);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
  await flush();
  assert.equal(media[0].paused,false);
  assert.equal(media[0].currentTime,23);
});

test('saved mute survives launch, and media failure restores the synthesised score',async()=>{
  install(true,true);
  assert.equal(media.length,0);
  document.dispatchEvent(new Event('click'));
  assert.equal(media.length,0);
  button.onclick();
  await flush();
  assert.equal(media.length,1);
  assert.equal(contexts[0].gains[3].gain.value,0);
  media[0].dispatchEvent(new Event('waiting'));
  assert.equal(contexts[0].gains[3].gain.value,1);
  media[0].dispatchEvent(new Event('playing'));
  assert.equal(contexts[0].gains[3].gain.value,0);
  media[0].dispatchEvent(new Event('error'));
  assert.equal(contexts[0].gains[3].gain.value,1);
  assert.equal(contexts[0].gains[4].gain.value,0);
});
