import * as THREE from 'three';
import { CREAM } from '../ui/brand';
import { chalkGravity } from '../climber/Motion';

const count=48;

// One shared buffer, recycled oldest-first, even during back-to-back catches.
export class Chalk {
  private points=new THREE.BufferAttribute(new Float32Array(count*3),3);
  private velocity=new Float32Array(count*3);
  private life=new Float32Array(count);
  private cursor=0;
  readonly object=new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position',this.points),
    new THREE.PointsMaterial({color:CREAM,size:1.45,sizeAttenuation:false,
      transparent:true,opacity:.8,depthWrite:false})
  );
  constructor(){
    this.object.layers.set(1);
    this.object.frustumCulled=false;
    this.reset();
  }
  reset(){
    this.life.fill(0);
    this.points.array.fill(0);
    for(let i=0;i<count;i++) this.points.setY(i,-1e6);
    this.object.visible=false;
  }
  puff(at:THREE.Vector3,n:number){
    for(let i=0;i<n;i++){
      const k=this.cursor;
      this.cursor=(k+1)%count;
      this.points.setXYZ(k,at.x,at.y,at.z+.05);
      this.velocity[3*k]=(Math.random()-.5)*1.9;
      this.velocity[3*k+1]=Math.random()*1.15;
      this.velocity[3*k+2]=.15+Math.random()*.62;
      this.life[k]=.16+.32*Math.random();
    }
    this.points.needsUpdate=true;
    this.object.visible=true;
  }
  update(dt:number,gravity:number){
    if(!this.object.visible) return;
    const v=this.velocity, p=this.points.array, acceleration=chalkGravity(gravity);
    let active=false;
    for(let i=0;i<count;i++){
      if(this.life[i]<=0) continue;
      this.life[i]-=dt;
      if(this.life[i]<=0){this.points.setY(i,-1e6);continue;}
      active=true;
      const j=i*3;
      p[j]+=v[j]*dt;
      p[j+1]+=(v[j+1]-.5*acceleration*dt)*dt;
      p[j+2]+=v[j+2]*dt;
      v[j+1]-=acceleration*dt;
    }
    this.points.needsUpdate=true;
    this.object.visible=active;
  }
}
