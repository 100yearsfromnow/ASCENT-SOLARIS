import * as THREE from 'three';
import { CREAM, NIGHT, drawMark } from '../ui/brand';

/** A signed flag already waits on Pluto. Its copies emerge as the camera retreats. */
export function returnField(summit:THREE.Vector3){
  const canvas=document.createElement('canvas');
  canvas.width=256; canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const count=2048;
  const flags=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7,.85),
    new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}),count);
  const poles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.022,.022,2.5,5),
    new THREE.MeshBasicMaterial({color:CREAM}),count);
  const group=new THREE.Group();
  group.position.copy(summit);
  group.visible=false;
  const ice=new THREE.Mesh(new THREE.CylinderGeometry(53,57,3,48),
    new THREE.MeshStandardMaterial({color:0x232049,flatShading:true}));
  ice.position.y=-1.9;
  group.add(flags,poles,ice);
  group.traverse(node=>node.layers.set(1));
  ice.layers.set(0);
  const m=new THREE.Matrix4();
  for(let i=0;i<count;i++){
    const r=i?5+Math.sqrt(i)*1.02:0;
    const x=i?r*Math.cos(i*2.4):-.8, z=i?r*Math.sin(i*2.4):0;
    poles.setMatrixAt(i,m.makeTranslation(x,.85,z));
    flags.setMatrixAt(i,m.makeRotationY(1.23).setPosition(x+.28,1.69,z-.81));
  }
  return {group,sign(name:string){
    ctx.fillStyle=NIGHT;ctx.fillRect(0,0,256,128);
    drawMark(ctx,128,40,100);
    ctx.fillStyle=CREAM;ctx.font='bold 31px monospace';ctx.textAlign='center';
    ctx.fillText(name,128,110,238);
    map.needsUpdate=true;
  },reveal(k:number){
    group.visible=true;
    ice.visible=k>0;
    ice.scale.setScalar(Math.sqrt(k));
    flags.count=poles.count=1+Math.floor((count-1)*k);
  }};
}
