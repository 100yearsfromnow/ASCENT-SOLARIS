import * as THREE from 'three';
import { zoneAt, type Route, type Stone } from './Route';
import type { StoneKind, World } from './World';

const MAX_RINGS = 32;
const ICE = new THREE.Color(0xd8f4ff);
const RED = new THREE.Color(0xff4135);
const WHITE = new THREE.Color(0xffffff);
const CHALK = new THREE.Color(0xfff4d6);

/** One shape per kind of stone, so each reads at a glance. */
function shape(kind: StoneKind): THREE.BufferGeometry {
  switch (kind) {
    case 'jug': return new THREE.DodecahedronGeometry(.13).scale(1.35, .8, 1);
    case 'edge': return new THREE.BoxGeometry(.34, .075, .15);
    case 'crimp': return new THREE.BoxGeometry(.2, .04, .08);
    case 'sloper': return new THREE.IcosahedronGeometry(.15).scale(1.35, .62, .55);
    case 'ice': return new THREE.OctahedronGeometry(.13).scale(1.05, 1.35, .6);
    case 'brittle': return new THREE.DodecahedronGeometry(.12).scale(1.25, .7, 1);
    default: return new THREE.DodecahedronGeometry(.16).scale(1.25, .59, 1);
  }
}

/**
 * The route's stones, one instanced mesh per kind, coloured by the zone they
 * sit in. Rings mark the stones within reach; they brighten with the breath.
 */
export class StoneView {
  readonly object = new THREE.Group();
  private readonly meshes = new Map<StoneKind, THREE.InstancedMesh>();
  private readonly slot: [THREE.InstancedMesh, number][] = [];
  readonly rings: THREE.InstancedMesh;
  private readonly ringMaterial: THREE.ShaderMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly euler = new THREE.Euler();
  private readonly tone = new THREE.Color();
  private readonly broken = new Set<number>();

  constructor(private readonly route: Route, world: World) {
    const kinds = new Map<StoneKind, Stone[]>();
    for (const s of route.stones) if (s.kind !== 'ledge') {
      if (!kinds.has(s.kind)) kinds.set(s.kind, []);
      kinds.get(s.kind)!.push(s);
    }
    const zoneColors = world.zones.map(z => new THREE.Color(z.rock[3]).lerp(CHALK, .22));
    for (const [kind, list] of kinds) {
      const mesh = new THREE.InstancedMesh(shape(kind),
        new THREE.MeshLambertMaterial({flatShading: true}), list.length);
      list.forEach((s, i) => {
        this.slot[s.index] = [mesh, i];
        const metres = world.summitM * s.row / route.last;
        const base = kind === 'ice' ? ICE : kind === 'brittle' ? RED : kind === 'summit' ? WHITE
          : zoneColors[zoneAt(world.zones, metres)];
        mesh.setColorAt(i, this.tone.copy(base).multiplyScalar(.86 + .2*((s.index*37 % 11)/10)));
      });
      mesh.receiveShadow = true; // too small to cast a shadow worth a draw call
      this.meshes.set(kind, mesh);
      this.object.add(mesh);
    }
    this.reset();

    this.ringMaterial = new THREE.ShaderMaterial({
      uniforms: {tint: {value: new THREE.Color()}, strength: {value: 1}, gold: {value: 0}},
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `
        varying vec2 coord;
        varying vec3 tone;
        void main(){
          coord=uv-.5;
          #ifdef USE_INSTANCING_COLOR
            tone=instanceColor;
          #else
            tone=vec3(1.);
          #endif
          vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
          center.xy+=position.xy*length(instanceMatrix[0].xyz);
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform float strength, gold;
        varying vec2 coord;
        varying vec3 tone;
        void main(){
          float d=length(coord);
          float b=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
          float ring=step(.34,d)*step(d,.45)*(.75+.25*b);
          float glow=max(0.,.42-d)*b*.5;
          // A stone only a jump (tone.g) reaches shows only on gold: the one moment it can be made.
          float alpha=max(ring,glow)*strength*mix(1.,gold,tone.g);
          if(alpha<.02) discard;
          gl_FragColor=vec4(tint,alpha);
        }`,
    });
    this.rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(.6, .6), this.ringMaterial, MAX_RINGS);
    for (let i = 0; i < MAX_RINGS; i++) this.rings.setColorAt(i, WHITE);
    this.rings.count = 0;
    this.rings.renderOrder = 8;
    this.rings.frustumCulled = false;
    this.object.add(this.rings);
  }

  private hiddenIndex=-1;
  /** Suppress just the instance, never change the hold position or broken set. */
  shadow(index=-1){
    if(index===this.hiddenIndex) return;
    const previous=this.hiddenIndex;
    this.hiddenIndex=index;
    for(const i of [previous,index]){
      if(!this.slot[i]) continue;
      this.pose(this.route.stones[i],0);
      this.slot[i][0].instanceMatrix.needsUpdate=true;
    }
  }

  /** Put every stone back, crumbled ones included. */
  reset(): void {
    this.hiddenIndex=-1;
    this.broken.clear();
    for (const s of this.route.stones) if (s.kind !== 'ledge') this.pose(s, 0);
    for (const mesh of this.meshes.values()) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  isBroken(index: number): boolean {
    return this.broken.has(index);
  }

  /** A crumbling stone shakes and sinks as it gives; at 1 it is gone. */
  crack(index: number, fraction: number): void {
    const s = this.route.stones[index];
    if (fraction >= 1) this.broken.add(index);
    this.pose(s, fraction);
    this.slot[index][0].instanceMatrix.needsUpdate = true;
  }

  private pose(s: Stone, crack: number): void {
    const [mesh, i] = this.slot[s.index];
    const gone = this.hiddenIndex===s.index || this.broken.has(s.index);
    this.euler.set(.25*Math.sin(s.index*1.7), .6*Math.sin(s.index*2.3), .17*crack*Math.sin(crack*50));
    this.turn.setFromEuler(this.euler);
    this.size.setScalar(gone ? 0 : 1 - .45*crack);
    this.matrix.compose(this.tmp.copy(s.pos).setY(s.pos.y - .08*crack), this.turn, this.size);
    mesh.setMatrixAt(i, this.matrix);
  }
  private readonly tmp = new THREE.Vector3();

  /**
   * Rings on the stones in reach. `feet` marks the ones a boot would take, drawn
   * smaller; `dyno` the ones only a jump reaches. The suggested stone gets the
   * DOM target instead.
   */
  mark(stones: Stone[], feet: boolean[], dyno: boolean[], count: number): void {
    const n = Math.min(count, MAX_RINGS);
    for (let i = 0; i < n; i++) {
      this.size.setScalar(feet[i] ? .72 : dyno[i] ? .85 : 1);
      this.turn.identity();
      this.rings.setMatrixAt(i, this.matrix.compose(stones[i].pos, this.turn, this.size));
      this.rings.setColorAt(i, this.tone.setRGB(1, dyno[i] ? 1 : 0, 0));
    }
    this.rings.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
  }

  /** Ring colour and strength follow the breath. */
  glow(color: THREE.Color, strength: number, gold: boolean): void {
    const u = this.ringMaterial.uniforms;
    u.tint.value.copy(color);
    u.strength.value = strength;
    u.gold.value = gold ? 1 : 0;
  }
}
