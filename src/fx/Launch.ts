import * as THREE from 'three';
import { earthrise } from './Lunar';
import { createStarfield } from './Starfield';
import { stage } from './Turntable';
import { NIGHT } from '../ui/brand';

export class Launch {
  readonly scene=new THREE.Scene();
  readonly camera=new THREE.PerspectiveCamera(46,1,.1,1500);
  private globe=earthrise({direction:[0,0,-1],radius:1/700});
  private sky=stage(new THREE.Color(NIGHT),new THREE.Color(0x352b88),'earth');
  private time=0;
  constructor(){
    this.scene.add(this.sky,createStarfield(2300,850),this.globe);
  }
  update(dt:number,aspect:number,intro:number,vivid:boolean){
    this.camera.aspect=aspect;
    this.camera.updateProjectionMatrix();
    if(vivid) this.time+=dt;
    const u=this.sky.material.uniforms;
    u.time.value=this.time;
    u.aspect.value=aspect;
    u.strength.value=vivid?.54:0;
    const zoom=vivid?Math.max(0,intro)**3:0;
    this.globe.position.set(0,intro<0?1.24:.54,-5);
    this.globe.scale.setScalar(Math.min(.81,aspect*1.44)*(1+zoom*4));
    this.globe.material.uniforms.time.value=this.time;
    this.globe.material.uniforms.spin.value=this.time*.014+zoom*.12;
  }
}
