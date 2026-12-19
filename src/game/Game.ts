import { Target } from '../ui/Target';
import { postcard } from '../ui/Postcard';
import { Score } from '../audio/Score';
import { Ascent, type Risk } from '../hazards/Ascent';
import { Atlas } from '../ui/Atlas';
import { Transit } from '../fx/Transit';
import { Turntable } from '../fx/Turntable';
import { Daily, share } from './Daily';
import { cliffWindow } from '../worlds/Mountain';
import * as THREE from 'three';
import { Climber } from '../climber/Climber';
import { PixelRenderer } from '../fx/PixelRenderer';
import { Touch } from '../input/Touch';
import { Breath } from '../suit/Breath';
import { SuitRing } from '../suit/SuitRing';
import { buildLevel } from '../worlds/Level';
import type { World } from '../worlds/World';

const REACH = 2.2; // Longer moves automatically use the leap animation.

export class Game {
  private readonly card=document.createElement('a');
  private readonly score: Score;
  private challenge?: Ascent;
  private readonly practice=location.hash==='#practice';
  private falling?: { target:number; checkpoint:number; caught:boolean; final:boolean; reason:Risk };
  private readonly target:Target;
  private feedback='';
  private feedbackLeft=0;
  private readonly atlas: Atlas;
  private transit?: Transit;
  private travelling=false;
  private briefing?: Turntable; // the spinning model shown before each climb
  private climbText: string[] = [];
  private daily?: Daily; // today's Daily Summit, while climbing it
  private result?: Daily; // a finished Daily Summit, while showing its result
  private home = 0; // the expedition's world, to return to after the Daily Summit
  private readonly dailyButton = document.createElement('button');
  private readonly shareButton = document.createElement('button');
  private readonly flags=new Set<string>();
  private readonly levels = new Map<string, ReturnType<typeof buildLevel>>();
  private level!: ReturnType<typeof buildLevel>;
  private index = 0;
  private get world() { return this.daily?.world ?? this.worlds[this.index]; }
  private get holds() { return this.level.holds; }
  private get next() { return (this.index + 1) % this.worlds.length; }
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2000);
  private readonly pixel: PixelRenderer;
  private readonly sun: THREE.DirectionalLight;
  private readonly clock = new THREE.Clock();
  private readonly breath = new Breath();
  private readonly ring = new SuitRing();
  private readonly climber = new Climber();
  private readonly story = document.createElement('div');
  private page = 0;
  private saved = -1;
  private readonly caption = document.createElement('div');
  private readonly hint = document.createElement('div');
  private current = 0;

  private summitTime = -1; // seconds since the summit, or -1 while climbing
  private snapCamera = true;

  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    private readonly worlds: World[],
  ) {
    this.pixel = new PixelRenderer(container);
    this.score=new Score(container);
    this.target=new Target(container);
    this.card.className='card';
    this.card.textContent='Save postcard ↓';
    this.card.hidden=true;
    container.appendChild(this.card);
    this.atlas = new Atlas(container);
    try {
      for(const world of worlds) if(localStorage.getItem('solaris:flag:'+world.id)) this.flags.add(world.id);
    } catch { /* Track flags in memory only. */ }
    const sun = new THREE.DirectionalLight();
    this.pixel.renderer.shadowMap.enabled = true;
    sun.castShadow = true;
    Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:32});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.0006;
    this.sun = sun;
    this.camera.add(this.ring.object);
    this.story.className = 'story';
    container.appendChild(this.story);
    this.caption.className = 'caption';
    container.appendChild(this.caption);
    this.hint.className = 'hint';
    this.hint.setAttribute('role', 'status');
    container.appendChild(this.hint);
    new Touch(this.pixel.renderer.domElement, (x,y) => this.tap(x,y));

    window.addEventListener('pagehide',()=>{
      if(this.challenge && !this.climber.busy && !this.falling){
        this.saved=-1;
        this.save();
      }
    });
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.dailyButton.className='card daily';
    this.dailyButton.hidden=true;
    this.dailyButton.onclick=()=>{
      this.score.unlock();
      this.home=this.index;
      this.openDaily();
    };
    this.shareButton.className='card';
    this.shareButton.hidden=true;
    this.shareButton.textContent='Share result';
    this.shareButton.onclick=async()=>{
      const d=this.result ?? this.daily;
      if(!d?.done) return;
      if(await share(d.shareText())) {
        this.shareButton.textContent='Copied  ✓';
        setTimeout(()=>{ this.shareButton.textContent='Share result'; },1600);
      }
    };
    container.append(this.dailyButton,this.shareButton);
    const dailyLink = location.hash==='#daily';
    let active = dailyLink ? '' : location.hash.slice(1);
    try { active ||= localStorage.getItem('solaris:active') ?? ''; } catch { /* Private mode */ }
    this.home = Math.max(0,worlds.findIndex(w => w.id === active));
    if(dailyLink) this.openDaily();
    else if(active==='atlas') this.openAtlas();
    else this.enter(this.home,true);
    if (import.meta.env.DEV) Object.assign(window, { game: this }); // for testing in a browser
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  private save(): void {
    if (this.saved===this.current) return;
    this.saved=this.current;
    if(this.practice || this.daily) return; // neither touches the expedition's save
    if(this.current===this.holds.length-1) this.flags.add(this.world.id);
    try {
      if(this.challenge) localStorage.setItem('solaris:stats:'+this.world.id,this.challenge.snapshot());
      localStorage.setItem('solaris:active',this.world.id);
      localStorage.setItem('solaris:route1:'+this.world.id,String(this.current));
      if (this.current===this.holds.length-1) localStorage.setItem('solaris:flag:'+this.world.id,'1');
    } catch { /* The game still runs if storage is disabled. */ }
  }

  private altitude(): string {
    const metres = Math.round(this.world.summitM*this.current/(this.holds.length-1));
    return metres.toLocaleString('en-GB')+' / '+this.world.summitM.toLocaleString('en-GB')+' m';
  }

  private enter(index: number, resume=false, daily?: Daily): void {
    this.daily=daily;
    this.result=undefined;
    this.shareButton.hidden=this.dailyButton.hidden=true;
    this.card.hidden=true;
    this.index = index;
    this.score.mode=this.world.id==='moon'?'moon':'earth';
    this.score.reset();
    this.falling=undefined;
    this.climber.gripping=false;
    const world = this.world;
    const key = world.id + ':' + world.terrain.seed; // a Daily Summit has its own seed
    this.level = this.levels.get(key) ?? buildLevel(world);
    this.levels.set(key, this.level);
    // Reparent shared objects so repeat trips use one renderer, model and input listener.
    this.level.scene.add(this.camera, this.climber.object, this.sun, this.sun.target);
    this.sun.color.set(world.sky.sun.color);
    this.sun.intensity = world.sky.sun.intensity;
    this.level.flag.object.visible=false;
    this.page=0;
    this.saved=-1;
    this.ring.object.visible = true;
    this.current = 0;
    if(resume){
      try {
        const step=Number(localStorage.getItem('solaris:route1:'+world.id));
        if (Number.isInteger(step) && step>=0 && step<this.holds.length) this.current=step;
      } catch { /* Start at the foot of the peak. */ }
    } else if(location.hash) {
      history.replaceState(null,'',location.pathname+location.search);
    }
    this.challenge=world.hazard ? new Ascent(world.hazard,world.summitM,this.holds.length-1) : undefined;
    let snapshot=null;
    if(this.daily) this.current=this.daily.startStep(this.holds.length-1,world.hazard?.checkpointSteps ?? 25);
    else if(this.practice && this.challenge) this.current=Math.ceil((this.challenge.rules.gustM??0)/this.world.summitM*(this.holds.length-1));
    else if(resume && this.challenge) {
      try {snapshot=localStorage.getItem('solaris:stats:'+world.id);} catch { /* session only */ }
    }
    this.challenge?.resume(this.current,snapshot);
    this.feedbackLeft=0;
    this.target.hide();
    this.story.textContent=this.current===0 ? world.opening : '';
    this.hint.textContent = 'Tap the hold when its ring glows';
    this.caption.textContent = world.world + '  /  ' + world.peak;
    // Allow a safe rest after resuming without starting a wind or rock timer.
    if (resume && this.challenge && this.current>0) this.challenge.energy=Math.max(12,this.challenge.energy);
    if(this.current) this.caption.textContent += '\n'+this.altitude();
    if(this.practice && this.challenge) {
      this.caption.textContent='EVEREST  /  PRACTICE';
      this.story.textContent='Move quickly on red rock. Pause when the wind rises.';
    }
    if(this.daily) {
      this.caption.textContent='DAILY SUMMIT #'+this.daily.number+'\n'+this.altitude();
      this.story.textContent='';
    }
    this.save();
    this.summitTime = -1;
    this.climber.hangAt(this.holds[this.current]);
    this.level.route.show(this.current, REACH, this.challenge);
    this.snapCamera = true;
    if (!this.practice) this.brief();
  }

  /** Spin a model of the peak before the climb, with its real height. */
  private brief(): void {
    this.briefing?.dispose();
    this.briefing = new Turntable(this.world, this.current / (this.holds.length - 1));
    this.climbText = [this.caption.textContent ?? '', this.story.textContent ?? '', this.hint.textContent ?? ''];
    this.caption.textContent = this.world.world + '  /  ' + this.world.peak + '\n' +
      this.world.summitM.toLocaleString('en-GB') + ' m';
    this.story.textContent = '';
    this.hint.textContent = this.current ? 'Tap to carry on climbing' : 'Tap to start the climb';
    if (this.daily) {
      this.caption.textContent = 'Daily Summit #' + this.daily.number + '\n' + this.world.peak + '  ·  ' + this.altitude();
      this.hint.textContent = 'Tap to start  ·  Scored once a day';
    } else if (!this.practice) {
      const today = new Daily(this.worlds);
      this.dailyButton.textContent = 'Daily Summit #' + today.number + (today.done ? '  ✓' : '');
      this.dailyButton.hidden = false;
    }
  }

  /** Today's Daily Summit: climb it, or see today's result if it's done. */
  private openDaily(): void {
    const today = new Daily(this.worlds);
    if (!today.done) {
      this.enter(today.base, false, today);
      return;
    }
    this.daily = undefined;
    this.result = today;
    this.briefing?.dispose();
    this.briefing = new Turntable(today.world, 1);
    this.dailyButton.hidden = true;
    this.shareButton.hidden = false;
    this.caption.textContent = 'Daily Summit #' + today.number + '  ✓\n' + today.world.peak;
    this.story.textContent = today.summary();
    this.hint.textContent = 'Next summit in ' + Daily.nextIn() + '  ·  Tap to go back';
  }

  private endBriefing(): void {
    this.dailyButton.hidden = true;
    this.briefing?.dispose();
    this.briefing = undefined;
    [this.caption.textContent, this.story.textContent, this.hint.textContent] = this.climbText;
    this.snapCamera = true;
  }

  private openAtlas(): void {
    this.caption.textContent=this.hint.textContent=this.story.textContent='';
    this.card.hidden=true;
    this.atlas.show(this.flags,this.next);
  }

  private arrive(): void {
    this.travelling=false;
    this.score.play('arrive');
    this.enter(this.next,location.hash==='#atlas');
    if(location.hash==='#atlas') history.replaceState(null,'',location.pathname+location.search);
  }

  private tap(x:number,y:number): void {
    this.score.unlock();
    if(!this.atlas.canvas.hidden){
      this.atlas.canvas.hidden=true;
      this.transit ??= new Transit();
      this.transit.begin(this.next===1);
      this.travelling=true;
      this.score.mode='flight';
      this.score.play('launch');
      this.caption.textContent='SOLARIS   /   '+ this.worlds[this.next].world;
      this.hint.textContent='Tap to skip';
      return;
    }
    if(this.travelling) {
      if(this.transit?.skippable) this.arrive();
      return;
    }
    if (this.result) {
      this.enter(this.home, true);
      return;
    }
    if (this.briefing) {
      this.endBriefing();
      return;
    }
    if (this.summitTime >= 0) {
      if (this.summitTime < 1.8) return;
      if (this.daily) { this.enter(this.home, true); return; }
      if(this.practice) { this.enter(0); return; }
      if (++this.page < this.world.ending.length) this.tellStory();
      else this.openAtlas();
      return;
    }
    if(this.falling){
      if(!this.falling.final && !this.falling.caught){
        this.falling.caught=true;
        this.score.play('catch');
        this.hint.textContent='Caught!';
      }
      return;
    }
    if (this.challenge?.resting || this.current === this.holds.length - 1) return;
    if(this.climber.busy || this.target.element.hidden) return;
    const a=this.challenge;
    if (!this.target.hit(x,y) || (!this.breath.open && !a?.gust)) {
      const aimed=this.target.hit(x,y);
      this.target.miss();
      this.feedback=aimed?'Wait for the bright ring':'Aim for the circled hold';
      this.feedbackLeft=.7;
      this.score.play('miss');
      if(a && a.started && !a.warning && a.rock(a.step)!=='brittle') {
        a.energy=Math.max(1,a.energy-3);
        a.idle=0;
      }
      return;
    }
    if(a?.warning && !a.gust) return;
    this.feedbackLeft=0;
    this.target.hide();
    this.advance();
  }

  private tellStory(): void {
    if(this.daily){
      this.story.textContent=this.daily.summary();
      this.hint.textContent='Tap to return to the expedition';
      this.shareButton.hidden=false;
      return;
    }
    if(this.practice){
      this.story.textContent='Practice complete. Your expedition is still where you left it.';
      this.hint.textContent='Tap to practise again';
      return;
    }
    this.story.textContent=this.world.ending[this.page];
    const more = this.page+1 < this.world.ending.length;
    this.hint.textContent=more ? 'Tap to continue' : 'Tap for solar atlas';
  }

  private advance(beat=this.breath.onBreath): void {
    this.story.textContent = '';
    this.hint.textContent = '';
    const from = this.holds[this.current];
    const next = this.holds[this.current+1];
    const distance = from.hand.distanceTo(next.hand);
    const leap = distance > REACH;
    const risk=this.challenge?.attempt(beat,leap);
    if(risk) { this.fall(risk); return; }
    this.current++;
    this.daily?.move(this.current, beat);
    this.caption.textContent=this.altitude();
    this.score.groove(beat);
    this.score.play(leap?'jump':beat?'perfect':'grab');
    const flight = .8 * Math.sqrt(2 * distance / this.world.gravity);
    // Timed gold leaps restore enough energy for another reach.
    if (leap && beat && this.challenge) this.challenge.energy=Math.min(100,this.challenge.energy+8);
    const seconds = leap ? THREE.MathUtils.clamp(flight, .35, 2.5) : beat ? .30 : .40;
    this.climber.move(next, leap ? 'leap' : 'reach', seconds);
    this.level.route.show(this.current, REACH, this.challenge);
    this.ring.steady();
  }

  private fall(reason: Risk) {
    const a=this.challenge!;
    this.target.hide();
    this.climber.gripping=false;
    a.falls++;
    this.daily?.fall(this.current+1);
    const checkpoint=a.checkpoint;
    let target=Math.max(checkpoint,this.current-2);
    if(a.rock(target)==='brittle') target--;
    const final=reason==='exhausted' || target===checkpoint;
    if(final) target=checkpoint;
    this.falling={target,checkpoint,caught:false,final,reason};
    this.score.play('fall');
    if(reason==='crumble') this.score.play('break');
    this.hint.textContent=final ? (reason==='exhausted'?'Exhausted  ·  Returning':'Back to ledge') : 'Falling  ·  Tap to catch!';
    this.climber.move(this.holds[target],'fall',final?.85:a.rules.recoverySec);
  }

  private finishDrop() {
    const f=this.falling!;
    if(!f.final && !f.caught) {
      f.final=true;
      f.target=f.checkpoint;
      this.hint.textContent='Missed  ·  Returning to ledge';
      this.climber.move(this.holds[f.target],'fall',.85);
      return;
    }
    this.current=f.target;
    this.challenge!.recover(this.current,f.caught);
    this.falling=undefined;
    this.caption.textContent=this.altitude();
    this.level.route.show(this.current,REACH,this.challenge);
    this.snapCamera=true;
    this.saved=-1;
    this.save();
  }

  private hazards(dt:number) {
    const a=this.challenge;
    if(!a || this.summitTime>=0) return;
    if(this.falling){
      if(!this.climber.busy) this.finishDrop();
      return;
    }
    const busy=this.climber.busy;
    if(!busy && this.current!==a.step){
      a.land(this.current);
      if(a.resting) {
        this.target.hide();
        this.score.play('rest');
      }
      if(a.rock(this.current)==='brittle') this.score.play('break');
    }
    if(this.current===this.holds.length-1) return;
    const warned=a.warning;
    const rested=a.resting;
    const risk=a.tick(dt,busy);
    if(rested && !a.resting) {
      this.saved=-1;
      this.score.play('catch');
    }
    if(risk) { this.fall(risk); return; }
    if(!warned && a.warning) this.score.play('wind');
    this.climber.gripping=a.warning && !busy;
    if (busy && !a.warning) return;
    if(a.rock(this.current)==='brittle') this.level.route.crack(this.current,a.idle/a.breakSec);
    this.feedbackLeft=Math.max(0,this.feedbackLeft-dt);
    const urgent=a.warning || a.resting || (a.started && a.rock(a.step)==='brittle');
    const msg=urgent ? a.message() : this.feedbackLeft>0 ? this.feedback :
      !a.started ? 'Tap the hold when its ring glows' : a.message();
    if(this.hint.textContent!==msg) this.hint.textContent=msg;
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * Math.max(1,.46/this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.pixel.resize(w, h);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if(!this.atlas.canvas.hidden) return;
    if(this.travelling && this.transit){
      if(this.transit.update(dt,this.camera.aspect)) this.arrive();
      else this.pixel.render(this.transit.scene,this.transit.camera);
      return;
    }
    if (this.briefing) {
      this.briefing.update(dt, this.camera);
      this.pixel.render(this.briefing.scene, this.briefing.camera);
      return;
    }
    this.breath.update(dt, this.score.pulse()); // the breath rides the music's beat
    this.climber.update(dt, this.breath.value);
    if(this.challenge?.resting) this.climber.rest(this.holds[this.current],this.breath.value);

    this.hazards(dt);
    if (this.daily && this.challenge?.started && this.summitTime < 0) this.daily.time += dt;
    if (!this.climber.busy && !this.falling) this.save();
    const last = this.holds.length - 1;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) {
      this.summitTime = 0;
      this.daily?.finish(this.world.summitM);
      this.score.play('summit');
      this.story.textContent='';
      this.hint.textContent='';
      this.caption.textContent = this.world.peak + '  /  ' + this.world.summitM.toLocaleString('en-GB') + ' m';
      if(this.challenge) this.caption.textContent+='\n'+'★'.repeat(this.challenge.stars)+'☆'.repeat(3-this.challenge.stars);
      this.ring.object.visible = false;
      this.ring.steady();
    }
    if (this.summitTime >= 0) {
      const previous = this.summitTime;
      this.summitTime += dt;
      this.climber.plant(this.level.summit,this.summitTime);
      this.level.flag.plant(this.summitTime);
      if (previous < 1.8 && this.summitTime >= 1.8) this.tellStory();
    }

    // Camera: out from the face, off to one side to open the view across the valley.
    // At the summit it circles.
    const c = this.climber.center;
    if (this.summitTime >= 0) {
      const a = 1.16 + .085*Math.sin(this.summitTime*.41);
      this.tmp.set(Math.sin(a)*8.7,1.7,Math.cos(a)*8.7).add(this.level.summit);
      this.look.copy(this.level.summit);
      this.look.y+=1.26;
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 3));
    } else {
      // Look up before a wide gap to clear the phone safe area and sound control.
      const next=this.holds[this.current+1];
      const gap=next ? next.hand.y-this.holds[this.current].hand.y : 0;
      const lift=Math.max(0,gap-2)*.34;
      const distance = this.level.globe ? 1.21 : 1.04;
      this.tmp.set(c.x + 7.65*distance, c.y + 1.55, c.z + 3.18*distance);
      this.look.set(c.x + .036, c.y + 1.32 + lift, c.z - .09); // a little above, so the next holds are in view
      this.camLook.lerp(this.look, this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.falling?.final ? 24 : 4)));
    }
    this.camPos.lerp(this.tmp, this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.falling?.final ? 24 : 4)));
    this.snapCamera = false;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld();
    this.sun.target.position.copy(c);
    // Bounce light from the snow grazes the face and projects the climber onto it.
    this.sun.position.fromArray(this.world.sky.sun.direction);
    this.sun.position.z = Math.abs(this.sun.position.z) + .37;
    this.sun.position.multiplyScalar(12).add(c);
    const { ice, globe, backdrop } = this.level;
    backdrop.position.copy(this.camPos);
    if (ice) {
      ice.position.copy(c);
      ice.material.uniforms.time.value += dt;
    }
    if (globe) globe.material.uniforms.time.value += dt;

    // Suit ring around the climber.
    this.tmp.copy(c);
    this.camera.worldToLocal(this.tmp);
    this.ring.setHome(this.tmp.x, this.tmp.y, this.tmp.z);
    const a=this.challenge;
    if(this.current<last && !this.falling && !this.climber.busy && !a?.resting){
      const p=this.tmp.copy(this.holds[this.current+1].hand).project(this.camera);
      this.target.draw((1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2,this.breath,!!a?.warning,dt);
    } else this.target.hide();
    const danger=!!this.falling || !!a && (a.warning || a.rock(a.step)==='brittle');
    this.ring.update(dt,this.breath,this.falling?100:a?.energy,danger,a?.resting);

    const progress=THREE.MathUtils.clamp((c.y-this.holds[0].hand.y)/(this.level.summit.y-this.holds[0].hand.y),0,1);
    this.level.updateHorizon(dt,progress);
    const valleyDrop=globe ? 80+68*progress : -22+66*progress;
    this.level.landscape.position.set(0,c.y-valleyDrop,c.z*.72);
    // Altitude changes the view continuously, with clear air near the summit.
    if (ice) {
      const gust = a?.gust ? 1 : a?.warning ? .83 : .22;
      ice.geometry.setDrawRange(0,a?.gust?1350:a?.warning?660:220);
      ice.material.uniforms.wind.value+=dt*(this.world.weather.windKmh+
        progress*gust*gust*(this.world.weather.gustKmh-this.world.weather.windKmh))/12;
    }
    cliffWindow(this.level.cliff,c.y,27,22);
    this.pixel.render(this.level.scene, this.camera);
    if(!this.practice && !this.daily && this.summitTime>=1.8 && this.card.hidden){
      this.card.download='Ascent-Solaris-'+this.world.id+'.png';
      this.card.href=postcard(this.pixel.renderer.domElement,this.world,this.challenge?.stars);
      this.card.hidden=false;
    }
  }
}
