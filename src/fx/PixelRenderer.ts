import * as THREE from 'three';

import { stage } from './Turntable';
import { NIGHT } from '../ui/brand';
import type { TripPreset } from '../worlds/tripPresets';
import type { TripCurve } from './Trip';
import type { Moments } from './Moments';
import trip from './trip.frag?raw';
import visions from './visions.glsl?raw';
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

  // Depth comes along so the trip can tell the wall from the sky and far background.
  private readonly target=new THREE.WebGLRenderTarget(1,1,{
    minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,
    type:THREE.UnsignedByteType,generateMipmaps:false,depthTexture:new THREE.DepthTexture(1,1)
  });
  private readonly atlas=stage(new THREE.Color(NIGHT),new THREE.Color(NIGHT),'earth');
  private atlasId='';
  private readonly screen=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  private readonly uniforms={
    viewport:{value:new THREE.Vector2()}, vision:{value:0},
    source:{value:this.target.texture}, depthMap:{value:this.target.depthTexture},
    cameraNear:{value:.1}, cameraFar:{value:1000},
    palette:{value:Array.from({length:4},()=>new THREE.Color())},
    ramp:{value:Array.from({length:4},()=>new THREE.Color())},
    mode:{value:0}, tint:{value:0}, warp:{value:0}, ripple:{value:0}, pulse:{value:0}, spike:{value:0},
    time:{value:0}, breath:{value:0}, gust:{value:0}, shadowFlip:{value:0}, flash:{value:0},
    clearA:{value:new THREE.Vector2(-9,-9)}, clearB:{value:new THREE.Vector2(-9,-9)}, wallDepth:{value:20},
    rewind:{value:0}, negFlash:{value:0}, exhale:{value:0}, bloom:{value:0}, bloomAt:{value:new THREE.Vector2(.5,.5)}
  };
  /** CSS pixels per internal pixel. */
  pixelSize=1;
  private readonly quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:this.uniforms, depthTest:false, depthWrite:false, fragmentShader,
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
  }));
  private preset?:TripPreset;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    container.appendChild(this.renderer.domElement);
  }

  resize(cssWidth: number, cssHeight: number): void {
    const scale = Math.max(Math.min(cssWidth,cssHeight)/SHORT_SIDE, Math.max(cssWidth,cssHeight)/640);
    this.pixelSize = scale;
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
    if(vivid) u.time.value+=dt;
    u.strength.value=1;
    u.aspect.value=aspect;
    this.renderer.render(this.atlas,this.screen);
  }

  /**
   * Where the trip clears: the climber and the next hold, in CSS pixels (a negative
   * x for none), and how far the camera is from the wall.
   */
  focus(ax:number,ay:number,bx:number,by:number,width:number,height:number,wallDepth:number){
    const u=this.uniforms;
    u.clearA.value.set(ax/width,1-ay/height);
    if(bx<0) u.clearB.value.set(-9,-9); else u.clearB.value.set(bx/width,1-by/height);
    u.wallDepth.value=wallDepth;
  }

  /** The rewind, exhale and bloom of this frame. */
  moments(m:Moments){
    const u=this.uniforms;
    u.rewind.value=m.rewindLevel;
    u.negFlash.value=Number(m.negative);
    u.exhale.value=m.exhaleLevel;
    u.bloom.value=m.bloomLevel;
    if(m.bloomCentre) u.bloomAt.value.set(.5,.5); else u.bloomAt.value.copy(u.clearA.value);
  }

  /**
   * The climb, in three layers: the scene through the world's trip (sky and far
   * background carry the vision and distortion; the wall only a tint and a capped
   * ripple), then the climber, next hold and suit ring clean on layer 1.
   * `trip` sets every level: nothing here is fixed at full strength.
   */
  climb(scene:THREE.Scene,camera:THREE.PerspectiveCamera,preset:TripPreset,trip:TripCurve,
        dt:number,breath:number,gust:number,shadow:boolean,flash:number){
    const r=this.renderer, u=this.uniforms;
    const background=scene.background, mask=camera.layers.mask, clear=r.autoClear;
    camera.layers.set(0);
    if(this.preset!==preset){
      this.preset=preset;
      preset.palette.forEach((hex,i)=>u.palette.value[i].set(hex));
      const lum=(c:THREE.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
      u.palette.value.slice().sort((a,b)=>lum(a)-lum(b)).forEach((c,i)=>u.ramp.value[i].copy(c));
      u.mode.value=Math.max(0,modes.indexOf(preset.shader));
    }
    // Vision motion rides the beat: quickest on the gold window.
    u.time.value+=dt*(.55+.9*trip.pulse);
    u.cameraNear.value=camera.near;
    u.cameraFar.value=camera.far;
    u.vision.value=trip.vision;
    u.tint.value=trip.tint;
    u.warp.value=trip.warp;
    u.ripple.value=trip.ripple;
    u.pulse.value=trip.pulse;
    u.spike.value=trip.spike;
    u.breath.value=breath;
    u.gust.value=gust;
    u.shadowFlip.value=Number(shadow);
    u.flash.value=flash;
    r.setRenderTarget(this.target);
    r.render(scene,camera);
    r.setRenderTarget(null);
    r.render(this.quad,this.screen);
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
