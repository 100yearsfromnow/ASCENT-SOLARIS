import * as THREE from 'three';
import type { Hold } from '../worlds/Route';

/** Suit colours; the same suit on every world. */
const SUIT = 0xd9dee5;
const DARK = 0x2a2e35;
const GLOW = 0x7fe8f0;

const ARM = 0.62; // nominal limb lengths, metres; limbs stretch to reach
const LEG = 0.72;
const HAND_SPREAD = 0.13;
const FOOT_SPREAD = 0.14;
const OUT = 0.25; // body centre distance out from the wall
const GRIP_OUT = 0.1; // ...pulled in while gripping
const OUTWARD = new THREE.Vector3(0, 0, 1); // the route's face looks toward +z
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

export type Motion = 'reach' | 'leap' | 'fall';

/** A low-poly free solo climber. Hands grip a hold, feet stand on the face below it. */
export class Climber {
  readonly object = new THREE.Group();
  /** World-space body centre, for the camera and the suit ring. */
  readonly center = new THREE.Vector3();
  gripping = false;

  private readonly torso: THREE.Mesh;
  private readonly arms: THREE.Object3D[] = [];
  private readonly legs: THREE.Object3D[] = [];
  private from!: Hold;
  private to!: Hold;
  private motion: Motion = 'reach';
  private t = 1;
  private duration = 1;
  private grip = 0;

  // Scratch vectors: nothing is allocated per frame.
  private readonly hand = new THREE.Vector3();
  private readonly foot = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly local = new THREE.Vector3();

  constructor() {
    const suit = new THREE.MeshLambertMaterial({ color: SUIT, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: DARK, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: GLOW });

    this.torso = box(0.42, 0.62, 0.26, suit, 0, 0.08, 0);
    this.object.add(
      this.torso,
      box(0.3, 0.4, 0.12, dark, 0, 0.12, 0.17), // pack
      box(0.06, 0.34, 0.02, glow, 0, 0.12, 0.235), // spine light
      box(0.26, 0.26, 0.26, suit, 0, 0.56, -0.02), // helmet
      box(0.2, 0.08, 0.02, glow, 0, 0.56, -0.16), // visor
    );

    for (const side of [-1, 1]) {
      this.arms.push(limb(this.object, side * 0.26, 0.32, ARM, 0.11, suit, UP));
      this.legs.push(limb(this.object, side * 0.11, -0.24, LEG, 0.14, dark, DOWN));
    }
  }

  get busy(): boolean {
    return this.t < 1;
  }

  hangAt(hold: Hold): void {
    this.from = this.to = hold;
    this.t = 1;
  }

  move(to: Hold, motion: Motion, duration: number): void {
    this.from = this.to;
    this.to = to;
    this.motion = motion;
    this.duration = duration;
    this.t = 0;
  }

  /** breath: 0..1 lungs, from the suit's pulse. */
  update(dt: number, breath: number): void {
    if (this.t < 1) this.t = Math.min(1, this.t + dt / this.duration);
    this.grip += ((this.gripping ? 1 : 0) - this.grip) * Math.min(1, dt * 10);

    const t = this.t;
    const smooth = t * t * (3 - 2 * t);
    const lead = this.to.hand.x >= this.from.hand.x ? 1 : 0; // the hand nearer the new hold goes first
    let kLead = Math.min(1, smooth * 1.6);
    let kTrail = smooth;
    let kFeet = Math.max(0, (smooth - 0.3) / 0.7);
    let lift = 0;
    if (this.motion === 'fall') kLead = kTrail = kFeet = t * t; // gravity: accelerate down
    if (this.motion === 'leap') {
      kLead = kTrail = kFeet = smooth;
      lift = Math.sin(Math.PI * t) * 0.6; // ballistic arc
    }

    // Body centre: halfway between hands and feet, out from the wall.
    this.hand.lerpVectors(this.from.hand, this.to.hand, (kLead + kTrail) / 2);
    this.foot.lerpVectors(this.from.foot, this.to.foot, kFeet);
    this.foot.y += 0.25 * this.grip; // knees tuck in on a grip
    this.center.addVectors(this.hand, this.foot).multiplyScalar(0.5);
    this.center.y += lift;
    this.center.addScaledVector(OUTWARD, OUT + (GRIP_OUT - OUT) * this.grip);

    // Lean the body along the face.
    this.axis.subVectors(this.hand, this.foot);
    this.object.position.copy(this.center);
    this.object.rotation.set(Math.atan2(this.axis.z, this.axis.y), 0, 0);
    this.object.updateMatrixWorld();

    // Breathing chest.
    const chest = 1 + 0.05 * breath;
    this.torso.scale.set(chest, 1, chest);

    // Reach each limb to its hold.
    const fall = this.motion === 'fall' && t < 1;
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      const k = s === lead ? kLead : kTrail;
      this.target.lerpVectors(this.from.hand, this.to.hand, k);
      this.target.x += side * HAND_SPREAD;
      this.target.y += lift;
      if (fall) this.target.copy(this.center).add(this.local.set(side * 0.45, 0.9, 0)); // arms flung up
      this.aim(this.arms[s], UP, ARM);

      this.target.lerpVectors(this.from.foot, this.to.foot, kFeet);
      this.target.x += side * FOOT_SPREAD;
      this.target.y += lift + 0.25 * this.grip;
      this.aim(this.legs[s], DOWN, LEG);
    }
  }

  /** Point a limb pivot at this.target (world) and stretch it to fit. */
  private aim(pivot: THREE.Object3D, base: THREE.Vector3, length: number): void {
    this.local.copy(this.target);
    this.object.worldToLocal(this.local).sub(pivot.position);
    const len = this.local.length();
    pivot.quaternion.setFromUnitVectors(base, this.local.divideScalar(len || 1));
    pivot.scale.set(1, THREE.MathUtils.clamp(len / length, 0.5, 1.6), 1);
  }
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** A limb hanging off a pivot; the pivot's +y (or -y) is the limb's length. */
function limb(
  parent: THREE.Object3D,
  x: number,
  y: number,
  length: number,
  thick: number,
  mat: THREE.Material,
  dir: THREE.Vector3,
): THREE.Object3D {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  pivot.add(box(thick, length, thick, mat, 0, (dir.y * length) / 2, 0));
  parent.add(pivot);
  return pivot;
}
