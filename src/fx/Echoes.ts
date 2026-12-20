import * as THREE from 'three';
import { ORANGE } from '../ui/brand';

/**
 * Capture the actual articulated rig, reusing two sets of instance transforms:
 * a box per visible mesh, or per traced bone of a skinned body.
 */
export class Echoes {
  readonly object=new THREE.Group();
  private readonly geometry=new THREE.BoxGeometry();
  private readonly ghosts=[.44,.20,.48].map(opacity=>{
    const mesh=new THREE.InstancedMesh(this.geometry,new THREE.MeshBasicMaterial({
      color:ORANGE,transparent:true,opacity,depthWrite:false,fog:false
    }),64);
    mesh.layers.set(1);
    mesh.frustumCulled=false;
    mesh.visible=false;
    mesh.count=0;
    this.object.add(mesh);
    return mesh;
  });
  private matrix=new THREE.Matrix4();
  private size=new THREE.Vector3();
  private offset=new THREE.Vector3();
  private elapsed=0;
  private cursor=0;

  reset(){
    for(const ghost of this.ghosts){ghost.visible=false;ghost.count=0;}
  }

  update(rig:THREE.Group,dt:number,time:number,world:string,leaping:boolean,stress:number){
    const [first,second,shadow]=this.ghosts;
    const companion=world==='earth'||world==='moon';
    shadow.visible=companion;
    first.visible=second.visible=leaping;
    if(!leaping) first.count=second.count=0;
    if(!companion && !leaping) return;
    this.elapsed+=dt;
    if(this.elapsed<.075) return;
    this.elapsed=0;
    const trail=this.ghosts[this.cursor];
    this.cursor=1-this.cursor;
    trail.material.opacity=.44;
    this.ghosts[this.cursor].material.opacity=.20;
    shadow.material.color.setHex(world==='moon'?0x08051a:0x92ffef);
    shadow.material.opacity=.28+.35*stress;
    shadow.position.set(world==='moon'?-1.15:1.22,.36*Math.sin(time*1.6)+(world==='earth'?-1.75:.62),-.24);
    shadow.scale.x=1+.32*stress*Math.sin(time*2);
    rig.updateMatrixWorld(true);
    let n=0;
    const stamp=()=>{
      if(leaping) trail.setMatrixAt(n,this.matrix);
      if(companion){
        this.matrix.elements[13]+=.13*Math.sin(time*3+this.matrix.elements[13]*4);
        shadow.setMatrixAt(n,this.matrix);
      }
      n++;
    };
    rig.traverseVisible(node=>{
      if(n>=64) return;
      // A skinned body: one box along each traced bone, to its first child bone.
      if(node instanceof THREE.Bone && node.userData.echo){
        const length=(node.userData.tip as THREE.Bone).position.length(), width=length*node.userData.echo;
        this.matrix.makeTranslation(0,length/2,0).scale(this.size.set(width,length,width)).premultiply(node.matrixWorld);
        stamp();
        return;
      }
      if(!(node instanceof THREE.Mesh) || node instanceof THREE.SkinnedMesh) return;
      const geo=node.geometry;
      if(!geo.boundingBox) geo.computeBoundingBox();
      geo.boundingBox.getSize(this.size);
      geo.boundingBox.getCenter(this.offset);
      this.matrix.makeTranslation(this.offset).scale(this.size).premultiply(node.matrixWorld);
      stamp();
    });
    if(leaping){trail.count=n;trail.instanceMatrix.needsUpdate=true;}
    if(companion){shadow.count=n;shadow.instanceMatrix.needsUpdate=true;}
  }
}
