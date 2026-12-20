import { dropFraction, lift, settle } from './Motion';
import { ORANGE } from '../ui/brand';
import * as THREE from 'three';
import { CLIMB, FALL, IDLE, JUMP, Rig, VICTORY } from './Rig';

/** Suit colours; the same suit on every world. */
const SUIT = ORANGE;
const DARK = 0x14172d;
const GLOW = 0x7fe8f0;

const ARM = 0.62; // nominal limb lengths, metres; limbs stretch to reach
const LEG = 0.72;
const OUT = 0.405; // body centre distance out from the wall
const GRIP_OUT = 0.1; // ...pulled in while bracing against the wind
const BOOT_OUT = 0.04; // boots stand a little proud of the stone
const MAX_RATE = 1.25; // fastest a clip plays, times its own speed
const JUMP_FROM = 0.24; // the jump clip's crouch ends here; a leap starts in the air
const IDLE_AFTER = 0.3; // seconds braced or resting before the idle clip takes over
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);

export type Motion = 'reach' | 'leap' | 'slip' | 'fall';

/**
 * A low-poly free solo climber with four independent limbs, in the order left
 * hand, right hand, left foot, right foot. Each limb rests on its own stone; the
 * body hangs between them. One limb moves at a time, so three stay on the rock.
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
  private limb = -1; // the limb moving, or -1 for all of them (a fall)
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

  private readonly shell=new THREE.MeshLambertMaterial({color:SUIT,emissive:0x9c2904,flatShading:true});
  private strain=0;
  private lead=1;
  private landingAge=1;
  private impact=0;
  private momentum=0;
  expressive=false;
  slowDrop=false;
  /** Share of the weight on the boots, from Body.balance: the hips settle over it. */
  weight=.5;
  /** 0 swinging .. 1 planted: a poor stance sways a little. */
  steady=1;
  private hips=.5;
  private hovering=-1;
  private readonly hoverAt=new THREE.Vector3();
  /** Reach a limb toward a point while the player drags it, or stop (-1). */
  hover(limb:number,point?:THREE.Vector3){
    this.hovering=limb;
    if(point) this.hoverAt.copy(point);
  }
  get flight(){return this.leaping ? lift(this.t) : 0;}
  get plunge(){return this.slowDrop && this.busy ? lift(this.t) : 0;}
  land(force:number){
    this.impact=force;
    this.landingAge=0;
  }
  private clock=0;
  get leaping(){return this.busy && this.motion==='leap';}
  react(stress:number,thermal:number,dose:number){
    this.strain=stress;
    this.shell.emissive.setRGB(.31+Math.max(0,thermal)*.57,
      .02+.28*Math.min(1,dose)+.42*Math.max(0,-thermal),.65*Math.max(0,-thermal));
    this.rig.suit.emissive.copy(this.shell.emissive);
  }

  /** The Tripo model; the box rig stands in until it loads, or if it never does. */
  private readonly rig:Rig;
  /** How firmly IK holds the model's limbs to their stones, against the clip's own pose. */
  private hold=1;
  private climbRate=1;
  /** The climb clip's playback rate, eased so the body never stops dead after a move. */
  private climbSpeed=0;
  private still=0;
  private resting=false;
  private summit=false;

  constructor() {
    const suit=this.shell;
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
    for (const side of [-1, 1]) this.arms.push(limb(this.object, side * 0.26, 0.32, ARM, 0.11, suit, UP));
    for (const side of [-1, 1]) this.legs.push(limb(this.object, side * 0.11, -0.24, LEG, 0.16, suit, DOWN));
    this.object.traverse(node => { node.layers.set(1); node.castShadow = true; });
    this.rig=new Rig(import.meta.env.BASE_URL+'models/climber.glb',()=>{
      for(const part of [fallback,this.torso,...this.arms,...this.legs]) part.visible=false;
      this.rig.suit.emissive.copy(this.shell.emissive);
    });
    this.object.add(this.rig.root);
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
    this.summit=true;
    this.rig.play(VICTORY);
    // The model pulls up on its hands, then lets go to celebrate.
    const hands=1-THREE.MathUtils.smoothstep(seconds,.35,.9);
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
      this.hold=hands;
      this.aim(this.arms[i],UP,ARM,side);
      this.hold=1;
    }
  }

  /** Stand on the ledge, sink onto the boots and lower one arm while breathing. */
  rest(breath:number) {
    this.resting=true;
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
    this.summit=false;
    this.impact=this.momentum=0;
    this.lead=1;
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
    this.animate();
  }

  // Each move plays its clip. A climb move is half the climb cycle, time-scaled to
  // fit but capped, so short moves don't run the clip at several times its speed.
  // A leap skips the jump clip's wind-up and plays its flight.
  private animate(){
    if(this.motion==='leap'){
      this.rig.play(JUMP,true);
      this.rig.seek(JUMP,JUMP_FROM);
      this.rig.speed(JUMP,Math.min(MAX_RATE,(.62-JUMP_FROM)*this.rig.duration(JUMP)/Math.max(.2,this.duration)));
    }else if(this.motion==='fall') this.rig.play(FALL);
    else this.climbRate=Math.min(MAX_RATE,this.rig.duration(CLIMB)/2/this.duration);
  }

  stride(points:THREE.Vector3[],duration:number,leap:boolean,beat:boolean){
    this.momentum=Math.min(1,this.momentum+.42);
    this.lead*=-1;
    this.fallTo(points,duration);
    this.motion=leap?'leap':beat?'reach':'slip';
    this.animate();
  }

  /** Come off the rock and drop onto a new stance. */
  private catching=false;
  fallTo(points: THREE.Vector3[], duration: number, catching=false): void {
    this.catching=catching;
    for (let i = 0; i < 4; i++) {
      this.from[i].copy(this.now[i]);
      this.place(this.to[i], points[i], i);
    }
    this.limb = -1;
    this.motion = 'fall';
    this.duration = duration;
    this.t = 0;
    this.animate();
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
    this.landingAge+=dt;
    this.momentum*=Math.exp(-dt*1.05);
    const smooth = t * t * (3 - 2 * t);
    const fall = this.motion === 'fall' && t < 1;
    const arc = this.motion === 'leap' ? 4*t*(1-t) : 0;

    // Limbs: the moving one arcs out from the wall and over to its stone.
    for (let i = 0; i < 4; i++) {
      const p = this.now[i];
      if (fall) p.lerpVectors(this.from[i], this.to[i], this.slowDrop ? dropFraction(t) : t*t);
      else if(this.limb===-1 && t<1){
        // One limb after another, left hand, right boot, right hand, left boot: a climb, not a hop.
        const phase=this.motion==='leap'?t:THREE.MathUtils.smoothstep(t,[0,.37,.18,.55][i], [.45,.82,.63,1][i]);
        p.lerpVectors(this.from[i],this.to[i],phase);
        p.z+=.15*Math.sin(Math.PI*phase);
        if(this.motion==='slip') p.y-=.18*Math.sin(Math.PI*Math.min(1,t*3));
      }
      else if (i !== this.limb || t >= 1) {
        p.copy(this.to[i]);
        // A dragged limb lifts off and leans toward the finger, without letting go.
        if (i === this.hovering && t >= 1) { p.lerp(this.hoverAt, .32); p.z += .1; }
      }
      else if (this.motion === 'slip') {
        p.lerpVectors(this.from[i], this.slipAt, .85*Math.sin(Math.PI*t)); // reach, slide off, come back
        p.y -= .12*Math.max(0, t-.5);
      } else {
        p.lerpVectors(this.from[i], this.to[i], this.motion === 'leap' ? t : smooth);
        p.z += (i < 2 ? .16 : .22) * Math.sin(Math.PI*t);
      }
    }
    if (this.motion === 'leap' && t < 1) for (let i = 0; i < 4; i++) if (i !== this.limb) {
      this.now[i].z += arc*.32; // the whole body comes off the wall for a moment
      if (i >= 2) this.now[i].y += arc*.22;
    }

    // Body centre: halfway between hands and feet, out from the wall.
    this.hands.addVectors(this.now[0], this.now[1]).multiplyScalar(.5);
    this.feet.addVectors(this.now[2], this.now[3]).multiplyScalar(.5);
    this.center.addVectors(this.hands, this.feet).multiplyScalar(0.5);
    // Sideways, the hips hang under the hands or stand over the boots, wherever the weight is.
    this.hips += (this.weight - this.hips) * Math.min(1, dt * 5);
    this.center.x = this.hands.x + (this.feet.x - this.hands.x) * this.hips;
    this.center.y += arc*.12*(this.to[Math.max(0,this.limb)].y-this.from[Math.max(0,this.limb)].y) - .095;
    this.center.z += OUT + (GRIP_OUT - OUT) * this.grip + arc*.2;

    // Lean the body along the face and roll it toward the higher hand.
    this.axis.subVectors(this.hands, this.feet);
    this.object.position.copy(this.center);
    this.object.rotation.set(Math.atan2(this.axis.z, this.axis.y), 0, -.55*Math.atan2(this.axis.x, this.axis.y));
    // Keep center and all four anchors independent of cosmetic weight transfer.
    const swing=this.expressive && !fall && this.limb===-1 ? lift(t) : 0;
    if(this.expressive){
      const recoil=this.impact*settle(this.landingAge);
      this.object.position.x+=this.lead*.095*swing;
      this.object.position.y-=.12*recoil+(.045-.12*this.momentum)*swing;
      this.object.rotation.y+=this.lead*.18*swing;
      this.object.rotation.x+=.09*recoil;
      // An unsteady stance sways slowly on its arms.
      const sway=(1-this.steady)*(fall?0:1);
      this.object.position.x+=.05*sway*Math.sin(this.clock*2.3);
      this.object.rotation.z+=.06*sway*Math.sin(this.clock*2.3+.6);
    }
    this.object.updateMatrixWorld();

    // Breathing chest.
    this.clock+=dt;
    const chest = 1 + (.05+.095*this.strain)*breath;
    this.torso.scale.set(chest, 1, chest);
    if(this.rig.ready){
      // Falling lets the fall clip flail, then grabs the new stance; a leap shows the jump mid-air.
      // Bracing and resting only switch to idle once they last, so a flickering warning can't toggle clips.
      this.still=this.gripping || this.resting ? this.still+dt : 0;
      const clip=this.summit ? VICTORY : fall ? FALL : this.motion==='leap' && t<1 ? JUMP
        : this.still>IDLE_AFTER ? IDLE : CLIMB;
      this.rig.play(clip);
      this.climbSpeed+=((t<1 ? this.climbRate : .15)-this.climbSpeed)*(1-Math.exp(-dt*6));
      this.rig.speed(CLIMB,this.climbSpeed);
      this.resting=false;
      // Look up the route on the wall; not while flailing or celebrating.
      this.rig.update(dt,chest,this.axis.set(0,1,0).applyQuaternion(this.object.quaternion),fall || this.summit ? 0 : .8);
      if(this.summit) return; // plant() places the limbs
      this.hold=fall ? THREE.MathUtils.smoothstep(t,.7,1) : 1-.6*arc;
      this.rig.settle(this.now,this.object,this.hold,dt);
    }

    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      this.target.copy(this.now[s]);
      // A searching glove sweeps across the lip before the fingers close.
      if(this.expressive && !fall && t<1 && (this.limb===s || this.limb===-1)){
        const probe=Math.sin(Math.PI*THREE.MathUtils.smoothstep(t,.54,.99));
        this.target.x+=side*.063*probe;
        this.target.y+=.075*probe;
      }
      // Strain shakes the hands; on the skinned arm a small, slower tremor reads better than a buzz.
      if(this.rig.ready) this.target.x+=.007*this.strain*Math.sin(this.clock*19+s*3);
      else this.target.x+=.022*this.strain*Math.sin(this.clock*47+s*3);
      if(fall && this.catching && this.expressive && s===0){
        // The leading hand arrests the fall before the other three anchors settle.
        this.target.lerp(this.to[s],THREE.MathUtils.smoothstep(t,0,.44));
        this.hold=1;
      }else if(fall){
        this.local.set(side*.45,.9,0).add(this.center);
        // Let go progressively, then reach back toward the wall.
        this.target.lerp(this.local,this.expressive ? 4*t*(1-t) : 1);
      }
      this.aim(this.arms[s], UP, ARM, side);
      if(fall && this.catching) this.hold=THREE.MathUtils.smoothstep(t,.7,1);
      this.target.copy(this.now[2+s]);
      if(this.expressive && !fall && this.strain>.4 && (this.limb===2+s || this.limb===-1)){
        this.target.y-=.14*this.strain*Math.sin(Math.PI*THREE.MathUtils.smoothstep(t,.68,1));
      }
      if(this.expressive && (fall || arc>0)){
        const kick=fall ? lift(t) : swing;
        this.target.x+=side*.21*kick;
        this.target.y+=kick*(side===this.lead ? .24 : -.14);
        this.target.z+=.15*kick;
      }
      this.aim(this.legs[s], DOWN, LEG, side);
    }
    this.hold=1;
  }

  // Two equal segments. Project the bend direction perpendicular to the reach
  // so the elbow or knee can flex without lifting the hand or boot off the rock.
  private readonly bend = new THREE.Vector3();
  private aim(pivot: THREE.Object3D, base: THREE.Vector3, length: number, side:number): void {
    if(this.rig.ready){
      const limb=base===UP ? this.arms.indexOf(pivot) : 2+this.legs.indexOf(pivot);
      this.bend.set(.72*side,0,base.y).applyQuaternion(this.object.quaternion);
      this.rig.reach(limb,this.target,this.bend,this.hold);
      return;
    }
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
