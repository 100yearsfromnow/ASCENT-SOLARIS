import { BREATH_SEC } from '../suit/Breath';

import { voices, phrase, musicLevel, refrain } from './WorldMusic';
import { Soundtrack } from './Soundtrack';
import type { Hazard } from '../hazards/Encounter';

type Cue = 'miss'|'grab'|'perfect'|'jump'|'rest'|'break'|'fall'|'catch'|'wind'|'summit'|'launch'|'arrive'|'tick'|'flare';
const chords = [
  [50,57,62,65,69],[46,53,60,62,65],[41,48,57,60,65],[48,55,60,64,67],
  [50,57,62,65,72],[43,50,58,62,69],[46,53,60,65,69],[45,52,59,64,67]
];
const melody = [74,0,0,69,0,72,0,0, 65,0,69,0,0,0,67,0,
  72,0,0,76,77,0,0,0, 76,0,72,0,67,0,0,0,
  74,0,77,0,81,0,0,79, 77,0,0,74,70,0,0,0,
  69,0,72,0,0,65,0,0, 64,0,0,67,69,0,0,0];
const pitch=(note:number)=>440*2**((note-69)/12);
/** Eight steps per breath: the breath's peak falls on every eighth step, with the bass. */
const STEP=BREATH_SEC/8;
/** Perfect moves in a row needed for each layer: base, arpeggio, drums, melody, lead. */
const TIERS=[0,2,5,9,14];

/**
 * Stream the original soundtrack while keeping the breath clock and effects independent
 * of its tempo. The adaptive synthesised score is still available as a fallback.
 */
export class Score {
  private world=0;
  private destinationId='earth';
  private barStart=0;
  private voice=voices.earth;
  private altitude=0;
  private level=1;
  private airborne=false;
  private silent=false;
  private resting=false;
  private gripNote=0;
  private music?:GainNode;
  private soundtrack?:Soundtrack;
  private readonly soundButton:HTMLButtonElement;
  private alerts?:GainNode;
  private left?:StereoPannerNode;
  private right?:StereoPannerNode;
  private grip?:StereoPannerNode;

  destination(id:string,index:number){
    this.silent=this.airborne=false;
    this.gripNote=0;
    this.world=index;
    this.destinationId=voices[id]?id:'earth';
    this.barStart=this.beat;
    this.voice=voices[id] ?? voices.earth;
    this.mix(0,false,false);
    this.reset();
  }

  mix(altitude:number,warning:boolean,resting:boolean){
    this.altitude=altitude;
    this.resting=resting;
    const level=this.silent?0:this.airborne?.04:resting?.14:musicLevel(warning,false);
    if(level===this.level) return;
    this.level=level;
    if(this.ctx && this.music){
      this.music.gain.setTargetAtTime(level,this.ctx.currentTime,warning?.035:.32);
    }
  }
  flow=false;
  private paused=false;
  pause(on:boolean){
    this.paused=on;
    this.syncPlayback();
  }
  strain=0;
  private filter?:BiquadFilterNode;
  private ctx?:AudioContext;
  private output?:GainNode;
  private readonly layers:GainNode[]=[];
  private streak=0;
  private tier=0;
  private anchorBeat=0; // last scheduled step and its audio time, for the breath clock
  private anchorTime=0;
  private noise?:AudioBuffer;
  private next=0;
  private beat=0;
  private muted=false;
  mode:'earth'|'moon'|'flight'='earth';

  constructor(container:HTMLElement){
    const button=this.soundButton=document.createElement('button');
    button.className='sound';
    button.type='button';
    try { this.muted=localStorage.getItem('solaris:mute')==='1'; } catch { /* session only */ }
    button.onclick=()=>{
      // If autoplay was refused, the first speaker tap is an unlock, not a mute.
      if(!this.muted && !this.paused && this.ctx?.state!=='running'){
        this.unlock();
        return;
      }
      this.muted=!this.muted;
      try { localStorage.setItem('solaris:mute',this.muted?'1':'0'); } catch { /* session only */ }
      this.syncButton();
      if(this.muted) this.syncPlayback();
      else this.unlock();
    };
    this.syncButton();
    container.appendChild(button);
    document.addEventListener('visibilitychange',()=>this.syncPlayback());
    // Include the first menu/comfort-dialog tap, keyboard navigation and direct
    // links into a climb. Exclude the speaker itself so the click owns its toggle.
    const activate=(event:Event)=>{
      if(!this.muted && !this.paused && !button.contains(event.target as Node)) this.unlock();
    };
    document.addEventListener('pointerup',activate,true);
    document.addEventListener('click',activate,true);
    document.addEventListener('keydown',activate,true);
    // Browsers that allow audible autoplay can start over the title screen.
    this.unlock();
  }

