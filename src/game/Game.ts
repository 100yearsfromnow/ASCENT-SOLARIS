import {charge, crossing, traverseWidth, lunarFault, lunarStep, lunarLaunch, lunarBootCap} from '../worlds/Traverse';
import {Signal, SUMMIT_SECONDS} from '../fx/Signal';
import { WorldEntry } from '../fx/WorldEntry';
import { Branches, branchStep, routes, paths, notes, journalStats, type Path } from './Branches';
import { Particles } from '../fx/Particles';
import { Bench, PARTICLES, type Quality } from '../fx/Quality';
import { Expedition } from '../ui/Expedition';
import { Launch } from '../fx/Launch';
import { Session,settings,read,store,clock } from './Session';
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
import { Transit, RING_BONUS } from '../fx/Transit';
import { Turntable } from '../fx/Turntable';
import { Daily, share } from './Daily';
import { logo } from '../ui/brand';
import { cliffWindow } from '../worlds/Mountain';
import * as THREE from 'three';
import { Climber } from '../climber/Climber';
import { PixelRenderer } from '../fx/PixelRenderer';
import { Touch, type KeyAction } from '../input/Touch';
import { HOLDS, slick, slipReason, type Texture } from '../climber/Holds';
import type { StoneKind } from '../worlds/World';
import { balance, emptyBalance, keepHigher, limbCap } from '../climber/Body';
import { Breath } from '../suit/Breath';
import { SuitRing } from '../suit/SuitRing';
import { buildLevel } from '../worlds/Level';
import { LF, RF, stance, type Stone } from '../worlds/Route';
import type { World } from '../worlds/World';
import { Reach, type Move } from '../climber/Reach';
import { Climate } from '../hazards/Climate';
import { Radiation } from '../hazards/Radiation';
import { Flashes } from '../fx/Flashes';
import { FlashGate, Inversion, TripCurve } from '../fx/Trip';
import { Moments } from '../fx/Moments';
import { Flow, Lift, moveSpeed, starsFor, tripLift } from './Flow';
import { FlowMeter } from '../ui/FlowMeter';
import { km as journeyKm } from '../fx/Journey';
import { setPalette, palette } from '../ui/Sticker';
import { StageTick } from '../ui/StageTick';
import { photosensitivityNotice } from '../ui/Comfort';

// Poster framing: three-quarter view from below and to the side of the route. The route
// runs near the mountain's left arête, so the cliff runs diagonally up the right of the
// screen and the sky, the plain and the low sun fill the left.
const CAMERA = new THREE.Vector3(8.4, -4.6, 16.2); // from the climber
const LOOK = new THREE.Vector3(-1.9, -.7, -.4); // the screen centre, from the climber
const DIM = new THREE.Color(0x9fc3d4), CYAN = new THREE.Color(0x7fe8f0), GOLD = new THREE.Color(0xffdf81);

export class Game {
  private readonly ui:Expedition;
  private readonly launch=new Launch();
  private run=new Session();
  /** Flow tiers and the score of this climb. */
  private flow=new Flow();
  private lift=new Lift();
  private meterFlow!: FlowMeter;
  private branches?:Branches;
  private journalIndex=0;
  private found=new Set(Object.keys(notes).flatMap(id=>paths.map(path=>id+'/'+path))
    .filter(key=>read('note:'+key)==='1'));
  private discovery='';
  private get line(){return this.branches?.active;}
  private east=false;
  private turn=0;
  private heard=-1;
  private get receiver(){
    return this.side && this.current%this.interval>=19 && this.current%this.interval<=22 &&
      this.heard!==Math.floor(this.current/this.interval);
  }
  private get lunar(){return this.world.id==='moon';}
  private get sideKey(){return this.lunar?'east:moon':'east';}
  private get fault(){return this.lunar && !!this.side && lunarFault(this.current,this.last,this.interval);}
  private get exploring(){
    return (this.world.id==='earth' || this.lunar) && !this.training && !this.practice && !this.daily && !this.classic;
  }
  private get interval(){return this.challenge!.rules.checkpointSteps;}
  private get side(){return this.east && this.exploring ? this.interval:0;}
  private get junction(){
    return this.exploring && crossing(this.current,this.last,this.interval);
  }
  private direction(key:'left'|'right'|'down',beat:number){
    if(this.ui.screen!=='play' || this.entry || this.travelling || this.briefing ||
      !this.atlas.canvas.hidden || !this.level || !this.exploring || this.summitTime>=0) return;
    if(this.falling){
      if(key==='down') this.tap(0,0,false,beat);
      return;
    }
    if(this.challenge?.resting || this.dragging>=0 || (this.climber.busy && key!=='down')) return;
    if(this.junction && !this.climber.busy && key!=='down'){
      this.east=key==='right';
      this.reachDirty=true;
      this.saved=-1;
      this.say(this.east?(this.lunar?'Crater rim · Tap to cross':'East face · Tap to cross'):'Ridge · Tap to climb',1.4);
      this.score.play('tick');
    }else if(key==='down' && this.run.queued && !this.encounter.force){
      this.run.take();
      this.flowBreak();
      this.say('Move cancelled · Flow lost',1);
    }
  }
  private get offset(){return this.line ? routes[this.line].offset : 0;}
  private checkpointChoice(){
    const b=this.branches;
    if(!b || this.current===this.last) return false;
    const reward=b.rewardAt(this.current);
    if(reward){
      const key=this.world.id+'/'+reward;
      if(!this.found.has(key)){
        this.found.add(key);
        store('note:'+key,'1');
        this.discovery='New field note · '+reward+' +'+routes[reward].points;
        this.score.play('arrive');
      }
    }
    if(this.current!==b.next) return false;
    this.braced=false;
    this.run.take();
    this.ui.fork(b.choices.length+1,Math.round(this.metres()),this.found,this.world.id);
    return true;
  }
  private training=false;
  private lesson=0;
  private holdTime=0;
  private get classic(){return !this.training && params.get('controls')==='classic';}
  private get difficulty(){return this.daily?'Standard':this.ui.difficulty;}
  /** Pro mode: limbs can be dragged onto stones, and each kind of stone holds differently. */
  private get pro(){return this.ui.pro && !this.classic && !this.training;}
  /** How a stone behaves. Out of Pro (and classic) mode every stone is a standard edge. */
  private feel(kind:StoneKind):StoneKind{
    return this.pro || this.classic || kind==='summit' || kind==='ledge' ? kind : 'edge';
  }
  private get assisted(){return !this.daily && !this.training && !this.classic && this.ui.assist;}
  private get guided(){return !this.classic && !this.daily && this.world.id==='earth' && this.current<12;}
  private preview=Object.values(trips).find(p=>p.id===(params.get('entry')??params.get('tripPreview')));
  private encounter=new Encounter([]);
  private braced=false;
  private get gravity(){return trips[this.world.id].gravity;}
  private get step(){
    if(this.side && this.lunar) return lunarStep(this.current,this.last,this.interval);
    if(this.side || this.training || this.guided) return {gap:this.training && this.lesson===2,row:this.current+(this.training && this.lesson===2?2:1)};
    if(this.line) return branchStep(this.line,this.current,this.last,this.challenge!.rules.checkpointSteps);
    return nextStep(this.current,this.last,this.challenge?.rules.checkpointSteps??12);}
  /**
   * The next stride, from where the body is: a boot placed higher lets the body
   * press up to it in one move, and over a gap without leaping.
   */
  private get ahead(){
    const step=this.step;
    if(this.training || !this.challenge || (this.exploring && this.lunar)) return step;
    const s=this.route.stones, high=Math.max(s[this.grips[LF]].row,s[this.grips[RF]].row);
    const cap=Math.min(limbCap(2,this.current,this.challenge.rules.checkpointSteps,this.last),this.last-4);
    return high>=step.row && high>this.current+1 && high<=cap ? {gap:false,row:high} : step;
  }
  /** The limb the player is dragging, or -1; the stone under it, and which limbs the player placed. */
  private dragging=-1;
  private aim?:Move;
  private readonly placed=[false,false,false,false];
  private readonly body=emptyBalance();
  private readonly kept=[0,0,0,0];
  private readonly point=new THREE.Vector3();
  private readonly card=document.createElement('a');
  private readonly score: Score;
  private challenge?: Ascent;
  private practice=location.hash==='#practice';
  private falling?: { target:number; checkpoint:number; caught:boolean; final:boolean; reason:Risk };
  private readonly target:Target;
  private feedback='';
  private feedbackLeft=0;
  private readonly atlas: Atlas;
  private readonly logo: HTMLImageElement;
  private transit?: Transit;
  private travelling=false;
  /** The distance last shown on the rover journey, and the rings caught so far. */
  private journeyKm=-1;
  private journeyRings=0;
  private journeyTick=0;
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
  private get vivid(){return !this.reduced.matches;}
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
  private drift = 0;
  private readonly breath = new Breath();
  private readonly ring = new SuitRing();
  /** The trip's stage and levels; `?trip=full-psych` forces every layer to full. */
  private trip = new TripCurve();
  private readonly fullPsych = new URLSearchParams(location.search).get('trip')==='full-psych';
  private readonly flashGate = new FlashGate();
  private readonly inversion = new Inversion();
  /** Fall rewind, rest exhale, summit bloom. */
  private readonly moments = new Moments();
  private restSeen = false;
  /** The summit's time, perfect % and best Flow, shown with the story prompt. */
  private summitStats = '';
  /** A skippable, world-specific reveal over the CLEAR climbing frame. */
  private entry?:WorldEntry;
  private signal=new Signal();
  private summitCaption='';
  private get filmEnd(){return this.daily || this.practice || !this.vivid ? 1.8 : SUMMIT_SECONDS;}
  private thoughtAt=Infinity;
  private readonly field=document.createElement('aside');
  private rayOn = false;
  private windDrift = 0;
  private rayLit = false;
  private stageTick!: StageTick;
  /** The one instanced particle system: chalk, snow, dust, spray, rays and sparks. */
  private particles!: Particles;
  /** Auto resolution: the first two seconds of a climb pick the quality. */
  private bench?: Bench;
  private readonly fps=params.has('fps')?document.createElement('div'):undefined;
  private fpsTime=0;
  private fpsFrames=0;
  private fpsWorst=0;
  private contact?:{limb:number;heavy:boolean;gold:boolean;texture?:Texture};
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
    this.field.className='field-log';
    container.append(this.field);
    this.story.className = 'story';
    container.appendChild(this.story);
    this.caption.className = 'caption';
    container.appendChild(this.caption);
    this.stageTick = new StageTick(container);
    this.meterFlow = new FlowMeter(container);
    photosensitivityNotice(container);
    this.hint.className = 'hint';
    this.hint.setAttribute('role', 'status');
    container.appendChild(this.hint);
    new Touch(this.pixel.renderer.domElement,()=>this.classic,
      (x,y,swipe,beat,ms)=>this.tap(x,y,swipe,beat,ms),on=>{ this.braced=on && !this.entry; },()=>this.breath.value,
      {grab:(x,y)=>this.limbAt(x,y),drag:(l,x,y)=>this.dragLimb(l,x,y),drop:(l,x,y,b)=>this.dropLimb(l,x,y,b),release:()=>this.releaseLimb()},
      (action,down,limb)=>this.key(action,down,limb),
      (direction,beat)=>this.direction(direction,beat));
    // On the rover journey a drag left and right steers through the light rings.
    const steer=(e:PointerEvent)=>{
      if(this.travelling && (e.buttons&1 || e.pointerType==='touch')) this.transit?.steer(2*e.clientX/innerWidth-1);
    };
    this.pixel.renderer.domElement.addEventListener('pointermove',steer);
    this.pixel.renderer.domElement.addEventListener('pointerdown',steer);

