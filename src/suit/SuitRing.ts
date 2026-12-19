import * as THREE from 'three';
import type { Breath } from './Breath';

const DIM = new THREE.Color(0x7ba7bc);
const LIT = new THREE.Color(0x7fe8f0);
const FLASH = new THREE.Color(0xffffff);

const RADIUS = 1.15; // metres: wide enough to circle the climber
const WIDTH = 0.024;

/** Breathing is a visual cue. Each move gives the ring a brief flash. */
export class SuitRing {
  readonly object = makeRing(RADIUS - WIDTH / 2, RADIUS + WIDTH / 2);
  private flash = 0;

  setHome(x: number, y: number, z: number): void {
    this.object.position.set(x, y, z);
  }

  steady(): void {
    this.flash = 1;
  }

  update(dt: number, breath: Breath): void {
    this.flash = Math.max(0, this.flash - dt * 4);
    this.object.scale.setScalar(.88 + .24 * breath.value);
    this.object.material.color.copy(breath.onBreath ? LIT : DIM).lerp(FLASH, this.flash);
  }
}

function makeRing(inner: number, outer: number): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
  const material = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 48), material);
  mesh.renderOrder = 10;
  return mesh;
}
