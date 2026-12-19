import * as THREE from 'three';

/** A rigid crossbar keeps the mission pennant open even in vacuum. */
export function summitFlag(summit: THREE.Vector3, wind: number) {
  const object = new THREE.Group();
  const metal = new THREE.MeshBasicMaterial({color:0xfff4cb});
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.022,.027,2.38,8),metal);
  pole.position.y = 1.15;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.032,.032,1.32),metal);
  arm.position.set(0,2.26,-.64);
  const cloth = new THREE.PlaneGeometry(1.3,.79,16,4);
  const canvas=document.createElement('canvas');
  canvas.width=64; canvas.height=40;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#fa5722';ctx.fillRect(0,0,64,40);
  ctx.fillStyle='#fff5d6';
  ctx.beginPath();ctx.arc(41,14,8,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(4,34);ctx.lineTo(25,7);ctx.lineTo(46,34);ctx.fill();
  ctx.fillStyle='#171833';
  ctx.beginPath();ctx.moveTo(15,34);ctx.lineTo(25,20);ctx.lineTo(35,34);ctx.fill();
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.NearestFilter;
  const fabric=new THREE.Mesh(cloth,new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}));
  fabric.rotation.y=Math.PI/2;
  fabric.position.set(0,1.84,-.67);
  object.add(pole,arm,fabric);
  object.position.copy(summit);
  object.visible=false;
  function plant(t:number) {
    object.visible=t>=1;
    const k=THREE.MathUtils.smoothstep(t,1,1.65);
    object.position.y=summit.y+.20+.43*(1-k);
    object.rotation.x=(1-k)*.32;
    if(wind===0) return;
    const pos=cloth.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=cloth.attributes.uv.getX(i);
      pos.setZ(i,.13*u*Math.sin(7*u-t*wind*.23+pos.getY(i)));
    }
    pos.needsUpdate=true;
  }
  return {object,plant};
}