    window.addEventListener('pagehide',()=>{
      if(!this.entry && this.ui.screen==='play' && this.challenge && !this.travelling && this.atlas.canvas.hidden && !this.briefing && !this.climber.busy && !this.falling){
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
    this.ui=new Expedition(container,key=>this.action(key));
    this.hud=new Hud(container);
    // 3D views change through the renderer: both screens blended in one shader.
    this.ui.onView=kind=>this.pixel.transition(kind,palette());
    const picked=read('qualityPick') as Quality|null;
    const quality:Quality=this.ui.quality!=='auto'?this.ui.quality:picked==='low'||picked==='high'||picked==='medium'?picked:'medium';
    if(this.ui.quality==='auto' && !picked) this.bench=new Bench();
    this.pixel.setQuality(quality,innerWidth,innerHeight);
    this.particles=new Particles(PARTICLES[quality]);
    if(this.fps){
      this.fps.className='fps';
      container.append(this.fps);
    }
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden && !this.entry && this.ui.screen==='play' && this.level && !this.briefing &&
        !this.travelling && this.atlas.canvas.hidden && this.summitTime<0) this.action('pause');
    });
    const motion=()=>document.body.classList.toggle("quiet",this.reduced.matches);
    motion();
    this.reduced.addEventListener("change",motion);
    this.resize();
    const dailyLink = location.hash==='#daily';
    let active = dailyLink ? '' : location.hash.slice(1);
    try { active ||= localStorage.getItem('solaris:active') ?? ''; } catch { /* Private mode */ }
    this.home = Math.max(0,worlds.findIndex(w => w.id === active));
    if(this.preview){
      this.enter(worlds.findIndex(w=>w.id===this.preview?.id));
      if(params.has('entry')) this.beginEntry();
    }
    else if(dailyLink) this.action('daily');
    else if(active==='atlas') this.openAtlas();
    else if(location.hash) this.enter(this.home,true);
    else this.ui.home();
    if (import.meta.env.DEV) Object.assign(window, { game: this }); // for testing in a browser
  }

  private showHome(){
    this.pixel.skyEvent(-1,0,0);
    this.atlas.hide();
    this.briefing?.dispose();
    this.briefing=undefined;
    this.brand(false);
    this.travelling=this.training=this.practice=false;
    this.preview=undefined;
    this.result=this.daily=undefined;
    this.dailyButton.hidden=this.shareButton.hidden=this.card.hidden=true;
    this.hint.textContent=this.caption.textContent=this.story.textContent='';
    this.summitTitle.hidden=true;
    this.score.pause(false);
    this.score.mode='earth';
    this.score.destination('earth',0);
    this.score.flow=false;
    this.score.strain=0;
    this.ui.home();
  }

  private action(key:string){
    const ui=this.ui;
    if(key==='resume' || key==='home') this.score.pause(false);
    if(key!=='pause' && !this.paused) this.score.unlock();
    if(ui.screen==='fork' && this.branches && paths.includes(key as Path)){
      this.branches.choices.push(key as Path);
      if(this.challenge?.resting && !this.signal.sent) this.receiveSignal();
      this.saved=-1;
      this.save();
      this.reachDirty=true;
      this.clock.getDelta();
      ui.play('climb');
      return;
    }
    switch(key){
      case 'previous': case 'next': case 'journal': {
        const count=this.worlds.length;
        this.journalIndex=key==='journal'?this.index:(this.journalIndex+(key==='next'?1:-1)+count)%count;
        const w=this.worlds[this.journalIndex];
        ui.journal(w.id,w.world,this.found);
        break;
      }
      case 'home': this.showHome(); break;
      case 'start': this.training=false; this.score.play('launch'); ui.film(); break;
      case 'skip': this.enter(0); break;
      case 'continue': this.enter(Math.max(0,this.worlds.findIndex(w=>w.id===read('active'))),true); break;
      case 'atlas': this.openAtlas(); break;
      case 'daily': ui.play('none'); this.openDaily(); break;
      case 'train': this.training=true; this.enter(0); break;
      case 'begin': this.beginEntry(); break;
      case 'settings': ui.settings(); break;
      case 'difficulty':
        ui.difficulty=ui.difficulty==='Standard'?'Extreme':ui.difficulty==='Extreme'?'Relaxed':'Standard';
        ui.settings();break;
      case 'assist': ui.assist=!ui.assist;ui.settings();break;
      case 'pro': ui.pro=!ui.pro;ui.settings();break;
      case 'quality': {
        const order=['auto','low','medium','high'] as const;
        ui.quality=order[(order.indexOf(ui.quality)+1)%order.length];
        store('qualityPick',null);
        this.bench=ui.quality==='auto'?new Bench():undefined;
        this.setQuality(ui.quality==='auto'?'medium':ui.quality);
        ui.settings();
        break;
      }
      case 'back': if(ui.fromPause) ui.pause(!!this.daily,this.training);else ui.home();break;
      case 'pause':
        if(!this.climber.busy && !this.falling){ this.saved=-1;this.save(); }
        this.braced=false;
        this.releaseLimb();
        this.run.take();
        this.score.pause(true);
        ui.pause(!!this.daily,this.training);
        break;
      case 'resume':
        this.run.grace=.75;
        this.clock.getDelta();
        ui.play('climb');break;
      case 'restart': {
        const a=this.challenge!;
        this.falling=undefined;
        this.current=a.checkpoint;
        a.recover(this.current,false);
        a.energy=100;
        this.level.stones.reset();
        this.encounter=new Encounter(this.classic?[]:this.world.hazards);
        this.setStance(this.current);
        this.run.move(false);this.run.flow=0;
        this.flowBreak();
        this.climate.at(this.metres());
        this.caption.textContent=this.altitude();
        this.snapCamera=true;
        this.saved=-1;
        this.action('resume');
        break;
      }
      case 'confirm':ui.confirm();break;
      case 'abandon':
        if(!this.preview && !this.practice && !this.daily && !this.training){
          for(const prefix of ['route2:','stats:','dose:','run:','lines:']) store(prefix+this.world.id,null);
          if(read('active')===this.world.id) store('active',null);
        }
        this.showHome();break;
    }
  }

  private get paused(){
    return this.ui.screen==='pause' || this.ui.screen==='confirm' ||
      (this.ui.screen==='settings' && this.ui.fromPause);
  }

  private report(){
    const a=this.challenge!, r=this.run;
    const key='record:'+this.world.id+':'+this.difficulty+':'+(r.assisted?'assist':this.classic?'classic':'solo');
    const previous=Number(read(key));
    const best=previous>0?Math.min(previous,r.seconds):r.seconds;
    if(!this.preview && !this.practice && !this.training) store(key,String(best));
    this.ui.report(this.world.peak,[
      this.world.summitM.toLocaleString('en-GB')+' m  ·  '+clock(r.seconds),
      a.perfect+' perfect moves  ·  best Flow ×'+this.flow.best,
      'Score '+this.flow.score.toLocaleString('en-GB')+'  '+'★'.repeat(this.summitStars)+'☆'.repeat(3-this.summitStars),
      a.falls+' falls  ·  '+r.catches+' catches',
      'Personal best  '+clock(best),
      this.branches ? this.branches.choices.join(' · ')+'\nJournal · '+journalStats(this.found).points+' pts' : ''
    ].join('\n'),this.card.getAttribute('href')??'',this.card.download);
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  private save(): void {
    if (this.saved===this.current) return;
    this.saved=this.current;
    if(this.training || this.preview || this.practice || this.daily) return; // neither touches the expedition's save
    if(this.current===this.last) this.flags.add(this.world.id);
    try {
      if(this.branches) store('lines:'+this.world.id,this.branches.choices.join(','));
      if(this.exploring) store(this.sideKey,this.east?String(this.current):null);
      store('run:'+this.world.id,this.run.snapshot());
      store('flow:'+this.world.id,JSON.stringify(this.flow.snapshot()));
      if(this.challenge) localStorage.setItem('solaris:stats:'+this.world.id,this.challenge.snapshot());
      store('active',this.current===this.last ? null : this.world.id);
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
    this.contact=undefined;
    if(this.exploring && row%this.interval<7) this.east=false;
    this.grips = stance(this.route, row,this.offset,this.side);
    this.placed.fill(false);
    this.releaseLimb();
    this.climber.setStance(this.grips.map(i => this.route.stones[i].pos));
    this.reachDirty = true;
  }

  /** Recompute the stones in reach, the suggested one and the rings. */
  private updateReach(): void {
    this.weigh();
    this.reach.update(this.grips, this.broken); // every limb's options, for dragging and the keys
    if(!this.classic){
      const {row,gap}=this.ahead;
      const pair=stance(this.route,row,this.offset,this.side);
      const index=row>=this.last-3 ? this.route.rows[this.last][0].index : pair[row%2];
      this.suggested={limb:row%2,stone:this.route.stones[index],dyno:gap,stretch:0};
      return;
    }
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

  /** Where the weight is: the hips settle over it, and a poor stance sways and recovers slowly. */
  private weigh(){
    const s=this.route.stones, g=this.grips;
    const footing=(HOLDS[this.feel(s[g[2]].kind)].stability+HOLDS[this.feel(s[g[3]].kind)].stability)/2;
    const grip=(HOLDS[this.feel(s[g[0]].kind)].grip+HOLDS[this.feel(s[g[1]].kind)].grip)/2;
    balance(g.map(i=>s[i].pos),footing,grip,this.gravity,this.body);
    this.climber.weight=this.body.feet;
    this.climber.steady=this.body.steady;
  }

  private enter(index: number, resume=false, daily?: Daily): void {
    this.brand(false);
    this.daily=daily;
    this.result=undefined;
    this.shareButton.hidden=this.dailyButton.hidden=true;
    this.card.hidden=true;
    this.index = index;
    setPalette(trips[this.worlds[index].id].palette);
    this.score.mode=this.world.hazard?.type==='vacuum'?'moon':'earth';
    this.score.destination(this.world.id,this.index);
    this.falling=undefined;
    this.climber.gripping=false;
    const world = this.world;
    const previous=this.level;
    this.lesson=this.holdTime=0;
    this.level=buildLevel(world);
    this.strain=this.time=this.reveal=0;
    this.score.flow=false;
    this.score.strain=0;
    this.echoes.reset();
    this.moments.reset();
    this.field.textContent='';
    this.pixel.skyEvent(-1,0,0);
    this.signal=new Signal();
    this.trip=new TripCurve();
    this.lift=new Lift();
    this.summitStats='';
    this.level.scene.add(this.echoes.object,this.particles.object);
    const windy=world.weather.windKmh>0;
    this.particles.reset(windy?1350:0,world.temperatureC<-5?'snow':'dust');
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
    this.east=false;this.turn=0;this.heard=-1;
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
    else if(resume && this.current>0 && this.challenge) {
      try {snapshot=localStorage.getItem('solaris:stats:'+world.id);} catch { /* session only */ }
    }
    // One chance per expedition, on a quiet ledge beyond the halfway point.
    this.thoughtAt=!this.daily && !this.training && !this.practice && !this.preview &&
      !read('thought:'+world.id) && Math.random()<.33 ? .51+.2*Math.random() : Infinity;
    this.run=new Session(snapshot?read('run:'+world.id):null);
    this.flow=new Flow();
    if(snapshot) try { this.flow.restore(JSON.parse(read('flow:'+world.id) ?? '{}')); } catch { /* a fresh score */ }
    this.discovery='';
    this.branches=this.classic || this.preview || this.practice || this.training || this.daily ? undefined :
      new Branches(this.last,this.challenge!.rules.checkpointSteps,this.current,
        resume && this.current>0 ? read('lines:'+world.id) : null);
    this.challenge?.resume(this.current,snapshot);
    this.climate.at(this.metres());
    if (resume && this.current>0 && !this.practice && !this.daily) {
      try { this.radiation.dose = Math.max(0, Number(localStorage.getItem('solaris:dose:'+world.id)) || 0); } catch { /* a fresh dose */ }
    }
    if(resume && this.exploring && read(this.sideKey)===String(this.current)) this.east=true;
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
    this.summitTime = -1;
    this.setStance(this.current);
    this.snapCamera = true;
    if (!this.practice) this.brief();
    else this.ui.play('climb');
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
    this.hint.textContent='';
    this.atlasButton.hidden=true;
    this.dailyButton.hidden=true;
    const event=this.world.hazards[0];
    const risk=event.label??(event.kind==='gust'?'Wind gusts':'Black shadows');
    const details=this.training?'Training  /  No penalties\nTap, hold, leap and recover':[
      this.gravity+' G   ·   '+this.world.temperatureC+'°C   ·   '+this.difficulty,
      risk+'   /   '+trips[this.world.id].shader.replaceAll('_',' '),
      this.current?'Resume at '+Math.round(this.metres()).toLocaleString('en-GB')+' m':this.daily?'Daily summit · One score':Number(read('route2:'+this.world.id))>0 && Number(read('route2:'+this.world.id))<this.last?'Begin replaces the saved climb':'Rest every '+this.challenge?.rules.checkpointSteps+' rows'
    ].join('\n');
    this.ui.play('brief',details+'\n'+this.world.sighting);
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

  private beginEntry(atlas=false){
    this.entry=new WorldEntry(atlas);
    if(!atlas && !this.training){
      this.field.textContent=this.world.sighting;
      this.field.dataset.place=this.world.world+'  /  '+this.world.peak;
    }
    this.climber.update(0,this.breath.value); // resolve stance before projecting the suit lamp
    this.ui.play('none','',false);
    this.caption.textContent=this.story.textContent=this.hint.textContent='';
    this.stageTick.element.hidden=true;
    this.braced=false;
    this.briefing?.dispose();
    this.briefing=undefined;
    this.brand(false);
    this.snapCamera=true;
  }

  private endBriefing(): void {
    this.field.textContent='';
    this.entry=undefined;
    this.pixel.entry(trips[this.world.id],1,false);
    this.ui.play('climb','',false);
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
    setPalette(trips[this.worlds[this.next].id].palette);
    this.ui.play('atlas');
    this.caption.textContent=this.hint.textContent=this.story.textContent='';
    this.card.hidden=true;
    this.atlas.show(this.flags,this.next);
  }

  private arrive(): void {
    this.travelling=false;
    this.score.play('arrive');
    const rings=this.transit?.caught??0;
    this.enter(this.destination,true);
    // Light rings caught on the way: a small stamina bonus, never a fail state.
    if(rings && this.challenge) this.challenge.energy=Math.min(100,this.challenge.energy+rings*RING_BONUS);
    if(location.hash==='#atlas') history.replaceState(null,'',location.pathname+location.search);
  }

  private land(limb:number,heavy:boolean,gold:boolean,texture?:Texture){
    const x=(i:number)=>this.toScreen(this.climber.rests(i)).x;
    const contactX=limb<0 ? (x(0)+x(1))*.5 : x(limb);
    this.score.contact(heavy,2*contactX/innerWidth-1,texture,limb);
    if(!this.vivid) return;
    const amount=heavy?12:gold?8:4;
    if(heavy || texture==='crumble') this.particles.emit('dust',this.climber.rests(limb<0?2:limb),14,2.4,3,.85,1);
    if(limb<0){
      this.particles.puff(this.climber.rests(0),amount);
      this.particles.puff(this.climber.rests(1),amount);
    }else this.particles.puff(this.climber.rests(limb),amount);
    this.climber.land(heavy?1:gold?.55:.36);
    navigator.vibrate?.(heavy?22:gold?12:6);
  }

  private feedbackGrip(beat:boolean,heavy:boolean,limb=-1,texture?:Texture){
    this.contact={limb,heavy,gold:beat,texture};
    if(!this.vivid) return;
    this.hud.fire(beat?'gold':this.classic?'slip':'tap');
    if(beat) this.target.burst();
  }

  private stride(swipe:boolean,timing=this.breath.value,charged=false){
    let {gap,row}=this.ahead;
    if(charged && swipe && this.exploring && !this.lunar && !this.junction && !gap &&
       this.current%this.interval>=10 && this.current%this.interval<this.interval-2 && this.current+6<this.last){
      row=this.current+2;
      gap=true;
    }
    const r=this.run;
    if(this.training && (this.lesson===1 || this.lesson===3)) return;
    if(this.encounter.force || this.encounter.active==='shadow' || this.braced || this.dragging>=0) return;
    const config=settings[this.difficulty];
    if(this.fault){
      const launch=lunarLaunch(swipe,charged,timing,config.leap);
      if(launch==='charge'){
        this.say('Fault ahead · Hold, then swipe up',1.6);
        this.score.play('miss');
        return;
      }
      if(launch==='timing'){
        if(this.difficulty==='Extreme') return this.fall('slip');
        if(this.challenge) this.challenge.energy=Math.max(1,this.challenge.energy-3);
        this.flowBreak();
        this.say('Missed launch · Release on cyan or gold',1.6);
        this.score.play('miss');
        return;
      }
    }
    if(gap && !swipe && !this.assisted && !r.flow) return;
    const beat=timing>=.82;
    if(gap && !this.training && !this.assisted && !r.flow && timing<config.leap){
      if(this.difficulty==='Extreme') return this.fall('slip');
      this.feedbackLeft=1;
      this.feedback='Almost · Swipe again on cyan or gold';
      this.score.play('miss');
      return;
    }
    const next=stance(this.route,row,this.offset,this.side);
    const stones=this.route.stones;
    if(!this.training && !(this.exploring && this.lunar)) keepHigher(next,this.grips,i=>stones[i].row,i=>stones[i].pos.x,this.kept);
    else this.kept.splice(0,4,...next);
    // The hands' new stones set the effort: jugs are cheap, crimps and slopers cost more.
    const holds=(HOLDS[this.feel(stones[this.kept[0]].kind)].hand+HOLDS[this.feel(stones[this.kept[1]].kind)].hand)/2;
    // The sheltered line trades a leap for a longer traverse. A rushed grip
    // on glazed rock costs stamina; a gold catch bypasses that penalty.
    const glazed=this.side && stones[this.kept[1]].kind==='ice';
    const effort=this.side?(this.lunar?(this.fault?(beat?.62:1.5):.72):glazed && !beat?1.65:.76):1;
    const scale=effort*holds*this.climate.cost*this.radiation.cost*config.cost*(this.line?routes[this.line].cost:1);
    const risk=this.challenge?.attempt(beat,gap,this.training || r.flow ? 0:scale);
    if(risk){
      if(risk==='exhausted' && this.difficulty!=='Extreme'){
        this.feedback='Rest a moment · Release to recover';
        this.feedbackLeft=1;
        return;
      }
      return this.fall(risk);
    }
    if(glazed && !beat) this.say('Ice · Time your grip on gold',1);
    r.move(beat);
    this.flowMove(beat);
    if(this.training && gap) this.lesson=3;
    this.target.hide();
    this.story.textContent='';
    for(let i=0;i<4;i++) this.placed[i]&&=this.kept[i]===this.grips[i];
    this.grips=this.kept.slice();
    if(row>=this.last-3){
      const top=this.route.rows[this.last][0].index;
      this.grips[0]=this.grips[1]=top;
      this.grips[2]=this.route.rows[this.last-3][0].index;
      this.grips[3]=this.route.rows[this.last-3][1].index;
      this.current=this.last;
    } else this.current=Math.max(row,Math.min(stones[this.grips[LF]].row,stones[this.grips[RF]].row));
    if(this.side && this.current%this.interval===0) this.east=false;
    this.reachDirty=true;
    this.climber.stride(this.grips.map(i=>this.route.stones[i].pos),
      gap?Math.min(1.75,(this.lunar && this.side?.57:.48)/Math.sqrt(this.gravity)):
      (beat?.27:.39)*(r.flow?.82:1/moveSpeed(this.flow.tier)),gap,true);
    for(;this.best<this.current;this.best++) this.daily?.move(this.best+1,beat);
    this.climate.moved();
    this.caption.textContent=this.altitude();
    this.feedbackGrip(beat,gap);
    this.score.groove(beat);
    this.score.play(gap?'jump':beat?'perfect':'grab');
    this.ring.steady();
  }

  private tap(x:number,y:number,swipe:boolean,press=this.breath.value,ms=0): void {
    if(this.entry){ this.endBriefing(); return; }
    const timing=Math.max(press,this.breath.value);
    if(swipe && (this.falling || this.briefing || this.travelling || this.summitTime>=0)) return;
    if(this.ui.screen!=='play') return;
    this.hud.fire('tap');
    this.score.unlock();
    if(!this.atlas.canvas.hidden){
      const selected=this.atlas.pick(x,y);
      if(selected>=0){
        this.atlas.hide();
        this.enter(selected,true);
        this.beginEntry(true);
        if(location.hash==='#atlas') history.replaceState(null,'',location.pathname+location.search);
        return;
      }
      this.atlas.hide();
      setPalette(trips[this.worlds[this.destination].id].palette);
      this.ui.play('none');
      this.transit ??= new Transit();
      const destination=this.worlds[this.destination];
      this.transit.begin(this.destination,destination.palette.rock[2],this.world.sky.sun.au??1,destination.sky.sun.au??1,trips[destination.id].palette,[this.world.world,destination.world]);
      this.journeyKm=-1;
      this.journeyRings=0;
      this.travelling=true;
      this.score.mode='flight';
      this.score.play('launch');
      this.caption.textContent='SOLARIS   /   '+ destination.world;
      this.hint.textContent='Drag to steer  ·  Tap to skip';
      return;
    }
    if(this.travelling) {
      if(this.transit?.skippable) this.arrive();
      return;
    }
    if (this.result) {
      this.showHome();
      return;
    }
    if (this.briefing) {
      return;
    }
    if (this.summitTime >= 0) {
      if(this.summitTime<1.8) return;
      if(this.summitTime<this.filmEnd){
        this.summitTime=this.filmEnd;
        this.tellStory();
        return;
      }
      if (this.daily) { this.showHome(); return; }
      if(this.practice) { this.enter(0); return; }
      if (++this.page < this.world.ending.length) this.tellStory();
      else if(this.level.field) this.showHome();
      else this.report();
      return;
    }
    if(this.falling){
      if(!this.falling.final && !this.falling.caught){
        this.falling.caught=true;
        this.run.catches++;
        this.score.play('catch');
        this.hint.textContent='Caught!';
        if(!this.classic) this.climber.fallTo(this.stanceAt(this.falling.target),.28,true);
      }
      return;
    }
    if (this.challenge?.resting || this.current === this.last) return;
    if(!this.classic && (this.climber.busy || this.reachDirty)){
      if(!this.junction && !this.fault) this.run.queue(swipe,timing);
      return;
    }
    if(this.climber.busy || this.reachDirty) return;
    const a=this.challenge;
    if(!this.classic) return this.stride(swipe,swipe && ms>=200 && this.exploring?this.breath.value:timing,charge(ms));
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
    this.caption.textContent=this.summitCaption;
    if(this.level.field && this.page>=4){
      this.caption.textContent='';
      this.card.hidden=true;
    }
    if(this.level.field && this.page===2) this.score.radio(true);
    this.story.textContent=this.world.ending[this.page];
    const more = this.page+1 < this.world.ending.length;
    // The summit's time, perfect share and best Flow sit above the prompt.
    this.hint.textContent=(this.summitStats && !(this.level.field && this.page>=4)?this.summitStats+'\n':'')+(more ? 'Tap to continue' : this.level.field?'Return home':'Tap for expedition report');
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
    const scale = HOLDS[stone.kind][hand ? 'hand' : 'boot'] * (1 + .6*Math.max(0, move.stretch - .7)) * c.cost * this.radiation.cost;
    const risk=this.challenge?.attempt(beat,dyno,scale);
    if(risk) { this.fall(risk); return; }
    if(dyno && !beat) { this.fall('slip'); return; }
    if(slick(stone.kind,hand,c) && !beat) {
      this.climber.reach(limb, stone.pos, 'slip', .55);
      this.score.groove(false);
      this.score.play('miss');
      this.feedback = slipReason(stone.kind,c);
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
    this.feedbackGrip(beat,dyno,limb);
    this.score.groove(beat);
    this.run.move(beat);
    this.flowMove(beat);
    this.score.play(dyno?'jump':beat?'perfect':'grab');
    const flight = .8 * Math.sqrt(2 * distance / this.world.gravity);
    // Timed gold dynos restore enough energy for another reach.
    if (dyno && beat && this.challenge) this.challenge.energy=Math.min(100,this.challenge.energy+8);
    const seconds = dyno ? THREE.MathUtils.clamp(flight, .35, 2.5) : (beat ? .30 : .40) + (hand ? 0 : .04);
    this.climber.reach(limb, stone.pos, dyno ? 'leap' : 'reach', seconds);
    if (this.challenge?.moves === 1) { this.feedback = 'High stones take a hand  ·  low ones a boot'; this.feedbackLeft = 3.5; }
    this.ring.steady();
  }

  // ---------- One limb at a time, by choice ----------

  private said='';
  /** A short line under the climber about the last limb move. */
  private say(text:string,seconds:number){
    this.feedback=this.said=text;
    this.feedbackLeft=seconds;
  }

  /** The player can take a limb now: climbing, still, and not in the training lessons or classic mode. */
  private get handsFree(){
    const a=this.challenge;
    return !this.entry && this.ui.screen==='play' && this.pro && !!a && !this.briefing && !this.travelling &&
      this.atlas.canvas.hidden && this.summitTime<0 && !this.falling && !this.climber.busy && !this.reachDirty &&
      !a.resting && this.current<this.last && !this.run.queued;
  }

  /** The limb under a finger, or -1. Hands and boots are generous targets, the nearest wins. */
  private limbAt(x:number,y:number):number{
    if(!this.handsFree) return -1;
    let best=-1, distance=.8*holdRadius(innerWidth);
    for(let i=0;i<4;i++){
      const p=this.toScreen(this.climber.rests(i));
      const d=Math.hypot(p.x-x,p.y-y);
      if(d<distance){ distance=d; best=i; }
    }
    return best;
  }

  /** A limb move the game will take: no boot past the next rest ledge, no hand far beyond it. */
  private canPlace(m:Move){
    const a=this.challenge;
    if(!a || this.broken(m.stone.index)) return false;
    const cap=limbCap(m.limb,this.current,a.rules.checkpointSteps,this.last);
    if(this.exploring && this.lunar && m.limb>=2)
      return m.stone.row<=Math.min(cap,lunarBootCap(this.current,this.last,this.interval,!!this.side));
    return m.stone.kind==='summit' || m.stone.row<=cap;
  }

  /** The stone a dragged limb would take at this point of the screen. */
  private aimAt(limb:number,x:number,y:number):Move|undefined{
    let best:Move|undefined, distance=this.tapRadius;
    for(const m of this.reach.moves){
      if(m.limb!==limb || !this.canPlace(m)) continue;
      const p=this.toScreen(m.stone.pos);
      const d=Math.hypot(p.x-x,p.y-y);
      if(d<distance){ distance=d; best=m; }
    }
    return best;
  }

  private dragLimb(limb:number,x:number,y:number){
    if(this.dragging!==limb){
      if(!this.handsFree) return;
      this.dragging=limb;
      // Rings on every stone this limb can take; in a shadow, feel for them blind.
      let n=0;
      if(this.encounter.active!=='shadow') for(const m of this.reach.moves) if(m.limb===limb && this.canPlace(m)){
        this.ringStones[n]=m.stone; this.ringFeet[n]=limb>=2; this.ringDyno[n]=m.dyno; n++;
      }
      this.level.stones.mark(this.ringStones,this.ringFeet,this.ringDyno,n);
      this.score.contact(false,0);
    }
    this.aim=this.aimAt(limb,x,y);
    if(this.aim) this.point.copy(this.aim.stone.pos);
    else {
      // Lean toward the finger across the face, no further than an arm.
      const rest=this.climber.rests(limb);
      this.point.set(2*x/innerWidth-1,1-2*y/innerHeight,.5).unproject(this.camera).sub(this.camera.position);
      const t=(rest.z-this.camera.position.z)/(this.point.z || -1e-6);
      this.point.multiplyScalar(Math.max(0,t)).add(this.camera.position);
      this.point.sub(rest).clampLength(0,.8).add(rest);
    }
    this.climber.hover(limb,this.point);
  }

  /** Let go of a dragged limb without moving it. */
  private releaseLimb(){
    if(this.dragging<0) return;
    this.dragging=-1;
    this.aim=undefined;
    this.climber.hover(-1);
    this.level?.stones.mark(this.ringStones,this.ringFeet,this.ringDyno,0);
  }

  /** A dragged limb let go over the face. False when not over a stone, so the gesture still counts. */
  private dropLimb(limb:number,x:number,y:number,timing:number):boolean{
    if(this.dragging!==limb) return false;
    const move=this.aimAt(limb,x,y);
    this.releaseLimb();
    if(!move){
      if(!this.nearStone(x,y)) return false;
      this.say('Out of reach',1);
      this.score.play('miss');
      return true;
    }
    this.limbMove(move,timing);
    return true;
  }

  /**
   * Move one limb, chosen by the player. The holds and the body decide the
   * cost; slick stones need gold and slip back otherwise; a far hand is a dyno
   * timed like a leap; a crumbling stone gives way if a limb stays on it.
   */
  private limbMove(move:Move,timing:number){
    const a=this.challenge!, r=this.run, c=this.climate;
    const {limb,stone,dyno}=move;
    const hand=limb<2, beat=timing>=.82;
    if(this.encounter.force || this.braced){
      this.say('Hold on  ·  Move when it passes',1.2);
      this.score.play('miss');
      return;
    }
    const config=settings[this.difficulty];
    if(dyno && !this.assisted && !r.flow && timing<config.leap){
      if(this.difficulty==='Extreme') return this.fall('slip');
      this.say('Almost · Jump on cyan or gold',1);
      this.score.play('miss');
      return;
    }
    const scale=HOLDS[stone.kind][hand?'hand':'boot']*(1+.6*Math.max(0,move.stretch-.7))*c.cost*this.radiation.cost*
      config.cost*(this.line?routes[this.line].cost:1);
    const risk=a.attempt(beat,dyno,r.flow?0:scale);
    if(risk){
      if(risk==='exhausted' && this.difficulty!=='Extreme'){
        this.say('Rest a moment · Release to recover',1);
        return;
      }
      return this.fall(risk);
    }
    if(slick(stone.kind,hand,c) && !beat){
      // A controlled slip: the limb skates off and comes back. Try again on gold.
      this.climber.reach(limb,stone.pos,'slip',.55);
      this.score.groove(false);
      this.score.play('miss');
      r.move(false);
      this.flowBreak();
      this.say(slipReason(stone.kind,c),1.6);
      this.hud.fire('slip');
      return;
    }
    this.story.textContent='';
    this.target.hide();
    this.grips[limb]=stone.index;
    this.placed[limb]=true;
    this.reachDirty=true;
    const s=this.route.stones;
    this.current=stone.kind==='summit' ? this.last : Math.max(this.current,Math.min(s[this.grips[LF]].row,s[this.grips[RF]].row));
    if(this.side && this.current%this.interval===0) this.east=false;
    for(;this.best<this.current;this.best++) this.daily?.move(this.best+1,beat);
    r.move(beat);
    c.moved();
    this.caption.textContent=this.altitude();
    if(dyno && beat) a.energy=Math.min(100,a.energy+8); // a timed gold dyno restores enough for another reach
    const from=this.climber.rests(limb), distance=from.distanceTo(stone.pos);
    const seconds=dyno ? THREE.MathUtils.clamp(.8*Math.sqrt(2*distance/this.world.gravity),.35,2.5) : (beat?.26:.34)+(hand?0:.04);
    this.climber.reach(limb,stone.pos,dyno?'leap':'reach',seconds);
    this.feedbackGrip(beat,dyno||HOLDS[stone.kind].grip>=.95,limb,HOLDS[stone.kind].texture);
    this.score.groove(beat);
    this.score.play(dyno?'jump':beat?'perfect':'grab');
    this.ring.steady();
  }

  /** Keyboard play: the same moves as touch. */
  private key(action:KeyAction,down:boolean,limb=-1){
    if(this.entry){ if(down) this.endBriefing(); return; }
    if(action==='brace'){
      if(this.ui.screen==='play' && !this.classic) this.braced=down && !this.falling;
      return;
    }
    if(!down || !this.atlas.canvas.hidden) return; // the atlas is chosen by touch
    if(action==='pause'){
      if(this.ui.screen==='pause') this.action('resume');
      else if(this.ui.screen==='play' && this.challenge && !this.briefing && !this.travelling &&
        this.atlas.canvas.hidden && this.summitTime<0) this.action('pause');
      return;
    }
    if(action==='limb'){
      if(!this.handsFree) return;
      const move=this.reach.suggest(this.grips,limb,m=>this.canPlace(m));
      if(move) this.limbMove(move,this.breath.value);
      else {
        this.say('No stone for that '+(limb<2?'hand':'boot'),1);
      }
      return;
    }
    if(this.classic){
      // Classic mode picks a limb per stone: the keys take the circled stone.
      if(this.suggested && this.ui.screen==='play' && !this.falling){
        const p=this.toScreen(this.suggested.stone.pos);
        this.tap(p.x,p.y,false,this.breath.value);
      } else this.tap(0,0,false,this.breath.value);
      return;
    }
    const ms=action==='leap' && this.exploring && this.braced?200+this.holdTime*1000:0;
    if(ms) this.braced=false;
    this.tap(innerWidth/2,innerHeight/2,action==='leap',this.breath.value,ms);
  }

  /** Stars for this climb: from the score and the world's thresholds, two at most past the dose budget. */
  private get summitStars(){
    return Math.min(starsFor(this.flow.score,this.world.scoreStars),this.radiation.over?2:3);
  }
  /** Save the best score and stars per world (the Atlas shows the stars); the daily keeps today's best. */
  private keepBest(stars:number){
    if(this.training || this.preview || this.practice) return;
    this.daily?.score(this.flow.score);
    if(this.daily) return;
    const key='best:'+this.world.id;
    let best={score:0,stars:0};
    try { best={...best,...JSON.parse(read(key) ?? '{}')}; } catch { /* first summit */ }
    store(key,JSON.stringify({score:Math.max(best.score,this.flow.score),stars:Math.max(best.stars,stars)}));
  }

  /** A move scores at its tier; gold adds to Flow, anything else resets it. */
  private flowMove(gold:boolean){
    if(this.training) return;
    const e=this.flow.move(gold);
    if(e==='up'){
      this.hud.fire('gold');
      this.score.flourish();
      if(this.vivid) this.pixel.comet();
    }
    if(e==='reset') this.meterFlow.shatter(this.vivid);
  }
  /** A slip or a fall: Flow resets, the trip eases back to its altitude stage. */
  private flowBreak(){
    if(this.flow.reset()==='reset') this.meterFlow.shatter(this.vivid);
  }

  /** Spray, cosmic rays and summit sparks, from the hazards of this frame. */
  private emitHazards(dt:number,c:THREE.Vector3){
    if(!this.vivid) return;
    const e=this.encounter, n=(rate:number)=>Math.floor(rate*dt+Math.random());
    const spray=this.world.weather.spray;
    if(e.active==='tremor' && spray){
      // A vent beside the line throws a column of sulphur lava or nitrogen ice.
      this.tmp.set(c.x-3.5,c.y-4,c.z+.6);
      this.particles.emit(spray,this.tmp,n(240),7,2.2,1.6,0,0,1,0);
    }
    if(e.active==='ray' || this.radiation.flaring){
      for(let i=n(this.radiation.flaring?40:90);i>0;i--){
        this.tmp.set(c.x+(Math.random()-.5)*14,c.y+9,c.z+(Math.random()-.2)*4);
        this.particles.emit('ray',this.tmp,1,38,0,.5,0,.35,-1,.1);
      }
    }
    if(this.summitTime>=0 && this.summitTime<3) this.particles.emit('spark',c,n(30),0,4,1.8,3);
  }

  private stanceAt(row: number): THREE.Vector3[] {
    return stance(this.route, row,this.offset,this.side).map(i => this.route.stones[i].pos);
  }

  private fall(reason: Risk) {
    this.contact=undefined;
    this.releaseLimb();
    if(this.vivid) navigator.vibrate?.([10,40,10]);
    const a=this.challenge!;
    this.run.take();
    this.run.move(false);
    this.run.flow=0;
    this.flowBreak();
    if(this.vivid) this.moments.rewind(performance.now()/1000,this.flashGate);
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
    this.climber.fallTo(this.stanceAt(target),final?.85:this.classic?a.rules.recoverySec:catchSeconds(a.rules.recoverySec,this.gravity)*settings[this.difficulty].catch);
  }

  private finishDrop() {
    const f=this.falling!;
    if(this.training && this.lesson===4){
      if(!f.caught){ this.climber.fallTo(this.stanceAt(f.target),1.4);return; }
      this.falling=undefined;
      this.ui.training();
      return;
    }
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
    if(f.caught) this.land(-1,true,false);
    this.climate.at(this.metres());
    this.caption.textContent=this.altitude();
    this.snapCamera=true;
    this.saved=-1;
    this.save();
  }

  private receiveSignal(){
    this.signal.sent=true;
    this.story.textContent='CH 01  ·  '+this.world.signal;
    this.score.radio();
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
        if(!this.signal.sent && !this.daily && !this.training && !this.practice &&
          this.current!==this.branches?.next && !this.branches?.rewardAt(this.current)){
          this.receiveSignal();
        }else if(this.current/this.last>=this.thoughtAt && this.current!==this.branches?.next &&
          !this.branches?.rewardAt(this.current) && !this.radiation.warning){
          this.thoughtAt=Infinity;
          store('thought:'+this.world.id,'1');
          this.story.textContent=this.world.thought;
          if(this.vivid && Math.random()<.35) this.signal.memory=3;
        }
        if(!this.classic && (this.encounter.warning || this.encounter.active))
          this.encounter=new Encounter(this.world.hazards);
      }
    }
    // A limb on a crumbling stone starts its clock; it shakes as it gives.
    // In simple play only a stone the player chose can crumble: the automatic stance avoids them.
    let brittle=false;
    this.grips.forEach((i,limb)=>{
      if(this.route.stones[i].kind==='brittle' && (this.classic || this.placed[limb])) brittle=true;
    });
    if (brittle && !a.brittle) this.score.play('break');
    a.brittle=brittle;
    if(this.current===this.last) return;
    if(this.exploring){
      this.holdTime=this.braced && !busy ? this.holdTime+dt:0;
      if(this.receiver && this.holdTime>=.55 && !this.encounter.force){
        this.heard=Math.floor(this.current/this.interval);
        this.story.textContent=this.world.recordings?.[this.heard]??this.world.signal;
        this.score.radio();
        this.say('Transmission received · Release',2);
      }
    }
    const warned=a.warning;
    const rested=a.resting;
    if(this.training && !busy && !a.resting){
      if(this.current===12 && this.lesson===0) this.lesson=1;
      if(this.lesson===1){
        this.holdTime=this.braced?this.holdTime+dt:0;
        if(this.holdTime>=1.1){ this.lesson=2;this.reachDirty=true;this.score.play('catch'); }
      }else if(this.lesson===3){
        this.lesson=4;
        this.fall('slip');
        a.falls=0;
        this.hint.textContent='Practice fall · Tap anywhere to catch';
        return;
      }
    }
    if(!this.classic && !a.resting && !this.training && !this.guided){
      const e=this.encounter, warned=e.warning;
      if(this.braced || !e.force) this.run.grace=Math.max(this.run.grace,settings[this.difficulty].grace);
      if(a.started && e.tick(dt,this.braced || this.assisted || this.run.flow>0 || this.run.grace>0)) return this.fall('gust');
      if(!warned && e.warning) this.score.warn(e.event.kind);
      if(this.braced && !this.run.flow){
        a.energy=Math.max(0,a.energy-dt*(e.force?6+12*this.current/this.last:4));
        if(!a.energy && this.difficulty==='Extreme') return this.fall('exhausted');
      }
    }
    // Hanging still recovers fastest with the boots under the hips on good stones, in low gravity.
    const rest=this.classic ? 1 : this.body.rest;
    if(!busy && !this.braced && !this.classic && !a.resting && a.idle>.32){
      a.energy=Math.min(100,a.energy+dt*14*rest);
    }
    const risk=a.tick(dt,busy || this.braced,rest);
    if(rested && !a.resting) {
      this.story.textContent='';
      this.discovery='';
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
      if(a.brittle) this.grips.forEach((i,limb)=>{
        if(this.placed[limb] && this.route.stones[i].kind==='brittle') this.level.stones.crack(i,a.crack/a.breakSec);
      });
      this.feedbackLeft=Math.max(0,this.feedbackLeft-dt);
      const guide=this.training && this.lesson===1 ? (this.braced?'Keep holding…':'Hold anywhere to brace against wind'):
        this.training && this.lesson===2 ? 'Release, then swipe up to leap':
        this.guided ? (this.current<5?'Tap anywhere to climb':this.current<8?'Tap on gold for a faster, cheaper move':this.pro?'Or drag a hand or boot onto a stone':hint):'';
      // Danger first, then what the player's own limb just did, then the guide.
      const limbNote=a.brittle?a.message():this.feedbackLeft>0 && this.feedback===this.said?this.feedback:'';
      const danger=[e.message,rad.warning?'Solar flare · Hold still':''].filter(Boolean).join(' · ');
      // Out of Pro mode the hint line only carries the three controls (and danger, and rest).
      const routeHint=this.exploring && !a.resting && !danger && !rad.flaring ?
        (limbNote || (this.junction ? this.east?'Tap to cross · Swipe left for ridge':this.lunar?'Tap for ridge · Swipe right for crater rim':'Tap for ridge · Swipe right for ice' :
          this.receiver?(this.lunar?'Receiver in the dust · Hold to listen':'Radio in the ice · Hold to listen'):
          this.fault?(this.braced?(this.holdTime<.25?'Charging…':this.holdTime<=.9?'Swipe up on cyan or gold':'Release and charge again'):'Fault ahead · Hold, then swipe up'):
          !this.lunar && this.braced && this.current%this.interval>=10 && this.current%this.interval<this.interval-2 ?
            this.holdTime<.25?'Charging…':this.holdTime<=.9?'Swipe up now to leap':'Release and charge again':
          this.ahead.gap?'Swipe up on cyan or gold':
          this.side?(this.lunar?'Crater rim · Look for the next fault':'East face · Gold saves grip on ice'):
          !this.lunar && this.current%this.interval===12?'Hold briefly, then swipe up to leap':
          this.current%this.interval===6?(this.lunar?'Ahead · Ridge or crater rim':'Ahead · Ridge or east face'):'')):'';
      const msg=routeHint || (!this.pro && !this.training ? (a.resting?(this.discovery || a.message()):danger || hint) :
        a.resting?(this.discovery || a.message()):(this.training?'':danger) || limbNote || guide || danger || (
        rad.flaring?'Solar flare · Shelter':this.braced?'Braced':this.feedbackLeft>0 && this.feedback.startsWith('Almost')?this.feedback:
        a.energy<12?'Release to restore stamina':this.ahead.gap?(this.assisted||this.run.flow?'Tap to leap':this.difficulty==='Extreme'?'Swipe up on gold':this.difficulty==='Relaxed'?'Swipe up to leap':'Swipe up on cyan or gold'):
        a.energy<26?'Low stamina · Pause to recover':hint));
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
    this.pixel.resize(w, h);
    this.particles?.resize(this.pixel.size);
    this.target.resize(this.camera,this.pixel.pixelSize);
    this.hud.resize(this.pixel.pixelSize);
  }

  /** Internal resolution and particle budget; the system is rebuilt for a new budget. */
  private setQuality(q:Quality){
    this.pixel.setQuality(q,innerWidth,innerHeight);
    if(this.particles.count!==PARTICLES[q]){
      const old=this.particles;
      this.particles=new Particles(PARTICLES[q]);
      old.object.parent?.add(this.particles.object);
      old.object.removeFromParent();
      old.object.geometry.dispose();
      (old.object.material as THREE.Material).dispose();
      if(this.level) this.particles.reset(this.world.weather.windKmh>0?1350:0,this.world.temperatureC<-5?'snow':'dust');
    }
    this.resize();
  }

  /** ?fps: frame time (mean and worst over half a second), quality and internal size. */
  private meter(elapsed:number){
    if(!this.fps) return;
    this.fpsTime+=elapsed; this.fpsFrames++;
    this.fpsWorst=Math.max(this.fpsWorst,elapsed);
    if(this.fpsTime<.5) return;
    const mean=this.fpsTime*1000/this.fpsFrames;
    this.fps.textContent=mean.toFixed(1)+' ms · '+Math.round(1000/mean)+' fps · worst '+(this.fpsWorst*1000).toFixed(0)+' ms\n'+
      this.pixel.quality+(this.ui.quality==='auto'?' (auto)':'')+' · '+this.pixel.size.x+'×'+this.pixel.size.y+' · '+this.particles.count+' particles';
    this.fpsTime=this.fpsFrames=this.fpsWorst=0;
  }

  private frame(): void {
    const elapsed=this.clock.getDelta();
    const dt = Math.min(elapsed, 0.1);
    this.meter(elapsed);
    this.ui.tick(dt,this.vivid);
    if(this.ui.screen!=='play'){
      this.hud.update(dt,this.vivid,false,1); // every word on every menu wobbles
      this.meterFlow.update(dt,1,0,false,this.vivid);
      if(this.paused || this.ui.screen==='fork' || this.ui.screen==='report' || this.ui.screen==='training') return;
      const film=this.ui.screen==='intro';
      this.launch.update(dt,this.camera.aspect,film?this.ui.intro:-1,this.vivid);
      this.pixel.render(this.launch.scene,this.launch.camera);
      if(film) this.ui.advance(dt);
      return;
    }
    if(this.entry){
      // Leave run clocks, encounters, saves and queued moves untouched.
      if(document.querySelector('.comfort')) return;
      const progress=this.entry.progress(performance.now()/1000);
      if(progress>=1) this.endBriefing();
      else {
        if(this.world.id==='pluto' && this.vivid && this.entry.lampClick(progress)) this.score.play('tick');
        this.drawClimb(0,progress);
        return;
      }
    }
    const menu=!!this.briefing || this.travelling || !this.atlas.canvas.hidden;
    if(menu) this.meterFlow.update(dt,1,0,false,this.vivid);
    const summit=!menu && this.summitTime>=0;
    const showTitle=summit && this.summitTime<1.8;
    if(this.summitTitle.hidden===showTitle) this.summitTitle.hidden=!showTitle;
    this.caption.classList.toggle('summit',summit);
    this.hud.update(dt,this.vivid,!menu && !summit,1);
    if(this.bench && !menu && !this.paused){
      const q=this.bench.add(elapsed);
      if(q){
        this.bench=undefined;
        store('qualityPick',q);
        if(q!==this.pixel.quality) this.setQuality(q);
      }
    }
    this.target.tick(dt,this.vivid);
    if(!this.atlas.canvas.hidden){
      this.atlas.update(dt,this.vivid);
      this.pixel.menu(this.atlas.background,this.camera.aspect,dt,this.vivid);
      return;
    }
    if(this.travelling && this.transit){
      if(this.transit.update(dt,this.camera.aspect)) this.arrive();
      else {
        this.journeyTick-=dt;
        if(this.journeyTick<=0){ // the real distance ticks up, ten times a second
          this.journeyTick=.1;
          const km=Math.round(this.transit.km);
          if(km!==this.journeyKm){
            this.journeyKm=km;
            this.caption.textContent='SOLARIS   /   '+this.worlds[this.destination].world+'\n'+journeyKm(km);
          }
        }
        if(this.transit.caught>this.journeyRings){
          this.journeyRings=this.transit.caught;
          this.score.play('perfect');
          this.hud.fire('gold');
        }
        this.pixel.render(this.transit.scene,this.transit.camera);
      }
      return;
    }
    if (this.briefing) {
      this.briefing.update(this.vivid?dt:0, this.camera);
      this.pixel.render(this.briefing.scene, this.briefing.camera);
      return;
    }
    this.time+=dt;
    const fatigue=1-(this.challenge?.energy??100)/100;
    const stress=Math.min(1,.86*fatigue+.32*Math.abs(this.climate.stress)+.18*this.radiation.load+
      (this.encounter.warning || this.encounter.active ? .35:0));
    this.strain+=(stress-this.strain)*(1-Math.exp(-dt*4));
    this.score.strain=this.strain;
    this.climber.react(this.vivid?this.strain:0,this.vivid?this.climate.stress:0,this.vivid?this.radiation.load:0);
    this.breath.update(dt, this.score.pulse()); // the breath rides the music's beat
    this.climber.expressive=this.vivid;
    this.climber.slowDrop=this.vivid && !!this.falling && !this.falling.final && !this.falling.caught;
    this.climber.update(dt, this.breath.value);
    if(this.contact && !this.climber.busy){
      const {limb,heavy,gold,texture}=this.contact;
      this.contact=undefined;
      this.land(limb,heavy,gold,texture);
    }
    if(this.challenge?.resting) this.climber.rest(this.breath.value);
    if(!this.climber.busy && !this.falling && this.reachDirty) {
      this.updateReach();
      this.reachDirty=false;
    }

    if(this.summitTime<0){
      this.run.tick(dt);
      this.run.assisted ||= this.assisted;
      this.ui.badge([this.line,this.run.badge].filter(Boolean).join(' · '));
      this.score.flow=this.run.streak>=3 || this.run.flow>0;
    }
    this.hazards(dt);
    const audioDanger=this.encounter.warning || !!this.encounter.active || this.radiation.warning ||
      this.radiation.flaring || !!this.challenge?.warning || !!this.falling;
    this.score.mix(this.current/this.last,this.current<this.last && audioDanger,!!this.challenge?.resting);
    if(this.ui.screen!=='play') return;
    if (!this.climber.busy && !this.falling){
      this.save();
      if(this.checkpointChoice()) return;
    }
    if(this.run.queued && !this.climber.busy && !this.falling && !this.reachDirty && this.dragging<0){
      const q=this.run.take()!;
      if(!this.challenge?.resting && this.current<this.last) this.stride(q.swipe,q.timing);
    }
    if (this.daily && this.challenge?.started && this.summitTime < 0) this.daily.time += dt;
    const last = this.last;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) {
      this.summitTime = 0;
      if(this.vivid){
        this.moments.bloom(false);
        this.particles.emit('spark',this.climber.object.position,160,0,7,2.4,5);
      }
      this.daily?.finish(this.world.summitM);
      this.ui.play('none');
      this.score.play('summit');
      this.hud.fire('summit');
      this.story.textContent='';
      this.hint.textContent='';
      this.caption.textContent = this.world.peak + '  /  ' + this.world.summitM.toLocaleString('en-GB') + ' m';
      if(this.challenge) {
        // Time, perfect share, best Flow and score; stars from the world's thresholds.
        // Past the dose budget, the summit is worth two stars at most.
        const stars=this.summitStars;
        const f=this.flow;
        this.caption.textContent+='\n'+f.score.toLocaleString('en-GB')+'  '+'★'.repeat(stars)+'☆'.repeat(3-stars);
        this.summitStats=clock(this.run.seconds)+'  ·  '+Math.round(100*f.perfectShare)+'% perfect  ·  best Flow ×'+f.best;
        this.keepBest(stars);
        if(this.world.radiation) {
          // Its own span: uppercase would turn µSv and mSv into "MSV".
          const dose=document.createElement('span');
          dose.className='unit';
          dose.textContent='  ·  '+this.radiation.label();
          this.caption.append(dose);
        }
      }
      this.summitCaption=this.caption.textContent??'';
      this.caption.textContent='';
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
      if(previous<3 && this.summitTime>=3 && !this.signal.sent && !this.daily && !this.practice) this.receiveSignal();
      if(previous<7 && this.summitTime>=7 && this.filmEnd>7) this.story.textContent='';
      if(previous<this.filmEnd && this.summitTime>=this.filmEnd) this.tellStory();
      else if(this.summitTime>=1.8 && this.summitTime<this.filmEnd) this.hint.textContent='Tap to skip';
    }

    this.drawClimb(dt);
  }

  private drawClimb(dt:number,entryProgress=1){
    const last=this.last;
    // Camera: out from the face, off to one side to open the view across the valley.
    // At the summit it circles.
    const c = this.climber.center;
    if (this.summitTime >= 0) {
      // Swing out wide from the left to show the whole mountain.
      const wide = this.reduced.matches ? 1 : THREE.MathUtils.smootherstep(this.summitTime, 1.7, 11);
      const orbit=this.vivid?Math.min(12,this.summitTime):12;
      const a=.5+.085*Math.sin(orbit*.41)-(.026+.002*this.index)*orbit*wide;
      const pull=this.reveal*this.reveal*(3-2*this.reveal);
      const radius=9+Math.max(pull*41,wide*118);
      this.tmp.set(Math.sin(a)*radius,1.7+Math.max(pull*44,wide*26),Math.cos(a)*radius).add(this.level.summit);
      this.look.copy(this.level.summit);
      this.look.y+=1.26-wide*(19-16*pull);
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 3));
    } else {
      const distance = this.level.globe ? 1.08 : 1;
      // A slow drift, so the frame breathes while it follows.
      if (this.vivid) this.drift += dt;
      const drift = this.drift;
      this.tmp.set(c.x + CAMERA.x*distance + .45*Math.sin(drift*.31), c.y + CAMERA.y + .3*Math.sin(drift*.23),
        c.z + CAMERA.z*distance);
      this.look.copy(c).add(LOOK);
      const wrap=this.side?traverseWidth(this.current,this.last,this.interval):0;
      this.turn+=(wrap-this.turn)*(this.snapCamera || !this.vivid?1:1-Math.exp(-dt*4));
      if(this.turn>.001){
        // Orbit the actual anchors, keeping screen scale stable across the shoulder.
        const yaw=(this.lunar?.74:.58)*this.turn;
        const dx=this.tmp.x-c.x, dz=this.tmp.z-c.z;
        this.tmp.x=c.x+dx*Math.cos(yaw)+dz*Math.sin(yaw);
        this.tmp.z=c.z+dz*Math.cos(yaw)-dx*Math.sin(yaw);
        this.look.x=c.x+LOOK.x*Math.cos(yaw)+LOOK.z*Math.sin(yaw);
        this.look.z=c.z+LOOK.z*Math.cos(yaw)-LOOK.x*Math.sin(yaw);
      }
      // A short glance down the valley while sheltered on a ledge.
      if(this.vivid && this.challenge?.resting){
        const glance=Math.sin(Math.PI*this.challenge.restLeft/this.challenge.rules.restSec);
        this.tmp.y+=glance*3.6;
        this.look.y-=glance*.86;
      }
      this.camLook.lerp(this.look, this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.falling?.final ? 24 : 2.6)));
    }
    this.camPos.lerp(this.tmp, this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.falling?.final ? 24 : 2.2)));
    this.snapCamera = false;
    this.camera.position.copy(this.camPos);
    // Temporary dolly only during locked movement. Never feed it back into
    // the follow camera or use it when a player can pick individual stones.
    if(this.vivid && !this.classic && this.summitTime<0){
      const rest=this.challenge?.resting ? Math.sin(Math.PI*this.challenge.restLeft/this.challenge.rules.restSec) : 0;
      const pull=.22*this.climber.flight+.54*rest-.09*this.climber.plunge;
      this.camera.position.lerp(this.camLook,-pull);
    }
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld();
    this.sun.target.position.copy(c);
    // Bounce light from the snow grazes the face and projects the climber onto it.
    this.sun.position.fromArray(this.world.sky.sun.direction);
    this.sun.position.z = Math.abs(this.sun.position.z) + .37;
    this.sun.position.multiplyScalar(12).add(c);
    const { globe, backdrop } = this.level;
    backdrop.position.copy(this.camPos);
    if (globe) globe.material.uniforms.time.value += dt;

    // Suit ring around the climber.
    this.tmp.copy(c);
    this.camera.worldToLocal(this.tmp);
    this.ring.setHome(this.tmp.x, this.tmp.y, this.tmp.z);
    const a=this.challenge;
    const ready=this.current<last && !this.falling && !this.climber.busy && !a?.resting && !this.reachDirty && this.summitTime<0;
    this.level.stones.shadow(ready && this.encounter.active==='shadow'?this.suggested?.stone.index:-1);
    this.target.sonar(!!this.falling && !this.classic && !this.falling.final && !this.falling.caught && this.gravity<.3);
    // While a limb is dragged, the circle follows the stone it would take.
    const shown=this.dragging>=0 ? this.aim : this.suggested;
    let holdX=-1, holdY=0;
    if((ready || this.dragging>=0) && shown && this.encounter.active!=='shadow'){
      this.target.vivid=this.vivid;
      const p=this.toScreen(shown.stone.pos);
      holdX=p.x; holdY=p.y;
      this.target.draw(p.x,p.y,this.breath,!!a?.warning,dt);
    } else this.target.hide();
    // A soft fill for reachable stones while placing individual limbs.
    this.level.stones.rings.visible=ready && this.classic || this.dragging>=0;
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
    {
      const gust = this.encounter.force ? .5+.5*progress : a?.gust ? 1 : a?.warning ? .83 : .22;
      this.windDrift+=dt*(this.world.weather.windKmh+
        progress*gust*gust*(this.world.weather.gustKmh-this.world.weather.windKmh))/12;
      this.emitHazards(dt,c);
      this.particles.update(this.vivid?dt:0,this.gravity,c,this.windDrift,
        !this.vivid?0:this.encounter.force||a?.gust?1:a?.warning?660/1350:220/1350);
    }
    cliffWindow(this.level.cliff,c.y,58,48);
    this.level.plain.update(this.vivid?dt:0);
    this.level.poster.uniforms.hazeTime.value+=this.vivid?dt:0;
    if(this.vivid && this.summitTime<0){
      this.echoes.update(this.climber.object,dt,this.climber.leaping);
    } else this.echoes.reset();
    const e=this.encounter;
    const preset=this.preview??trips[this.world.id];
    // The trip builds with the route; a hazard's warning spikes the world's own effect.
    const omen=Math.max(e.omen,a?.omen ?? -1);
    const lift=this.lift.update(dt,tripLift(this.flow.tier));
    this.meterFlow.update(dt,this.flow.tier,this.flow.count,!this.entry && this.ui.screen==='play' && this.summitTime<0 && !this.briefing,this.vivid);
    if(!this.entry) this.trip.update(dt,{progress,flow:this.run.flow,lift,resting:!!a?.resting,summit:this.summitTime>=0,
      breath:b.value,omen:this.vivid?omen:-1,full:this.fullPsych});
    this.stageTick.update(!this.entry && this.ui.screen==='play' && this.summitTime<0,this.trip.stage,this.trip.changes,this.vivid);
    // Full-screen flashes pass a gate: never more than three a second. The Moon's
    // shadow is preceded by one negative flash, its own warning.
    const now=performance.now()/1000;
    const warnFlash=this.vivid && preset.shader==='phosphor_solarize' && e.warning && e.event?.kind==='shadow' && omen>.55 && omen<.67;
    const inverted=this.inversion.update(e.active==='shadow' || warnFlash,now,this.flashGate);
    const ray=e.active==='ray';
    if(ray && !this.rayOn){ this.rayOn=true; this.rayLit=this.vivid && this.flashGate.allow(now); }
    if(!ray) this.rayOn=this.rayLit=false;
    // The trip clears round the climber and the next hold.
    const me=this.toScreen(c);
    this.pixel.focus(me.x,me.y,holdX,holdY,innerWidth,innerHeight,this.camera.position.distanceTo(c));
    const resting=!!a?.resting;
    if(resting && !this.restSeen && this.vivid) this.moments.exhale();
    this.restSeen=resting;
    this.moments.update(dt);
    this.pixel.moments(this.moments);
    if(this.entry) this.pixel.entry(preset,entryProgress,!this.vivid);
    if(!this.entry && this.summitTime<0) this.signal.update(dt,progress);
    const age=this.summitTime>=0 ? this.summitTime-2 : this.signal.age;
    const home=this.level.field && this.page>=4 ? (this.vivid && this.page===4?this.reveal:1) : 0;
    this.pixel.skyEvent(this.vivid?age:-1, this.vivid?Math.sin(this.signal.memory*Math.PI/3):0,home);
    this.pixel.climb(this.level.scene,this.camera,preset,this.trip,
      this.vivid?dt:0,this.vivid?b.value:.5,this.vivid?(e.force?.45+.55*progress:a?.gust?1:0):0,
      inverted,this.rayLit?Math.min(1,e.remaining*5):0);
    if(!this.practice && !this.daily && this.summitTime>=this.filmEnd && !(this.level.field && this.page>=4) && this.card.hidden){
      this.card.download='Ascent-Solaris-'+this.world.id+'.png';
      this.card.href=postcard(this.pixel.renderer.domElement,this.world,this.challenge && this.summitStars);
      this.card.hidden=false;
    }
  }
}
