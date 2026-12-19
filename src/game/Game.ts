import * as THREE from 'three';
import { Target } from '../ui/Target';
import { postcard } from '../ui/Postcard';
import { Score } from '../audio/Score';
import { Ascent, type Risk } from '../hazards/Ascent';
import { Atlas } from '../ui/Atlas';
import { Menu, type Choice } from '../ui/Menu';
import { Iris } from '../ui/Iris';
import { Tape } from '../ui/Tape';
import { Transit } from '../fx/Transit';
import { Turntable } from '../fx/Turntable';
import { Daily, share } from './Daily';
import { logo } from '../ui/brand';
import { cliffWindow } from '../worlds/Mountain';
import { Climber } from '../climber/Climber';
import { PixelRenderer } from '../fx/PixelRenderer';
import { Touch } from '../input/Touch';
import { Breath } from '../suit/Breath';
import { SuitRing, iconImage } from '../suit/SuitRing';
import { buildLevel } from '../worlds/Level';
import { HANDS_ABOVE, body, stance, type Stone } from '../worlds/Route';
import type { StoneKind, World } from '../worlds/World';
import { Reach, type Move } from '../climber/Reach';
import { Climate } from '../hazards/Climate';
import { Radiation } from '../hazards/Radiation';
import { Event, type Icon } from '../hazards/Events';
import { Flashes } from '../fx/Flashes';
import { geyserPlume, lavaCurtain, suitLamp, sunGlare } from '../fx/Danger';

/** How hard each kind of stone is to hold. */
const GRIP: Record<StoneKind, number> = { jug: .75, edge: 1, crimp: 1.35, sloper: 1.25, ice: 1.15, brittle: 1, ledge: .8, summit: .5 };
const CAMERA = new THREE.Vector3(3.9, 1.05, 5.3); // from the climber, on the wall's open side
const DIM = new THREE.Color(0x9fc3d4), CYAN = new THREE.Color(0x7fe8f0), GOLD = new THREE.Color(0xffdf81);
const DUST = new THREE.Color(0xd8986e);
// Saves. Route and stats keys changed with the one-tap climb: older saves start the climb again.
const KEY = { route: 'solaris:route3:', stats: 'solaris:stats3:', dose: 'solaris:dose3:', flag: 'solaris:flag:', stars: 'solaris:stars:' };

type Screen = 'menu' | 'brief' | 'climb' | 'passport' | 'transit' | 'result';

function store(key: string, value?: string): string | null {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch { /* The game still runs if storage is disabled. */ }
  return null;
}

export class Game {
  // On-screen elements: the few there are.
  private readonly caption = document.createElement('div');
  private readonly hint = document.createElement('div');
  private readonly story = document.createElement('div');
  private readonly danger = document.createElement('div');
  private readonly back = document.createElement('button');
  private readonly card = document.createElement('a');
  private readonly shareButton = document.createElement('button');
  private readonly menu: Menu;
  private readonly atlas: Atlas;
  private readonly iris: Iris;
  private readonly tape: Tape;
  private readonly target: Target;
  private readonly logo: HTMLImageElement;
  private readonly score: Score;

