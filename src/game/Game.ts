import { Hud } from '../ui/hud';
import { Echoes } from '../fx/Echoes';
import { Encounter, nextStep, catchSeconds } from '../hazards/Encounter';
import { trips } from '../worlds/tripPresets';
const params=new URLSearchParams(location.search);
const hint='Tap to climb · Hold to brace · Swipe up to leap';
import { Target, holdRadius } from '../ui/Target';
import { postcard } from '../ui/Postcard';
import { Score } from '../audio/Score';
import { Ascent, type Risk } from '../hazards/Ascent';
import { Atlas } from '../ui/Atlas';
import { Transit } from '../fx/Transit';
import { Turntable } from '../fx/Turntable';
import { Daily, share } from './Daily';
import { logo } from '../ui/brand';
import { cliffWindow } from '../worlds/Mountain';
import * as THREE from 'three';
import { Climber } from '../climber/Climber';
import { PixelRenderer } from '../fx/PixelRenderer';
import { Touch } from '../input/Touch';
import { Breath } from '../suit/Breath';
import { SuitRing } from '../suit/SuitRing';
import { buildLevel } from '../worlds/Level';
import { LF, RF, stance, type Stone } from '../worlds/Route';
import type { StoneKind, World } from '../worlds/World';
import { Reach, type Move } from '../climber/Reach';
import { Climate } from '../hazards/Climate';
import { Radiation } from '../hazards/Radiation';
import { Flashes } from '../fx/Flashes';

/** How hard each kind of stone is to hold, for a hand and for a boot. */
const HAND: Record<StoneKind, number> = { jug: .75, edge: 1, crimp: 1.35, sloper: 1.25, ice: 1.15, brittle: 1, ledge: .8, summit: .5 };
const BOOT: Record<StoneKind, number> = { jug: .9, edge: .95, crimp: 1.15, sloper: 1.1, ice: 1.1, brittle: 1, ledge: .8, summit: 1 };
const CAMERA = new THREE.Vector3(3.9, 1.05, 5.3); // from the climber
const DIM = new THREE.Color(0x9fc3d4), CYAN = new THREE.Color(0x7fe8f0), GOLD = new THREE.Color(0xffdf81);

