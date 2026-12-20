/** A single streamed, looping recording. Keep synthesis available if media
 * playback is blocked or the file cannot be loaded, without stacking two scores. */
export class Soundtrack {
  private readonly audio: HTMLAudioElement;
  private readonly ctx:AudioContext;
  private readonly synth:GainNode;
  private readonly gain: GainNode;
  private wanted=false;
  private pending=false;
  private attempt=0;
  private failed=false;
  private active=false;

  constructor(ctx:AudioContext, music:GainNode, synth:GainNode, url:string){
    this.ctx=ctx;
    this.synth=synth;
    const audio=this.audio=new Audio();
    audio.loop=true;
    audio.preload='none';
    this.gain=ctx.createGain();
    this.gain.gain.value=0;
    ctx.createMediaElementSource(audio).connect(this.gain).connect(music);
    audio.addEventListener('playing',()=>this.setPlaying(this.wanted && !audio.paused));
    audio.addEventListener('waiting',()=>this.setPlaying(false));
    audio.addEventListener('pause',()=>{ if(audio.paused) this.setPlaying(false); });
    audio.addEventListener('error',()=>{
      this.failed=true;
      this.setPlaying(false);
    });
    audio.src=url;
  }

  get playing(){return this.active;}

  private setPlaying(on:boolean){
    if(this.active===on) return;
    this.active=on;
    const now=this.ctx.currentTime;
    this.gain.gain.setTargetAtTime(on?.75:0,now,.1);
    this.synth.gain.setTargetAtTime(on?0:1,now,.1);
  }

  play(){
    this.wanted=true;
    if(this.failed || this.pending || !this.audio.paused) return;
    const attempt=++this.attempt;
    this.pending=true;
    // play() must be requested synchronously inside the first user gesture on iOS.
    void this.audio.play().then(()=>{
      if(attempt===this.attempt) this.pending=false;
    },()=>{
      if(attempt!==this.attempt) return;
      this.pending=false;
      this.setPlaying(false);
    });
  }

  pause(){
    this.wanted=false;
    this.pending=false;
    this.attempt++; // Ignore a late rejection from a cancelled play request.
    this.audio.pause();
    this.setPlaying(false);
  }
}
