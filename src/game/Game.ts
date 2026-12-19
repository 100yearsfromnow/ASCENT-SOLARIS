import * as THREE from 'three';
import { PixelRenderer } from '../fx/PixelRenderer';
import { createStarfield } from '../fx/Starfield';
import { createGround, createMountain, MOUNTAIN_HEIGHT } from '../worlds/Mountain';

/** Placeholder scene: grey height-map mountain, starry sky, slow orbiting camera. */
export class Game {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(50, 1, 0.5, 2000);
  private readonly pixel: PixelRenderer;
  private readonly stars: THREE.Points;
  private readonly clock = new THREE.Clock();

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

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  start(): void {
    this.pixel.renderer.setAnimationLoop(() => this.frame());
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pixel.resize(w, h);
  }

  private frame(): void {
    const t = this.clock.getElapsedTime();
    const angle = t * 0.08;
    const radius = 340;
    this.camera.position.set(Math.cos(angle) * radius, MOUNTAIN_HEIGHT * 0.35, Math.sin(angle) * radius);
    this.camera.lookAt(0, MOUNTAIN_HEIGHT * 0.6, 0);
    this.stars.position.copy(this.camera.position);

    this.pixel.render(this.scene, this.camera);
  }
}
