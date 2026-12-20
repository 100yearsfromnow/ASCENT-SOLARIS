import * as THREE from 'three';
import { pixelScale } from './pixelScale';

const COUNT = 24;
const LIFE = .09; // seconds a flash stays lit

/**
 * Cosmic-ray light flashes: astronauts see brief specks of light as particles
 * cross the eye. Single pixels on the visor, as often as the dose rate says.
 * Lives in camera space; one draw call; nothing allocated per frame.
 */
export class Flashes {
  readonly object: THREE.Points;
  private readonly position = new Float32Array(COUNT*3);
  private readonly life = new Float32Array(COUNT);
  private readonly geometry = new THREE.BufferGeometry();
  private next = 0;
  private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    this.geometry.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    this.object = new THREE.Points(this.geometry, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: {pixelScale},
      vertexShader: `
        attribute float life;
        uniform float pixelScale;
        varying float alpha;
        void main(){
          alpha=life;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          gl_PointSize=life>0. ? floor(pixelScale+.5) : 0.;
        }`,
      fragmentShader: `
        varying float alpha;
        void main(){ if(alpha<=0.) discard; gl_FragColor=vec4(.93,.98,1.,alpha); }`,
    }));
    this.object.frustumCulled = false;
    this.object.renderOrder = 11;
  }

  /** rate: µSv/h. Returns the number of new flashes, for the Geiger clicks. */
  update(dt: number, rate: number, aspect: number): number {
    const decay = dt / LIFE;
    for (let i = 0; i < COUNT; i++) this.life[i] = Math.max(0, this.life[i] - decay);
    // Hits per second rise with the dose rate: a rare speck on the Moon, a storm in a flare.
    const hits = Math.min(COUNT, rate / 2000 * (this.reduced ? .3 : 1));
    let fresh = 0;
    if (Math.random() < hits * dt) fresh = 1 + (hits * dt > 1 ? Math.floor(hits * dt) : 0);
    for (let k = 0; k < fresh; k++) {
      const i = this.next = (this.next + 1) % COUNT;
      this.position[i*3] = (Math.random()*2 - 1) * .46 * aspect;
      this.position[i*3+1] = (Math.random()*2 - 1) * .46;
      this.position[i*3+2] = -1;
      this.life[i] = 1;
    }
    this.geometry.attributes.position.needsUpdate = fresh > 0;
    (this.geometry.attributes.life as THREE.BufferAttribute).needsUpdate = true;
    return fresh;
  }
}
