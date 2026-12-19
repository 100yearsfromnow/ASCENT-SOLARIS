import * as THREE from 'three';

import { stage } from './Turntable';
import { NIGHT } from '../ui/brand';
import { TripMode } from './TripMode';
import type { TripPreset } from '../worlds/tripPresets';
import trip from './trip.frag?raw';
import visions from './visions.glsl?raw';
import { visionStrength } from './Vision';
const fragmentShader=trip.replace('#include <visions>',visions);

const modes=['fallback','aurora_shear','phosphor_solarize','chromatic_echo','corona_kaleido',
  'oil_refract','comet_lattice','mandala_pulse','caustic_ripple','op_polarity',
  'escher_tunnel','prism_shatter','uv_biolum'];

/** Internal resolution in portrait. */
const SHORT_SIDE = 240;

/**
 * Renders the scene at low resolution straight into the canvas; CSS
 * `image-rendering: pixelated` upscales it with sharp nearest-neighbour pixels.
 */
export class PixelRenderer {
  readonly renderer: THREE.WebGLRenderer;

  readonly trip:TripMode;
  private readonly target=new THREE.WebGLRenderTarget(1,1,{
    minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
    type:THREE.UnsignedByteType,generateMipmaps:false
  });
  private readonly atlas=stage(new THREE.Color(NIGHT),new THREE.Color(NIGHT),'earth');
  private atlasId='';
  private readonly screen=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  private readonly uniforms={
    viewport:{value:new THREE.Vector2()}, vision:{value:0},
    source:{value:this.target.texture},
    palette:{value:Array.from({length:4},()=>new THREE.Color())},
    mode:{value:0}, intensity:{value:0}, time:{value:0}, breath:{value:0},
    arrival:{value:0}, finale:{value:0}, gust:{value:0}, shadowFlip:{value:0}, flash:{value:0}
  };
  private readonly quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:this.uniforms, depthTest:false, depthWrite:false, fragmentShader,
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
  }));
  arrival=0;
  finale=0;
  private preset?:TripPreset;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.trip=new TripMode(container);
    container.appendChild(this.renderer.domElement);
  }

  resize(cssWidth: number, cssHeight: number): void {
    const scale = Math.max(Math.min(cssWidth,cssHeight)/SHORT_SIDE, Math.max(cssWidth,cssHeight)/640);
    const w = Math.max(1, Math.round(cssWidth / scale));
    const h = Math.max(1, Math.round(cssHeight / scale));
    // false: keep the CSS size at 100% so the browser does the pixel upscale.
    this.target.setSize(w,h);
    this.uniforms.viewport.value.set(w,h);
    this.renderer.setSize(w, h, false);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene, camera);
  }

  /** Procedural colour behind the transparent atlas, without a screen texture. */
  menu(preset:TripPreset,aspect:number,dt:number,vivid:boolean){
    const u=this.atlas.material.uniforms;
    if(this.atlasId!==preset.id){
      this.atlasId=preset.id;
      preset.palette.forEach((hex,i)=>u.ink.value[i].set(hex));
    }
    u.time.value+=dt;
    u.strength.value=vivid?.26:0;
    u.aspect.value=aspect;
    this.renderer.render(this.atlas,this.screen);
  }

  sync=false;
  climb(scene:THREE.Scene,camera:THREE.Camera,preset:TripPreset,progress:number,
        dt:number,breath:number,gust:number,shadow:boolean,flash:number,hazard:boolean){
    const r=this.renderer, u=this.uniforms;
    const background=scene.background, mask=camera.layers.mask, clear=r.autoClear;
    camera.layers.set(0);
    if(this.trip.value==='poster-0') r.render(scene,camera);
    else {
      if(this.preset!==preset){
        this.preset=preset;
        preset.palette.forEach((hex,i)=>u.palette.value[i].set(hex));
        u.mode.value=Math.max(0,modes.indexOf(preset.shader));
      }
      u.time.value+=dt*(this.sync ? .5+breath : 1);
      u.vision.value=visionStrength(progress,u.time.value,hazard,this.trip.value==='full-psych');
      u.arrival.value=this.arrival;
      u.finale.value=this.finale;
      u.breath.value=breath;
      u.gust.value=gust;
      u.shadowFlip.value=Number(shadow);
      u.flash.value=flash;
      const {baseIntensity,maxIntensity}=preset;
      u.intensity.value=this.trip.value==='full-psych' ? maxIntensity :
        Math.min(maxIntensity,THREE.MathUtils.lerp(baseIntensity,maxIntensity,progress)+(hazard?.22:0));
      r.setRenderTarget(this.target);
      r.render(scene,camera);
      r.setRenderTarget(null);
      r.render(this.quad,this.screen);
    }
    // A Color background forces a clear even with autoClear disabled.
    scene.background=null;
    r.autoClear=false;
    r.clearDepth();
    camera.layers.set(1);
    const shadows=r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate=false;
    r.render(scene,camera);
    r.shadowMap.autoUpdate=shadows;
    camera.layers.mask=mask;
    scene.background=background;
    r.autoClear=clear;
  }
}
