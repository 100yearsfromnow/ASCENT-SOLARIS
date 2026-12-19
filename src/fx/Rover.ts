import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** The touring rover is built in longitudinal sections, nose towards negative Z. */
export function rover(){
  const body=new THREE.Group();
  const shell=0xe5e4db, flame=0xff5316, ink=0x12182a, alloy=0x78869c;
  const glass=0x154468, rubber=0x10111d, tread=0x282e41;
  const cyan=0x5af3ff, hot=0xe8ffff, red=0xff4216;
  const batches=new Map<number,THREE.BufferGeometry[]>();
  function part(color:number,g:THREE.BufferGeometry,x:number,y:number,z:number,rx=0,ry=0,rz=0){
    g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
    if(!batches.has(color)) batches.set(color,[]);
    g.deleteAttribute('uv');
    batches.get(color)!.push(g.index?g.toNonIndexed():g);
  }
  function trim(color:number,w:number,h:number,d:number,x:number,y:number,z:number,tilt=0){
    part(color,new RoundedBoxGeometry(w,h,d,1,.04),x,y,z,tilt);
  }
  function strut(color:number,a:number[],b:number[],r:number){
    const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
    const dir=end.clone().sub(start), mid=start.lerp(end,.5);
    const g=new THREE.CylinderGeometry(r,r,dir.length(),8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()));
    part(color,g,mid.x,mid.y,mid.z);
  }
  // Each section specifies longitudinal position, half-width, centre height, half-height.
  function hull(color:number,sections:number[][],offset=0){
    const vertices:number[]=[],indices:number[]=[];
    const n=20;
    sections.forEach(([z,w,y,h],j)=>{
      for(let i=0;i<n;i++){
        const t=i*2*Math.PI/n;
        const round=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.72);
        vertices.push(offset+w*round(Math.cos(t)),y+h*round(Math.sin(t)),z);
        const k=j*n+i,m=j*n+(i+1)%n;
        if(j>0) indices.push(k-n,m-n,k,k,m-n,m);
        if(i>0 && i<n-1){
          if(!j) indices.push(0,i+1,i);
          if(j===sections.length-1) indices.push(j*n,k,m);
        }
      }
    });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setIndex(indices);g.computeVertexNormals();
    part(color,g,0,0,0);
  }
  hull(ink,[[-1.86,.24,.13,.12],[-1.4,.69,.05,.26],[.6,.77,.01,.29],[1.4,.58,.06,.18]]);
  hull(shell,[[-1.91,.19,.23,.07],[-1.55,.62,.25,.22],[-.6,.8,.26,.34],[.48,.72,.25,.28],[1.43,.61,.19,.16]]);
  hull(flame,[[-1.57,.32,.39,.08],[-.92,.68,.49,.29],[-.35,.68,.51,.33],[.29,.58,.48,.23],[.75,.4,.38,.09]]);
  hull(glass,[[-1.5,.24,.48,.04],[-1.06,.54,.63,.19],[-.59,.61,.69,.3],[-.21,.58,.68,.31],[.17,.49,.63,.21],[.4,.39,.55,.08]]);
  hull(shell,[[-.97,.28,.87,.025],[-.58,.49,.962,.065],[-.17,.47,.96,.067],[.09,.38,.90,.045]]);
  trim(ink,.72,.1,.76,0,.49,.83,.20);
  for(let i=0;i<6;i++) trim(alloy,.56-i*.028,.05,.06,0,.614-i*.022,.56+i*.102,.16);
  trim(flame,.23,.14,.09,0,.22,1.44);
  trim(red,.37,.044,.03,0,.04,1.43);
  const jets:THREE.Mesh[]=[];
  for(const s of [-1,1]){
    strut(shell,[s*.45,.95,-.16],[s*.535,.53,.37],.042);
    strut(alloy,[s*.2,.89,.1],[s*.34,.58,.4],.024);
    strut(cyan,[s*.1,.915,.098],[s*.31,.915,.098],.015);
    hull(flame,[[-1.59,.06,.24,.05],[-1.15,.175,.32,.105],[.18,.186,.30,.14],[1.42,.109,.28,.058]],s*.77);
    // Six rounded tyres with staggered cleats, inset hubs and paired trailing links.
    for (const z of [-1.09,0,1.09]){
      const x=s*.94;
      for(const k of [-1,1]) strut(alloy,[s*.54,.04,z+.3*k],[x,-.18,z],.048);
      part(rubber,new THREE.TorusGeometry(.301,.126,10,28),x,-.18,z,0,Math.PI/2);
      for(let j=0;j<20;j++){
        const a=j*Math.PI/10;
        part(tread,new THREE.BoxGeometry(.225,.048,.067),x,-.18+.414*Math.cos(a),z+.414*Math.sin(a),a,0,.12*Math.sin(j));
      }
      part(alloy,new THREE.CylinderGeometry(.242,.242,.235,20),x,-.18,z,0,0,Math.PI/2);
      part(ink,new THREE.CylinderGeometry(.181,.181,.25,20),x,-.18,z,0,0,Math.PI/2);
      part(flame,new THREE.TorusGeometry(.176,.032,6,20),x+s*.14,-.18,z,0,Math.PI/2);
      part(shell,new THREE.CylinderGeometry(.078,.078,.31,8),x,-.18,z,0,0,Math.PI/2);
      hull(shell,[[z-.43,.09,.112,.04],[z-.21,.19,.266,.058],[z,.193,.30,.054],[z+.21,.18,.26,.057],[z+.43,.11,.13,.043]],x);
    }
    // Paired ion drives. Bright inner rings sit inside dark bell lips.
    const x=s*.485;
    hull(alloy,[[.31,.15,.34,.17],[.75,.26,.3,.26],[1.24,.295,.22,.295],[1.57,.252,.21,.25]],x);
    for(const [z,r,color] of [[1.1,.295,ink],[1.22,.305,flame],[1.47,.27,ink],[1.59,.255,alloy],[1.61,.194,cyan]]){
      part(color,new THREE.TorusGeometry(r,.032,6,24),x,.21,z);
    }
    part(ink,new THREE.CircleGeometry(.25,24),x,.21,1.591);
    part(hot,new THREE.CircleGeometry(.142,24),x,.21,1.618);
    strut(flame,[s*.7,.38,.52],[s*.92,.76,1.16],.045);
    strut(shell,[s*.92,.76,1.16],[s*.81,.25,1.36],.04);
    trim(red,.2,.055,.07,s*.94,.235,1.445,.2);
    for(const [radius,color,opacity] of [[.18,cyan,.75],[.105,hot,.98]]){
      const jet=new THREE.Mesh(new THREE.ConeGeometry(radius,1,16),new THREE.MeshBasicMaterial({
        color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false
      }));
      jet.rotation.x=Math.PI/2;jet.position.set(x,.21,1.62);
      jet.userData.length=radius/.18;
      body.add(jet);jets.push(jet);
    }
  }
  strut(alloy,[-.61,.42,.1],[-.7,1.28,.44],.023);
  part(red,new THREE.SphereGeometry(.049,8,6),-.7,1.28,.44);
  for(const [color,geometries] of batches){
    const material=[red,cyan,hot].includes(color) ? new THREE.MeshBasicMaterial({color})
      :new THREE.MeshPhongMaterial({color,shininess:color===glass?60:18,specular:color===glass?0x80ceff:0x262633});
    const merged=mergeGeometries(geometries);
    body.add(new THREE.Mesh(merged,material));
    for(const g of geometries) g.dispose();
  }
  return {body,jets};
}
