import * as THREE from 'three';
import { earthrise } from './Lunar';

import { rover } from './Rover';
import { between, distanceKm, type Landmark } from './Journey';

function moon(){
  const geo=new THREE.IcosahedronGeometry(1,5);
  return new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color()}},
    vertexShader:`
      varying vec3 n;
      void main(){ n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 n;
      uniform vec3 tint;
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
        gl_FragColor=vec4(vec3(.04+v,.05+v,.12+.92*v)*tint,1.);
      }`
  }));
}

const pal=()=>Array.from({length:4},()=>new THREE.Color());

/** A banded, pixel-lit planet; Jupiter and Saturn share it. */
function planet(){
  return new THREE.Mesh(new THREE.IcosahedronGeometry(1,3),new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color()},bands:{value:4}},
    vertexShader:`varying vec3 n; void main(){ n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 n; uniform vec3 tint; uniform float bands;
      void main(){
        vec3 p=normalize(n);
        float day=max(0.,dot(p,normalize(vec3(-.6,.4,.7))));
        float band=.82+.18*sin(p.y*bands*3.1+sin(p.x*5.)*.6);
        float b=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
        gl_FragColor=vec4(tint*band*(.08+floor((day+b*.07)*5.)/5.),1.);
      }`
  }));
}

/** Jupiter's magnetosphere: dipole field lines, a rainbow running along them. */
function fieldLines(){
  const pos:number[]=[], along:number[]=[];
  for(const L of [1.7,2.3,3.1,4.2]) for(let k=0;k<10;k++){
    const phi=k/10*Math.PI*2;
    let last:number[]|undefined;
    for(let j=0;j<=24;j++){
      const th=.32+j/24*(Math.PI-.64), r=L*Math.sin(th)**2;
      const pt=[r*Math.sin(th)*Math.cos(phi),r*Math.cos(th),r*Math.sin(th)*Math.sin(phi)];
      if(last){ pos.push(...last,...pt); along.push((j-1)/24+L,j/24+L); }
      last=pt;
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('along',new THREE.Float32BufferAttribute(along,1));
  return new THREE.LineSegments(g,new THREE.ShaderMaterial({
    uniforms:{time:{value:0}},transparent:true,depthWrite:false,
    vertexShader:`attribute float along; varying float a; void main(){ a=along; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying float a; uniform float time;
      void main(){ float h=fract(a*1.5-time*.6); gl_FragColor=vec4(.5+.5*cos(6.283*(h+vec3(0.,.33,.67))),.85); }`
  }));
}

/** Saturn's rings as op-art: moiré bands that seem to turn. */
function opRings(){
  return new THREE.Mesh(new THREE.RingGeometry(1.35,2.5,64,1),new THREE.ShaderMaterial({
    uniforms:{time:{value:0},ink:{value:pal()}},side:THREE.DoubleSide,
    vertexShader:`varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 p; uniform float time; uniform vec3 ink[4];
      void main(){
        float r=length(p), a=atan(p.y,p.x);
        float w=step(.5,fract(r*9.+.35*sin(a*7.+time*2.)))+step(.5,fract(r*9.6-time*.4));
        gl_FragColor=vec4(w<.5?ink[0]:w<1.5?ink[3]:ink[1],1.);
      }`
  }));
}

/** The asteroid belt as kaleidoscope shards, each facet cycling the palette. */
const SHARDS=90;
function shards(){
  const mesh=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1,0),new THREE.ShaderMaterial({
    uniforms:{time:{value:0},ink:{value:pal()}},
    vertexShader:`varying vec3 n; varying float seed;
      void main(){ n=normalize(mat3(instanceMatrix)*normal); seed=instanceMatrix[3].x*3.1+instanceMatrix[3].y*1.7;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec3 n; varying float seed; uniform float time; uniform vec3 ink[4];
      void main(){
        float k=mod(floor(dot(sign(n),vec3(1.,2.,3.))+time*4.+seed),4.);
        gl_FragColor=vec4(k<1.?ink[0]:k<2.?ink[1]:k<3.?ink[2]:ink[3],1.);
      }`
  }),SHARDS);
  mesh.frustumCulled=false;
  return mesh;
}

