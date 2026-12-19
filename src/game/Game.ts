import * as THREE from 'three';
import { PixelRenderer } from '../fx/PixelRenderer';
import { createStarfield } from '../fx/Starfield';
import { Touch } from '../input/Touch';
import { Breath } from '../suit/Breath';
import { SuitRing } from '../suit/SuitRing';
import { createGround, createMountain, MOUNTAIN_HEIGHT } from '../worlds/Mountain';

/**
 * Placeholder scene: grey height-map mountain, starry sky, slow orbiting camera,
 * plus the suit ring and touch controls (no climber or holds yet).
 */
export class Game {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.5, 2000);
  private readonly pixel: PixelRenderer;
  private readonly stars: THREE.Points;
  private readonly clock = new THREE.Clock();
  private readonly breath = new Breath();
  private readonly ring = new SuitRing();
  private time = 0;

  constructor(container: HTMLElement) {
    this.pixel = new PixelRenderer(container);

    this.scene.background = new THREE.Color(0x05060a);
    this.scene.fog = new THREE.Fog(0x05060a, 300, 620);

    this.scene.add(createMountain());
    this.scene.add(createGround());
    this.stars = createStarfield();
    this.scene.add(this.stars);

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-120, 140, 60);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0x8890a0, 0.7));

    // The ring rides with the camera, just below screen centre where the climber will be.
    this.ring.setHome(0, -0.8, -10);
    this.camera.add(this.ring.object);
    this.scene.add(this.camera);

    new Touch(this.pixel.renderer.domElement, {
      tap: () => this.move(),
      holdStart: () => this.ring.grip(true, this.judge()),
      holdEnd: () => this.ring.grip(false, false),
      swipe: (dx, dy) => this.ring.leap(dx, -dy, this.judge()),
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  /** A tap: steady on the breath, a slip off it. */
  private move(): void {
    if (this.judge()) this.ring.steady();
    else this.ring.slipped();
  }

  /** Is this moment on the breath? Buzzes the phone on a slip. */
  private judge(): boolean {
    const steady = this.breath.onBreath;
    if (!steady) navigator.vibrate?.(30);
    return steady;
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pixel.resize(w, h);
  }

  private frame(): void {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.time += dt;
    this.breath.update(dt);
    this.ring.update(dt, this.breath);

    const angle = this.time * 0.08;
    const radius = 340;
    this.camera.position.set(Math.cos(angle) * radius, MOUNTAIN_HEIGHT * 0.35, Math.sin(angle) * radius);
    this.camera.lookAt(0, MOUNTAIN_HEIGHT * 0.6, 0);
    this.stars.position.copy(this.camera.position);

    this.pixel.render(this.scene, this.camera);
  }
}
