type Cue = 'miss'|'grab'|'perfect'|'jump'|'rest'|'break'|'fall'|'catch'|'wind'|'summit'|'launch'|'arrive';
const chords = [
  [50,57,62,65,69],[46,53,60,62,65],[41,48,57,60,65],[48,55,60,64,67],
  [50,57,62,65,72],[43,50,58,62,69],[46,53,60,65,69],[45,52,59,64,67]
];
const melody = [74,0,0,69,0,72,0,0, 65,0,69,0,0,0,67,0,
  72,0,0,76,77,0,0,0, 76,0,72,0,67,0,0,0,
  74,0,77,0,81,0,0,79, 77,0,0,74,70,0,0,0,
  69,0,72,0,0,65,0,0, 64,0,0,67,69,0,0,0];
const pitch=(note:number)=>440*2**((note-69)/12);

/** Original pulse and triangle score. Schedule against the audio clock, independently of frame rate. */
export class Score {
  private ctx?:AudioContext;
  private output?:GainNode;
  private noise?:AudioBuffer;
  private next=0;
  private beat=0;
  private muted=false;
  mode:'earth'|'moon'|'flight'='earth';

  constructor(container:HTMLElement){
    const button=document.createElement('button');
    button.className='sound';
    try { this.muted=localStorage.getItem('solaris:mute')==='1'; } catch { /* session only */ }
    const sync=()=>{
      button.setAttribute('aria-label',this.muted?'Turn sound on':'Mute sound');
      button.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M2 9h4l6-5v16l-6-5H2z"/><path stroke="currentColor" stroke-width="2" fill="none" d="'+(this.muted?'M15 9l6 6m0-6l-6 6':'M15 8q4 4 0 8m3-11q7 7 0 14')+'"/></svg>';
    };
    button.onclick=()=>{
      this.muted=!this.muted;
      try { localStorage.setItem('solaris:mute',this.muted?'1':'0'); } catch { /* session only */ }
      sync();
      if(this.muted) void this.ctx?.suspend();
      else this.unlock();
    };
    sync();container.appendChild(button);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) void this.ctx?.suspend();
      else if(!this.muted && this.ctx) void this.ctx.resume().catch(()=>{});
    });
  }

  unlock(){
    if(this.muted || !window.AudioContext) return;
    if(!this.ctx){
      try { this.ctx=new AudioContext(); } catch { return; }
      const c=this.ctx;
      this.output=c.createGain();
      this.output.gain.value=.43;
      this.output.connect(c.destination);
      this.noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);
      const data=this.noise.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=2*Math.random()-1;
      window.setInterval(()=>this.schedule(),60);
    }
    if(this.ctx.state!=='running') void this.ctx.resume().catch(()=>{});
  }

  private tone(hz:number,t:number,d:number,vol:number,type:OscillatorType='triangle',end=hz){
    const c=this.ctx!;
    const o=c.createOscillator(), gain=c.createGain();
    o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(end,t+d);
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(vol,t+Math.min(.012,d/4));
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    o.connect(gain).connect(this.output!);o.start(t);o.stop(t+d+.01);
  }

  private hiss(t:number,d:number,level:number,hz:number){
    const c=this.ctx!, src=c.createBufferSource(), filter=c.createBiquadFilter(), gain=c.createGain();
    src.buffer=this.noise!;filter.type='bandpass';filter.frequency.value=hz;
    gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(level,t+d*.18);
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    src.connect(filter).connect(gain).connect(this.output!);src.start(t);src.stop(t+d);
  }

  private schedule(){
    if(!this.ctx || this.ctx.state!=='running' || this.muted) return;
    const now=this.ctx.currentTime;
    if(this.next<now) this.next=now+.02;
    while(this.next<now+.18){
      const k=this.beat%128, tick=k%16, t=this.next;
      const flight=this.mode==='flight', lunar=this.mode==='moon';
      const chord=chords[Math.floor(k/16)];
      if(tick%8===0) this.tone(pitch(chord[0]-12),t,1.55,.135);
      if(tick===0) for(const n of chord.slice(1,4)) this.tone(pitch(n),t,2.8,.033,'sine');
      if(flight || tick%2===0){
        const n=chord[[1,2,3,4,3,2,4,2][Math.floor(tick/(flight?1:2))%8]];
        this.tone(pitch(n+(lunar?12:0)),t,.28,.023,flight?'square':'triangle');
      }
      if(k%2===0 && melody[k/2]){
        const hz=pitch(melody[k/2]);
        this.tone(hz,t,.58,lunar?.042:.023,lunar?'sine':'square');
        this.tone(hz,t+.31,.65,.015,'triangle');
      }
      if(!lunar && tick%4===0) this.tone(125,t,.18,.09,'sine',46);
      if(!lunar && tick%4===2) this.hiss(t,.07,.026,5200);
      this.beat++;this.next+=flight?.132:lunar?.25:.2;
    }
  }

  play(cue:Cue){
    if(!this.ctx || this.muted) return;
    const t=this.ctx.currentTime;
    const chime=(notes:number[],delay=.1)=>notes.forEach((n,i)=>this.tone(pitch(n),t+i*delay,.31,.074,'triangle'));
    switch(cue){
      case 'miss':this.tone(178,t,.1,.05,'triangle',133);break;
      case 'grab':this.hiss(t,.082,.14,950);this.tone(174,t,.08,.12,'triangle',90);break;
      case 'perfect':chime([74,81],.048);break;
      case 'jump':this.tone(155,t,.32,.077,'triangle',655);this.hiss(t,.32,.1,1450);break;
      case 'rest':chime([62,69,74]);break;
      case 'break':this.hiss(t,.17,.28,2900);this.hiss(t+.1,.22,.23,800);break;
      case 'fall':this.tone(390,t,.62,.055,'square',76);this.hiss(t,.7,.12,470);break;
      case 'catch':chime([62,74,81],.06);break;
      case 'wind':this.hiss(t,1.95,.31,560);this.tone(480,t,.7,.08,'sine',720);break;
      case 'summit':chime([50,57,62,65,69,74,77,81],.15);break;
      case 'launch':this.hiss(t,1.9,.3,330);this.tone(47,t,1.85,.2,'triangle',890);break;
      case 'arrive':chime([81,76,69,74],.14);
    }
  }
}
