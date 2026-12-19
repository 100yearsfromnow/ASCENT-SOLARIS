export interface Conditions {
  type: 'wind' | 'vacuum';
  everySec?: number;
  lastsSec?: number;
  restSec: number;
  energyCost: number;
  staminaM: number;
  brittleM?: number;
  gustM?: number;
  deathZoneM?: number;
  breakSec?: number;
  recoverySec: number;
  checkpointSteps: number;
}

export type Rock = 'normal' | 'rest' | 'brittle';
export type Risk = 'gust' | 'crumble' | 'exhausted';

/** All clocks advance in simulation time. Red holds and dangerous wind never overlap. */
export class Ascent {
  energy = 100;
  restLeft = 0;

  get resting() { return this.restLeft>0; }
  get breakSec() { return this.rules.breakSec ?? 3; }
  private beginRest() {
    this.restLeft=this.rules.restSec;

    this.windClock=0;
  }
  idle = 0;
  windClock = 0;
  falls = 0;
  moves = 0;
  perfect = 0;
  step = 0;
  private note = '';
  private remaining = 0;
  started = false;

  readonly rules: Conditions;
  readonly height: number;
  readonly last: number;
  constructor(rules:Conditions,height:number,last:number) {
    this.rules=rules;
    this.height=height;
    this.last=last;
  }

  altitude(step = this.step) { return this.height * step / this.last; }
  get high() { return this.altitude() >= (this.rules.deathZoneM ?? Infinity); }
  get checkpoint() { return this.step - this.step % this.rules.checkpointSteps; }
  get period() { return (this.rules.everySec ?? Infinity) * (this.high ? .74 : 1); }
  get gust() { return this.windClock >= this.period - (this.rules.lastsSec ?? 0); }
  get warning() { return this.windClock >= this.period - (this.rules.lastsSec ?? 0) - 1.35; }
  get stars() { return this.falls ? 1 : this.moves && this.perfect >= .9 * this.moves ? 3 : 2; }

  rock(step: number): Rock {
    if (step === 0 || step === this.last) return 'normal';
    if (step % this.rules.checkpointSteps === 0) return 'rest';
    if (this.altitude(step) >= (this.rules.brittleM ?? Infinity) && step % 11 === 5) return 'brittle';
    return 'normal';
  }

  resume(step:number, data?:string | null) {
    this.step=step;
    this.moves=step;
    if (this.rock(step)==='rest') this.beginRest();
    if (!data) return;
    try {
      const saved=JSON.parse(data);
      if (saved.step !== step) return;
      this.energy=Math.max(1,Math.min(100,Number(saved.energy)||100));
      if (this.rock(step)==='rest' && typeof saved.restLeft==='number') {
        this.restLeft=Math.max(0,Math.min(this.rules.restSec,saved.restLeft));
      }
      this.moves=Math.max(step,Number(saved.moves)||0);
      this.falls=Math.max(0,Number(saved.falls)||0);
      this.perfect=Math.min(this.moves,Math.max(0,Number(saved.perfect)||0));
    } catch { /* A legacy route save can still be played. */ }
  }

  snapshot() {
    const {step,energy,moves,perfect,falls,restLeft}=this;
    return JSON.stringify({step,energy,moves,perfect,falls,restLeft});
  }

  private announce(text:string, seconds=2.6) {
    this.note=text;
    this.remaining=seconds;
  }

  /** Evaluate the tap before moving. Recovery is only spent on safe rock. */
  attempt(onBeat:boolean, leap:boolean): Risk | undefined {
    if (this.gust) return 'gust';
    const gentle=this.altitude()<this.rules.staminaM;
    const cost=(onBeat ? 1.4 : gentle ? 3 : this.rules.energyCost) * (leap ? 1.35 : 1) * (this.high ? 1.32 : 1);
    if (cost >= this.energy) return 'exhausted';
    this.energy-=cost;
    this.moves++;
    if (onBeat) this.perfect++;
    this.started=true;
  }

  land(step:number) {
    const previous=this.altitude();
    this.step=step;
    this.idle=0;
    if(this.rock(step)==='brittle') this.windClock=0;
    const h=this.altitude();
    const r=this.rules;
    if (this.rock(step)==='rest') {
      this.beginRest();
    }
    if (step===7) this.announce('Pause on safe rock to recharge');
    if (step===14) this.announce('Perfect jumps restore energy');
    if (step===2) this.announce('Gold ring  ·  Perfect timing');
    if (previous<r.staminaM && h>=r.staminaM) this.announce('Pause to refill the ring',3);
    if (r.brittleM!==undefined && previous<r.brittleM && h>=r.brittleM) this.announce('Red rock breaks in 3 seconds');
    if (r.gustM!==undefined && previous<r.gustM && h>=r.gustM) this.announce('When wind rises, stop tapping');
    if (r.deathZoneM!==undefined && previous<r.deathZoneM && h>=r.deathZoneM) {
      this.windClock=0;
      this.announce('Death zone  ·  Rest more often');
    }
  }

  tick(dt:number,busy:boolean): Risk | undefined {
    this.remaining-=dt;
    if (this.step===this.last) return;
    if(this.resting) {
      const duration=this.restLeft;
      this.restLeft=Math.max(0,duration-dt);
      this.energy+=(100-this.energy)*Math.min(1,dt/duration);
      if(!this.resting){
        this.started=true;
        this.energy=100;
        this.announce('Stamina full  ·  Aim for the ring',1.3);
      }
      return;
    }
    if (!this.started) {
      if(!busy && this.rock(this.step)!=='brittle') this.energy=Math.min(100,this.energy+dt*16);
      return;
    }
    if (this.rock(this.step)==='brittle') {
      if (!busy) this.idle+=dt;
      if(this.idle>=this.breakSec) return 'crumble';
      return;
    }
    if(this.altitude()>=(this.rules.gustM ?? Infinity)) this.windClock=(this.windClock+dt)%this.period;
    if (busy) return;
    this.idle+=dt;
    if (this.idle>1.4) this.energy=Math.min(100,this.energy+dt*(this.high?16:24));
  }

  recover(step:number, caught:boolean) {
    this.step=step;
    this.idle=this.windClock=0;
    if(this.rock(step)==='rest') {
      this.energy=Math.min(40,this.energy);
      this.beginRest();
    } else this.energy=caught ? Math.max(55,this.energy) : 100;
    this.announce(caught?'Caught  ·  Grip restored':'Back at checkpoint',1.5);
  }

  message() {
    if(this.resting) return 'Resting  ·  '+Math.ceil(this.restLeft)+'s';
    if(this.rock(this.step+1)==='rest' && !this.warning && this.energy>=26 && this.rock(this.step)!=='brittle') return 'Blue ledge  ·  Rest ahead';
    if (this.rock(this.step)==='brittle')
      return 'Rock breaks in '+Math.ceil(this.breakSec-this.idle)+'s';
    if (this.gust) return 'Gust  ·  Wait';
    if (this.warning) return 'Wind rising  ·  Pause';
    if (this.energy<26) return 'Low stamina  ·  Pause to recover';
    if (this.remaining>0) return this.note;
    if (this.rock(this.step+1)==='brittle') return 'Red rock ahead  ·  Keep moving';
    return '';
  }
}
