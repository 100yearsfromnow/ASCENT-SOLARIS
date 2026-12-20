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

export type Rock = 'normal' | 'rest';
export type Risk = 'gust' | 'crumble' | 'exhausted' | 'slip';

/**
 * All clocks advance in simulation time. A step is a row of stones: where the
 * boots are. Red stones and dangerous wind never overlap.
 */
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
  /** A limb is on a crumbling stone; `crack` counts how long. */
  brittle = false;
  crack = 0;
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
  /** 0..1 through the 1.35 s before a gust, or -1: the trip's warning spike follows it. */
  get omen() {
    return this.warning && !this.gust ? (this.windClock - (this.period - (this.rules.lastsSec ?? 0) - 1.35)) / 1.35 : -1;
  }
  get stars() { return this.falls ? 1 : this.moves && this.perfect >= .9 * this.moves ? 3 : 2; }

  rock(step: number): Rock {
    if (step === 0 || step === this.last) return 'normal';
    if (step % this.rules.checkpointSteps === 0) return 'rest';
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

  /**
   * Evaluate a limb move before it happens. `scale` carries the stone's grip,
   * the stretch and the cold. Recovery is only spent on safe rock.
   */
  attempt(onBeat:boolean, leap:boolean, scale=1): Risk | undefined {
    if (this.gust) return 'gust';
    const gentle=this.altitude()<this.rules.staminaM;
    const cost=.8*(onBeat ? 1.4 : gentle ? 3 : this.rules.energyCost) * (leap ? 1.35 : 1) * (this.high ? 1.32 : 1) * scale;
    if (cost >= this.energy) return 'exhausted';
    this.energy-=cost;
    this.idle=0;
    this.moves++;
    if (onBeat) this.perfect++;
    this.started=true;
  }

  land(step:number) {
    const previous=this.altitude();
    this.step=step;
    this.idle=0;
    const h=this.altitude();
    const r=this.rules;
    if (this.rock(step)==='rest') {
      this.beginRest();
    }
    if (step===7) this.announce('Pause on safe rock to recharge');
    if (step===14) this.announce('Gold dynos restore energy');
    if (step===2) this.announce('Gold ring  ·  Perfect timing');
    if (previous<r.staminaM && h>=r.staminaM) this.announce('Pause to refill the ring',3);
    if (r.brittleM!==undefined && previous<r.brittleM && h>=r.brittleM) this.announce('Red stones crumble in 3 seconds');
    if (r.gustM!==undefined && previous<r.gustM && h>=r.gustM) this.announce('When wind rises, stop tapping');
    if (r.deathZoneM!==undefined && previous<r.deathZoneM && h>=r.deathZoneM) {
      this.windClock=0;
      this.announce('Death zone  ·  Rest more often');
    }
  }

  /** `rest` scales how fast hanging still recovers: the body's stance and the holds (1 = relaxed). */
  tick(dt:number,busy:boolean,rest=1): Risk | undefined {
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
    if (!this.brittle) this.crack=0;
    if (!this.started) {
      if(!busy && !this.brittle) this.energy=Math.min(100,this.energy+dt*16);
      return;
    }
    if (this.brittle) {
      this.windClock=0;
      this.crack+=dt;
      if(this.crack>=this.breakSec) return 'crumble';
      return;
    }
    if(this.altitude()>=(this.rules.gustM ?? Infinity)) this.windClock=(this.windClock+dt)%this.period;
    if (busy) return;
    this.idle+=dt;
    if (this.idle>1.4) this.energy=Math.min(100,this.energy+dt*(this.high?16:24)*rest);
  }

  recover(step:number, caught:boolean) {
    this.step=step;
    this.idle=this.windClock=this.crack=0;
    this.brittle=false;
    if(this.rock(step)==='rest') {
      this.energy=Math.min(40,this.energy);
      this.beginRest();
    } else this.energy=caught ? Math.max(55,this.energy) : 100;
    this.announce(caught?'Caught  ·  Grip restored':'Back at checkpoint',1.5);
  }

  message() {
    if(this.resting) return 'Resting  ·  '+Math.ceil(this.restLeft)+'s';
    if (this.brittle) return 'Stone crumbling  ·  '+Math.ceil(this.breakSec-this.crack)+'s';
    if(this.rock(this.step+1)==='rest' && !this.warning && this.energy>=26) return 'Blue ledge  ·  Rest ahead';
    if (this.gust) return 'Gust  ·  Wait';
    if (this.warning) return 'Wind rising  ·  Pause';
    if (this.energy<26) return 'Low stamina  ·  Pause to recover';
    if (this.remaining>0) return this.note;
    return '';
  }
}
