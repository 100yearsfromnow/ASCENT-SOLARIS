import * as THREE from 'three';
import type { Breath } from '../suit/Breath';

export function holdRadius(width:number){
  return Math.max(29,Math.min(41,width*.087));
}

/** Screen-space ring on the clean camera layer. Only the geometry pulses. */
export class Target {
  private readonly ring=new THREE.Mesh(new THREE.RingGeometry(.90,1,48),
    new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,transparent:true}));
  private readonly arc=new THREE.Mesh(new THREE.RingGeometry(.91,1,32,Math.PI*.14,Math.PI*.72),this.ring.material);
  vivid=false;
  private x=0;
  private y=0;
  private radius=0;
  private missTime=0;
  private unit=0;
  private sonarOn=false;
  constructor(camera:THREE.PerspectiveCamera){
    this.ring.add(this.arc);
    this.ring.traverse(o=>{o.layers.set(1);o.renderOrder=20;});
    camera.add(this.ring);
    this.resize(camera);
    this.hide();
  }
  resize(camera:THREE.PerspectiveCamera){
    this.unit=2*Math.tan(camera.fov*Math.PI/360)/innerHeight;
  }
  gap(on:boolean){ this.arc.visible=on; }
  sonar(on:boolean){ this.sonarOn=on; }
  hide(){
    this.ring.visible=this.sonarOn;
    if(this.sonarOn){
      this.arc.visible=false;
      this.ring.position.set(0,0,-1);
      const phase=(performance.now()%700)/700;
      this.ring.scale.setScalar((40+100*phase)*this.unit);
      this.ring.material.color.setHex(0x7fe8f0);
      this.ring.material.opacity=1-phase;
    }
  }
  hit(x:number,y:number){
    return this.ring.visible && !this.sonarOn && Math.hypot(x-this.x,y-this.y)<=this.radius;
  }
  miss(){this.missTime=.22;}
  draw(x:number,y:number,b:Breath,blocked:boolean,dt:number){
    this.ring.visible=true;
    this.x=x;this.y=y;
    this.radius=holdRadius(innerWidth);
    this.missTime=Math.max(0,this.missTime-dt);
    this.ring.position.set((x-innerWidth/2)*this.unit,(innerHeight/2-y)*this.unit,-1);
    this.ring.scale.setScalar(this.radius*this.unit*(1.25-b.value*.49));
    this.arc.scale.setScalar(this.vivid?1.6+.23*Math.sin(performance.now()*.009):1.6);
    this.ring.rotation.z=this.vivid && !this.arc.visible ? performance.now()*.002:0;
    this.ring.scale.y*=this.vivid && !this.arc.visible ? .94+.06*b.value:1;
    this.ring.material.opacity=b.open?1:.75;
    this.ring.material.color.setHex(this.missTime||blocked?0xff7356:b.onBreath?0xffdf81:b.open?0x99ffff:0xdfebfa);
  }
}
