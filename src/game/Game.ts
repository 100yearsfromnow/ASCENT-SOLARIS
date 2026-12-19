import { Atlas } from '../ui/Atlas';
import { Transit } from '../fx/Transit';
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
  private readonly atlas: Atlas;
  private transit?: Transit;
  private travelling=false;
  private readonly flags=new Set<string>();
  private readonly levels = new Map<string, ReturnType<typeof buildLevel>>();
  private level!: ReturnType<typeof buildLevel>;
  private index = 0;
  private get world() { return this.worlds[this.index]; }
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
  private queued = false;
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
    new Touch(this.pixel.renderer.domElement, () => this.tap());

    window.addEventListener('resize', () => this.resize());
    this.resize();
    let active = location.hash.slice(1);
    try { active ||= localStorage.getItem('solaris:active') ?? ''; } catch { /* Private mode */ }
    if(active==='atlas') this.openAtlas();
    else this.enter(Math.max(0,worlds.findIndex(w => w.id === active)),true);
    if (import.meta.env.DEV) Object.assign(window, { game: this }); // for testing in a browser
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  private save(): void {
    if (this.saved===this.current) return;
    this.saved=this.current;
    if(this.current===this.holds.length-1) this.flags.add(this.world.id);
    try {
      localStorage.setItem('solaris:active',this.world.id);
      localStorage.setItem('solaris:route1:'+this.world.id,String(this.current));
      if (this.current===this.holds.length-1) localStorage.setItem('solaris:flag:'+this.world.id,'1');
    } catch { /* The game still runs if storage is disabled. */ }
  }

  private altitude(): string {
    const metres = Math.round(this.world.summitM*this.current/(this.holds.length-1));
    return metres.toLocaleString('en-GB')+' / '+this.world.summitM.toLocaleString('en-GB')+' m';
  }

  private enter(index: number, resume=false): void {
    this.index = index;
    const world = this.world;
    this.level = this.levels.get(world.id) ?? buildLevel(world);
    this.levels.set(world.id, this.level);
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
    this.queued = false;
    this.story.textContent=this.current===0 ? world.opening : '';
    this.hint.textContent = 'Tap anywhere to climb';
    this.caption.textContent = world.world + '  /  ' + world.peak;
    if(this.current) this.caption.textContent += '\n'+this.altitude();
    this.save();
    this.summitTime = -1;
    this.climber.hangAt(this.holds[this.current]);
    this.level.route.show(this.current, REACH);
    this.snapCamera = true;
  }

  private openAtlas(): void {
    this.caption.textContent=this.hint.textContent=this.story.textContent='';
    this.atlas.show(this.flags,this.next);
  }

  private arrive(): void {
    this.travelling=false;
    this.enter(this.next,location.hash==='#atlas');
    if(location.hash==='#atlas') history.replaceState(null,'',location.pathname+location.search);
  }

  private tap(): void {
    if(!this.atlas.canvas.hidden){
      this.atlas.canvas.hidden=true;
      this.transit ??= new Transit();
      this.transit.begin(this.next===1);
      this.travelling=true;
      this.caption.textContent='SOLARIS   /   '+ this.worlds[this.next].world;
      this.hint.textContent='Tap to skip';
      return;
    }
    if(this.travelling) {
      if(this.transit?.skippable) this.arrive();
      return;
    }
    if (this.summitTime >= 0) {
      if (this.summitTime < 1.8) return;
      if (++this.page < this.world.ending.length) this.tellStory();
      else this.openAtlas();
      return;
    }
    if (this.current === this.holds.length - 1) return;
    if (this.climber.busy) {
      // Accept one early tap without allowing a long chain of unattended moves.
      this.queued = true;
      return;
    }
    this.advance();
  }

  private tellStory(): void {
    this.story.textContent=this.world.ending[this.page];
    const more = this.page+1 < this.world.ending.length;
    this.hint.textContent=more ? 'Tap to continue' : 'Tap for solar atlas';
  }

  private advance(): void {
    this.story.textContent = '';
    this.hint.textContent = '';
    const from = this.holds[this.current];
    const next = this.holds[++this.current];
    this.caption.textContent=this.altitude();
    const distance = from.hand.distanceTo(next.hand);
    const leap = distance > REACH;
    const flight = .8 * Math.sqrt(2 * distance / this.world.gravity);
    // The breath rewards good timing with a quicker reach. Every tap still works.
    const seconds = leap ? THREE.MathUtils.clamp(flight, .35, 2.5) : this.breath.onBreath ? .30 : .40;
    this.climber.move(next, leap ? 'leap' : 'reach', seconds);
    this.level.route.show(this.current, REACH);
    this.ring.steady();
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
    this.breath.update(dt);
    this.climber.update(dt, this.breath.value);

    if (!this.climber.busy) this.save();
    if (this.queued && !this.climber.busy) {
      this.queued = false;
      this.advance();
    }
    const last = this.holds.length - 1;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) {
      this.summitTime = 0;
      this.story.textContent='';
      this.hint.textContent='';
      this.caption.textContent = this.world.peak + '  /  ' + this.world.summitM.toLocaleString('en-GB') + ' m';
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
      const distance = this.level.globe ? 1.15 : 1;
      this.tmp.set(c.x + 7.65*distance, c.y + 1.55, c.z + 3.18*distance);
      this.look.set(c.x + .036, c.y + 1.32, c.z - .09); // a little above, so the next holds are in view
      this.camLook.lerp(this.look, this.snapCamera ? 1 : 1 - Math.exp(-dt * 4));
    }
    this.camPos.lerp(this.tmp, this.snapCamera ? 1 : 1 - Math.exp(-dt * 4));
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
    this.ring.update(dt, this.breath);

    const progress=THREE.MathUtils.clamp((c.y-this.holds[0].hand.y)/(this.level.summit.y-this.holds[0].hand.y),0,1);
    const valleyDrop=globe ? 80+68*progress : -22+66*progress;
    this.level.landscape.position.set(0,c.y-valleyDrop,c.z*.72);
    // Altitude changes the view continuously, with clear air near the summit.
    if (ice) {
      const gust = .5+.5*Math.sin(ice.material.uniforms.time.value*.72);
      ice.material.uniforms.wind.value+=dt*(this.world.weather.windKmh+
        progress*gust*gust*(this.world.weather.gustKmh-this.world.weather.windKmh))/12;
    }
    cliffWindow(this.level.cliff,c.y,27,22);
    this.pixel.render(this.level.scene, this.camera);
  }
}
