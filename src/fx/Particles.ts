import * as THREE from 'three';
import { CREAM } from '../ui/brand';
import { chalkGravity } from '../climber/Motion';
import { pixelScale } from './pixelScale';

/**
 * One GPU-instanced particle system for every effect: chalk, snow, dust, geyser and
 * lava spray, cosmic rays and summit sparks. One draw call. Each particle is a
 * camera-facing quad moved entirely on the GPU from where and when it was born;
 * the CPU only writes the slots it spawns (a ring buffer, oldest reused first), so
 * nothing is allocated per frame. The first `ambient` slots are snow or dust that
 * wraps round the climber for as long as the world has wind.
 */
export type ParticleKind='chalk'|'snow'|'dust'|'geyser'|'lava'|'ray'|'spark';
const KIND:Record<ParticleKind,number>={chalk:0,snow:1,dust:2,geyser:3,lava:4,ray:5,spark:6};
/** Size in art pixels. */
const SIZE:Record<ParticleKind,number>={chalk:1.4,snow:1,dust:1,geyser:1.6,lava:1.8,ray:1.6,spark:1.6};
// Lava is magma red, never the suit's orange.
const COLORS=[CREAM,'#fbf7ee','#c9a27a','#dff6ff','#e8384f','#a8f0ff','#ffdf81'];
/** Downward acceleration per kind, in units of the world's own (chalk is set per world). */
const FALL=[1,0,0,.55,1,0,.35];

export class Particles {
  readonly object:THREE.Mesh;
  private readonly start:THREE.InstancedBufferAttribute; // x y z born
  private readonly motion:THREE.InstancedBufferAttribute; // vx vy vz life
  private readonly look:THREE.InstancedBufferAttribute;   // kind size seed -
  private readonly uniforms={
    time:{value:0}, gravity:{value:9.81}, chalkFall:{value:9.81}, centre:{value:new THREE.Vector3()},
    wind:{value:0}, ambientShown:{value:0}, pixelScale, viewport:{value:new THREE.Vector2(270,480)},
    colors:{value:COLORS.map(c=>new THREE.Color(c))}, fall:{value:FALL}
  };
  private cursor=0;
  private low=Infinity;
  private high=-1;
  private ambient=0;
  readonly count:number;

