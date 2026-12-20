import spectacle from './spectacle.glsl?raw';
import * as THREE from 'three';
import { BloomEffect, ChromaticAberrationEffect, EffectPass, VignetteEffect } from 'postprocessing';

import { stage } from './Turntable';
import { NIGHT } from '../ui/brand';
import type { TripPreset } from '../worlds/tripPresets';
import type { TripCurve } from './Trip';
import type { Moments } from './Moments';
import { pixelScale } from './pixelScale';
import { shortSide, type Quality } from './Quality';
import entry from './entry.glsl?raw';
import present from './present.frag?raw';
import trip from './trip.frag?raw';
import visions from './visions.glsl?raw';
const fragmentShader=trip.replace('#include <visions>',visions).replace('#include <spectacle>',spectacle);

const modes=['fallback','aurora_shear','phosphor_solarize','chromatic_echo','corona_kaleido',
  'oil_refract','comet_lattice','mandala_pulse','caustic_ripple','op_polarity',
  'escher_tunnel','prism_shatter','uv_biolum'];

/** The art's own short side, in pixels: dithers and halftones keep this size at every quality. */
const ART_SIDE = 240;
/** Transition kinds, as the present shader numbers them. */
const KINDS=['melt','iris','sort','tear','zoom'];

const buffer=(depth=false)=>new THREE.WebGLRenderTarget(1,1,{
  minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,type:THREE.HalfFloatType,
  generateMipmaps:false,depthBuffer:depth
});

/**
 * Renders every screen at the internal resolution (src/fx/Quality.ts) into one of two
 * frame buffers, then presents it to the canvas, blending in the previous frame
 * during a transition. CSS `image-rendering: pixelated` upscales the canvas with
 * sharp nearest-neighbour pixels. The climb adds the trip pass, then one post
 * chain (bloom, trip-scaled chromatic aberration, vignette), then the
 * clean overlay, last and sharp.
 */