  private syncButton(){
    const button=this.soundButton;
    const label=this.muted?'Turn sound on':!this.paused && this.ctx?.state!=='running'?'Start sound':'Mute sound';
    if(button.getAttribute('aria-label')===label) return;
    button.setAttribute('aria-label',label);
    button.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 9h4l6-5v16l-6-5H2z"/><path stroke="currentColor" stroke-width="2" fill="none" d="'+(this.muted?'M15 9l6 6m0-6l-6 6':'M15 8q4 4 0 8m3-11q7 7 0 14')+'"/></svg>';
  }

  private syncPlayback(){
    const c=this.ctx;
    if(!c) return;
    if(this.paused || this.muted || document.hidden){
      this.soundtrack?.pause();
      void c.suspend().catch(()=>{});
    }else{
      // Request both in the same gesture, without awaiting resume() first.
      if(c.state!=='running') void c.resume().catch(()=>{});
      this.soundtrack?.play();
    }
    this.syncButton();
  }

  unlock(){
    if(this.paused || this.muted || document.hidden || !window.AudioContext) return;
    if(!this.ctx){
      try { this.ctx=new AudioContext(); } catch { return; }
      const c=this.ctx;
      this.output=c.createGain();
      this.output.gain.value=.43;
      this.filter=c.createBiquadFilter();
      this.filter.type='lowpass';
      this.filter.frequency.value=15000;
      this.output.connect(this.filter).connect(c.destination);
      // Keep alerts centred and independent of fatigue filtering and music gain.
      this.alerts=c.createGain();
      this.alerts.gain.value=.43;
      this.alerts.connect(c.destination);
      this.music=c.createGain();
      this.music.gain.value=this.level;
      this.music.connect(this.output);
      const synth=c.createGain();
      synth.connect(this.music);
      try {
        const url=(import.meta.env?.BASE_URL ?? '/')+'audio/ascent_polaris_soundtrack.mp3';
        this.soundtrack=new Soundtrack(c,this.music,synth,url);
      } catch { /* Keep the synthesised score on unsupported browsers. */ }
      c.addEventListener('statechange',()=>this.syncButton());
      for(let i=0;i<TIERS.length;i++){
        const layer=c.createGain();
        layer.gain.value=i<=this.tier?1:0;
        layer.connect(synth);
        this.layers.push(layer);
      }
      if(typeof c.createStereoPanner==='function'){
        this.left=c.createStereoPanner();
        this.right=c.createStereoPanner();
        this.grip=c.createStereoPanner();
        this.left.connect(this.layers[0]);
        this.right.connect(this.layers[0]);
        this.grip.connect(this.output);
      }
      this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);
      const data=this.noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=2*Math.random()-1;
      window.setInterval(()=>this.schedule(),60);
    }
    this.syncPlayback();
  }

  private tone(hz:number,t:number,d:number,vol:number,type:OscillatorType='triangle',end=hz,to:AudioNode=this.output!){
    const c=this.ctx!;
    const o=c.createOscillator(), gain=c.createGain();
    o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+d);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(vol,t+Math.min(.012,d/4));
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(gain).connect(to);o.start(t);o.stop(t+d+.01);
  }

  private hiss(t:number,d:number,level:number,hz:number,to:AudioNode=this.output!){
    const c=this.ctx!, src=c.createBufferSource(), filter=c.createBiquadFilter(), gain=c.createGain();
    src.buffer=this.noise!;filter.type='bandpass';filter.frequency.value=hz;
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+d*.18);
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    src.connect(filter).connect(gain).connect(to);src.start(t);src.stop(t+d);
  }

  private chord(k:number){
    return chords[(Math.floor(k/16)+this.world)%8].map(note=>note+this.voice.shift);
  }

  private motif(t:number,tick:number,chord:number[]){
    const v=this.voice, note=phrase(v,tick,this.altitude,this.flow);
    if(!note) return;
    const hz=pitch(chord[note.index]+v.octave);
    const reply=t+STEP*v.answer;
    this.left?.pan.setTargetAtTime(note.pan,t,.05);
    this.right?.pan.setTargetAtTime(-note.pan,reply,.05);
    this.tone(hz,t,v.decay,note.level,v.wave,hz*v.glide,this.left??this.layers[0]);
    const answer=hz*(this.flow?2:1);
    this.tone(answer,reply,v.decay*.74,note.echo,'sine',answer/v.glide,this.right??this.layers[0]);
  }

  /** A short answer to the player's gold streak, in the current key. */
  flourish(){
    if(!this.ctx || this.muted || this.soundtrack?.playing) return;
    const chord=this.chord((this.beat+127)%128);
    const t=this.ctx.currentTime;
    for(const [i,n] of [chord[2],chord[3],chord[4]].entries())
      this.tone(pitch(n+12),t+i*STEP/2,.62,.043,'sine',pitch(n+12),this.layers[0]);
  }

  private schedule(){
    if(!this.ctx || this.ctx.state!=='running' || this.muted || this.paused || document.hidden) return;
    const now=this.ctx.currentTime;
    if(this.next<now) this.next=now+.02;
    while(this.next<now+.18){
      const k=this.beat%128, tick=k%16, t=this.next;
      const flight=this.mode==='flight', lunar=this.mode==='moon';
      const recorded=this.soundtrack?.playing ?? false;
      // Each destination changes the key and the order of the harmonic progression.
      const shift=this.voice.shift;
      const chord=this.chord(k);
      const step=(this.beat-this.barStart+128)%128;
      const hook=flight?undefined:refrain(this.destinationId,step);
      if(this.resting || this.silent){
        if(this.resting && tick===0) this.hiss(t,1.3,.03,540);
      }else if(!recorded && hook){
        const hz=pitch(hook);
        // A rounded fundamental, a brief glass attack and a dotted echo.
        this.tone(hz,t,.76,.072,'triangle',hz,this.layers[0]);
        this.tone(hz*2,t,.16,.018,'sine',hz*2,this.left??this.layers[0]);
        this.tone(hz,t+STEP*3,.54,.019,'sine',hz,this.right??this.layers[0]);
      }else if(!recorded && !flight && step%64>=32) this.motif(t,tick,chord);
      if(!flight && tick%8===0){
        if(!recorded && this.flow) this.tone(pitch(chord[2]+12),t,1.25,.047,"sine",pitch(chord[2]+12),this.layers[0]);
        const s=this.strain;
        this.filter?.frequency.setTargetAtTime(15000-13900*s,t,.24);
        this.tone(88,t,.15,.085+s*.065,'sine',39);
        this.tone(67,t+.17,.14,.05+s*.04,'sine',34);
        this.hiss(t+.34,.9-.32*s,.009+.048*s,660+420*s);
        if(s>.48) this.hiss(t+.9,.38,(s-.48)*.075,1250);
        if(lunar) this.tone(45,t,.64,.026,'triangle',32);
      }
      if(!recorded){
        const tier=flight?3:this.resting || this.silent?0:this.tier;
        const [base,arp,drums,lead,top]=this.layers;
        // Base: bass and a soft chord pad, always.
        if(tick%8===0) this.tone(pitch(chord[0]-12),t,1.55,.135,'triangle',pitch(chord[0]-12),base);
        if(tick===0) for(const n of chord.slice(1,4)) this.tone(pitch(n),t,2.8,.033,'sine',pitch(n),base);
        // 1: arpeggio.
        if(tier>=1 && (flight || tick%2===0)){
          const n=chord[[1,2,3,4,3,2,4,2][Math.floor(tick/(flight?1:2))%8]];
          const hz=pitch(n+(lunar?12:0));
          this.tone(hz,t,.28,.023,flight?'square':'triangle',hz,arp);
        }
        // 2: drums (a soft low pulse on the airless Moon).
        if(tier>=2){
          if(!lunar && tick%4===0) this.tone(125,t,.18,.09,'sine',46,drums);
          if(!lunar && tick%4===2) this.hiss(t,.07,.026,5200,drums);
          if(lunar && tick%4===0) this.tone(70,t,.22,.05,'sine',52,drums);
        }
        // 3: melody.
        if(tier>=3 && (flight || step%64>=32) && k%2===0 && melody[k/2]){
          const hz=pitch(melody[k/2]+shift);
          this.tone(hz,t,.58,lunar?.042:.023,lunar?'sine':'square',hz,lead);
          this.tone(hz,t+.31,.65,.015,'triangle',hz,lead);
        }
        // 4: the melody an octave up and quick hats (high shimmer on the Moon).
        if(tier>=4){
          if(!lunar && (flight || step%64>=32) && k%2===0 && melody[k/2]) this.tone(pitch(melody[k/2]+shift+12),t,.3,.011,'square',pitch(melody[k/2]+shift+12),top);
          if(!lunar && tick%2===1) this.hiss(t,.04,.014,7600,top);
          if(lunar && tick%2===1){
            const hz=pitch(chord[1+(tick>>1)%4]+24);
            this.tone(hz,t,.4,.012,'sine',hz,top);
          }
        }
      }
      this.anchorBeat=this.beat;this.anchorTime=t;
      this.beat++;this.next+=flight?.132:STEP;
    }
  }

  /** Breath clock: 0..1, peak at 0.5 on the suit pulse, independent of the recording. */
  pulse():number|undefined{
    const c=this.ctx;
    if(!c || c.state!=='running' || this.muted || this.mode==='flight') return undefined;
    const heard=c.currentTime-(c.outputLatency || c.baseLatency || 0);
    const beat=this.anchorBeat+(heard-this.anchorTime)/STEP;
    return (((beat+4)%8)+8)%8/8;
  }

  /** A move: on the breath builds the streak, an ordinary move keeps the layers you have. */
  groove(onBreath:boolean){
    this.streak=onBreath ? this.streak+1 : TIERS[this.tier];
    this.setTier(TIERS.filter(n=>this.streak>=n).length-1);
  }

  /** Back to the base layer, for a new climb. */
  reset(){ this.drop(TIERS.length); }

  private drop(layers:number){
    const tier=Math.max(0,this.tier-layers);
    this.streak=TIERS[tier];
    this.setTier(tier);
  }

  private setTier(tier:number){
    if(tier===this.tier) return;
    const rising=tier>this.tier;
    this.tier=tier;
    const c=this.ctx;
    if(!c || !this.layers.length) return;
    const now=c.currentTime;
    this.layers.forEach((layer,i)=>{
      layer.gain.cancelScheduledValues(now);
      layer.gain.setTargetAtTime(i<=tier?1:0,now,i<=tier?.04:.25);
    });
    if(rising && !this.muted && tier>=2) this.hiss(now,.55,.045,2600+tier*900); // a swell as a layer comes in
  }

  warn(kind:Hazard['kind']){
    if(kind==='gust') return this.play('wind');
    if(kind==='ray') return this.play('flare');
    if(!this.ctx || this.muted) return;
    const t=this.ctx.currentTime;
    if(kind==='shadow'){
      this.tone(750,t,.58,.095,'sine',265,this.alerts);
      this.tone(530,t+.38,.55,.076,'sine',185,this.alerts);
    }else{
      for(const delay of [0,.16,.32]) this.tone(225,t+delay,.15,.13,'triangle',74,this.alerts);
    }
  }

  radio(final=false){
    this.silent=final;
    if(!this.ctx || this.muted) return;
    const t=this.ctx.currentTime;
    this.hiss(t,.75,.046,1900);
    const count=final?3:Math.min(3,1+this.world*2);
    for(let i=0;i<count;i++){
      const hz=pitch([62,65,69][i]);
      this.tone(hz,t+.14+i*.24,.56,.077,'sine',hz);
      this.tone(hz,t+.42+i*.24,.63,.023,'triangle',hz);
    }
  }

  /** A glove or boot meeting the rock. Ice rings glassy, crumbling rock grinds, shelves thud. */
  contact(heavy:boolean,pan:number,texture:'rock'|'ice'|'crumble'|'shelf'='rock',limb=-1){
    this.airborne=false;
    if(!this.ctx || this.muted) return;
    const t=this.ctx.currentTime, out=this.grip??this.output;
    const chord=this.chord((this.beat+127)%128);
    if(limb<2){
      const note=chord[[2,3,4,3,1][this.gripNote++%5]]+12;
      this.tone(pitch(note),t,.46,.051,'triangle',pitch(note),out);
    }
    if(limb<0 || limb>=2) this.tone(126,t+(limb<0?.09:0),.18,.11,'sine',43,out);
    this.grip?.pan.setTargetAtTime(Math.max(-.85,Math.min(.85,pan)),t,.006);
    this.hiss(t,heavy?.14:.065,heavy?.14:.055,texture==='ice'?4200:texture==='crumble'?700:1800,out);
    if(texture==='ice') this.tone(2350,t,.09,.03,'sine',2100,out);
    if(texture==='crumble') this.hiss(t+.05,.22,.07,380,out);
    if(heavy || texture==='shelf') this.tone(124,t,.16,heavy?.105:.06,'sine',47,out);
  }

  play(cue:Cue){
    if(cue==='launch'){ this.silent=this.airborne=false; this.mix(0,false,false); }
    if(cue==='jump') this.airborne=true;
    if(cue==='fall'||cue==='summit') this.airborne=false;
    if(cue==='miss') this.drop(1);
    if(cue==='fall') this.drop(TIERS.length);
    if(cue==='summit') { this.streak=TIERS[TIERS.length-1]; this.setTier(TIERS.length-1); }
    if(!this.ctx || this.muted) return;
    const t=this.ctx.currentTime;
    const chime=(notes:number[],delay=.1)=>notes.forEach((n,i)=>this.tone(pitch(n),t+i*delay,.31,.074,'triangle'));
    switch(cue){
      case 'miss':this.tone(178,t,.1,.05,'triangle',133);break;
      case 'grab':this.hiss(t,.082,.14,950);this.tone(174,t,.08,.12,'triangle',90);break;
      case 'perfect':{
        // Each perfect in a row climbs one note up the chord.
        const chord=this.chord((this.beat+127)%128);
        const n=chord[1+this.streak%4]+12*(1+Math.min(1,Math.floor(this.streak/4)));
        chime([n,n+7],.048);
        break;
      }
      case 'jump':this.tone(155,t,.32,.077,'triangle',655);this.hiss(t,.32,.1,1450);break;
      case 'rest':chime([62,69,74].map(n=>n+this.voice.shift));break;
      case 'break':this.hiss(t,.17,.28,2900);this.hiss(t+.1,.22,.23,800);break;
      case 'fall':this.tone(390,t,.62,.055,'square',76);this.hiss(t,.7,.12,470);break;
      case 'catch':chime([62,74,81],.06);break;
      case 'wind':this.hiss(t,1.95,.31,560,this.alerts);this.tone(480,t,.7,.08,'sine',720,this.alerts);break;
      case 'tick':this.hiss(t,.012,.16,3600+Math.random()*1800);break; // one Geiger click
      case 'flare':this.tone(620,t,.24,.045,'sine',940,this.alerts);this.tone(620,t+.3,.24,.045,'sine',940,this.alerts);this.tone(620,t+.6,.32,.05,'sine',1240,this.alerts);break;
      case 'summit':chime([50,57,62,65,69,74,77,81],.15);break;
      case 'launch':this.hiss(t,1.9,.3,330);this.tone(47,t,1.85,.2,'triangle',890);break;
      case 'arrive':chime([81,76,69,74],.14);
    }
  }
}
