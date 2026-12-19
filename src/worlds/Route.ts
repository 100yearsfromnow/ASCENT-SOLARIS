import { cliffWindow } from './Mountain';
import * as THREE from 'three';
import type { World } from './World';

/** A hold on the face: where the hands grip and where the feet stand below it. */
export interface Hold {
  index: number;
  hand: THREE.Vector3;
  foot: THREE.Vector3;
}

const FOOT_DROP = 1.75; // metres from hands down to feet
const SUMMIT_GAP = 1; // last hold sits this far below the summit

/**
 * Places the world's route on the mountain face that looks toward +z,
 * ending just under the summit.
 */
export function placeRoute(world: World, mountain: THREE.Mesh, summit: THREE.Vector3): Hold[] {
  const {metresPerMove,exposure,gapEvery,gap} = world.climb;
  const moves = Math.ceil(world.summitM*exposure/metresPerMove);
  const route: [number,number][] = [[0,0]];
  let seed=world.terrain.seed;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  let nextGap = gapEvery;
  for(let i=1; i<=moves; i++){
    const jump = i===nextGap && i<moves-2;
    if(jump) nextGap+=Math.round(gapEvery*(.8+.5*random()));
    const [x,y] = route[i-1];
    const offset = jump ? -.35 : (random()>.5 ? 1 : -1)*(.45+random()*.35);
    const nextX = i===moves ? 0 : THREE.MathUtils.clamp(x+offset,-1.1,1.1);
    route.push([nextX,y+(jump ? gap+.25*random() : 1.1+.32*random())]);
  }
  const base = summit.y - SUMMIT_GAP - route[route.length - 1][1];
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3(0, 0, -1);
  const origin = new THREE.Vector3();

  const surface = (x: number, y: number): THREE.Vector3 => {
    origin.set(summit.x + x, y, summit.z + 500);
    cliffWindow(mountain,y,1,1);
    ray.set(origin, dir);
    const hit = ray.intersectObject(mountain)[0];
    return hit ? hit.point.clone() : new THREE.Vector3(summit.x + x, y, summit.z);
  };

  return route.map(([x, y], index) => ({
    index,
    hand: surface(x, base + y).add(new THREE.Vector3(0, 0, 0.06)),
    foot: surface(x, base + y - FOOT_DROP).add(new THREE.Vector3(0, 0, 0.1)),
  }));
}

/** The hold markers. Only the next hold glows; the summit hold is white. */
export class RouteView {
  readonly object = new THREE.Group();
  private readonly meshes: THREE.Mesh[];
  private readonly brittle = new THREE.MeshBasicMaterial({color:0xff4135});
  private readonly rest = new THREE.MeshBasicMaterial({color:0x52caff});
  private readonly dim: THREE.MeshBasicMaterial;
  private readonly leap: THREE.MeshBasicMaterial;
  private readonly reach: THREE.MeshBasicMaterial;
  private readonly summit = new THREE.MeshBasicMaterial({ color: 0xffffff });

  constructor(
    private readonly holds: Hold[],
    colors: World['palette']['holds'],
  ) {
    [this.dim, this.leap, this.reach] = colors.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    const geometry = new THREE.DodecahedronGeometry(.12);
    geometry.scale(1.25,.59,1);
    const halo = new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 coord;
        void main(){
          coord=uv-.5;
          vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
          center.xy+=position.xy;
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader:`
        varying vec2 coord;
        void main(){
          float d=length(coord);
          float b=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
          float alpha=max(0.,.5-d)*(.55+.75*b);
          gl_FragColor=vec4(1.,.91,.65,alpha);
        }`,
    });
    const glow = new THREE.PlaneGeometry(.66,.66);
    this.meshes = holds.map((h) => {
      const m = new THREE.Mesh(geometry, this.dim);
      m.position.copy(h.hand);
      m.rotation.y = .9;
      m.add(new THREE.Mesh(glow,halo));
      this.object.add(m);
      return m;
    });
  }

  show(current: number, reach: number, challenge?: import('../hazards/Ascent').Ascent): void {
    const from = this.holds[current].hand;
    const last = this.holds.length - 1;
    this.meshes.forEach((m, i) => {
      m.visible = Math.abs(i-current) <= 6;
      if (!m.visible) return;
      const d = from.distanceTo(this.holds[i].hand);
      m.children[0].visible = i === current + 1;
      const kind = challenge?.rock(i);
      m.scale.setScalar(1);
      m.rotation.z=0;
      m.position.copy(this.holds[i].hand);
      if (kind==='rest' && i>0) {
        m.material=this.rest;
        m.scale.set(1.85,1.25,1.2);
      }
      else if (kind==='brittle' && i>=current) {
        m.material=this.brittle;
        m.scale.setScalar(1.35);
      }
      else if (i === last) m.material = this.summit;
      else if (i !== current + 1) m.material = this.dim;
      else if (d <= reach) m.material = this.reach;
      else m.material = this.leap;
    });
  }

  crack(index:number, fraction:number) {
    const mesh=this.meshes[index];
    mesh.position.y=this.holds[index].hand.y-.08*fraction;
    mesh.scale.x=1.35-.9*fraction;
    mesh.rotation.z=.17*fraction*Math.sin(fraction*50);
  }
}
