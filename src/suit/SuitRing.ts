import * as THREE from 'three';
import type { Breath } from './Breath';

const DIM = new THREE.Color(0x7ba7bc);
const LIT = new THREE.Color(0x7fe8f0);
const FLASH = new THREE.Color(0xffffff);
const REST = new THREE.Color(0x53cfff);
const LOW = new THREE.Color(0xffbc53);
const DANGER = new THREE.Color(0xff5340);
const CRITICAL = new THREE.Color(0xff7140);
const RADIUS = 1.02;
const SEGMENTS = 96;

export class SuitRing {
  readonly object = new THREE.Group();
  private readonly arc = makeRing(.032);
  private flash = 0;
  vivid=false;

  constructor() {
    this.object.add(this.arc);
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
    const scale=this.vivid ? 1+.025*breath.value : 1;
    this.object.scale.set(scale,scale,1);
    this.arc.geometry.setDrawRange(0,6*Math.ceil(SEGMENTS*.78*energy/100));
    const color=resting ? REST : danger || exposed || dose>=1 ? DANGER : energy<12 ? CRITICAL : energy<26 || Math.abs(stress)>.7 ? LOW : breath.onBreath ? LIT : DIM;
    this.arc.material.color.copy(color).lerp(FLASH,danger?0:this.flash);
  }
}

function makeRing(width:number,start=Math.PI*.72) {
  const material = new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,fog:false});
  const mesh = new THREE.Mesh(new THREE.RingGeometry(RADIUS-width/2,RADIUS+width/2,SEGMENTS,1,start),material);
  mesh.renderOrder=10;
  return mesh;
}
