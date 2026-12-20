import * as THREE from 'three';
import type {Route} from './Route';
import {rover} from '../fx/Rover';

// A small shelf beyond the reach of the route. No collision or target proxies.
export function relic(id:string,route:Route){
  const group=new THREE.Group();
  const anchor=route.rows[Math.round(route.last*.38)][0].pos;
  group.position.copy(anchor).add(new THREE.Vector3(-3.85,0,.64));
  group.rotation.y=.48;
  const iron=0x293550, ivory=0xffe6b2, amber=0xff642c;
  function block(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color}));
    m.position.set(x,y,z);
    group.add(m);
    return m;
  }
  block(.65,-.14,0,3.7,.28,1.42,iron);
  block(.65,.01,0,3.72,.045,1.43,ivory);
  if(id==='moon'){
    const {body,jets}=rover();
    jets.forEach(j=>j.visible=false);
    body.rotation.y=1.25;body.scale.setScalar(.62);body.position.y=.4;
    group.add(body);
  }else if(id==='miranda'){
    for(let i=0;i<9;i++) block(-1+i*.21,.13+i*.23,0,.48,.16,.8,i%2?ivory:0xb193ff);
  }else if(id==='pluto'){
    block(0,1,0,1.28,2,.32,iron);
    block(0,.93,.18,1,1.86,.06,0x86ffed);
    block(-.08,.88,.22,.84,1.76,.04,0x170b35);
  }else if(id==='earth'||id==='titan'){
    const tent=new THREE.Mesh(new THREE.ConeGeometry(1.24,1.42,4),new THREE.MeshLambertMaterial({color:amber,flatShading:true}));
    tent.position.y=.74;tent.rotation.y=.785;group.add(tent);
    block(0,.32,.74,.36,.58,.06,iron);
    block(0,.38,.79,.23,.39,.04,ivory);
  }else if(id==='mars'||id==='triton'){
    const helmet=new THREE.Mesh(new THREE.SphereGeometry(.46,12,8),new THREE.MeshLambertMaterial({color:ivory}));
    helmet.position.y=.49;group.add(helmet);
    block(0,.53,.36,.7,.36,.22,iron);
    block(-.14,.62,.48,.26,.04,.02,0x80ffff);
    block(0,.09,0,.71,.14,.65,amber);
  }else{
    const probe=block(0,.75,0,.55,.61,.46,ivory);
    probe.rotation.z=.28;
    for(const side of [-1,1]){
      block(.77*side,.75+.22*side,0,.93,.46,.08,0x5879ef).rotation.z=.28;
    }
    block(0,.64,0,.06,1.3,.06,iron);
    block(0,1.31,0,.13,.13,.13,amber);
  }
  return group;
}