export class PixelRenderer {
  readonly renderer: THREE.WebGLRenderer;
  quality:Quality='medium';
  /** Internal pixel size of the frame. */
  readonly size=new THREE.Vector2(1,1);
  private readonly frames=[buffer(true),buffer(true)];
  private current=0;
  private readonly tripOut=buffer();
  private post?:EffectPass;
  private readonly chroma=new ChromaticAberrationEffect({offset:new THREE.Vector2(),radialModulation:true,modulationOffset:.25});
  private readonly effects={
    bloom:new BloomEffect({luminanceThreshold:.8,luminanceSmoothing:.12,intensity:.85,mipmapBlur:true,radius:.55}),
    vignette:new VignetteEffect({offset:.32,darkness:.5})
  };
  private readonly blend=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:{homeward:{value:0},entryMode:{value:0},entryProgress:{value:0},lamp:{value:new THREE.Vector2()},
      current:{value:null},previous:{value:null},progress:{value:1},kind:{value:0},
      aspect:{value:.5},ink:{value:Array.from({length:4},()=>new THREE.Color())}},
    depthTest:false,depthWrite:false,fragmentShader:present.replace('#include <entry>',entry),
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
  }));
  private transitionAge=Infinity;
  private transitionSec=.7;
  private lastPresent=0;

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
    eventAge:{value:-1},memoryLight:{value:0},
    cometAge:{value:2},time:{value:0}, breath:{value:0}, gust:{value:0}, shadowFlip:{value:0}, flash:{value:0},
    clearA:{value:new THREE.Vector2(-9,-9)}, clearB:{value:new THREE.Vector2(-9,-9)}, wallDepth:{value:20}, pixelScale,
    rewind:{value:0}, negFlash:{value:0}, exhale:{value:0}, bloom:{value:0}, bloomAt:{value:new THREE.Vector2(.5,.5)}
  };
  /** CSS pixels per art pixel (the 240 grid), for the overlay and the HUD. */
  pixelSize=1;
  private readonly quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:this.uniforms, depthTest:false, depthWrite:false, fragmentShader,
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
  }));
  private preset?:TripPreset;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear=true;
    this.chroma.blendMode.opacity.value=1;
    container.appendChild(this.renderer.domElement);
  }

  /** Change the internal resolution; the post chain is rebuilt to suit it. */
  setQuality(q:Quality,cssWidth:number,cssHeight:number){
    if(q===this.quality && this.post) return;
    this.quality=q;
    this.post?.dispose();
    // Low keeps the cheap part of the chain: no bloom.
    const list=q==='low'?[this.chroma,this.effects.vignette]:[this.effects.bloom,this.chroma,this.effects.vignette];
    this.post=new EffectPass(undefined,...list);
    this.post.initialize(this.renderer,false,THREE.HalfFloatType);
    this.resize(cssWidth,cssHeight);
  }

  resize(cssWidth: number, cssHeight: number): void {
    const short=Math.min(cssWidth,cssHeight);
    const side=shortSide(this.quality,short,devicePixelRatio||1);
    // Art pixels: the old 240 grid (or 640 on the long side), whatever the quality.
    const art = Math.max(short/ART_SIDE, Math.max(cssWidth,cssHeight)/640);
    const internal = Math.max(short/side, 1/(devicePixelRatio||1));
    this.pixelSize = art;
    pixelScale.value = art/internal;
    const w = Math.max(1, Math.round(cssWidth / internal));
    const h = Math.max(1, Math.round(cssHeight / internal));
    this.size.set(w,h);
    for(const t of [this.target,this.tripOut,...this.frames]) t.setSize(w,h);
    this.uniforms.viewport.value.set(w,h);
    // Points sized in pixels keep their art size: three multiplies them by the pixel ratio.
    this.renderer.setPixelRatio(pixelScale.value);
    // false: keep the CSS size at 100% so the browser does the pixel upscale.
    this.renderer.setSize(w/pixelScale.value, h/pixelScale.value, false);
    this.post?.setSize(w,h);
    this.blend.material.uniforms.aspect.value=w/h;
  }

  /**
   * Begin a transition: the frame just shown is held and the next screen is blended
   * in over it, in one shader, in this palette.
   */
  transition(kind:string,palette:readonly string[]){
    this.current=1-this.current;
    this.transitionAge=0;
    this.transitionSec=kind==='zoom'?.9:.62;
    const u=this.blend.material.uniforms;
    u.kind.value=Math.max(0,KINDS.indexOf(kind));
    palette.forEach((hex,i)=>u.ink.value[i].set(hex));
  }
  skyEvent(age:number,memory:number,home:number){
    this.uniforms.eventAge.value=age;
    this.uniforms.memoryLight.value=memory;
    this.blend.material.uniforms.homeward.value=home;
  }
  comet(){ this.uniforms.cometAge.value=0; }

  entry(preset:TripPreset,progress:number,reduced:boolean){
    this.transitionAge=Infinity;
    const u=this.blend.material.uniforms;
    u.entryMode.value=progress>=1 ? 0 : reduced ? -1 : modes.indexOf(preset.shader);
    u.entryProgress.value=progress;
    u.lamp.value.copy(this.uniforms.clearA.value);
    u.lamp.value.y+=.043;
    preset.palette.forEach((hex,i)=>u.ink.value[i].set(hex));
  }

  get transitioning(){ return this.transitionAge<this.transitionSec; }

  private get frame(){ return this.frames[this.current]; }

  /** Draw the finished frame to the canvas: a straight copy, or the transition blend. */
  present(_dt=0){
    const u=this.blend.material.uniforms, r=this.renderer;
    // Wall-clock time: a transition runs even while the scene's own time is frozen.
    const now=performance.now()/1000;
    this.transitionAge+=Math.min(.1,now-this.lastPresent);
    this.lastPresent=now;
    const p=Math.min(1,this.transitionAge/this.transitionSec);
    u.progress.value=1-(1-p)*(1-p);
    u.current.value=this.frame.texture;
    u.previous.value=this.frames[1-this.current].texture;
    r.setRenderTarget(null);
    r.render(this.blend,this.screen);
  }

  render(scene: THREE.Object3D, camera: THREE.Camera, dt=0): void {
    const r=this.renderer;
    r.setRenderTarget(this.frame);
    r.render(scene, camera);
    this.present(dt);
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
    this.render(this.atlas,this.screen,dt);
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
      u.cometAge.value=2;
      preset.palette.forEach((hex,i)=>u.palette.value[i].set(hex));
      const lum=(c:THREE.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
      u.palette.value.slice().sort((a,b)=>lum(a)-lum(b)).forEach((c,i)=>u.ramp.value[i].copy(c));
      u.mode.value=Math.max(0,modes.indexOf(preset.shader));
    }
    // Vision motion rides the beat: quickest on the gold window.
    u.cometAge.value=dt>0 ? Math.min(2,u.cometAge.value+dt) : 2;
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
    // The trip, then one post chain; chromatic aberration grows with the trip.
    r.setRenderTarget(this.tripOut);
    r.render(this.quad,this.screen);
    const k=Math.max(trip.tint,trip.warp);
    this.chroma.offset.set(.0007+.0032*k+.002*u.rewind.value,.0003+.0012*k);
    this.post!.render(r,this.tripOut,this.frame,dt);
    r.setRenderTarget(this.frame);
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
    this.present(dt);
  }
}
