import * as THREE from 'three';
import { Climber } from '../climber/Climber';
import { PixelRenderer } from '../fx/PixelRenderer';
import { createSky, ranges, spindrift } from '../fx/Sky';
import { createStarfield } from '../fx/Starfield';
import { Touch } from '../input/Touch';
import { Breath } from '../suit/Breath';
import { SuitRing } from '../suit/SuitRing';
import { createMountain } from '../worlds/Mountain';
import { placeRoute, RouteView, type Hold } from '../worlds/Route';
import type { World } from '../worlds/World';

const REACH = 2.2; // Longer moves automatically use the leap animation.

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

    this.camera.add(this.ring.object);
    this.scene.add(this.camera);

    this.hint.className = 'hint';
    this.hint.setAttribute('role', 'status');
    container.appendChild(this.hint);
    new Touch(this.pixel.renderer.domElement, () => this.tap());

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
    this.queued = false;
    this.hint.textContent = 'Tap anywhere to climb';
    this.summitTime = -1;
    this.climber.hangAt(this.holds[0]);
    this.route.show(0, REACH);
    this.snapCamera = true;
  }

  private tap(): void {
    if (this.summitTime >= 0) {
      if (this.summitTime >= 1.5) this.restart();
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

  private advance(): void {
    if (this.current === 0) this.hint.textContent = '';
    const from = this.holds[this.current];
    const next = this.holds[++this.current];
    const distance = from.hand.distanceTo(next.hand);
    const leap = distance > REACH;
    const flight = .8 * Math.sqrt(2 * distance / this.world.gravity);
    // The breath rewards good timing with a quicker reach. Every tap still works.
    const seconds = leap ? THREE.MathUtils.clamp(flight, .35, 2.5) : this.breath.onBreath ? .30 : .40;
    this.climber.move(next, leap ? 'leap' : 'reach', seconds);
    this.route.show(this.current, REACH);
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
    this.breath.update(dt);
    this.climber.update(dt, this.breath.value);

    if (this.queued && !this.climber.busy) {
      this.queued = false;
      this.advance();
    }
    const last = this.holds.length - 1;
    if (this.summitTime < 0 && this.current === last && !this.climber.busy) {
      this.summitTime = 0;
      this.ring.steady();
    }
    if (this.summitTime >= 0) {
      const previous = this.summitTime;
      this.summitTime += dt;
      if (previous < 1.5 && this.summitTime >= 1.5) this.hint.textContent = 'Tap to climb again';
    }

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