export class Game {
  private readonly classic=params.get('controls')==='classic';
  private readonly preview=Object.values(trips).find(p=>p.id===params.get('tripPreview'));
  private encounter=new Encounter([]);
  private braced=false;
  private get gravity(){return trips[this.world.id].gravity;}
  private get step(){return nextStep(this.current,this.last,this.challenge?.rules.checkpointSteps??12);}
  private readonly card=document.createElement('a');
  private readonly score: Score;
  private challenge?: Ascent;
  private readonly practice=location.hash==='#practice';
  private falling?: { target:number; checkpoint:number; caught:boolean; final:boolean; reason:Risk };
  private readonly target:Target;
  private feedback='';
  private feedbackLeft=0;
  private readonly atlas: Atlas;
  private readonly logo: HTMLImageElement;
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
  private readonly echoes=new Echoes();
  private readonly callsign=document.createElement('input');
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)');
  private get vivid(){return !this.reduced.matches && this.pixel.trip.value!=='poster-0';}
  private strain=0;
  private time=0;
  private reveal=0;
  private destination=0;
  private readonly atlasButton=document.createElement('button');
  private level!: ReturnType<typeof buildLevel>;
  private index = 0;
  private get world() { return this.daily?.world ?? this.worlds[this.index]; }
  private get route() { return this.level.route; }
  private get last() { return this.level.route.last; }
  /** The stone under each limb: left hand, right hand, left foot, right foot. */
  private grips = [0, 0, 0, 0];
  private reach!: Reach;
  private climate!: Climate;
  private radiation!: Radiation;
  private readonly flashes = new Flashes();
  private suggested?: Move;
  private reachDirty = true;
  private readonly ringStones: Stone[] = [];
  private readonly ringFeet: boolean[] = [];
  private readonly ringDyno: boolean[] = [];
  private best = 0; // the highest row reached on this climb, for the Daily grid
  private cleanRow = true; // every move since then was gold
  private readonly broken = (i: number) => this.level.stones.isBroken(i);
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
  private readonly hud:Hud;
  private readonly summitTitle=document.createElement('div');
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
    this.target=new Target(this.camera);
    this.card.className='card';
    this.card.textContent='Save postcard ↓';
    this.card.hidden=true;
    container.appendChild(this.card);
    this.logo = logo(container);
    this.atlas = new Atlas(container, this.logo);
    this.atlasButton.className='sound atlas-button';
    this.atlasButton.textContent='Atlas';
    this.atlasButton.hidden=true;
    this.atlasButton.onclick=()=>this.openAtlas();
    this.callsign.className='callsign';
    this.callsign.placeholder='Your callsign';
    this.callsign.setAttribute('aria-label','Name on your expedition flag');
    this.callsign.maxLength=12;
    this.callsign.hidden=true;
    container.append(this.atlasButton,this.callsign);
    try {
      for(const world of worlds) if(localStorage.getItem('solaris:flag:'+world.id)) this.flags.add(world.id);
    } catch { /* Track flags in memory only. */ }
    const sun = new THREE.DirectionalLight();
    this.pixel.renderer.shadowMap.enabled = true;
    sun.castShadow = true;
    Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:32});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.0006;
    sun.layers.enable(1);
    this.ring.object.traverse(node=>node.layers.set(1));
    this.sun = sun;
    this.camera.add(this.ring.object, this.flashes.object);
    this.story.className = 'story';
    container.appendChild(this.story);
    this.caption.className = 'caption';
    container.appendChild(this.caption);
    this.hint.className = 'hint';
    this.hint.setAttribute('role', 'status');
    container.appendChild(this.hint);
    new Touch(this.pixel.renderer.domElement,this.classic,
      (x,y,swipe)=>this.tap(x,y,swipe),on=>{ this.braced=on; });

    window.addEventListener('pagehide',()=>{
      if(this.challenge && !this.climber.busy && !this.falling){
        this.saved=-1;
        this.save();
      }
    });
    window.addEventListener('resize', () => this.resize());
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
    this.summitTitle.className='summit-title';
    this.summitTitle.textContent='SUMMIT';
    this.summitTitle.hidden=true;
    container.append(this.summitTitle);
    this.hud=new Hud(container);
    this.resize();
    const dailyLink = location.hash==='#daily';
    let active = dailyLink ? '' : location.hash.slice(1);
    try { active ||= localStorage.getItem('solaris:active') ?? ''; } catch { /* Private mode */ }
    this.home = Math.max(0,worlds.findIndex(w => w.id === active));
    if(this.preview) this.enter(worlds.findIndex(w=>w.id===this.preview?.id));
    else if(dailyLink) this.openDaily();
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
    if(this.preview || this.practice || this.daily) return; // neither touches the expedition's save
    if(this.current===this.last) this.flags.add(this.world.id);
    try {
      if(this.challenge) localStorage.setItem('solaris:stats:'+this.world.id,this.challenge.snapshot());
      localStorage.setItem('solaris:active',this.world.id);
      localStorage.setItem('solaris:route2:'+this.world.id,String(this.current));
      localStorage.setItem('solaris:dose:'+this.world.id,this.radiation.dose.toFixed(3));
      if (this.current===this.last) localStorage.setItem('solaris:flag:'+this.world.id,'1');
    } catch { /* The game still runs if storage is disabled. */ }
  }

  private metres(row = this.current): number {
    return this.world.summitM*row/this.last;
  }

  /** Altitude and, on the line below, the temperature (and wind chill). */
  private altitude(): string {
    const metres = Math.round(this.metres());
    return metres.toLocaleString('en-GB')+' / '+this.world.summitM.toLocaleString('en-GB')+' m\n'+this.climate.label();
  }

  /** Stand relaxed with the boots on a row. */
  private setStance(row: number): void {
    this.grips = stance(this.route, row);
    this.climber.setStance(this.grips.map(i => this.route.stones[i].pos));
    this.reachDirty = true;
  }

  /** Recompute the stones in reach, the suggested one and the rings. */
  private updateReach(): void {
    if(!this.classic){
      const {row,gap}=this.step;
      const pair=stance(this.route,row);
      const index=row>=this.last-3 ? this.route.rows[this.last][0].index : pair[row%2];
      this.suggested={limb:row%2,stone:this.route.stones[index],dyno:gap,stretch:0};
      return;
    }
    this.reach.update(this.grips, this.broken);
    this.suggested = this.reach.suggest(this.grips);
    let n = 0;
    for (const m of this.reach.moves) {
      const seen = this.ringStones.indexOf(m.stone);
      if (m.stone === this.suggested?.stone || (seen >= 0 && seen < n)) continue;
      const limb = this.reach.pick(m.stone, this.climber.center)?.limb ?? m.limb;
      this.ringStones[n] = m.stone;
      this.ringFeet[n] = limb >= 2;
      this.ringDyno[n] = m.dyno;
      n++;
    }
    this.level.stones.mark(this.ringStones, this.ringFeet, this.ringDyno, n);
  }

  private enter(index: number, resume=false, daily?: Daily): void {
    this.brand(false);
    this.daily=daily;
    this.result=undefined;
    this.shareButton.hidden=this.dailyButton.hidden=true;
    this.card.hidden=true;
    this.index = index;
    this.score.mode=this.world.hazard?.type==='vacuum'?'moon':'earth';
    this.score.world=this.index;
    this.score.reset();
    this.falling=undefined;
    this.climber.gripping=false;
    const world = this.world;
    const previous=this.level;
    this.level=buildLevel(world);
    this.strain=this.time=this.reveal=0;
    this.score.strain=0;
    this.echoes.reset();
    this.level.scene.add(this.echoes.object);
    // Reparent shared objects so repeat trips use one renderer, model and input listener.
    this.level.scene.add(this.camera, this.climber.object, this.sun, this.sun.target);
    // Shared objects have been reparented. Release the old mountain before the next flight.
    previous?.scene.traverse(node=>{
      if(node instanceof THREE.InstancedMesh) node.dispose();
      if(node instanceof THREE.Mesh || node instanceof THREE.Points || node instanceof THREE.Line){
        node.geometry.dispose();
        for(const material of Array.isArray(node.material)?node.material:[node.material]){
          material.map?.dispose();
          material.dispose();
        }
      }
    });
    this.sun.color.set(world.sky.sun.color);
    this.sun.intensity = world.sky.sun.intensity;
    this.level.flag.object.visible=false;
    this.level.stones.reset();
    this.reach = new Reach(this.route, world.gravity);
    this.climate = new Climate(world);
    this.radiation = new Radiation(world);
    this.page=0;
    this.saved=-1;
    this.ring.object.visible = true;
    this.current = 0;
    if(resume){
      try {
        const step=Number(localStorage.getItem('solaris:route2:'+world.id));
        if (Number.isInteger(step) && step>=0 && step<this.last) this.current=step;
      } catch { /* Start at the foot of the peak. */ }
    } else if(location.hash) {
      history.replaceState(null,'',location.pathname+location.search);
    }
    this.encounter=new Encounter(this.classic?[]:world.hazards);
    this.braced=false;
    // In simple mode the encounter clock owns wind timing.
    const rules=this.classic?world.hazard:{...world.hazard!,gustM:undefined,everySec:undefined};
    this.challenge=rules ? new Ascent(rules,world.summitM,this.last) : undefined;
    let snapshot=null;
    if(this.daily) this.current=this.daily.startStep(this.last,world.hazard?.checkpointSteps ?? 12);
    else if(this.practice && this.challenge) this.current=Math.ceil((world.hazard?.gustM??0)/this.world.summitM*this.last);
    else if(resume && this.challenge) {
      try {snapshot=localStorage.getItem('solaris:stats:'+world.id);} catch { /* session only */ }
    }
    this.challenge?.resume(this.current,snapshot);
    this.climate.at(this.metres());
    if (resume && this.current>0 && !this.practice && !this.daily) {
      try { this.radiation.dose = Math.max(0, Number(localStorage.getItem('solaris:dose:'+world.id)) || 0); } catch { /* a fresh dose */ }
    }
    this.best = this.current;
    this.cleanRow = true;
    this.feedbackLeft=0;
    this.target.hide();
    this.story.textContent=this.current===0 ? world.opening : '';
    this.hint.textContent = this.classic?'Tap a lit stone when the ring glows':hint;
    this.caption.textContent = world.world + '  /  ' + world.peak;
    // Allow a safe rest after resuming without starting a wind or rock timer.
    if (resume && this.challenge && this.current>0) this.challenge.energy=Math.max(12,this.challenge.energy);
    if(this.current) this.caption.textContent += '\n'+this.altitude();
    if(this.practice && this.challenge) {
      this.caption.textContent='EVEREST  /  PRACTICE';
      this.story.textContent=this.classic?'Get off red stones quickly. Pause when the wind rises.':hint;
    }
    if(this.daily) {
      this.caption.textContent='DAILY SUMMIT #'+this.daily.number+'\n'+this.altitude();
      this.story.textContent='';
    }
    this.save();
    this.summitTime = -1;
    this.setStance(this.current);
    this.snapCamera = true;
    if (!this.practice) this.brief();
  }

  /** Spin a model of the peak before the climb, with its real height. */
  private brief(): void {
    this.brand(true);
    this.briefing?.dispose();
    this.briefing = new Turntable(this.world, this.current / this.last);
    this.climbText = [this.caption.textContent ?? '', this.story.textContent ?? '', this.hint.textContent ?? ''];
    this.caption.textContent = this.world.world + '  /  ' + this.world.peak + '\n' +
      this.world.summitM.toLocaleString('en-GB') + ' m';
    this.story.textContent = '';
    this.hint.textContent = this.current ? 'Tap to carry on climbing' : 'Tap to start the climb';
    if(this.preview){
      this.caption.textContent=this.preview.id+' / '+this.preview.shader.replaceAll('_',' ');
      this.hint.textContent='Tap to preview on '+this.world.peak;
    } else if (this.daily) {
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
    this.brand(true);
    this.dailyButton.hidden = true;
    this.shareButton.hidden = false;
    this.caption.textContent = 'Daily Summit #' + today.number + '  ✓\n' + today.world.peak;
    this.story.textContent = today.summary();
    this.hint.textContent = 'Next summit in ' + Daily.nextIn() + '  ·  Tap to go back';
  }

  /** The logo above the caption, on the title screens only. */
  private brand(on: boolean): void {
    this.callsign.hidden=!on || !!this.daily || !!this.result || !this.level?.field;
    this.atlasButton.hidden=!on || !!this.daily || !!this.result || !!this.preview;
    this.logo.hidden = !on;
    this.logo.removeAttribute('style'); // the atlas places it by hand
    this.logo.parentElement?.classList.toggle('branded', on);
  }

  private endBriefing(): void {
    this.level?.field?.sign(this.callsign.value.trim().toUpperCase()||'PILOT 01');
    this.brand(false);
    this.dailyButton.hidden = true;
    this.briefing?.dispose();
    this.briefing = undefined;
    [this.caption.textContent, this.story.textContent, this.hint.textContent] = this.climbText;
    this.snapCamera = true;
  }

  private openAtlas(): void {
    if(this.briefing) this.endBriefing();
    this.destination=this.next;
    this.caption.textContent=this.hint.textContent=this.story.textContent='';
    this.card.hidden=true;
    this.atlas.show(this.flags,this.next);
  }

  private arrive(): void {
    this.travelling=false;
    this.score.play('arrive');
    this.enter(this.destination,true);
    if(location.hash==='#atlas') history.replaceState(null,'',location.pathname+location.search);
  }

  private feedbackGrip(beat:boolean){
    if(!this.vivid) return;
    if(beat) navigator.vibrate?.(12);
    this.hud.fire(beat?'gold':'slip');
    if(beat) this.target.burst();
  }

  private stride(swipe:boolean){
    const {gap,row}=this.step;
    if(swipe!==gap || this.encounter.force || this.encounter.active==='shadow') return;
    const beat=this.breath.onBreath;
    const risk=this.challenge?.attempt(beat,gap,this.climate.cost*this.radiation.cost);
    if(risk) return this.fall(risk);
    if(gap && !beat) return this.fall('slip');
    this.target.hide();
    this.story.textContent='';
    this.grips=stance(this.route,row);
    if(row>=this.last-3){
      const top=this.route.rows[this.last][0].index;
      this.grips[0]=this.grips[1]=top;
      this.grips[2]=this.route.rows[this.last-3][0].index;
      this.grips[3]=this.route.rows[this.last-3][1].index;
      this.current=this.last;
    } else this.current=row;
    this.reachDirty=true;
    this.climber.stride(this.grips.map(i=>this.route.stones[i].pos),
      gap?.56/Math.sqrt(this.gravity):beat?.31:.57,gap,beat);
    for(;this.best<this.current;this.best++) this.daily?.move(this.best+1,beat);
    this.climate.moved();
    this.caption.textContent=this.altitude();
    this.feedbackGrip(beat);
    this.score.groove(beat);
    this.score.play(gap?'jump':beat?'perfect':'grab');
    this.ring.steady();
  }

  private tap(x:number,y:number,swipe:boolean): void {
    if(swipe && (this.falling || this.briefing || this.travelling || this.summitTime>=0)) return;
    this.hud.fire('tap');
    this.score.unlock();
    if(!this.atlas.canvas.hidden){
      const selected=this.atlas.pick(x,y);
      if(selected>=0) this.destination=selected;
      this.atlas.hide();
      this.transit ??= new Transit();
      const destination=this.worlds[this.destination];
      this.transit.begin(this.destination,destination.palette.rock[2]);
      this.travelling=true;
      this.score.mode='flight';
      this.score.play('launch');
      this.caption.textContent='SOLARIS   /   '+ destination.world;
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
        if(!this.classic) this.climber.fallTo(this.stanceAt(this.falling.target),.16);
      }
      return;
    }
    if (this.challenge?.resting || this.current === this.last) return;
    if(this.climber.busy || this.reachDirty) return;
    const a=this.challenge;
    if(!this.classic) return this.stride(swipe);
    const move=this.pickAt(x,y);
    if (!move || (!this.breath.open && !a?.gust)) {
      this.target.miss();
      this.hud.fire('slip');
      this.feedback=move?'Wait for the bright ring':this.nearStone(x,y)?'Out of reach':'Tap a lit stone';
      this.feedbackLeft=.8;
      this.score.play('miss');
      if(a && a.started && !a.warning && !a.brittle) {
        a.energy=Math.max(1,a.energy-3);
        a.idle=0;
      }
      return;
    }
    if(a?.warning && !a.gust) return;
    this.feedbackLeft=0;
    this.target.hide();
    this.advance(move);
  }

  /** Screen position of a point, in CSS pixels, into `tmp`. */
  private toScreen(p: THREE.Vector3): THREE.Vector3 {
    this.tmp.copy(p).project(this.camera);
    return this.tmp.set((1+this.tmp.x)*innerWidth/2,(1-this.tmp.y)*innerHeight/2,0);
  }

  private get tapRadius(): number {
    return 1.15*holdRadius(innerWidth);
  }

  /** The move meant by a tap: the nearest stone in reach under the finger, and the limb for it. */
  private pickAt(x: number, y: number): Move | undefined {
    let best: Stone | undefined, distance = this.tapRadius;
    for (const m of this.reach.moves) {
      const p = this.toScreen(m.stone.pos);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < distance) { distance = d; best = m.stone; }
    }
    if (best === this.suggested?.stone) return this.suggested;
    return best && this.reach.pick(best, this.climber.center);
  }

  /** Whether a tap landed on a stone, in reach or not. */
  private nearStone(x: number, y: number): boolean {
    const {rows} = this.route;
    const low = this.route.stones[this.grips[LF]].row;
    for (let r = Math.max(0, low - 3); r < Math.min(rows.length, low + 12); r++) for (const s of rows[r]) {
      const p = this.toScreen(s.pos);
      if (Math.hypot(p.x - x, p.y - y) < this.tapRadius && !this.broken(s.index)) return true;
    }
    return false;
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
    if(this.vivid) this.story.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],600);
  }

  /**
   * Move one limb to a stone. Small, slick or far stones cost more; ice, numb
   * hands and sweaty slopers hold only with gold timing; a dyno must be gold.
   */
  private advance(move: Move, beat=this.breath.onBreath): void {
    this.story.textContent = '';
    this.hint.textContent = '';
    const {limb, stone, dyno} = move;
    const hand = limb < 2;
    const from = this.route.stones[this.grips[limb]].pos;
    const distance = from.distanceTo(stone.pos);
    const c = this.climate;
    const scale = (hand ? HAND : BOOT)[stone.kind] * (1 + .6*Math.max(0, move.stretch - .7)) * c.cost * this.radiation.cost;
    const risk=this.challenge?.attempt(beat,dyno,scale);
    if(risk) { this.fall(risk); return; }
    if(dyno && !beat) { this.fall('slip'); return; }
    const slick = stone.kind==='ice' || (hand && (c.numb || (stone.kind==='sloper' && c.temperature>15)));
    if(slick && !beat) {
      this.climber.reach(limb, stone.pos, 'slip', .55);
      this.score.groove(false);
      this.score.play('miss');
      this.feedback = stone.kind==='ice' ? 'Ice  ·  Grip it on gold' : c.numb ? (c.stress<0 ? 'Numb hands  ·  Grip on gold' : 'Suit overheating  ·  Grip on gold') : 'Wet sloper  ·  Grip it on gold';
      this.feedbackLeft = 1.6;
      this.cleanRow = false;
      return;
    }
    this.grips[limb] = stone.index;
    this.reachDirty = true;
    this.current = stone.kind==='summit' ? this.last :
      Math.min(this.route.stones[this.grips[LF]].row, this.route.stones[this.grips[RF]].row);
    if (!beat) this.cleanRow = false;
    if (this.current > this.best) {
      for (; this.best < this.current; this.best++) this.daily?.move(this.best+1, this.cleanRow);
      this.cleanRow = true;
    }
    c.moved();
    this.caption.textContent=this.altitude();
    this.feedbackGrip(beat);
    this.score.groove(beat);
    this.score.play(dyno?'jump':beat?'perfect':'grab');
    const flight = .8 * Math.sqrt(2 * distance / this.world.gravity);
    // Timed gold dynos restore enough energy for another reach.
    if (dyno && beat && this.challenge) this.challenge.energy=Math.min(100,this.challenge.energy+8);
    const seconds = dyno ? THREE.MathUtils.clamp(flight, .35, 2.5) : (beat ? .30 : .40) + (hand ? 0 : .04);
    this.climber.reach(limb, stone.pos, dyno ? 'leap' : 'reach', seconds);
    if (this.challenge?.moves === 1) { this.feedback = 'High stones take a hand  ·  low ones a boot'; this.feedbackLeft = 3.5; }
    this.ring.steady();
  }

  private stanceAt(row: number): THREE.Vector3[] {
    return stance(this.route, row).map(i => this.route.stones[i].pos);
  }

  private fall(reason: Risk) {
    const a=this.challenge!;
    this.target.hide();
    this.climber.gripping=false;
    this.feedbackLeft=0;
    this.encounter=new Encounter(this.classic?[]:this.world.hazards);
    a.falls++;
    this.daily?.fall(this.current+1);
    const checkpoint=a.checkpoint;
    let target=Math.max(checkpoint,this.current-2);
    if(reason==='crumble') for (const i of this.grips) if (this.route.stones[i].kind==='brittle') this.level.stones.crack(i,1);
    const final=(this.classic && (reason==='exhausted' || target===checkpoint));
    if(final) target=checkpoint;
    this.falling={target,checkpoint,caught:false,final,reason};
    this.hud.fire('slip');
    this.score.play('fall');
    if(reason==='crumble') this.score.play('break');
    this.hint.textContent=final ? (reason==='exhausted'?'Exhausted  ·  Returning':'Back to ledge') : 'Falling  ·  Tap to catch!';
    if(reason==='slip') this.hint.textContent='Dyno missed  ·  '+this.hint.textContent;
    this.reachDirty=true;
    this.climber.fallTo(this.stanceAt(target),final?.85:this.classic?a.rules.recoverySec:catchSeconds(a.rules.recoverySec,this.gravity));
  }

  private finishDrop() {
    const f=this.falling!;
    if(!f.final && !f.caught) {
      f.final=true;
      f.target=f.checkpoint;
      this.hint.textContent='Missed  ·  Returning to ledge';
      this.climber.fallTo(this.stanceAt(f.target),.85);
      return;
    }
    this.current=f.target;
    this.challenge!.recover(this.current,f.caught);
    this.falling=undefined;
    this.setStance(this.current);
    this.climate.at(this.metres());
    this.caption.textContent=this.altitude();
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
        if(!this.classic && (this.encounter.warning || this.encounter.active))
          this.encounter=new Encounter(this.world.hazards);
      }
    }
    // A limb on a crumbling stone starts its clock; it shakes as it gives.
    let brittle=false;
    for (const i of this.grips) if (this.route.stones[i].kind==='brittle') brittle=true;
    if(!this.classic) brittle=false;
    if (brittle && !a.brittle) this.score.play('break');
    a.brittle=brittle;
    if(this.current===this.last) return;
    const warned=a.warning;
    const rested=a.resting;
    if(!this.classic && !a.resting){
      const e=this.encounter, warned=e.warning;
      if(a.started && e.tick(dt,this.braced)) return this.fall('gust');
      if(!warned && e.warning) this.score.play(e.event.kind==='gust'?'wind':'flare');
      if(this.braced){
        a.energy=Math.max(0,a.energy-dt*(e.force?6+12*this.current/this.last:4));
        if(!a.energy) return this.fall('exhausted');
      }
    }
    const risk=a.tick(dt,busy || this.braced);
    if(rested && !a.resting) {
      this.saved=-1;
      this.score.play('catch');
    }
    if(risk) { this.fall(risk); return; }
    if(!warned && a.warning) this.score.play('wind');
    // Radiation: background dose, and solar flares to sit out braced or on a ledge.
    const rad=this.radiation, alerted=rad.warning, over=rad.over;
    rad.update(dt, this.metres(), a.started, busy, a.resting);
    if(!alerted && rad.warning) this.score.play('flare');
    if(!over && rad.over) { this.feedback='Dose limit  ·  Moves cost more'; this.feedbackLeft=3.2; }
    this.climber.gripping=this.braced || (a.warning || rad.warning || rad.flaring) && !busy;
    // Weather where the climber is: gusts add wind chill; the suit soaks up cold or heat.
    const w=this.world.weather;
    const gust=this.encounter.force ? (.4+.6*this.current/this.last)*(w.gustKmh-w.windKmh) : a.gust ? w.gustKmh-w.windKmh : a.warning ? .4*(w.gustKmh-w.windKmh) : 0;
    const c=this.climate;
    const t=Math.round(c.temperature), f=Math.round(c.feels);
    if (c.at(this.metres(), gust)) {
      this.feedback=c.current.name;
      this.feedbackLeft=3.2;
    }
    if ((t!==Math.round(c.temperature) || f!==Math.round(c.feels)) && !busy) this.caption.textContent=this.altitude();
    c.update(dt, a.resting);
    if(!this.classic){
      const e=this.encounter;
      const msg=a.resting?a.message():[e.message,rad.warning?'Solar flare · Hold still':''].filter(Boolean).join(' · ') || (
        rad.flaring?'Solar flare · Shelter':this.braced?'Braced':this.step.gap?'Swipe up on gold':
        a.energy<26?'Low stamina · Pause to recover':hint);
      if(this.hint.textContent!==msg) this.hint.textContent=msg;
      return;
    }
    if (busy && !a.warning) return;
    if(a.brittle) for (const i of this.grips) if (this.route.stones[i].kind==='brittle') this.level.stones.crack(i,a.crack/a.breakSec);
    this.feedbackLeft=Math.max(0,this.feedbackLeft-dt);
    const urgent=a.warning || a.resting || (a.started && a.brittle);
    const cold=c.numb ? (c.stress<0 ? 'Hands numb  ·  Keep moving' : 'Suit overheating  ·  Keep moving') : '';
    const flare=rad.warning ? 'Solar flare in '+rad.countdown+'s  ·  Hold still' :
      rad.flaring ? (a.resting ? 'Solar flare  ·  Sheltered' : 'Solar flare  ·  Hold still') : '';
    const msg=flare && !a.brittle ? flare : urgent ? a.message() : this.feedbackLeft>0 ? this.feedback :
      !a.started ? 'Tap a lit stone when the ring glows' : cold || a.message();
    if(this.hint.textContent!==msg) this.hint.textContent=msg;
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * Math.max(1,.46/this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.target.resize(this.camera);
    this.pixel.resize(w, h);
    this.hud.resize(w/this.pixel.renderer.domElement.width);
  }

  private frame(): void {
    const elapsed=this.clock.getDelta();
    const dt = Math.min(elapsed, 0.1);
    const menu=!!this.briefing || this.travelling || !this.atlas.canvas.hidden;
    const summit=!menu && this.summitTime>=0;
    const showTitle=summit && this.summitTime<1.8;
    if(this.summitTitle.hidden===showTitle) this.summitTitle.hidden=!showTitle;
    this.caption.classList.toggle('summit',summit);
    const intensity=menu?1:this.pixel.trip.value==='full-psych'?1:Math.min(1,
      this.current/this.last+.4*this.strain+(this.encounter.active ? .45:0));
    this.hud.update(dt,this.vivid,!menu && !summit,intensity);
    this.target.tick(dt,this.vivid);
    if(!this.atlas.canvas.hidden){
      this.atlas.update(dt,this.vivid);
      this.pixel.menu(this.atlas.background,this.camera.aspect,dt,this.vivid);
      return;
    }
    if(this.travelling && this.transit){
      if(this.transit.update(dt,this.camera.aspect)) this.arrive();
      else this.pixel.render(this.transit.scene,this.transit.camera);
      return;
    }
    if (this.briefing) {
      this.briefing.update(this.vivid?dt:0, this.camera,this.vivid);
      this.pixel.render(this.briefing.scene, this.briefing.camera);
      return;
    }
    this.time+=dt;
    this.pixel.arrival=this.vivid?Math.max(0,1-this.time/.85):0;
    this.pixel.finale=this.vivid?this.reveal:0;
    const fatigue=1-(this.challenge?.energy??100)/100;
    const stress=Math.min(1,.86*fatigue+.32*Math.abs(this.climate.stress)+.18*this.radiation.load+
      (this.encounter.warning || this.encounter.active ? .35:0));
    this.strain+=(stress-this.strain)*(1-Math.exp(-dt*4));
    this.score.strain=this.strain;
    this.climber.react(this.vivid?this.strain:0,this.vivid?this.climate.stress:0,this.vivid?this.radiation.load:0);
    this.breath.update(dt, this.score.pulse()); // the breath rides the music's beat
    this.climber.update(dt, this.breath.value);
    if(this.challenge?.resting) this.climber.rest(this.breath.value);
    if(!this.climber.busy && !this.falling && this.reachDirty) {
      this.updateReach();
      this.reachDirty=false;
    }

    this.hazards(dt);
    if (this.daily && this.challenge?.started && this.summitTime < 0) this.daily.time += dt;
    if (!this.climber.busy && !this.falling) this.save();
    const last = this.last;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) {
      this.summitTime = 0;
      this.daily?.finish(this.world.summitM);
      this.score.play('summit');
      this.hud.fire('summit');
      this.story.textContent='';
      this.hint.textContent='';
      this.caption.textContent = this.world.peak + '  /  ' + this.world.summitM.toLocaleString('en-GB') + ' m';
      if(this.challenge) {
        // Past the dose budget, the summit is worth two stars at most.
        const stars=Math.min(this.challenge.stars,this.radiation.over?2:3);
        this.caption.textContent+='\n'+'★'.repeat(stars)+'☆'.repeat(3-stars);
        if(this.world.radiation) {
          // Its own span: uppercase would turn µSv and mSv into "MSV".
          const dose=document.createElement('span');
          dose.className='unit';
          dose.textContent='  ·  '+this.radiation.label();
          this.caption.append(dose);
        }
      }
      this.ring.object.visible = false;
      this.ring.steady();
    }
    if (this.summitTime >= 0) {
      const previous = this.summitTime;
      this.summitTime += dt;
      this.climber.plant(this.level.summit,this.summitTime);
      this.level.flag.plant(this.summitTime);
      if(this.level.field && !this.daily){
        this.level.flag.object.visible=false;
        if(this.page>=1) this.reveal=this.reduced.matches?1:Math.min(1,this.reveal+dt/6);
        this.level.field.reveal(this.reveal);
      }
      if (previous < 1.8 && this.summitTime >= 1.8) this.tellStory();
    }

    // Camera: out from the face, off to one side to open the view across the valley.
    // At the summit it circles.
    const c = this.climber.center;
    if (this.summitTime >= 0) {
      const a = 1.16 + .085*Math.sin(this.summitTime*.41);
      const pull=this.reveal*this.reveal*(3-2*this.reveal);
      const radius=8.7+pull*41;
      this.tmp.set(Math.sin(a)*radius,1.7+pull*44,Math.cos(a)*radius).add(this.level.summit);
      this.look.copy(this.level.summit);
      this.look.y+=1.26;
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 3));
    } else {
      // Three-quarter view from the valley side: the face and its stones, and the drop beyond.
      const distance = this.level.globe ? 1.12 : 1;
      this.tmp.set(c.x + CAMERA.x*distance, c.y + CAMERA.y, c.z + CAMERA.z*distance);
      this.look.set(c.x - .1, c.y + .78, c.z - .1); // a little above, so the stones in reach are in view
      // A short glance down the valley while sheltered on a ledge.
      if(this.vivid && this.challenge?.resting){
        const glance=Math.sin(Math.PI*this.challenge.restLeft/this.challenge.rules.restSec);
        this.tmp.y+=glance*3.6;
        this.look.y-=glance*.86;
      }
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
    const ready=this.current<last && !this.falling && !this.climber.busy && !a?.resting && !this.reachDirty && this.summitTime<0;
    this.level.stones.shadow(ready && this.encounter.active==='shadow'?this.suggested?.stone.index:-1);
    this.target.sonar(!!this.falling && !this.classic && !this.falling.final && !this.falling.caught && this.gravity<.3);
    if(ready && this.suggested && this.encounter.active!=='shadow'){
      this.target.vivid=this.vivid;
      this.target.gap(!this.classic && this.step.gap);
      const p=this.toScreen(this.suggested.stone.pos);
      this.target.draw(p.x,p.y,this.breath,!!a?.warning,dt);
    } else this.target.hide();
    // Rings on every stone in reach, brightening with the breath.
    this.level.stones.rings.visible=ready && this.classic;
    const b=this.breath;
    this.level.stones.glow(a?.warning ? DIM : b.onBreath ? GOLD : b.open ? CYAN : DIM, b.open ? 1 : .5, b.onBreath);
    const danger=this.encounter.force || !!this.falling || !!a && (a.warning || a.brittle);
    const rad=this.radiation;
    const exposed=rad.flaring && !a?.resting && this.summitTime<0;
    this.ring.vivid=this.vivid;
    this.ring.update(dt,this.breath,this.falling?100:a?.energy,danger,a?.resting,this.climate.stress,rad.load,exposed);
    if(this.flashes.update(dt,rad.rate,this.camera.aspect) && this.summitTime<0) this.score.play('tick');

    const {base}=this.route;
    const progress=THREE.MathUtils.clamp((c.y-base)/(this.level.summit.y-base),0,1);
    this.level.updateHorizon(dt,progress);
    this.level.updateSky(progress*this.world.summitM);
    const valleyDrop=globe ? 80+68*progress : -22+66*progress;
    this.level.landscape.position.set(0,c.y-valleyDrop,c.z*.72);
    // Altitude changes the view continuously, with clear air near the summit.
    if (ice) {
      const gust = this.encounter.force ? .5+.5*progress : a?.gust ? 1 : a?.warning ? .83 : .22;
      ice.geometry.setDrawRange(0,this.encounter.force||a?.gust?1350:a?.warning?660:220);
      ice.material.uniforms.wind.value+=dt*(this.world.weather.windKmh+
        progress*gust*gust*(this.world.weather.gustKmh-this.world.weather.windKmh))/12;
    }
    cliffWindow(this.level.cliff,c.y,27,22);
    this.pixel.trip.sample(elapsed);
    if(this.vivid && this.summitTime<0){
      this.echoes.update(this.climber.object,dt,this.time,this.world.id,this.climber.leaping,this.strain);
    } else this.echoes.reset();
    const e=this.encounter;
    this.pixel.climb(this.level.scene,this.camera,this.preview??trips[this.world.id],
      this.preview?1:this.current/last,dt,b.value,e.force?.45+.55*progress:a?.gust?1:0,
      e.active==='shadow',e.active==='ray'?Math.min(1,e.remaining*5):0,
      !!e.active || !!a?.gust || exposed);
    if(!this.practice && !this.daily && this.summitTime>=1.8 && this.card.hidden){
      this.card.download='Ascent-Solaris-'+this.world.id+'.png';
      this.card.href=postcard(this.pixel.renderer.domElement,this.world,this.challenge && Math.min(this.challenge.stars,this.radiation.over?2:3));
      this.card.hidden=false;
    }
  }
}
