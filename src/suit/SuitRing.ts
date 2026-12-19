import * as THREE from 'three';
import type { Breath } from './Breath';

const DIM = new THREE.Color(0x7ba7bc);
const LIT = new THREE.Color(0x7fe8f0);
const FLASH = new THREE.Color(0xffffff);
const REST = new THREE.Color(0x53cfff);
const LOW = new THREE.Color(0xffbc53);
const DANGER = new THREE.Color(0xff5340);
const TRACK = new THREE.Color(0x253250);
const FROST = new THREE.Color(0xd4f1ff); // the track frosts over in the cold...
const HEAT = new THREE.Color(0xff7a2e); // ...and glows when the suit overheats
const RAD = new THREE.Color(0xc6ff3d); // dose taken, filling from the bottom of the ring
const RADIUS = 1.15;
const SEGMENTS = 96;

export class SuitRing {
  readonly object = new THREE.Group();
  private readonly arc = makeRing(.032);
  private readonly track = makeRing(.022);
  private readonly dose = makeRing(.022,-Math.PI/2);
  private flash = 0;
  private time=0;
  private refill=1;
  private resting=false;
  vivid=false;

  constructor() {
    this.track.renderOrder=9;
    this.track.material.color.copy(TRACK);
    this.dose.material.color.copy(RAD);
    this.dose.geometry.setDrawRange(0,0);
    this.object.add(this.track,this.dose,this.arc);
  }

  setHome(x:number,y:number,z:number) {
    this.object.position.set(x,y,z);
  }

  steady() { this.flash=1; }

  /**
   * stress: the suit's thermal load, -1 frozen .. +1 overheated.
   * dose: share of the radiation budget taken; exposed: a flare is reaching the climber.
   */
  update(dt:number, breath:Breath, energy=100, danger=false, resting=false, stress=0, dose=0, exposed=false) {
    this.flash=Math.max(0,this.flash-dt*4);
    this.time+=dt;
    if(this.resting && !resting) this.refill=0;
    this.resting=resting;
    this.refill+=dt;
    const bounce=.24*Math.exp(-6*this.refill)*Math.sin(13*this.refill);
    const r=this.vivid?.88+.24*breath.value+bounce:1;
    const wobble=this.vivid?(.024*Math.abs(stress)+.018*Math.min(1,dose)+(energy<12?.033:0))*Math.sin(this.time*13):0;
    this.object.scale.set(r+wobble,r-wobble,1);
    this.arc.geometry.setDrawRange(0,6*Math.ceil(SEGMENTS*energy/100));
    const color=resting ? REST : danger ? DANGER : energy<12 ? RAD : energy<26 ? LOW : breath.onBreath ? LIT : DIM;
    this.arc.material.color.copy(color).lerp(FLASH,danger?0:this.flash);
    const numb=this.vivid && Math.abs(stress)>=.7 ? .75+.25*Math.sin(performance.now()/90) : 1; // flickers when numb
    this.track.material.color.copy(TRACK).lerp(stress<0?FROST:HEAT,Math.min(1,Math.abs(stress)*1.15)*numb);
    this.dose.geometry.setDrawRange(0,6*Math.ceil(SEGMENTS*Math.min(1,dose)));
    this.dose.material.color.copy(RAD).multiplyScalar(this.vivid && exposed ? .6+.4*Math.sin(performance.now()/45) : dose>=1 ? 1 : .75);
  }
}

function makeRing(width:number,start=Math.PI/2) {
  const material = new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,fog:false});
  const mesh = new THREE.Mesh(new THREE.RingGeometry(RADIUS-width/2,RADIUS+width/2,SEGMENTS,1,start),material);
  mesh.renderOrder=10;
  return mesh;
}
