import * as THREE from 'three';
import { models } from '../climber/Rig';

// The box-built rover this model replaced: 3.53 m nose to tail along z, 2.14 m
// across, 1.9 m tall, tyres down to y = -0.6. The model is fitted inside that box.
const LENGTH = 3.53, WIDTH = 2.14, TALL = 1.9, GROUND = -.6;
const REAR = 1.62; // the ion drives' nozzles
const NOZZLE_X = .27, NOZZLE_Y = .57; // where the model's nozzles sit, as shares of its width and height

/**
 * The touring rover, nose towards negative Z: the Tripo model in `hull` (which
 * Transit bounces, as its wheels are not separate meshes) and the two ion jets.
 */
export function rover(){
  const body=new THREE.Group();
  const hull=new THREE.Group();
  body.add(hull);
  models.load(import.meta.env.BASE_URL+'models/rover.glb',({scene})=>{
    scene.traverse(node=>{
      if(!(node instanceof THREE.Mesh)) return;
      const old=node.material as THREE.MeshStandardMaterial;
      node.material=new THREE.MeshLambertMaterial({map:old.map,flatShading:true});
      old.dispose();
    });
    scene.rotation.y=Math.PI/2; // the model's nose points along +x
    scene.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(scene), size=box.getSize(new THREE.Vector3());
    scene.scale.setScalar(Math.min(LENGTH/size.z,WIDTH/size.x,TALL/size.y));
    scene.updateMatrixWorld(true);
    box.setFromObject(scene);
    scene.position.set(-(box.min.x+box.max.x)/2,GROUND-box.min.y,REAR-box.max.z);
    hull.add(scene);
    // The jets fire from the model's own two thruster nozzles, high on its tail.
    box.setFromObject(scene).getSize(size);
    for(const jet of jets){
      jet.position.set(Math.sign(jet.position.x)*NOZZLE_X*size.x,GROUND+NOZZLE_Y*size.y,REAR);
      jet.userData.rear=REAR-.18; // start inside the nozzle, so no gap shows at an angle
    }
  });
  const jets:THREE.Mesh[]=[];
  const cyan=0x5af3ff, hot=0xe8ffff;
  for(const s of [-1,1]) for(const [radius,color,opacity] of [[.18,cyan,.75],[.105,hot,.98]]){
    const jet=new THREE.Mesh(new THREE.ConeGeometry(radius,1,16),new THREE.MeshBasicMaterial({
      color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    jet.rotation.x=Math.PI/2;jet.position.set(s*.485,.21,REAR);
    jet.userData.length=radius/.18;
    jet.userData.rear=REAR;
    hull.add(jet);jets.push(jet);
  }
  return {body,hull,jets};
}
