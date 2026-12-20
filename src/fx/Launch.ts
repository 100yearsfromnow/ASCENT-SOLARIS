import * as THREE from 'three';
import { earthrise } from './Lunar';
import { createStarfield } from './Starfield';
import { stage } from './Turntable';
import { NIGHT } from '../ui/brand';
import { trips } from '../worlds/tripPresets';

const plane=(fragmentShader:string,uniforms:Record<string,THREE.IUniform>)=>new THREE.Mesh(new THREE.PlaneGeometry(2,2),
  new THREE.ShaderMaterial({uniforms,fragmentShader,transparent:true,depthWrite:false,
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'}));

/**
 * The launch film: the home planet shrinks into a spinning mandala in Earth's trip
 * palette, trailing rainbow exhaust as it leaves.
 */
export class Launch {
  readonly scene=new THREE.Scene();
  readonly camera=new THREE.PerspectiveCamera(46,1,.1,1500);
  private globe=earthrise({direction:[0,0,-1],radius:1/700});
  private sky=stage(new THREE.Color(NIGHT),new THREE.Color(0x352b88),'earth');
  private readonly ink=trips.earth.palette.map(hex=>new THREE.Color(hex));
  private readonly mandala=plane(`
    varying vec2 vUv; uniform float time, open; uniform vec3 ink[4];
    void main(){
      float r=length(vUv), a=atan(vUv.y,vUv.x)+time;
      float petal=abs(cos(a*6.))*.5+abs(cos(a*12.-time*3.))*.25;
      float ringK=fract(r*5.-petal-time*.8);
      float k=mod(floor(r*5.-petal-time*.8)+floor(a*1.91),4.);
      vec3 c=k<1.?ink[0]:k<2.?ink[1]:k<3.?ink[2]:ink[3];
      float edge=1.-smoothstep(.9,1.,r);
      gl_FragColor=vec4(c*(.75+.25*step(.5,ringK)),edge*open);
    }`,{time:{value:0},open:{value:0},ink:{value:this.ink}});
  private readonly exhaust=plane(`
    varying vec2 vUv; uniform float time, open;
    void main(){
      float y=vUv.y*.5+.5; // 1 at the planet, 0 far behind
      float w=abs(vUv.x)/(.12+.88*y*y);
      float hue=fract(y*2.5+time*1.4+vUv.x*.3);
      vec3 c=.5+.5*cos(6.283*(hue+vec3(0.,.33,.67)));
      gl_FragColor=vec4(c,(1.-smoothstep(.6,1.,w))*y*open);
    }`,{time:{value:0},open:{value:0}});
  private time=0;
  constructor(){
    this.mandala.renderOrder=this.exhaust.renderOrder=2;
    this.scene.add(this.sky,createStarfield(2300,850),this.exhaust,this.globe,this.mandala);
  }
  update(dt:number,aspect:number,intro:number,vivid:boolean){
    this.camera.aspect=aspect;
    this.camera.updateProjectionMatrix();
    if(vivid) this.time+=dt;
    const u=this.sky.material.uniforms;
    u.time.value=this.time;
    u.aspect.value=aspect;
    u.strength.value=1;
    const fit=Math.min(.81,aspect*1.44);
    const y=intro<0?1.24:.54;
    // Launching: the globe shrinks away and the mandala opens where it was.
    const go=vivid?THREE.MathUtils.smoothstep(Math.max(0,intro),.15,.85):0;
    this.globe.position.set(0,y+go*.5,-5);
    this.globe.scale.setScalar(fit*(1-.86*go));
    this.globe.material.uniforms.time.value=this.time;
    this.globe.material.uniforms.spin.value=this.time*.014+go*2;
    const m=this.mandala.material.uniforms, e=this.exhaust.material.uniforms;
    m.time.value=e.time.value=this.time;
    m.open.value=go;
    e.open.value=go*(1-THREE.MathUtils.smoothstep(go,.92,1)*.4);
    this.mandala.visible=this.exhaust.visible=go>0;
    this.mandala.position.set(0,y+go*.5,-4.9);
    this.mandala.scale.setScalar(fit*(.3+.5*go));
    this.mandala.rotation.z=this.time*.9;
    this.exhaust.position.set(0,y+go*.5-1.6*go,-5.05);
    this.exhaust.scale.set(fit*.5,1.6*go+.001,1);
  }
}
