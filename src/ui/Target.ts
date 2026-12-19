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
  private readonly phases=Array.from({length:3},(_,i)=>new THREE.Mesh(
    new THREE.RingGeometry(.955,1,40,1,i*2.094,4.45),this.ring.material));
  private readonly sparks=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
    new THREE.MeshBasicMaterial({color:0xffdf81,depthTest:false,depthWrite:false,transparent:true}),8);
  private readonly matrix=new THREE.Matrix4();
  private age=1;
  private time=0;
  vivid=false;
  burst(){
    if(!this.vivid) return;
    this.age=0;
    this.sparks.position.copy(this.ring.position);
  }
  tick(dt:number,vivid:boolean){
    this.vivid=vivid;
    this.time+=dt;
    this.age+=dt;
    this.sparks.visible=vivid && this.age<.36;
    if(!this.sparks.visible) return;
    const t=this.age/.36;
    const r=this.radius*this.unit*(.7+1.35*(1-(1-t)**2));
    const size=this.unit*(5-3*t);
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4+.2;
      this.matrix.makeScale(size,size,1).setPosition(r*Math.cos(angle),r*Math.sin(angle),0);
      this.sparks.setMatrixAt(i,this.matrix);
    }
    this.sparks.instanceMatrix.needsUpdate=true;
    this.sparks.material.opacity=1-t*t;
  }
  private x=0;
  private y=0;
  private radius=0;
  private missTime=0;
  private unit=0;
  private sonarOn=false;
  constructor(camera:THREE.PerspectiveCamera){
    this.ring.add(this.arc,...this.phases);
    this.sparks.layers.set(1);
    this.sparks.visible=false;
    this.sparks.frustumCulled=false;
    this.sparks.renderOrder=21;
    camera.add(this.sparks);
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
      for(const phase of this.phases) phase.visible=false;
      const phase=this.vivid?(this.time% .7)/.7:.44;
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
    const spread=Math.max(0,1-b.value/.82);
    for(let i=0;i<3;i++){
      const phase=this.phases[i];
      phase.visible=this.vivid && !blocked && !b.onBreath;
      phase.rotation.z=this.time*(i===1?-2:1.45+i);
      phase.scale.setScalar(1+spread*(.16+.16*i));
    }
    this.ring.scale.setScalar(this.radius*this.unit*(1.25-b.value*.49));
    this.arc.scale.setScalar(this.vivid?1.6+.23*Math.sin(this.time*9):1.6);
    this.ring.rotation.z=this.vivid && !this.arc.visible ? this.time*2:0;
    if(!this.vivid) this.ring.scale.setScalar(this.radius*this.unit);
    this.ring.material.opacity=b.open?1:.75;
    this.ring.material.color.setHex(this.missTime||blocked?0xff7356:b.onBreath?0xffdf81:b.open?0x99ffff:0xdfebfa);
  }
}