  // The 3D side.
  private readonly pixel: PixelRenderer;
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2000);
  private readonly sun = new THREE.DirectionalLight();
  private readonly clock = new THREE.Clock();
  private readonly breath = new Breath();
  private readonly ring = new SuitRing();
  private readonly climber = new Climber();
  private readonly flashes = new Flashes();
  private readonly lamp = suitLamp();
  private readonly lava = lavaCurtain();
  private readonly glare = sunGlare();
  private readonly plume = geyserPlume();
  private transit?: Transit;
  private briefing?: Turntable;

  // Where we are.
  private screen: Screen = 'menu';
  private index = 0;
  private daily?: Daily; // today's Daily Summit, while climbing it
  private result?: Daily; // a finished Daily Summit, while showing its result
  private readonly flags = new Set<string>();
  private readonly stars = new Map<string, number>();
  private level!: ReturnType<typeof buildLevel>;
  private levelKey = '';
  private challenge!: Ascent;
  private reach!: Reach;
  private climate!: Climate;
  private radiation!: Radiation;
  private event?: Event;

  // The climb.
  /** The stone under each limb: left hand, right hand, left foot, right foot. */
  private grips = [0, 0, 0, 0];
  /** The hand on the last stone tapped: 0 left, 1 right. */
  private lead = 0;
  private current = 0; // the boots' row
  private suggested?: Move;
  private reachDirty = true;
  private readonly ringStones: Stone[] = [];
  private readonly ringFeet: boolean[] = [];
  private readonly ringLeap: boolean[] = [];
  private falling?: { row: number; checkpoint: number; caught: boolean; final: boolean; reason: Risk; since: number };
  private best = 0; // the highest row reached on this climb, for the Daily grid
  private cleanRow = true; // every move since then was gold
  private summitTime = -1; // seconds since the summit, or -1 while climbing
  private page = 0;
  private saved = -1;
  private feedback = '';
  private feedbackLeft = 0;
  private dust = 0; // 0..1: how thick the dust storm is
  private snapCamera = true;

  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly broken = (i: number) => this.level.stones.isBroken(i);

  private get world(): World { return this.daily?.world ?? this.worlds[this.index]; }
  private get route() { return this.level.route; }
  private get last() { return this.level.route.last; }

  constructor(private readonly container: HTMLElement, private readonly worlds: World[]) {
    this.pixel = new PixelRenderer(container);
    this.score = new Score(container);
    this.target = new Target(container);
    this.tape = new Tape(container);
    for (const [el, name] of [[this.story, 'story'], [this.caption, 'caption'], [this.hint, 'hint'], [this.danger, 'danger']] as const) {
      el.className = name;
      container.appendChild(el);
    }
    this.hint.setAttribute('role', 'status');
    this.card.className = 'card';
    this.card.textContent = 'Save postcard ↓';
    this.card.hidden = true;
    this.shareButton.className = 'card share';
    this.shareButton.hidden = true;
    this.shareButton.textContent = 'Share result';
    this.shareButton.onclick = async () => {
      const d = this.result ?? this.daily;
      if (!d?.done) return;
      if (await share(d.shareText())) {
        this.shareButton.textContent = 'Copied  ✓';
        setTimeout(() => { this.shareButton.textContent = 'Share result'; }, 1600);
      }
    };
    this.back.className = 'back';
    this.back.setAttribute('aria-label', 'Menu');
    this.back.textContent = '‹';
    this.back.hidden = true;
    this.back.onclick = () => { this.score.unlock(); this.toMenu(); };
    container.append(this.card, this.shareButton, this.back);
    this.logo = logo(container);
    this.atlas = new Atlas(container, this.logo);
    this.menu = new Menu(container);
    this.iris = new Iris(container);

    for (const w of worlds) {
      if (store(KEY.flag + w.id)) this.flags.add(w.id);
      const s = Number(store(KEY.stars + w.id));
      if (s) this.stars.set(w.id, s);
    }
    this.pixel.renderer.shadowMap.enabled = true;
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, {left: -4, right: 4, top: 4, bottom: -4, near: .1, far: 32});
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -.0006;
    this.camera.add(this.ring.object, this.flashes.object);
    new Touch(this.pixel.renderer.domElement, (x, y) => this.tap(x, y));
    window.addEventListener('pagehide', () => {
      if (this.screen === 'climb' && !this.climber.busy && !this.falling) { this.saved = -1; this.save(); }
    });
    window.addEventListener('resize', () => this.resize());
    this.resize();

    // #daily opens today's Daily Summit, #passport the passport, #<world id> that world's briefing.
    const hash = location.hash.slice(1);
    const linked = worlds.findIndex(w => w.id === hash);
    if (hash === 'daily') this.openDaily();
    else if (hash === 'passport' || hash === 'atlas') this.openPassport(false);
    else if (linked >= 0) this.enter(linked, true);
    else this.showMenu();
    if (import.meta.env.DEV) Object.assign(window, { game: this }); // for testing in a browser
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------- Progress ----------

  private unlocked(i: number): boolean {
    return i === 0 || this.flags.has(this.worlds[i].id) || this.flags.has(this.worlds[i - 1].id);
  }

  /** The world to carry on with: the last one played if it's unfinished, else the first without a flag. */
  private get frontier(): number {
    const active = this.worlds.findIndex(w => w.id === store('solaris:active'));
    if (active >= 0 && this.unlocked(active) && !this.flags.has(this.worlds[active].id)) return active;
    const open = this.worlds.findIndex(w => !this.flags.has(w.id));
    return open < 0 ? this.worlds.length - 1 : open;
  }

  private save(): void {
    if (this.saved === this.current) return;
    this.saved = this.current;
    if (this.daily) return; // the Daily Summit never touches the expedition's save
    const id = this.world.id;
    store(KEY.stats + id, this.challenge.snapshot());
    store('solaris:active', id);
    store(KEY.route + id, String(this.current === this.last ? 0 : this.current));
    store(KEY.dose + id, this.radiation.dose.toFixed(3));
  }

  // ---------- Screens ----------

  /** Hide everything that belongs to one screen. */
  private clear(): void {
    this.caption.textContent = this.story.textContent = this.hint.textContent = '';
    this.danger.replaceChildren();
    this.card.hidden = this.shareButton.hidden = true;
    this.menu.hide();
    this.atlas.hide();
    this.tape.hide();
    this.target.hide();
    this.brand(false);
    this.back.hidden = true;
  }

  /** The logo above the caption, on the briefing. */
  private brand(on: boolean): void {
    this.logo.hidden = !on;
    this.logo.removeAttribute('style'); // the passport places it by hand
    this.container.classList.toggle('branded', on);
  }

  private spin(world: World, progress: number): void {
    this.briefing?.dispose();
    this.briefing = new Turntable(world, progress);
  }

  private toMenu(): void {
    if (this.screen === 'climb' && !this.falling && !this.climber.busy) { this.saved = -1; this.save(); }
    this.iris.wipe(() => this.showMenu());
  }

  private showMenu(): void {
    this.clear();
    this.screen = 'menu';
    this.daily = this.result = undefined;
    this.travelling = false;
    const next = this.frontier, w = this.worlds[next];
    this.spin(w, this.flags.has(w.id) ? 1 : 0);
    const started = this.flags.size > 0 || !!store(KEY.route + w.id);
    const today = new Daily(this.worlds);
    const choices: Choice[] = [
      { label: this.flags.size === this.worlds.length ? 'Expedition complete' : started ? 'Continue' : 'Begin the expedition',
        note: this.flags.size === this.worlds.length ? 'Climb any world again' : w.world + '  ·  ' + w.peak, primary: true,
        action: () => this.flags.size === this.worlds.length ? this.iris.wipe(() => this.openPassport(false)) : this.iris.wipe(() => this.enter(next, true)) },
      { label: 'Daily Summit #' + today.number + (today.done ? '  ✓' : ''), note: today.world.world + '  ·  the same climb for everyone',
        action: () => this.iris.wipe(() => this.openDaily()) },
      { label: 'Passport', note: this.flags.size + ' / ' + this.worlds.length + ' flags',
        action: () => this.iris.wipe(() => this.openPassport(false)) },
    ];
    this.menu.show(choices, 'Tap a lit stone when the ring glows');
  }

  /** Get a world ready to climb: its mountain, route, hazards and the climber on the rock. */
  private enter(index: number, resume = false, daily?: Daily): void {
    this.clear();
    this.daily = daily;
    this.result = undefined;
    this.index = index;
    const world = this.world;
    this.score.mode = world.sky.ground === 'plains' ? 'moon' : 'earth';
    this.score.reset();
    this.falling = undefined;
    this.climber.gripping = false;
    this.load(world);
    this.reach = new Reach(this.route, world.gravity);
    this.climate = new Climate(world);
    this.radiation = new Radiation(world);
    this.event = world.danger.event ? new Event(world.danger.event) : undefined;
    this.page = 0;
    this.saved = -1;
    this.current = 0;
    this.ring.object.visible = true;
    if (resume && !daily) {
      const step = Number(store(KEY.route + world.id));
      if (Number.isInteger(step) && step > 0 && step < this.last) this.current = step;
    }
    if (location.hash && location.hash !== '#daily') history.replaceState(null, '', location.pathname + location.search);
    this.challenge = new Ascent(world.hazard, world.summitM, this.last);
    if (daily) this.current = daily.startStep(this.last, world.hazard.checkpointSteps);
    this.challenge.resume(this.current, this.current && !daily ? store(KEY.stats + world.id) : null);
    if (this.current && !daily) this.radiation.dose = Math.max(0, Number(store(KEY.dose + world.id)) || 0);
    if (this.current) this.challenge.energy = Math.max(12, this.challenge.energy); // a safe start after resuming
    this.climate.at(this.metres());
    this.event?.place(this.current);
    this.best = this.current;
    this.cleanRow = true;
    this.feedbackLeft = 0;
    this.summitTime = -1;
    this.setStance(this.current);
    this.snapCamera = true;
    if (!daily) this.save();
    this.brief();
  }

  /** Build (or reuse) the world's level and move the shared objects into it. */
  private load(world: World): void {
    const key = world.id + ':' + world.terrain.seed; // a Daily Summit has its own seed
    if (key !== this.levelKey) {
      if (this.level) {
        this.level.scene.remove(this.camera, this.climber.object, this.sun, this.sun.target, this.lava, this.glare, this.plume);
        this.level.dispose(); // one mountain in memory at a time
      }
      this.level = buildLevel(world);
      this.levelKey = key;
    }
    const scene = this.level.scene;
    scene.add(this.camera, this.climber.object, this.sun, this.sun.target, this.lava, this.glare, this.plume);
    this.sun.color.set(world.sky.sun.color);
    this.sun.intensity = world.sky.sun.intensity;
    this.lava.visible = this.plume.visible = false;
    this.glare.visible = world.danger.event?.kind === 'sunline';
    if (world.danger.icon === 'dark') this.climber.object.add(this.lamp);
    else this.climber.object.remove(this.lamp);
    this.level.flag.object.visible = false;
    this.level.stones.reset();
  }

  /** The spinning model of the peak, the story so far and what this world will throw at you. */
  private brief(): void {
    this.screen = 'brief';
    const w = this.world;
    this.spin(w, this.current / this.last);
    this.brand(true);
    this.back.hidden = false;
    const g = w.gravity / 9.81;
    this.caption.textContent = (this.daily ? 'Daily Summit #' + this.daily.number : w.chapter) + '\n' + w.world + '  /  ' + w.peak + '\n';
    // Its own span: uppercase would turn "g" into "G".
    const stats = document.createElement('span');
    stats.className = 'unit';
    stats.textContent = w.summitM.toLocaleString('en-GB') + ' m  ·  ' + (g < .1 ? g.toFixed(3) : g.toFixed(2)) + ' g  ·  ' + this.climate.label();
    this.caption.append(stats);
    this.story.textContent = this.daily ? 'The last pitch of ' + w.peak + '. Scored once a day.' :
      this.current ? 'Carry on from ' + Math.round(this.metres()).toLocaleString('en-GB') + ' m.' : w.opening;
    this.danger.replaceChildren(icon(w.danger.icon), document.createTextNode(w.danger.line));
    this.hint.textContent = this.current ? 'Tap to carry on' : 'Tap to climb';
  }

  private beginClimb(): void {
    this.iris.wipe(() => {
      this.clear();
      this.screen = 'climb';
      this.briefing?.dispose();
      this.briefing = undefined;
      this.back.hidden = false;
      this.caption.textContent = this.altitude();
      this.hint.textContent = 'Tap a lit stone when the ring glows';
      this.snapCamera = true;
    });
  }

  /** Today's Daily Summit: climb it, or see today's result if it's done. */
  private openDaily(): void {
    const today = new Daily(this.worlds);
    if (!today.done) { this.enter(today.base, false, today); return; }
    this.clear();
    this.screen = 'result';
    this.daily = undefined;
    this.result = today;
    this.spin(today.world, 1);
    this.back.hidden = false;
    this.shareButton.hidden = false;
    this.caption.textContent = 'Daily Summit #' + today.number + '  ✓\n' + today.world.peak;
    this.story.textContent = today.summary();
    this.hint.textContent = 'Next summit in ' + Daily.nextIn();
  }

  /** The passport; `launch` offers the flight to the next world. */
  private openPassport(launch: boolean): void {
    this.clear();
    this.screen = 'passport';
    this.back.hidden = false;
    const next = Math.min(this.worlds.length - 1, this.index + 1);
    const go = launch && this.index + 1 < this.worlds.length;
    this.atlas.show(this.worlds, this.flags, this.stars, go ? next : this.frontier, go);
  }

  private travelling = false;
  private launch(): void {
    this.clear();
    this.screen = 'transit';
    const to = this.worlds[this.index + 1];
    this.transit ??= new Transit();
    this.transit.begin(to);
    this.travelling = true;
    this.score.mode = 'flight';
    this.score.play('launch');
    this.caption.textContent = 'Rover  /  ' + this.world.world + '  →  ' + to.world;
    this.hint.textContent = 'Tap to skip';
  }

  private arrive(): void {
    this.travelling = false;
    this.score.play('arrive');
    this.iris.wipe(() => this.enter(this.index + 1, true));
  }

  // ---------- Input ----------

  private tap(x: number, y: number): void {
    this.score.unlock();
    if (this.iris.busy) return;
    switch (this.screen) {
      case 'menu': return;
      case 'result': this.toMenu(); return;
      case 'brief': this.beginClimb(); return;
      case 'transit': if (this.transit?.skippable) this.arrive(); return;
      case 'passport': {
        const pick = this.atlas.hit(x, y);
        if (pick === 'launch') this.launch();
        else if (pick) this.iris.wipe(() => this.enter(pick.world, true));
        return;
      }
    }
    this.climbTap(x, y);
  }

  private climbTap(x: number, y: number): void {
    if (this.summitTime >= 0) {
      if (this.summitTime < 1.8) return;
      if (this.daily) { this.toMenu(); return; }
      if (++this.page < this.world.ending.length) this.tellStory();
      else this.iris.wipe(() => this.openPassport(true));
      return;
    }
    if (this.falling) {
      // A rescue tap lands anywhere, on the breath.
      if (this.falling.final || this.falling.caught || this.falling.since < .3) return;
      if (this.breath.open) {
        this.falling.caught = true;
        this.score.play('catch');
        this.hint.textContent = 'Caught!';
      } else {
        this.target.miss();
        this.hint.textContent = 'Wait for the breath  ·  then grab';
      }
      return;
    }
    const a = this.challenge;
    if (a.resting || this.current === this.last || this.climber.busy || this.reachDirty) return;
    const move = this.pickAt(x, y);
    const gust = this.event?.kind === 'gust' && this.event.active;
    if (!move || (!this.breath.open && !gust)) {
      this.target.miss();
      this.feedback = move ? 'Wait for the bright ring' : 'Tap a lit stone';
      this.feedbackLeft = .8;
      this.score.play('miss');
      if (a.started && !a.brittle) {
        a.energy = Math.max(1, a.energy - 3);
        a.idle = 0;
      }
      return;
    }
    this.feedbackLeft = 0;
    this.target.hide();
    this.advance(move);
  }

  /** Screen position of a point, in CSS pixels, into `tmp`. */
  private toScreen(p: THREE.Vector3): THREE.Vector3 {
    this.tmp.copy(p).project(this.camera);
    return this.tmp.set((1 + this.tmp.x) * innerWidth / 2, (1 - this.tmp.y) * innerHeight / 2, 0);
  }

  private get tapRadius(): number {
    return 1.15 * Math.max(29, Math.min(41, innerWidth * .087));
  }

  /** The move meant by a tap: the nearest stone in reach under the finger. */
  private pickAt(x: number, y: number): Move | undefined {
    let best: Move | undefined, distance = this.tapRadius;
    for (const m of this.reach.moves) {
      if (this.hidden(m)) continue;
      const p = this.toScreen(m.stone.pos);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < distance) { distance = d; best = m; }
    }
    return best;
  }

  /** In a dust storm, only the suggested stone can be seen. */
  private hidden(m: Move): boolean {
    return this.event?.kind === 'dust' && this.event.alert && m.stone !== this.suggested?.stone;
  }

  // ---------- The climb ----------

  private metres(row = this.current): number {
    return this.world.summitM * row / this.last;
  }

  /** Altitude and, on the line below, the temperature (and wind chill). */
  private altitude(): string {
    return Math.round(this.metres()).toLocaleString('en-GB') + ' / ' + this.world.summitM.toLocaleString('en-GB') + ' m\n' + this.climate.label();
  }

  private stanceAt(row: number): THREE.Vector3[] {
    return stance(this.route, row).map(i => this.route.stones[i].pos);
  }

  /** Stand relaxed with the boots on a row. */
  private setStance(row: number): void {
    this.grips = stance(this.route, row);
    this.lead = 0;
    this.climber.setStance(this.grips.map(i => this.route.stones[i].pos));
    this.reachDirty = true;
  }

  private get handsX(): number {
    const s = this.route.stones;
    return (s[this.grips[0]].pos.x + s[this.grips[1]].pos.x) / 2;
  }

  /** Which side of the line a stone is on: -1 left, 1 right. */
  private lane(stone: Stone): number {
    return stone.pos.x < this.route.spine[Math.min(stone.row, this.last - 1)] ? -1 : 1;
  }

  /** About to be dangerous: on the side the lava will burst, or over the vent. */
  private readonly risky = (s: Stone): boolean => {
    const e = this.event;
    if (!e?.alert) return s.kind === 'brittle';
    if (e.kind === 'lava') return this.lane(s) === e.target;
    if (e.kind === 'geyser') return s.index === e.target;
    return s.kind === 'brittle';
  };

  /** Recompute the stones in reach, the suggested one and the rings. */
  private updateReach(): void {
    const every = this.world.hazard.checkpointSteps;
    this.reach.update(this.current, this.handsX, Math.min(this.last, this.current - this.current % every + every), this.broken);
    this.suggested = this.reach.suggest(this.handsX, this.risky);
    let n = 0;
    for (const m of this.reach.moves) {
      if (m.stone === this.suggested?.stone || this.hidden(m)) continue;
      this.ringStones[n] = m.stone;
      this.ringFeet[n] = false;
      this.ringLeap[n] = m.leap;
      n++;
    }
    this.level.stones.mark(this.ringStones, this.ringFeet, this.ringLeap, n);
  }

  /**
   * Climb to a stone: the hands take it and the boots follow. Small, slick or
   * far stones cost more; ice, numb hands, rain and sweaty slopers hold only
   * with gold timing; a leap must be gold; in near-zero gravity, so must a long reach.
   */
  private advance(move: Move, beat = this.breath.onBreath): void {
    this.story.textContent = '';
    const {stone, rows, leap} = move;
    const c = this.climate, e = this.event, a = this.challenge;
    if (e?.kind === 'gust' && e.active) { this.fall('gust'); return; }
    if (e?.active && e.kind === 'lava' && this.lane(stone) === e.target) { this.fall('burn'); return; }
    if (e?.active && e.kind === 'geyser' && stone.index === e.target) { this.fall('geyser'); return; }
    const risk = a.attempt(beat, rows, leap, GRIP[stone.kind] * c.cost * this.radiation.cost);
    if (risk) { this.fall(risk); return; }
    if (leap && !beat) { this.fall('slip'); return; }
    if (this.world.gravity < .5 && rows > 1 && !beat) { this.fall('launch'); return; }
    const wet = e?.kind === 'rain' && e.active;
    const slick = stone.kind === 'ice' || wet || c.numb || (stone.kind === 'sloper' && c.temperature > 15);
    if (slick && !beat) {
      this.climber.reach(this.lane(stone) < 0 ? 0 : 1, stone.pos, 'slip', .55);
      this.score.groove(false);
      this.score.play('miss');
      this.feedback = wet ? 'Wet stone  ·  Grip it on gold' : stone.kind === 'ice' ? 'Ice  ·  Grip it on gold' :
        c.numb ? (c.stress < 0 ? 'Numb hands  ·  Grip on gold' : 'Suit overheating  ·  Grip on gold') : 'Wet sloper  ·  Grip it on gold';
      this.feedbackLeft = 1.6;
      this.cleanRow = false;
      return;
    }
    const from = this.route.stones[this.grips[this.lead]].pos;
    // The other hand and the boots keep off broken stones and an erupting vent.
    const vent = e?.kind === 'geyser' && e.alert ? e.target : -1;
    this.grips = body(this.route, stone, i => i === vent || this.broken(i));
    this.lead = this.grips[0] === stone.index ? 0 : 1;
    this.reachDirty = true;
    this.current = stone.kind === 'summit' ? this.last : Math.max(0, stone.row - HANDS_ABOVE);
    if (!beat) this.cleanRow = false;
    if (this.current > this.best) {
      for (; this.best < this.current; this.best++) this.daily?.move(this.best + 1, this.cleanRow);
      this.cleanRow = true;
    }
    c.moved();
    this.caption.textContent = this.altitude();
    this.score.groove(beat);
    this.score.play(leap ? 'jump' : beat ? 'perfect' : 'grab');
    // Timed gold leaps restore enough energy for another move.
    if (leap) a.energy = Math.min(100, a.energy + 8);
    const flight = .8 * Math.sqrt(2 * from.distanceTo(stone.pos) / this.world.gravity);
    const seconds = leap ? THREE.MathUtils.clamp(flight, .4, 2.6) : (beat ? .42 : .5) + (rows > 1 ? .12 : 0);
    this.climber.climb(this.grips.map(i => this.route.stones[i].pos), this.lead, leap ? 'leap' : 'reach', seconds);
    if (a.moves === 1 && this.index === 0 && !this.daily) { this.feedback = 'Gold ring  ·  perfect timing, less effort'; this.feedbackLeft = 3; }
    this.ring.steady();
  }

  /** Rows the body slides per second in a fall: slow in low gravity. */
  private get slide(): number {
    return THREE.MathUtils.clamp(7 * Math.sqrt(this.world.gravity / 9.81), .55, 7);
  }

  private fall(reason: Risk): void {
    const a = this.challenge;
    this.target.hide();
    this.climber.gripping = false;
    this.feedbackLeft = 0;
    a.falls++;
    this.daily?.fall(this.current + 1);
    if (reason === 'crumble') for (const i of this.grips) if (this.route.stones[i].kind === 'brittle') this.level.stones.crack(i, 1);
    const checkpoint = a.checkpoint;
    // Exhaustion and dawn take you back to the ledge; anything else, grab the wall on the way down.
    const final = reason === 'exhausted' || reason === 'sun' || this.current <= checkpoint;
    this.falling = {row: this.current, checkpoint, caught: false, final, reason, since: 0};
    this.score.play('fall');
    if (reason === 'crumble') this.score.play('break');
    const why: Record<Risk, string> = {
      gust: 'Blown off', crumble: 'Stone crumbled', exhausted: 'Exhausted', slip: 'Leap missed', burn: 'Lava',
      geyser: 'Geyser', sun: 'Caught by the dawn', launch: 'Pushed too hard',
    };
    this.hint.textContent = why[reason] + '  ·  ' + (final ? 'Back to the ledge' : 'Tap on the breath to grab');
    this.reachDirty = true;
    if (final) this.climber.fallTo(this.stanceAt(checkpoint), .85);
    else this.climber.fallTo(this.stanceAt(this.current - 1), 1 / this.slide + .25, 'drop');
  }

  /** One row of the slide is done: hold on, keep sliding, or land on the ledge. */
  private finishDrop(): void {
    const f = this.falling!;
    if (!f.final) {
      f.row--; // one row further down
      if (!f.caught && f.row > f.checkpoint) {
        this.climber.fallTo(this.stanceAt(f.row - 1), 1 / this.slide, 'drop');
        return;
      }
    }
    this.current = f.final ? f.checkpoint : Math.max(f.row, f.checkpoint);
    this.challenge.recover(this.current);
    this.falling = undefined;
    this.setStance(this.current);
    if (this.event?.kind === 'sunline') this.event.place(this.current);
    else if (this.event) this.event.clock = 0;
    this.climate.at(this.metres());
    this.caption.textContent = this.altitude();
    this.hint.textContent = f.caught ? 'Caught  ·  Climb on' : 'Back at the ledge';
    this.snapCamera = true;
    this.saved = -1;
    this.save();
  }

  /** The world's timed danger, the stamina and stones, climate and radiation. */
  private hazards(dt: number): void {
    const a = this.challenge;
    if (this.summitTime >= 0) return;
    if (this.falling) {
      this.falling.since += dt;
      if (!this.climber.busy) this.finishDrop();
      return;
    }
    const busy = this.climber.busy;
    if (!busy && this.current !== a.step) {
      a.land(this.current);
      if (a.resting) { this.target.hide(); this.score.play('rest'); }
    }
    // A hand on a crumbling stone starts its clock; it shakes as it gives.
    const s = this.route.stones;
    const brittle = s[this.grips[0]].kind === 'brittle' || s[this.grips[1]].kind === 'brittle';
    if (brittle && !a.brittle) this.score.play('break');
    a.brittle = brittle;
    if (this.current === this.last) return;
    const rested = a.resting;
    const risk = a.tick(dt, busy);
    if (rested && !a.resting) { this.saved = -1; this.score.play('catch'); }
    if (risk) { this.fall(risk); return; }

    // The world's own danger.
    const e = this.event;
    if (e) {
      const on = a.started && !a.resting && (e.kind === 'sunline' || !a.brittle);
      const edge = e.update(dt, this.metres(), on, this.current);
      if (edge === 'caught') { this.fall('sun'); return; }
      if (edge === 'warn') {
        if (e.kind === 'lava') e.target = Math.random() < .7 ? this.lane(s[this.grips[this.lead]]) : -this.lane(s[this.grips[this.lead]]);
        if (e.kind === 'geyser') {
          // Usually the stone in your hand, sometimes one you might reach for. Never a ledge.
          const options = this.reach.moves.filter(m => m.stone.kind !== 'ledge' && m.stone.kind !== 'summit');
          const held = s[this.grips[this.lead]];
          e.target = (Math.random() < .6 && held.kind !== 'ledge') || !options.length ? held.index : options[Math.floor(Math.random() * options.length)].stone.index;
        }
        this.score.play(e.kind === 'gust' || e.kind === 'dust' ? 'wind' : 'flare');
        this.reachDirty = true; // re-suggest around the danger once the body is still
      }
      if (edge === 'start') {
        if (e.kind === 'lava' && this.lane(s[this.grips[this.lead]]) === e.target) { this.fall('burn'); return; }
        if (e.kind === 'geyser' && (this.grips[0] === e.target || this.grips[1] === e.target)) { this.fall('geyser'); return; }
        if (e.kind === 'lava' || e.kind === 'geyser') this.score.play('break');
      }
      if (!e.alert && this.dust > 0 && e.kind === 'dust' && !busy) this.reachDirty = true; // the storm clears
    }

    // Radiation: background dose, and solar flares to sit out braced or on a ledge.
    const rad = this.radiation, alerted = rad.warning, over = rad.over;
    rad.update(dt, this.metres(), a.started, busy, a.resting);
    if (!alerted && rad.warning) this.score.play('flare');
    if (!over && rad.over) { this.feedback = 'Dose limit  ·  Moves cost more'; this.feedbackLeft = 3.2; }
    const gusty = e?.kind === 'gust' && e.alert;
    this.climber.gripping = (gusty || rad.warning || rad.flaring) && !busy;
    // Weather where the climber is: gusts add wind chill; the suit soaks up cold or heat.
    const w = this.world.weather;
    const c = this.climate;
    const t = Math.round(c.temperature), f = Math.round(c.feels);
    if (c.at(this.metres(), gusty ? (e!.active ? 1 : .4) * (w.gustKmh - w.windKmh) : 0)) {
      this.feedback = c.current.name;
      this.feedbackLeft = 3.2;
    }
    if ((t !== Math.round(c.temperature) || f !== Math.round(c.feels)) && !busy) this.caption.textContent = this.altitude();
    c.update(dt, a.resting);
    if (a.brittle) for (const i of this.grips) if (s[i].kind === 'brittle') this.level.stones.crack(i, a.crack / a.breakSec);
    this.feedbackLeft = Math.max(0, this.feedbackLeft - dt);
    if (busy) return;
    const msg = this.message();
    if (this.hint.textContent !== msg) this.hint.textContent = msg;
  }

  /** The one line of text during a climb, most urgent first. */
  private message(): string {
    const a = this.challenge, e = this.event, rad = this.radiation, c = this.climate;
    if (rad.warning && !a.brittle) return 'Solar flare in ' + rad.countdown + 's  ·  Hold still';
    if (rad.flaring && !a.brittle) return a.resting ? 'Solar flare  ·  Sheltered' : 'Solar flare  ·  Hold still';
    if (a.resting || a.brittle) return a.message();
    if (e?.alert) {
      const now = e.active;
      switch (e.kind) {
        case 'gust': return now ? 'Gust  ·  Hold still' : 'Wind rising  ·  Get set';
        case 'dust': return 'Dust storm  ·  Follow the circle';
        case 'lava': return now ? 'Lava!' : 'Lava ' + (e.target < 0 ? 'left' : 'right') + '  ·  Move across';
        case 'rain': return now ? 'Methane rain  ·  Grip on gold' : 'Rain coming';
        case 'geyser': return now ? 'Geyser!' : 'Vent shaking  ·  Climb off it';
      }
    }
    if (e?.kind === 'sunline' && e.lead(this.current) < 3) return 'Dawn below  ·  Keep climbing';
    if (this.feedbackLeft > 0) return this.feedback;
    if (!a.started) return 'Tap a lit stone when the ring glows';
    if (c.numb) return c.stress < 0 ? 'Hands numb  ·  Keep moving' : 'Suit overheating  ·  Reach the ledge';
    return a.message();
  }

  /** The danger icon over the ring: 2 here now, 1 coming. */
  private alarm(): [Icon | null, number] {
    const a = this.challenge, e = this.event, rad = this.radiation;
    if (this.falling) return [this.world.danger.icon === 'fall' ? 'fall' : null, 2];
    if (rad.flaring || rad.warning) return ['flare', rad.flaring ? 2 : 1];
    if (e?.alert) return [this.world.danger.icon, e.active ? 2 : 1];
    if (e?.kind === 'sunline' && e.lead(this.current) < 3) return ['sun', e.lead(this.current) < 1.5 ? 2 : 1];
    if (a.brittle) return ['crack', 2];
    if (this.climate.numb) return [this.climate.stress < 0 ? 'frost' : 'heat', 1];
    if (this.world.danger.icon === 'dark') return ['dark', 0];
    return [null, 0];
  }

  private tellStory(): void {
    if (this.daily) {
      this.story.textContent = this.daily.summary();
      this.hint.textContent = 'Tap to return';
      this.shareButton.hidden = false;
      return;
    }
    this.story.textContent = this.world.ending[this.page];
    const more = this.page + 1 < this.world.ending.length;
    this.hint.textContent = more ? 'Tap to continue' : this.index + 1 < this.worlds.length ? 'Tap for the passport' : 'Tap to close the passport';
  }

  private summit(): void {
    this.summitTime = 0;
    this.daily?.finish(this.world.summitM);
    this.score.play('summit');
    this.story.textContent = this.hint.textContent = '';
    this.back.hidden = true;
    this.tape.hide();
    this.caption.textContent = this.world.peak + '  /  ' + this.world.summitM.toLocaleString('en-GB') + ' m';
    // Past the dose budget, the summit is worth two stars at most.
    const stars = Math.min(this.challenge.stars, this.radiation.over ? 2 : 3);
    this.caption.textContent += '\n' + '★'.repeat(stars) + '☆'.repeat(3 - stars);
    if (this.world.radiation) {
      // Its own span: uppercase would turn µSv and mSv into "MSV".
      const dose = document.createElement('span');
      dose.className = 'unit';
      dose.textContent = '  ·  ' + this.radiation.label();
      this.caption.append(dose);
    }
    if (!this.daily) {
      const id = this.world.id;
      this.flags.add(id);
      this.stars.set(id, Math.max(stars, this.stars.get(id) ?? 0));
      store(KEY.flag + id, '1');
      store(KEY.stars + id, String(this.stars.get(id)));
      store(KEY.route + id, '0');
      if (this.index + 1 < this.worlds.length) store('solaris:active', this.worlds[this.index + 1].id);
    }
    this.ring.object.visible = false;
    this.ring.steady();
  }

  // ---------- Frame ----------

  private resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(25)) * Math.max(1, .46 / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.pixel.resize(w, h);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.screen === 'passport') return;
    if (this.screen === 'transit' && this.transit) {
      if (this.travelling && this.transit.update(dt, this.camera.aspect)) this.arrive();
      this.pixel.render(this.transit.scene, this.transit.camera);
      return;
    }
    if (this.screen !== 'climb') {
      if (!this.briefing) return;
      this.briefing.update(dt, this.camera);
      this.pixel.render(this.briefing.scene, this.briefing.camera);
      return;
    }
    this.breath.update(dt, this.score.pulse()); // the breath rides the music's beat
    this.climber.update(dt, this.breath.value);
    const a = this.challenge;
    if (a.resting) this.climber.rest(this.breath.value);
    if (!this.climber.busy && !this.falling && this.reachDirty) {
      this.updateReach();
      this.reachDirty = false;
    }
    this.hazards(dt);
    if (this.daily && a.started && this.summitTime < 0) this.daily.time += dt;
    if (!this.climber.busy && !this.falling) this.save();
    const last = this.last;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) this.summit();
    if (this.summitTime >= 0) {
      const previous = this.summitTime;
      this.summitTime += dt;
      this.climber.plant(this.level.summit, this.summitTime);
      this.level.flag.plant(this.summitTime);
      if (previous < 1.8 && this.summitTime >= 1.8) this.tellStory();
    }

    // Camera: out from the face, off to the wall's open side, across the valley. At the summit it circles.
    const c = this.climber.center, side = this.world.side;
    if (this.summitTime >= 0) {
      const t = 1.16 + .085 * Math.sin(this.summitTime * .41);
      this.tmp.set(side * Math.sin(t) * 8.7, 1.7, Math.cos(t) * 8.7).add(this.level.summit);
      this.look.copy(this.level.summit);
      this.look.y += 1.26;
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 3));
    } else {
      const distance = this.level.plains ? 1.12 : 1;
      this.tmp.set(c.x + side * CAMERA.x * distance, c.y + CAMERA.y, c.z + CAMERA.z * distance);
      this.look.set(c.x - side * .1, c.y + .78, c.z - .1); // a little above, so the stones in reach are in view
      this.camLook.lerp(this.look, this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.falling?.final ? 24 : 4)));
    }
    this.camPos.lerp(this.tmp, this.snapCamera ? 1 : 1 - Math.exp(-dt * (this.falling?.final ? 24 : 4)));
    this.snapCamera = false;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.updateMatrixWorld();
    this.sun.target.position.copy(c);
    // The sunlight grazes the face and throws the climber's shadow onto it.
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
    this.dangers(dt);

    // Suit ring around the climber, and its danger icon.
    this.tmp.copy(c);
    this.camera.worldToLocal(this.tmp);
    this.ring.setHome(this.tmp.x, this.tmp.y, this.tmp.z);
    const [name, level] = this.summitTime < 0 ? this.alarm() : [null, 0];
    this.ring.icon(name, level);
    const ready = this.current < last && !this.falling && !this.climber.busy && !a.resting && !this.reachDirty && this.summitTime < 0;
    const gust = this.event?.kind === 'gust' && this.event.active;
    if (ready && this.suggested) {
      const p = this.toScreen(this.suggested.stone.pos);
      this.target.draw(p.x, p.y, this.breath, gust, dt);
    } else this.target.hide();
    // Rings on every stone in reach, brightening with the breath.
    this.level.stones.rings.visible = ready;
    const b = this.breath;
    this.level.stones.glow(gust ? DIM : b.onBreath ? GOLD : b.open ? CYAN : DIM, b.open ? 1 : .5, b.onBreath);
    const danger = !!this.falling || a.brittle || !!this.event?.active;
    const rad = this.radiation;
    const exposed = rad.flaring && !a.resting && this.summitTime < 0;
    this.ring.update(dt, this.breath, this.falling ? 100 : a.energy, danger, a.resting, this.climate.stress, rad.load, exposed);
    if (this.flashes.update(dt, rad.rate, this.camera.aspect) && this.summitTime < 0) this.score.play('tick');
    if (this.summitTime < 0) this.tape.draw(this.current, last, this.world.hazard.checkpointSteps, this.event?.kind === 'sunline' ? this.event.sun : -Infinity);

    const {base} = this.route;
    const progress = THREE.MathUtils.clamp((c.y - base) / (this.level.summit.y - base), 0, 1);
    this.level.updateHorizon(dt, progress);
    this.level.updateSky(progress * this.world.summitM);
    this.storm(dt);
    const valleyDrop = this.level.plains ? 80 + 68 * progress : -22 + 66 * progress;
    this.level.landscape.position.set(0, c.y - valleyDrop, c.z * .72);
    cliffWindow(this.level.cliff, c.y, 27, 22);
    this.pixel.render(this.level.scene, this.camera);
    if (!this.daily && this.summitTime >= 1.8 && this.card.hidden) {
      this.card.download = 'Ascent-Solaris-' + this.world.id + '.png';
      this.card.href = postcard(this.pixel.renderer.domElement, this.world, Math.min(a.stars, rad.over ? 2 : 3));
      this.card.hidden = false;
    }
  }

  /** Lava, dawn and geysers on the face. */
  private dangers(dt: number): void {
    const e = this.event;
    const s = this.route.stones, hand = s[this.grips[this.lead]];
    if (!e) return;
    if (e.kind === 'lava') {
      this.lava.visible = e.alert;
      if (e.alert) {
        const row = Math.min(hand.row, this.last - 1);
        this.lava.position.set(this.route.spine[row] + e.target * .75, hand.pos.y - 1.2, hand.pos.z + .14);
        const u = this.lava.material.uniforms;
        u.time.value += dt;
        u.heat.value = e.active ? 1 : .35 + .25 * Math.sin(performance.now() / 70);
      }
    }
    if (e.kind === 'geyser') {
      if (!e.alert && this.plume.visible && s[e.target].kind !== 'brittle' && s[e.target].kind !== 'ledge') this.level.stones.crack(e.target, 0); // the vent settles
      this.plume.visible = e.alert;
      if (e.alert) {
        this.plume.position.copy(s[e.target].pos);
        const u = this.plume.material.uniforms;
        u.time.value += dt;
        u.power.value = e.active ? 1 : .12;
        if (!this.level.stones.isBroken(e.target) && s[e.target].kind !== 'brittle' && s[e.target].kind !== 'ledge') this.level.stones.crack(e.target, e.active ? 0 : .06 + .04 * Math.sin(performance.now() / 30));
      }
    }
    if (e.kind === 'sunline') {
      const {base} = this.route, gap = this.world.climb.rowGap;
      // Out past the climber, so the sunlight falls over the bulging rock below, and over your boots as it reaches you.
      this.glare.position.set(this.route.spine[Math.max(0, Math.min(this.last - 1, Math.round(e.sun)))], base + e.sun * gap, hand.pos.z + .9);
      this.glare.material.uniforms.time.value += dt;
    }
  }

  /** The air: dust storms thicken the fog, gusts and rain fill it with particles. */
  private storm(dt: number): void {
    const e = this.event, ice = this.level.ice;
    const thick = e?.kind === 'dust' && e.alert ? 1 : 0;
    this.dust += (thick - this.dust) * Math.min(1, dt * 1.6);
    const fog = this.level.scene.fog as THREE.Fog;
    if (this.dust > .01) {
      fog.near = THREE.MathUtils.lerp(fog.near, 1, this.dust);
      fog.far = THREE.MathUtils.lerp(fog.far, 7.5, this.dust);
      fog.color.lerp(DUST, this.dust);
      (this.level.scene.background as THREE.Color).lerp(DUST, this.dust);
      this.level.landscape.visible = this.dust < .5;
    }
    if (!ice) return;
    const w = this.world.weather;
    const strong = e?.active && e.kind !== 'sunline' ? 1 : e?.warning ? .6 : .2;
    ice.geometry.setDrawRange(0, Math.round(1350 * Math.max(strong * (e?.kind === 'lava' || e?.kind === 'geyser' ? 0 : 1), .16, this.dust)));
    ice.material.uniforms.wind.value += dt * (w.windKmh + strong * strong * (w.gustKmh - w.windKmh)) / 12;
  }
}

/** A danger icon for the briefing, drawn as crisp pixels. */
function icon(name: Icon): HTMLElement {
  const i = iconImage(name);
  i.className = 'icon';
  i.setAttribute('aria-hidden', 'true');
  return i;
}