  constructor(count:number){
    this.count=count;
    const geo=new THREE.InstancedBufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
    geo.setIndex([0,1,2,0,2,3]);
    const attr=()=>new THREE.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage);
    this.start=attr(); this.motion=attr(); this.look=attr();
    geo.setAttribute('start',this.start);
    geo.setAttribute('motion',this.motion);
    geo.setAttribute('look',this.look);
    geo.instanceCount=count;
    this.object=new THREE.Mesh(geo,new THREE.ShaderMaterial({
      uniforms:this.uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide,
      vertexShader:`
        attribute vec4 start, motion, look;
        uniform float time, gravity, chalkFall, wind, ambientShown, pixelScale;
        uniform vec2 viewport;
        uniform vec3 centre;
        uniform float fall[7];
        varying float vKind, vFade;
        void main(){
          int kind=int(look.x+.5);
          float age=time-start.w;
          vec3 p;
          vFade=1.;
          if(motion.w<0.){ // ambient: wraps in a 16 m box round the climber
            if(float(gl_InstanceID)>=ambientShown){ gl_Position=vec4(2.,2.,2.,1.); return; }
            p=start.xyz+motion.xyz*time+vec3(wind,0.,0.);
            p=centre+mod(p-centre+8.,16.)-8.;
            p.z+=.2*sin(time+look.z*6.);
            vFade=smoothstep(0.,2.,8.-abs(p.x-centre.x));
          } else {
            if(age<0. || age>motion.w){ gl_Position=vec4(2.,2.,2.,1.); return; }
            float g=kind==0?chalkFall:gravity*fall[kind];
            p=start.xyz+motion.xyz*age-vec3(0.,.5*g*age*age,0.);
            vFade=1.-smoothstep(.6,1.,age/motion.w);
          }
          vKind=look.x;
          vec4 view=modelViewMatrix*vec4(p,1.);
          vec4 clip=projectionMatrix*view;
          // A fixed size in art pixels, whatever the distance or the internal resolution.
          vec2 halfPx=look.y*pixelScale*clip.w/(viewport*vec2(projectionMatrix[0][0],projectionMatrix[1][1]));
          // Cosmic rays streak along their path.
          if(kind==5){
            vec3 dir=normalize(mat3(modelViewMatrix)*motion.xyz+1e-5);
            view.xy+=dir.xy*position.y*1.6+normalize(vec2(dir.y,-dir.x)+1e-5)*position.x*halfPx.x; // keeps the quad front-facing
          } else view.xy+=position.xy*halfPx;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        uniform vec3 colors[7];
        varying float vKind, vFade;
        void main(){
          int k=int(vKind+.5);
          gl_FragColor=vec4(colors[k],(k==1||k==2?.65:.9)*vFade);
        }`
    }));
    this.object.frustumCulled=false;
    this.reset();
  }

  /** Clear every particle; `ambient` slots of snow or dust (0 for none). */
  reset(ambient=0,kind:ParticleKind='snow'){
    const s=this.start.array as Float32Array, m=this.motion.array as Float32Array, l=this.look.array as Float32Array;
    s.fill(0); l.fill(0);
    for(let i=0;i<this.count;i++) m[i*4+3]=0;
    this.ambient=Math.min(ambient,this.count>>1);
    for(let i=0;i<this.ambient;i++){
      const r=(n:number)=>{ const v=Math.sin(i*12.9898+n*78.233)*43758.5453; return v-Math.floor(v); };
      s[i*4]=r(1)*16-8; s[i*4+1]=r(2)*16-8; s[i*4+2]=r(3)*16-8;
      m[i*4+1]=kind==='snow'?-.52:-.08; m[i*4+3]=-1;
      l[i*4]=KIND[kind]; l[i*4+1]=SIZE[kind]; l[i*4+2]=r(4);
    }
    this.cursor=this.ambient;
    this.uniforms.ambientShown.value=this.ambient;
    for(const a of [this.start,this.motion,this.look]){ a.clearUpdateRanges(); a.needsUpdate=true; }
    this.low=Infinity; this.high=-1;
  }

  /**
   * Spawn n particles of a kind at a point: speed is the mean launch speed, spread
   * scales the random part, up biases them upward. life in seconds.
   */
  emit(kind:ParticleKind,at:THREE.Vector3,n:number,speed:number,spread:number,life:number,
       up=0,dirX=0,dirY=0,dirZ=0){
    const s=this.start.array as Float32Array, m=this.motion.array as Float32Array, l=this.look.array as Float32Array;
    const t=this.uniforms.time.value, span=this.count-this.ambient;
    if(span<=0) return;
    for(let j=0;j<n;j++){
      const k=this.cursor;
      this.cursor=k+1>=this.count?this.ambient:k+1;
      const o=k*4;
      s[o]=at.x; s[o+1]=at.y; s[o+2]=at.z; s[o+3]=t;
      m[o]=dirX*speed+(Math.random()-.5)*spread;
      m[o+1]=dirY*speed+up+(Math.random()-.3)*spread;
      m[o+2]=dirZ*speed+(Math.random()-.5)*spread*.6;
      m[o+3]=life*(.55+.45*Math.random());
      l[o]=KIND[kind]; l[o+1]=SIZE[kind]; l[o+2]=Math.random();
      if(k<this.low) this.low=k;
      if(k>this.high) this.high=k;
    }
  }

  /** The chalk puff of a placed hand or boot. */
  puff(at:THREE.Vector3,n:number){ this.emit('chalk',at,n,0,1.9,.48,.4,0,0,.38); }

  /** Internal pixel size of the frame, so particles keep their art-pixel size. */
  resize(size:THREE.Vector2){ this.uniforms.viewport.value.copy(size); }

  /** gravity in G (Earth = 1). */
  update(dt:number,gravity:number,centre:THREE.Vector3,wind:number,ambientShare:number){
    const u=this.uniforms;
    u.time.value+=dt;
    u.gravity.value=9.81*gravity; // gravity in G
    u.chalkFall.value=chalkGravity(gravity);
    u.centre.value.copy(centre);
    u.wind.value=wind;
    u.ambientShown.value=Math.round(this.ambient*ambientShare);
    if(this.high>=0){
      // Upload only the slots written since the last frame.
      for(const a of [this.start,this.motion,this.look]){
        a.clearUpdateRanges();
        a.addUpdateRange(this.low*4,(this.high-this.low+1)*4);
        a.needsUpdate=true;
      }
      this.low=Infinity; this.high=-1;
    }
  }
}