/** Light rings to steer through: each one caught gives a little stamina. */
const RINGS=8, RING_HIT=.8, STEER=2.3;
/** Stamina, in percent, for each ring caught. */
export const RING_BONUS=3;
/** Seconds for each body the rover passes. */
const SLOT=1.5;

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
  private readonly body=planet();
  private readonly field=fieldLines();
  private readonly rings=opRings();
  private readonly belt=shards();
  private readonly lights=new THREE.InstancedMesh(new THREE.TorusGeometry(.62,.07,4,18),new THREE.MeshBasicMaterial({color:0x99ffff}),RINGS);
  private readonly ringX=new Float32Array(RINGS);
  private readonly ringAt=new Float32Array(RINGS);
  private readonly ringState=new Uint8Array(RINGS); // 0 ahead, 1 caught, 2 missed
  private readonly matrix=new THREE.Matrix4();
  private readonly spot=new THREE.Vector3();
  private readonly turn=new THREE.Quaternion();
  private readonly one=new THREE.Vector3(1,1,1);
  private readonly zero=new THREE.Vector3();
  private elapsed=0;
  private distance=0;
  private duration=6.2;
  private steerTo=0;
  private steerX=0;
  private stops:Landmark[]=[];
  private total=0;
  private target:THREE.Object3D=this.lunar;
  /** Light rings caught this journey. */
  caught=0;

  constructor(){
    this.scene.background=new THREE.Color(0x060922);
    const light=new THREE.DirectionalLight(0xffedd1,3.2);
    light.position.set(-4,7,2);
    this.body.add(this.field,this.rings);
    this.rings.rotation.x=-1.2;
    this.lights.frustumCulled=false;
    this.scene.add(light,new THREE.AmbientLight(0xa5baff,1.85),this.vehicle.body,this.lunar,this.earth,this.body,this.belt,this.lights);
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

  /** From one world's orbit to another's (AU), in the destination's trip palette. */
  begin(destination:number,color:string,from=1,to=1,palette:readonly string[]=['#000','#444','#888','#fff'],skip:readonly string[]=[]){
    const toMoon=destination!==0;
    this.lunar.material.uniforms.tint.value.set(destination===1?0xffffff:color).convertLinearToSRGB();
    this.elapsed=this.distance=this.caught=this.steerTo=this.steerX=0;
    this.lunar.visible=toMoon;
    this.earth.visible=!toMoon;
    this.target=toMoon?this.lunar:this.earth;
    this.stops=between(from,to,skip);
    this.total=distanceKm(from,to);
    this.duration=6.2+SLOT*this.stops.length;
    for(const m of [this.rings.material,this.belt.material]) palette.forEach((hex,i)=>m.uniforms.ink.value[i].set(hex));
    const free=this.duration-3.6;
    for(let k=0;k<RINGS;k++){
      this.ringAt[k]=1.6+free*(k+.5)/RINGS;
      this.ringX[k]=STEER*.85*Math.sin(k*2.39+from*7.1);
      this.ringState[k]=0;
    }
    for(let k=0;k<SHARDS;k++){
      const a=k*2.399, r=2.6+((k*37)%11)*.6;
      this.spot.set(Math.cos(a)*r,Math.sin(a)*r*.7,-((k*53)%100));
      this.turn.setFromEuler(new THREE.Euler(k,k*1.3,k*.7));
      this.matrix.compose(this.spot,this.turn,this.one.setScalar(.25+((k*13)%7)*.07));
      this.belt.setMatrixAt(k,this.matrix);
    }
    this.one.set(1,1,1);
    this.belt.instanceMatrix.needsUpdate=true;
  }

  get skippable(){return this.elapsed>.65;}
  /** The rover's sideways aim, -1 (left) to 1 (right). */
  steer(x:number){ this.steerTo=Math.max(-1,Math.min(1,x)); }
  /** Kilometres travelled so far, ticking up to the real distance. */
  get km(){ return this.total*THREE.MathUtils.smootherstep(this.elapsed,.4,this.duration-.6); }
  /** Seconds the whole journey takes. */
  get length(){ return this.duration; }

  update(dt:number,aspect:number){
    this.elapsed+=dt;
    const smooth=THREE.MathUtils.smoothstep;
    const D=this.duration;
    const t=this.reduced?D-1:this.elapsed;
    const speed=smooth(t,.5,2.3)*(1-smooth(t,D-2.55,D-.8));
    const arrival=smooth(t,D-2.8,D);
    if(!this.reduced) this.distance+=dt*(5+speed*115);
    this.camera.aspect=aspect;
    this.camera.fov=57+18*speed;
    this.camera.updateProjectionMatrix();
    this.steerX+=(this.steerTo*STEER-this.steerX)*Math.min(1,dt*5);
    this.camera.position.set(this.steerX*.35,0,0);
    const {body,hull,jets}=this.vehicle;
    const roverZ=-8.85-4*speed, roverY=-1.82-.82*speed;
    body.position.set(this.steerX+.33*Math.sin(t*1.4),roverY,roverZ);
    body.rotation.set(.32+.1*speed,-.48*Math.cos(t*1.05)-.25*(this.steerTo*STEER-this.steerX),.18*Math.sin(t*1.8));
    // The model's wheels are not separate meshes: a gentle bounce on the suspension instead.
    if(!this.reduced){
      hull.position.y=.035*Math.sin(t*7.3)+.018*Math.sin(t*12.9+1);
      hull.rotation.x=.012*Math.sin(t*5.1);
    }
    for(const jet of jets){
      jet.scale.y=jet.userData.length*(.54+speed*3.6+.10*Math.cos(t*25));
      jet.position.z=jet.userData.rear+jet.scale.y/2;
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
    this.landmarks(t,speed);
    this.lightRings(t,roverY,roverZ);
    return this.elapsed>=(this.reduced?1.2:D);
  }

  /** One body at a time sweeps past, from far ahead to behind the camera. */
  private landmarks(t:number,speed:number){
    const slot=(t-2.2)/SLOT, i=Math.floor(slot), stop=this.stops[i];
    const u=slot-i; // 0 far ahead, 1 passed
    this.body.visible=!!stop && stop.kind!=='belt';
    this.belt.visible=stop?.kind==='belt';
    const m=this.body.material as THREE.ShaderMaterial;
    (this.rings.material as THREE.ShaderMaterial).uniforms.time.value=t;
    (this.field.material as THREE.ShaderMaterial).uniforms.time.value=t;
    (this.belt.material as THREE.ShaderMaterial).uniforms.time.value=t;
    if(!stop) return;
    if(stop.kind==='belt'){
      this.belt.position.set(0,0,-40+140*u);
      this.belt.rotation.z=t*.4;
      return;
    }
    m.uniforms.tint.value.setHex(stop.color).convertLinearToSRGB();
    m.uniforms.bands.value=stop.kind==='planet'?2:6;
    const side=i%2?1:-1, size=stop.kind==='planet'?2.6:4.2;
    this.body.position.set(side*(9+4*u),2.5-1.5*u,-120+125*u*(.6+.4*speed));
    this.body.scale.setScalar(size);
    this.body.rotation.y=t*.3;
    this.field.visible=stop.kind==='jupiter';
    this.rings.visible=stop.kind==='saturn';
  }

  /** Rings approach along the rover's lane; steering through one catches it. */
  private lightRings(t:number,y:number,z:number){
    for(let k=0;k<RINGS;k++){
      const ahead=this.ringAt[k]-t; // seconds until the ring reaches the rover
      if(this.ringState[k]===0 && ahead<=0){
        this.ringState[k]=Math.abs(this.ringX[k]-this.steerX)<RING_HIT?1:2;
        if(this.ringState[k]===1) this.caught++;
      }
      const shown=ahead<3.2 && ahead>-.4 && this.ringState[k]!==1;
      const grow=this.ringState[k]===1?0:1;
      this.spot.set(this.ringX[k],y+.4,z-ahead*34);
      this.matrix.compose(this.spot,this.turn.identity(),shown?this.one.setScalar(grow):this.zero);
      this.lights.setMatrixAt(k,this.matrix);
    }
    this.one.set(1,1,1);
    this.lights.instanceMatrix.needsUpdate=true;
  }
}
