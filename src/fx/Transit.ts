import * as THREE from 'three';
import { earthrise } from './Lunar';

function rover(){
  const body=new THREE.Group();
  function box(color:number,w:number,h:number,d:number,x:number,y:number,z:number){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color}));
    m.position.set(x,y,z);body.add(m);return m;
  }
  const white=0xfff3d9, dark=0x20243a, orange=0xff6119;
  box(dark,1.44,.44,2.45,0,0,0);
  box(white,1.52,.31,2.22,0,.29,0);
  box(orange,1.1,.48,1.02,0,.63,-.43);
  box(0x253451,1.13,.29,.85,0,.77,-.46);
  box(white,1.21,.09,1.01,0,.96,-.46);
  box(dark,.04,.92,.04,-.48,1.4,-.27);
  box(orange,.11,.11,.11,-.48,1.86,-.27);
  for(let j=0;j<5;j++) box(dark,.79,.08,.055,0,.47,.1+j*.19);
  const jets:THREE.Mesh[]=[];
  for(const side of [-1,1]){
    box(orange,.28,.18,2.48,.76*side,.31,0);
    box(white,.28,.57,.18,.7*side,.49,.57);
    for(const z of [-.94,0,.94]){
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(.397,.397,.39,12),new THREE.MeshLambertMaterial({color:0x161725}));
      tire.rotation.z=Math.PI/2;
      tire.position.set(side*.93,-.17,z);body.add(tire);
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.24,.24,.41,10),new THREE.MeshLambertMaterial({color:orange}));
      hub.rotation.z=Math.PI/2;hub.position.copy(tire.position);body.add(hub);
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5;
        box(0x3c4051,.4,.055,.1,side*.93,-.17+.4*Math.cos(a),z+.4*Math.sin(a)).rotation.x=a;
      }
    }
    const engine=new THREE.Mesh(new THREE.CylinderGeometry(.26,.32,.54,10),new THREE.MeshLambertMaterial({color:0x535976}));
    engine.position.set(side*.46,.07,1.18);engine.rotation.x=Math.PI/2;body.add(engine);
    const core=new THREE.Mesh(new THREE.CircleGeometry(.235,12),new THREE.MeshBasicMaterial({color:0xf2ffff}));
    core.position.set(side*.46,.07,1.46);body.add(core);
    const jet=new THREE.Mesh(new THREE.ConeGeometry(.22,1,10),new THREE.MeshBasicMaterial({
      color:0x4deaff,transparent:true,opacity:.64,blending:THREE.AdditiveBlending,depthWrite:false
    }));
    jet.rotation.x=Math.PI/2;
    jet.position.copy(core.position);body.add(jet);jets.push(jet);
  }
  return {body,jets};
}

function moon(){
  const geo=new THREE.IcosahedronGeometry(1,5);
  return new THREE.Mesh(geo,new THREE.ShaderMaterial({
    vertexShader:`
      varying vec3 n;
      void main(){ n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 n;
      float hash(vec2 p){return fract(sin(dot(p,vec2(38.37,67.2)))*7425.323);}
      float crater(vec2 p){
        vec2 i=floor(p);
        vec2 d=fract(p)-.5+.26*(vec2(hash(i),hash(i+21.))-.5);
        float r=length(d)/(.08+.25*hash(i+2.));
        if(r>1.)return 0.;
        return (r>.78?1.:-1.)*sign(d.y-d.x)*.16;
      }
      void main(){
        vec3 p=normalize(n);
        float day=dot(p,normalize(vec3(-.82,.43,.26)));
        float b=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        float terrain=crater(p.xy*4.)+crater(p.xy*13.)*.7+crater(p.xy*32.)*.44;
        float v=day>0.?floor((.33+day*.61+terrain+b*.06)*6.)/6.:.03;
        gl_FragColor=vec4(.04+v,.05+v,.12+.92*v,1.);
      }`
  }));
}

/** A chase camera follows the rover. Streaks are line segments in perspective. */
export class Transit {
  readonly scene=new THREE.Scene();
  readonly camera=new THREE.PerspectiveCamera(57,1,.05,1200);
  private readonly vehicle=rover();
  private readonly lunar=moon();
  private readonly earth=earthrise({direction:[0,0,-1],radius:1/700});
  private readonly stars=new THREE.BufferGeometry();
  private readonly lines=new Float32Array(900*6);
  private readonly reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private elapsed=0;
  private distance=0;
  private target:THREE.Object3D=this.lunar;

  constructor(){
    this.scene.background=new THREE.Color(0x060922);
    const light=new THREE.DirectionalLight(0xffedd1,3.2);
    light.position.set(-4,7,2);
    this.scene.add(light,new THREE.AmbientLight(0xa5baff,1.85),this.vehicle.body,this.lunar,this.earth);
    const colors:number[]=[];
    for(let i=0;i<this.lines.length;i+=6){
      const a=Math.random()*Math.PI*2, r=2+42*Math.random();
      this.lines[i]=this.lines[i+3]=Math.cos(a)*r;
      this.lines[i+1]=this.lines[i+4]=Math.sin(a)*r;

      colors.push(.78,.97,1,.015,.05,.22);
    }
    this.stars.setAttribute('position',new THREE.BufferAttribute(this.lines,3).setUsage(THREE.DynamicDrawUsage));
    this.stars.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const streaks=new THREE.LineSegments(this.stars,new THREE.LineBasicMaterial({vertexColors:true}));
    streaks.frustumCulled=false;
    this.scene.add(streaks);
  }

  begin(toMoon:boolean){
    this.elapsed=this.distance=0;
    this.lunar.visible=toMoon;
    this.earth.visible=!toMoon;
    this.target=toMoon?this.lunar:this.earth;
  }

  get skippable(){return this.elapsed>.65;}

  update(dt:number,aspect:number){
    this.elapsed+=dt;
    const smooth=THREE.MathUtils.smoothstep;
    const t=this.reduced?5.2:this.elapsed;
    const speed=smooth(t,.5,2.3)*(1-smooth(t,3.65,5.4));
    const arrival=smooth(t,3.4,6.2);
    if(!this.reduced) this.distance+=dt*(5+speed*115);
    this.camera.aspect=aspect;
    this.camera.fov=57+18*speed;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0,0,0);
    const {body,jets}=this.vehicle;
    body.position.set(.33*Math.sin(t*1.4),-1.82-.82*speed,-7.8-5*speed);
    body.rotation.set(.32+.1*speed,-.33*Math.cos(t*1.05),.18*Math.sin(t*1.8));
    for(const jet of jets){
      jet.scale.y=.4+speed*3.6+.13*Math.cos(t*25);
      jet.position.z=1.46+jet.scale.y/2;
    }
    this.target.position.set(0,7*arrival,-60);
    const radius=1.7+12*arrival;
    if(this.target===this.earth){
      this.earth.material.uniforms.time.value=t;
    }
    this.target.scale.setScalar(radius);
    for(let i=2;i<this.lines.length;i+=6){
      this.lines[i]=-((i*1.753+2600-this.distance)%130)-.25;
      this.lines[i+3]=this.lines[i]-.45-speed*19;
    }
    this.stars.attributes.position.needsUpdate=true;
    return this.elapsed>=(this.reduced?1.2:6.2);
  }
}
