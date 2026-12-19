import * as THREE from 'three';
import { earthrise } from './Lunar';

import { rover } from './Rover';
import type { World } from '../worlds/World';

/** The destination world: a cratered or banded sphere in its own colours. */
function moon(){
  const geo=new THREE.IcosahedronGeometry(1,5);
  return new THREE.Mesh(geo,new THREE.ShaderMaterial({
    uniforms:{dark:{value:new THREE.Color()},light:{value:new THREE.Color()},banded:{value:0}},
    vertexShader:`
      varying vec3 n;
      void main(){ n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec3 n;
      uniform vec3 dark, light;
      uniform float banded;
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
        float terrain=banded>.5 ? .12*sin(p.y*19.+sin(p.x*4.)) : crater(p.xy*4.)+crater(p.xy*13.)*.7+crater(p.xy*32.)*.44;
        float v=day>0.?floor((.33+day*.61+terrain+b*.06)*6.)/6.:.03;
        gl_FragColor=vec4(mix(dark*.25,light,clamp(v,0.,1.)),1.);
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

  /** Fly to a world: Earth as itself, any other in its own colours. */
  begin(to:World){
    this.elapsed=this.distance=0;
    const home=to.id==='earth';
    this.lunar.visible=!home;
    this.earth.visible=home;
    this.target=home?this.earth:this.lunar;
    const u=this.lunar.material.uniforms;
    u.dark.value.set(to.palette.rock[1]);
    u.light.value.set(to.palette.stamp);
    u.banded.value=0;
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
    body.position.set(.33*Math.sin(t*1.4),-1.82-.82*speed,-8.85-4*speed);
    body.rotation.set(.32+.1*speed,-.48*Math.cos(t*1.05),.18*Math.sin(t*1.8));
    for(const jet of jets){
      jet.scale.y=jet.userData.length*(.54+speed*3.6+.10*Math.cos(t*25));
      jet.position.z=1.62+jet.scale.y/2;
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
