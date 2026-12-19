import * as THREE from 'three';

const smooth=THREE.MathUtils.smoothstep;
const lit=(color:number)=>new THREE.MeshBasicMaterial({color,fog:false});

// Keep moving lights local to the scene. They use the same depth test as rock and holds.
function spark() {
  const geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3()]);
  return new THREE.Points(geometry,new THREE.PointsMaterial({
    color:0xfff5d7,size:2,sizeAttenuation:false,fog:false,transparent:true,depthWrite:false
  }));
}

/** Reflected sunlight on an unpowered pass. Only the closer lunar craft resolves into panels. */
function flyby(lunar:boolean) {
  const craft=new THREE.Group();
  const glint=spark();
  glint.position.z=2;
  craft.add(glint);
  if(lunar) {
    const pod=new THREE.Mesh(new THREE.CylinderGeometry(.62,.62,1.85,8),lit(0xeee2b0));
    pod.rotation.x=Math.PI/2;
    craft.add(pod);
    for(const side of [-1,1]){
      const panel=new THREE.Mesh(new THREE.BoxGeometry(.95,.07,2.1),lit(0x6288bc));
      panel.position.z=side*2.25;
      craft.add(panel);
    }
    const boom=new THREE.Mesh(new THREE.BoxGeometry(.14,.16,6.5),lit(0xcad9ed));
    craft.add(boom);
  }
  return {object:craft,update(time:number){
    const period=lunar?42:32;
    const phase=((time+1)%period)/(lunar?14:18);
    craft.visible=phase<1;
    if(!craft.visible)return;
    const pass=Math.floor((time+1)/period);
    const t=pass%2?1-phase:phase;
    const angle=.12+t*.56;
    const radius=lunar?285:500;
    const elevation=(lunar?.025:.31)+Math.sin(pass*7)*.04+(lunar?.29:-.12)*t;
    craft.position.set(-Math.cos(angle)*radius,elevation*radius,-Math.sin(angle)*radius);
    craft.rotation.x=.56+Math.sin(time*.36)*.28;
    const flare=Math.pow(Math.max(0,Math.cos((phase-.32)*9)),32);
    glint.material.size=1.5+2.1*flare;
    glint.material.opacity=.76+.24*flare;
  }};
}

function meteor(){
  const streak=new THREE.Group();
  const head=spark();
  const geo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,20,46)]);
  geo.setAttribute('color',new THREE.Float32BufferAttribute([1,.95,.73,.008,.011,.04],3));
  const tail=new THREE.Line(geo,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,fog:false}));
  streak.add(head,tail);
  return {object:streak,update(time:number){
    const t=((time+21)%27)/.77;
    streak.visible=t<1;
    if(!streak.visible)return;
    const pass=Math.floor((time+21)/27);
    const alpha=Math.sin(Math.PI*t);
    streak.position.set(-480,176+24*Math.sin(pass*8)-t*74,-74-177*t);
    head.material.opacity=tail.material.opacity=alpha;
    head.material.size=3*alpha;
    tail.scale.setScalar(alpha);
  }};
}

/** Low-altitude thunderheads behind the foreground ridge. No full-screen flashes. */
function thunderheads(){
  const bank=new THREE.Group();
  const cloud=new THREE.IcosahedronGeometry(1,1);
  const colors=[lit(0x344466),lit(0x566787),lit(0x8093ac),lit(0xc5ced6)];
  // Layer ragged sunlit tops over a flat, dark cloud base.
  for(let j=0;j<4;j++) for(let i=0;i<25;i++){
    const u=i/24;
    const thickness=1+7*Math.sin(u*Math.PI)**4+1.2*Math.sin(i*7.3);
    const puff=new THREE.Mesh(cloud,colors[j]);
    puff.position.set(3-j*1.45,j*.63+thickness*(j/4)-2,54*u-27);
    puff.scale.set(2.7,1.1+thickness*.23,3.1+.9*Math.sin(i));
    bank.add(puff);
  }
  const path=[[0,0],[.7,-1.6],[.3,-2.3],[1.6,-3.9],[.9,-4.1],[2.8,-6.4],[2.4,-6.8],[4,-9.4]];
  const bolt=new THREE.Line(new THREE.BufferGeometry().setFromPoints(path.map(([x,y])=>new THREE.Vector3(6,y,x))),
    new THREE.LineBasicMaterial({color:0xf1f8ff,transparent:true,fog:false}));
  bank.add(bolt);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bases=colors.map(c=>c.color.clone());
  const light=new THREE.Color(0xe2e5ff);
  return {object:bank,update(time:number,progress:number){
    const phase=(time+7)%54;
    bank.visible=phase<34;
    if(!bank.visible)return;
    bank.position.set(-119,-15-progress*9,30-phase*3.05);
    const flash=reduced?0:Math.max(0,1-Math.abs(phase-19.3)*3.5);
    bolt.visible=flash>0;
    bolt.material.opacity=flash;
    for(let i=0;i<colors.length;i++) colors[i].color.copy(bases[i]).lerp(light,flash*.65);
  }};
}

/** A short surface flash followed by grains on individual ballistic arcs, without smoke. */
function impact(){
  const site=new THREE.Group();
  const light=spark();
  const arc=new Float32Array(28*3);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(arc,3));
  const dust=new THREE.Points(geometry,new THREE.PointsMaterial({
    size:1,sizeAttenuation:false,color:0xffedd4,transparent:true,fog:false
  }));
  dust.frustumCulled=false;
  site.add(light,dust);
  return {object:site,update(time:number,progress:number,gravity:number){
    const t=(time+37)%49;
    site.visible=t<4.3;
    if(!site.visible)return;
    const pass=Math.floor((time+37)/49);
    site.position.set(-314,.5,-76-13*Math.cos(pass*6.8)-25*progress);
    light.material.size=1+6*(1-smooth(t,0,.31));
    light.material.opacity=1-smooth(t,0,.4);
    for(let i=0;i<arc.length;i+=3){
      const a=i*2.4, v=1.8+1.65*Math.sin(i*5.7);
      arc[i]=Math.cos(a)*t*2.5;
      arc[i+1]=v*t-.5*gravity*t*t;
      arc[i+2]=Math.sin(a)*t*2.5;
    }
    dust.material.opacity=.92*(1-smooth(t,2,4.3));
    geometry.attributes.position.needsUpdate=true;
  }};
}

export function horizon(lunar:boolean,backdrop:THREE.Group,landscape:THREE.Group,gravity:number,storms=!lunar,meteors=!lunar){
  const pass=flyby(lunar);
  backdrop.add(pass.object);
  const rock=meteors?meteor():null;
  const storm=storms?thunderheads():null;
  const strike=lunar?impact():null;
  if(rock) backdrop.add(rock.object);
  if(storm) backdrop.add(storm.object);
  if(strike) landscape.add(strike.object);
  let clock=0;
  return (dt:number,progress:number)=>{
    clock+=dt;
    pass.update(clock);
    rock?.update(clock);
    storm?.update(clock,progress);
    strike?.update(clock,progress,gravity);
  };
}
