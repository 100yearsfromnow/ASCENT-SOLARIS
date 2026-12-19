import * as THREE from 'three';
import { Climber, type Motion } from '../climber/Climber';
import { PixelRenderer } from '../fx/PixelRenderer';
import { createSky, ranges, spindrift } from '../fx/Sky';
import { createStarfield } from '../fx/Starfield';
import { Touch } from '../input/Touch';
import { Breath } from '../suit/Breath';
import { SuitRing } from '../suit/SuitRing';
import { createMountain } from '../worlds/Mountain';
import { placeRoute, RouteView, type Hold } from '../worlds/Route';
import type { World } from '../worlds/World';

const REACH = 2.2; // metres one tap can climb
const LEAP = 3.6; // metres one swipe can leap at 1 g; scales with 1 / gravity
const EARTH_G = 9.81;
const TAP_PX = 48; // how close to a hold a tap must land
const REACH_SEC = 0.3; // a steady move, on the breath

/**
 * One climb: tap a reachable hold to move to it, swipe to leap to a farther one,
 * press and hold to grip. Off the breath, the climber slips back down.
 * At the summit the camera circles; tap to climb again.
 */
export class Game {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 2000);
  private readonly pixel: PixelRenderer;
  private readonly sun: THREE.DirectionalLight;
  private readonly ice: ReturnType<typeof spindrift>;
  private readonly sky: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly clock = new THREE.Clock();
  private readonly breath = new Breath();
  private readonly ring = new SuitRing();
  private readonly climber = new Climber();
  private readonly holds: Hold[];
  private readonly route: RouteView;
  private readonly summit: THREE.Vector3;
  private readonly leapReach: number;

  private current = 0;
  private readonly history: number[] = []; // holds climbed through, for slipping back
  private summitTime = -1; // seconds since the summit, or -1 while climbing
  private snapCamera = true;

  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly screenA = new THREE.Vector2();
  private readonly screenB = new THREE.Vector2();

  constructor(
    container: HTMLElement,
    private readonly world: World,
  ) {
    this.pixel = new PixelRenderer(container);
    const { sky, palette, terrain } = world;

    this.scene.background = new THREE.Color(sky.top);
    this.scene.fog = new THREE.Fog(sky.horizon, sky.fog[0], sky.fog[1]);
    this.sky = createSky(sky);
    this.stars = createStarfield(sky.stars);
    this.ice = spindrift(world);
    this.scene.add(this.ice);
    this.scene.add(this.sky, this.stars);

    const sun = new THREE.DirectionalLight(sky.sun.color, sky.sun.intensity);
    sun.position.fromArray(sky.sun.direction).multiplyScalar(200);
    this.pixel.renderer.shadowMap.enabled = true;
    sun.castShadow = true;
    Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:32});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -.0006;
    this.sun = sun;
    this.scene.add(sun.target);
    this.scene.add(sun, new THREE.AmbientLight(sky.ambient.color, sky.ambient.intensity));

    const mountain = createMountain(terrain, palette);
    this.summit = mountain.summit;
    this.scene.add(mountain.mesh, ranges(world));

    this.holds = placeRoute(world.route, mountain.mesh, this.summit);
    this.route = new RouteView(this.holds, palette.holds);
    this.scene.add(this.route.object, this.climber.object);
    this.leapReach = Math.min(25, (LEAP * EARTH_G) / world.gravity);

    this.camera.add(this.ring.object);
    this.scene.add(this.camera);

    new Touch(this.pixel.renderer.domElement, {
      tap: (x, y) => this.tap(x, y),
      holdStart: () => this.setGrip(true),
      holdEnd: () => this.setGrip(false),
      swipe: (dx, dy) => this.swipe(dx, dy),
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.restart();
    if (import.meta.env.DEV) Object.assign(window, { game: this }); // for testing in a browser
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  private restart(): void {
    this.current = 0;
    this.history.length = 0;
    this.summitTime = -1;
    this.climber.hangAt(this.holds[0]);
    this.route.show(0, REACH, this.leapReach);
    this.snapCamera = true;
  }

  // --- the one control -------------------------------------------------------

  private tap(x: number, y: number): void {
    if (this.summitTime >= 0) {
      if (this.summitTime > 1.5) this.restart();
      return;
    }
    if (this.climber.busy) return;
    const target = this.pickHold(x, y);
    if (target < 0) return;
    if (this.judge()) {
      this.ring.steady();
      this.climbTo(target, 'reach');
    } else {
      this.ring.slipped();
      this.slip(1);
    }
  }

  private swipe(dx: number, dy: number): void {
    const steady = this.judge();
    this.ring.leap(dx, -dy, steady);
    if (this.summitTime >= 0 || this.climber.busy) return;
    const target = this.leapTarget(dx, dy);
    if (target < 0) return;
    if (steady) this.climbTo(target, 'leap');
    else this.slip(2);
  }

  private setGrip(on: boolean): void {
    this.climber.gripping = on;
    this.ring.grip(on, on && this.judge());
  }

  /** Is this moment on the breath? Buzzes the phone on a slip. */
  private judge(): boolean {
    const steady = this.breath.onBreath;
    if (!steady) navigator.vibrate?.(30);
    return steady;
  }

  // --- moves -----------------------------------------------------------------

  private climbTo(index: number, motion: Motion): void {
    const from = this.holds[this.current];
    const to = this.holds[index];
    const fly = Math.sqrt((2 * from.hand.distanceTo(to.hand)) / this.world.gravity) * 0.8;
    this.history.push(this.current);
    this.moveTo(index, motion, motion === 'leap' ? THREE.MathUtils.clamp(fly, 0.35, 2.5) : REACH_SEC);
  }

  /** Slide back down `count` holds; the drop takes as long as gravity says. */
  private slip(count: number): void {
    let index = this.current;
    for (let i = 0; i < count && this.history.length > 0; i++) index = this.history.pop()!;
    if (index === this.current) return;
    const drop = Math.max(0.3, this.holds[this.current].hand.y - this.holds[index].hand.y);
    this.moveTo(index, 'fall', Math.max(0.25, Math.sqrt((2 * drop) / this.world.gravity)));
  }

  private moveTo(index: number, motion: Motion, seconds: number): void {
    this.current = index;
    this.climber.move(this.holds[index], motion, seconds);
    this.route.show(index, REACH, this.leapReach);
  }

  /** The reachable hold nearest the tap on screen, or -1. */
  private pickHold(x: number, y: number): number {
    const from = this.holds[this.current].hand;
    let best = -1;
    let bestPx = TAP_PX;
    for (const h of this.holds) {
      if (h.index === this.current || from.distanceTo(h.hand) > REACH) continue;
      const px = this.toScreen(h.hand, this.screenA).distanceTo(this.screenB.set(x, y));
      if (px < bestPx) [best, bestPx] = [h.index, px];
    }
    return best;
  }

  /** The farthest leapable hold in the swipe's direction (screen space, y down), or -1. */
  private leapTarget(dx: number, dy: number): number {
    const from = this.holds[this.current].hand;
    const origin = this.toScreen(from, this.screenB);
    let best = -1;
    let bestDist = 0;
    for (const h of this.holds) {
      const dist = from.distanceTo(h.hand);
      if (h.index === this.current || dist > this.leapReach || dist <= bestDist) continue;
      const s = this.toScreen(h.hand, this.screenA).sub(origin).normalize();
      if (s.x * dx + s.y * dy >= 0.85) [best, bestDist] = [h.index, dist];
    }
    return best;
  }

  /** World point to CSS pixels. */
  private toScreen(p: THREE.Vector3, out: THREE.Vector2): THREE.Vector2 {
    this.tmp.copy(p).project(this.camera);
    return out.set(((this.tmp.x + 1) / 2) * window.innerWidth, ((1 - this.tmp.y) / 2) * window.innerHeight);
  }

  // --- frame -----------------------------------------------------------------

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
    this.breath.update(dt);
    this.climber.update(dt, this.breath.value);

    const last = this.holds.length - 1;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) {
      this.summitTime = 0;
      this.ring.steady();
    }
    if (this.summitTime >= 0) this.summitTime += dt;

    // Camera: out from the face, off to one side to open the view across the valley.
    // At the summit it circles.
    const c = this.climber.center;
    if (this.summitTime >= 0) {
      const a = this.summitTime * 0.3;
      this.tmp.set(Math.sin(a) * 14, 2, Math.cos(a) * 14).add(this.summit);
      this.camLook.lerp(c, 1 - Math.exp(-dt * 3));
    } else {
      this.tmp.set(c.x + 7.65, c.y + 1.55, c.z + 3.18);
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
    this.ice.position.copy(c);
    this.ice.material.uniforms.time.value += dt;
    this.sky.position.copy(this.camPos);
    this.stars.position.copy(this.camPos);

    // Suit ring around the climber.
    this.tmp.copy(c);
    this.camera.worldToLocal(this.tmp);
    this.ring.setHome(this.tmp.x, this.tmp.y, this.tmp.z);
    this.ring.update(dt, this.breath);

    this.pixel.render(this.scene, this.camera);
  }
}
