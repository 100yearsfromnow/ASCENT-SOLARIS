import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Suit colours; the same suit on every world. */
const SUIT = 0xff5911;
const DARK = 0x14172d;
const GLOW = 0x7fe8f0;

const ARM = 0.62; // nominal limb lengths, metres; limbs stretch to reach
const LEG = 0.72;
const OUT = 0.405; // body centre distance out from the wall
const GRIP_OUT = 0.1; // ...pulled in while bracing against the wind
const BOOT_OUT = 0.04; // boots stand a little proud of the stone
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

export type Motion = 'reach' | 'leap' | 'slip' | 'fall' | 'drop';

/**
 * A low-poly free solo climber with four limbs, in the order left hand, right
 * hand, left foot, right foot. Each limb rests on its own stone; the body hangs
 * between them. A climb moves the hands first and the boots after them.
 */
export class Climber {
  readonly object = new THREE.Group();
  /** World-space body centre, for the camera and the suit ring. */
  readonly center = new THREE.Vector3();
  gripping = false;

  private readonly torso: THREE.Mesh;
  private readonly arms: THREE.Object3D[] = [];
  private readonly legs: THREE.Object3D[] = [];
  /** Where each limb starts and ends the current move, and where it is now. */
  private readonly from = [0,1,2,3].map(() => new THREE.Vector3());
  private readonly to = [0,1,2,3].map(() => new THREE.Vector3());
  private readonly now = [0,1,2,3].map(() => new THREE.Vector3());
  private limb = -1; // the limb moving, -1 for a fall, -2 for the whole body climbing
  private readonly delay = [0, 0, 0, 0]; // when each limb starts in a climb, 0..1
  private span = 1; // and how long it takes
  private motion: Motion = 'reach';
  private t = 1;
  private duration = 1;
  private grip = 0;

  // Scratch vectors: nothing is allocated per frame.
  private readonly hands = new THREE.Vector3();
  private readonly feet = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly local = new THREE.Vector3();
  private readonly slipAt = new THREE.Vector3();

