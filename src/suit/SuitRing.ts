import * as THREE from 'three';
import type { Breath } from './Breath';

/** Suit palette: dim (off the breath), lit (on the breath), flash (steady move), warn (slip). */
const DIM = new THREE.Color(0x7ba7bc);
const LIT = new THREE.Color(0x7fe8f0);
const FLASH = new THREE.Color(0xffffff);
const WARN = new THREE.Color(0xff5a36);

const RADIUS = 1.15; // metres: wide enough to circle the climber
const WIDTH = 0.024;

/**
 * The suit: a single ring around the climber. It breathes (grows and lights up
 * on the breath), flashes on a steady move, shakes red on a slip, tightens
 * while gripping and kicks in the direction of a leap.
 */
export class SuitRing {
  readonly object = new THREE.Group();
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly lock: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly home = new THREE.Vector3();
  private readonly kick = new THREE.Vector2();
  private flash = 0;
  private slip = 0;
  private gripping = false;
  private steadyGrip = false;
  private clock = 0;

  constructor() {
    this.ring = makeRing(RADIUS - WIDTH / 2, RADIUS + WIDTH / 2);
    this.lock = makeRing(RADIUS * 0.62, RADIUS * 0.62 + WIDTH * 0.8);
    this.lock.visible = false;
    this.object.add(this.ring, this.lock);
  }

  /** Where the ring sits in camera space: around the climber. */
  setHome(x: number, y: number, z: number): void {
    this.home.set(x, y, z);
  }

  steady(): void {
    this.flash = 1;
  }

  slipped(): void {
    this.slip = 1;
  }

  grip(on: boolean, steady: boolean): void {
    this.gripping = on;
    this.steadyGrip = steady;
    this.lock.visible = on;
    if (on) this.judged(steady);
  }

  /** dx, dy: unit direction in camera space (y up). */
  leap(dx: number, dy: number, steady: boolean): void {
    this.kick.set(dx, dy).multiplyScalar(steady ? 0.5 : 0.25);
    this.judged(steady);
  }

  private judged(steady: boolean): void {
    if (steady) this.steady();
    else this.slipped();
  }

  update(dt: number, breath: Breath): void {
    this.clock += dt;
    this.flash = Math.max(0, this.flash - dt * 3);
    this.slip = Math.max(0, this.slip - dt * 1.6);
    this.kick.multiplyScalar(Math.exp(-dt * 7));

    // Breathing: grow on the in-breath, tighter while gripping.
    const scale = this.gripping ? 0.82 + 0.06 * breath.value : 0.88 + 0.24 * breath.value;
    this.object.scale.setScalar(scale);

    // Shake while slipping.
    const shake = this.slip * 0.14;
    this.object.position.set(
      this.home.x + this.kick.x + (Math.random() - 0.5) * shake,
      this.home.y + this.kick.y + (Math.random() - 0.5) * shake,
      this.home.z,
    );

    const color = this.ring.material.color;
    if (this.slip > 0 && Math.floor(this.clock * 16) % 2 === 0) color.copy(WARN);
    else if (this.flash > 0) color.copy(LIT).lerp(FLASH, this.flash);
    else color.copy(breath.onBreath || (this.gripping && this.steadyGrip) ? LIT : DIM);
    this.lock.material.color.copy(color);
  }
}

function makeRing(inner: number, outer: number): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
  const material = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), material);
  mesh.renderOrder = 10;
  return mesh;
}
