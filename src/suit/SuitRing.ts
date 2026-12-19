import * as THREE from 'three';
import type { Breath } from './Breath';

const DIM = new THREE.Color(0x7ba7bc);
const LIT = new THREE.Color(0x7fe8f0);
const FLASH = new THREE.Color(0xffffff);
const REST = new THREE.Color(0x53cfff);
const LOW = new THREE.Color(0xffbc53);
const DANGER = new THREE.Color(0xff5340);
const RADIUS = 1.15;
const SEGMENTS = 96;

export class SuitRing {
  readonly object = new THREE.Group();
  private readonly arc = makeRing(.032);
  private flash = 0;

  constructor() {
    const track = makeRing(.022);
    track.renderOrder=9;
    track.material.color.setHex(0x253250);
    this.object.add(track,this.arc);
  }

  setHome(x:number,y:number,z:number) {
    this.object.position.set(x,y,z);
  }

  steady() { this.flash=1; }

  update(dt:number, breath:Breath, energy=100, danger=false, resting=false) {
    this.flash=Math.max(0,this.flash-dt*4);
    this.object.scale.setScalar(.88+.24*breath.value);
    this.arc.geometry.setDrawRange(0,6*Math.ceil(SEGMENTS*energy/100));
    const color=resting ? REST : danger ? DANGER : energy<26 ? LOW : breath.onBreath ? LIT : DIM;
    this.arc.material.color.copy(color).lerp(FLASH,danger?0:this.flash);
  }
}

function makeRing(width:number) {
  const material = new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,fog:false});
  const mesh = new THREE.Mesh(new THREE.RingGeometry(RADIUS-width/2,RADIUS+width/2,SEGMENTS,1,Math.PI/2),material);
  mesh.renderOrder=10;
  return mesh;
}