  constructor() {
    const suit = new THREE.MeshLambertMaterial({ color: SUIT, emissive: 0x9c2904, flatShading: true });
    const dark = new THREE.MeshLambertMaterial({ color: DARK, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: GLOW });

    this.torso = box(0.42, 0.62, 0.26, suit, 0, 0.08, 0);
    this.object.add(this.torso);
    const fallback = new THREE.Group();
    fallback.add(
      box(0.3, 0.4, 0.12, dark, 0, 0.12, 0.17), // pack
      box(0.06, 0.34, 0.02, glow, 0, 0.12, 0.235), // spine light
      box(0.26, 0.26, 0.26, suit, 0, 0.56, -0.02), // helmet
      box(0.2, 0.08, 0.02, glow, 0, 0.56, -0.16), // visor
    );

    this.object.add(fallback);
    new GLTFLoader().load(import.meta.env.BASE_URL+'models/expedition.glb', ({scene}) => {
      scene.traverse(node => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.material = new THREE.MeshLambertMaterial({color:node.material.color,flatShading:true});
        }
      });
      this.object.remove(fallback);
      this.object.add(scene);
    });
    for (const side of [-1, 1]) this.arms.push(limb(this.object, side * 0.26, 0.32, ARM, 0.11, suit, UP));
    for (const side of [-1, 1]) this.legs.push(limb(this.object, side * 0.11, -0.24, LEG, 0.16, suit, DOWN));
    this.object.traverse(node => { node.castShadow = true; });
  }

  get busy(): boolean {
    return this.t < 1;
  }

  /** The limb on the move, or -1. */
  get moving(): number {
    return this.busy ? this.limb : -1;
  }

  /** Where a limb rests once the current move is done. */
  rests(limb: number): THREE.Vector3 {
    return this.to[limb];
  }

  // Pull onto the ledge, stand upright and drive the staff into the summit.
  plant(summit: THREE.Vector3, seconds: number): void {
    const rise=THREE.MathUtils.smoothstep(seconds,0,1.05);
    const press=THREE.MathUtils.smoothstep(seconds,1,1.65);
    this.target.copy(summit).add(this.local.set(0,1.17,.55));
    this.center.lerp(this.target,rise);
    this.center.z+=.32*Math.sin(rise*Math.PI);
    this.object.position.copy(this.center);
    this.object.rotation.x*=1-rise;
    this.object.rotation.z*=1-rise;
    this.object.rotation.y=-.5*rise;
    this.object.updateMatrixWorld();
    for(let i=0;i<2;i++){
      const side=i===0?-1:1;
      this.target.copy(this.to[2+i]);
      this.target.lerp(this.local.set(side*.18,summit.y+.27,.55+.07*side),rise);
      this.target.z+=.28*Math.sin(rise*Math.PI);
      this.aim(this.legs[i],DOWN,LEG,side);

      this.target.copy(this.to[i]);
      const reach=THREE.MathUtils.smoothstep(seconds,.02,.44);
      this.target.lerp(this.local.set(side*.19,summit.y+.25,.78),reach);
      if(i===0) this.local.set(.01,summit.y+1.6-.45*press,0);
      else this.local.set(.36,summit.y+.93,.72);
      this.target.lerp(this.local,THREE.MathUtils.smoothstep(seconds,.52,1.04));
      this.aim(this.arms[i],UP,ARM,side);
    }
  }

  /** Stand on the ledge, sink onto the boots and lower one arm while breathing. */
  rest(breath:number) {
    this.center.y-=.12-.04*breath;
    this.center.z+=.12;
    this.object.position.copy(this.center);
    this.object.updateMatrixWorld();
    for(let i=0;i<2;i++){
      const side=i===0?-1:1;
      this.target.copy(this.now[2+i]);
      this.aim(this.legs[i],DOWN,LEG,side);
      this.target.copy(this.now[i]);
      if(i===1) this.target.copy(this.center).add(this.local.set(.33,-.24,-.13));
      this.aim(this.arms[i],UP,ARM,side);
    }
  }

  /** Put all four limbs on these points at once. */
  setStance(points: THREE.Vector3[]): void {
    for (let i = 0; i < 4; i++) this.place(this.from[i], points[i], i).copy(this.from[i]);
    for (let i = 0; i < 4; i++) this.to[i].copy(this.from[i]);
    this.t = 1;
  }

  /** Move one limb to a stone. A slip reaches for it and comes straight back. */
  reach(limb: number, point: THREE.Vector3, motion: Motion, duration: number): void {
    for (let i = 0; i < 4; i++) this.from[i].copy(this.to[i]);
    this.place(this.target, point, limb);
    if (motion === 'slip') this.slipAt.copy(this.target); // reached for, not kept
    else this.to[limb].copy(this.target);
    this.limb = limb;
    this.motion = motion;
    this.duration = duration;
    this.t = 0;
  }

  /**
   * Climb the whole body to new stones: `lead` (the hand on the tapped stone)
   * first, then the other hand, then the boots. A leap moves everything at once.
   */
  climb(points: THREE.Vector3[], lead: number, motion: 'reach' | 'leap', duration: number): void {
    for (let i = 0; i < 4; i++) {
      this.from[i].copy(this.to[i]);
      this.place(this.to[i], points[i], i);
    }
    const order = lead === 0 ? [0, 1, 2, 3] : [1, 0, 3, 2];
    for (let k = 0; k < 4; k++) this.delay[order[k]] = motion === 'leap' ? 0 : [0, .16, .42, .55][k];
    this.span = motion === 'leap' ? 1 : .45;
    this.limb = -2;
    this.motion = motion;
    this.duration = duration;
    this.t = 0;
  }

  /** Come off the rock and drop onto a new stance: a fall, or (`drop`) one row of a long slide. */
  fallTo(points: THREE.Vector3[], duration: number, motion: 'fall' | 'drop' = 'fall'): void {
    for (let i = 0; i < 4; i++) {
      this.from[i].copy(this.now[i]);
      this.place(this.to[i], points[i], i);
    }
    this.limb = -1;
    this.motion = motion;
    this.duration = duration;
    this.t = 0;
  }

  private place(out: THREE.Vector3, point: THREE.Vector3, limb: number): THREE.Vector3 {
    out.copy(point);
    if (limb >= 2) out.z += BOOT_OUT;
    return out;
  }

  /** breath: 0..1 lungs, from the suit's pulse. */
  update(dt: number, breath: number): void {
    if (this.t < 1) this.t = Math.min(1, this.t + dt / this.duration);
    this.grip += ((this.gripping ? 1 : 0) - this.grip) * Math.min(1, dt * 10);
    const t = this.t;
    const smooth = t * t * (3 - 2 * t);
    const fall = (this.motion === 'fall' || this.motion === 'drop') && t < 1;
    const arc = this.motion === 'leap' ? 4*t*(1-t) : 0;

    // Limbs: the moving one arcs out from the wall and over to its stone.
    for (let i = 0; i < 4; i++) {
      const p = this.now[i];
      if (fall) p.lerpVectors(this.from[i], this.to[i], this.motion === 'drop' ? t : t * t);
      else if (t >= 1) p.copy(this.to[i]);
      else if (this.limb === -2) {
        const u = THREE.MathUtils.clamp((t - this.delay[i])/this.span, 0, 1);
        p.lerpVectors(this.from[i], this.to[i], this.motion === 'leap' ? t : u*u*(3 - 2*u));
        if (this.motion !== 'leap') p.z += (i < 2 ? .16 : .22) * Math.sin(Math.PI*u);
      }
      else if (i !== this.limb) p.copy(this.to[i]);
      else if (this.motion === 'slip') {
        p.lerpVectors(this.from[i], this.slipAt, .85*Math.sin(Math.PI*t)); // reach, slide off, come back
        p.y -= .12*Math.max(0, t-.5);
      } else {
        p.lerpVectors(this.from[i], this.to[i], this.motion === 'leap' ? t : smooth);
        p.z += (i < 2 ? .16 : .22) * Math.sin(Math.PI*t);
      }
    }
    if (this.motion === 'leap' && t < 1) for (let i = 0; i < 4; i++) if (i !== this.limb || this.limb === -2) {
      this.now[i].z += arc*.32; // the whole body comes off the wall for a moment
      if (i >= 2) this.now[i].y += arc*.22;
    }

    // Body centre: halfway between hands and feet, out from the wall.
    this.hands.addVectors(this.now[0], this.now[1]).multiplyScalar(.5);
    this.feet.addVectors(this.now[2], this.now[3]).multiplyScalar(.5);
    this.center.addVectors(this.hands, this.feet).multiplyScalar(0.5);
    this.center.y += arc*.12*(this.to[Math.max(0,this.limb)].y-this.from[Math.max(0,this.limb)].y) - .095;
    this.center.z += OUT + (GRIP_OUT - OUT) * this.grip + arc*.2;

    // Lean the body along the face and roll it toward the higher hand.
    this.axis.subVectors(this.hands, this.feet);
    this.object.position.copy(this.center);
    this.object.rotation.set(Math.atan2(this.axis.z, this.axis.y), 0, -.55*Math.atan2(this.axis.x, this.axis.y));
    this.object.updateMatrixWorld();

    // Breathing chest.
    const chest = 1 + 0.05 * breath;
    this.torso.scale.set(chest, 1, chest);

    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      this.target.copy(this.now[s]);
      if (fall) this.target.copy(this.center).add(this.local.set(side * 0.45, 0.9, 0)); // arms flung up
      this.aim(this.arms[s], UP, ARM, side);
      this.target.copy(this.now[2+s]);
      this.aim(this.legs[s], DOWN, LEG, side);
    }
  }

  // Two equal segments. Project the bend direction perpendicular to the reach
  // so the elbow or knee can flex without lifting the hand or boot off the rock.
  private readonly bend = new THREE.Vector3();
  private aim(pivot: THREE.Object3D, base: THREE.Vector3, length: number, side:number): void {
    this.local.copy(this.target);
    this.object.worldToLocal(this.local).sub(pivot.position);
    const dist = this.local.length();
    this.axis.copy(this.local).normalize();
    this.bend.set(.72*side,0,base.y);
    this.bend.addScaledVector(this.axis,-this.axis.dot(this.bend)).normalize();
    const flex = Math.sqrt(Math.max(.002,length*length-dist*dist))*.5;
    this.bend.multiplyScalar(flex).addScaledVector(this.local,.5);
    const [upper,lower] = pivot.children;
    lower.position.copy(this.bend);
    const scale=2*this.bend.length()/length;
    upper.scale.y = lower.scale.y = scale;
    upper.quaternion.setFromUnitVectors(base,this.bend.normalize());
    lower.quaternion.setFromUnitVectors(base,this.local.sub(lower.position).normalize());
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
  const upper = new THREE.Group(), lower = new THREE.Group();
  const boot = new THREE.MeshLambertMaterial({color:DARK});
  const trim = new THREE.MeshBasicMaterial({color:0xffedcd});
  const half = length*.5;
  upper.add(box(thick,half*1.1,thick,mat,0,dir.y*half*.5,0));
  lower.add(box(thick,half,thick,mat,0,dir.y*half*.5,0));
  lower.add(box(thick*1.16,half*.39,thick*1.38,boot,0,dir.y*half*.83,-.025));
  lower.add(box(thick*1.08,.045,thick*1.08,trim,0,dir.y*half*.53,0));
  lower.add(box(thick*1.08,.09,thick*1.08,boot,0,0,0));
  pivot.add(upper,lower);
  parent.add(pivot);
  return pivot;
}
