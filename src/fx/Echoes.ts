import * as THREE from 'three';
import { ORANGE } from '../ui/brand';

/**
 * The leap afterimage: two ghosts of the articulated rig, reusing their instance
 * transforms. A box per visible mesh, or per traced bone of a skinned body. It
 * shows only while leaping, so it never stacks on the world's vision for long.
 */
export class Echoes {
  readonly object=new THREE.Group();
  private readonly geometry=new THREE.BoxGeometry();
  private readonly ghosts=[.44,.20].map(opacity=>{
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

  update(rig:THREE.Group,dt:number,leaping:boolean){
    if(!leaping) return this.reset();
    for(const ghost of this.ghosts) ghost.visible=true;
    this.elapsed+=dt;
    if(this.elapsed<.075) return;
    this.elapsed=0;
    const trail=this.ghosts[this.cursor];
    this.cursor=1-this.cursor;
    trail.material.opacity=.44;
    this.ghosts[this.cursor].material.opacity=.20;
    rig.updateMatrixWorld(true);
    let n=0;
    rig.traverseVisible(node=>{
      if(n>=64) return;
      // A skinned body: one box along each traced bone, to its first child bone.
      if(node instanceof THREE.Bone && node.userData.echo){
        const length=(node.userData.tip as THREE.Bone).position.length(), width=length*node.userData.echo;
        this.matrix.makeTranslation(0,length/2,0).scale(this.size.set(width,length,width)).premultiply(node.matrixWorld);
        trail.setMatrixAt(n++,this.matrix);
        return;
      }
      if(!(node instanceof THREE.Mesh) || node instanceof THREE.SkinnedMesh) return;
      const geo=node.geometry;
      if(!geo.boundingBox) geo.computeBoundingBox();
      geo.boundingBox.getSize(this.size);
      geo.boundingBox.getCenter(this.offset);
      this.matrix.makeTranslation(this.offset).scale(this.size).premultiply(node.matrixWorld);
      trail.setMatrixAt(n++,this.matrix);
    });
    trail.count=n;
    trail.instanceMatrix.needsUpdate=true;
  }
}
