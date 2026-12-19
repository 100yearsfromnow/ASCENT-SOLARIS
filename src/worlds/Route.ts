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
export function placeRoute(route: World['route'], mountain: THREE.Mesh, summit: THREE.Vector3): Hold[] {
  const base = summit.y - SUMMIT_GAP - route[route.length - 1][1];
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3(0, 0, -1);
  const origin = new THREE.Vector3();

  const surface = (x: number, y: number): THREE.Vector3 => {
    origin.set(summit.x + x, y, summit.z + 500);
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

/** The hold markers. Colour says what one tap or one leap can reach; the summit hold is white. */
export class RouteView {
  readonly object = new THREE.Group();
  private readonly meshes: THREE.Mesh[];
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

  show(current: number, reach: number, leap: number): void {
    const from = this.holds[current].hand;
    const last = this.holds.length - 1;
    this.meshes.forEach((m, i) => {
      const d = from.distanceTo(this.holds[i].hand);
      m.children[0].visible = i > current && d <= leap;
      if (i === last) m.material = this.summit;
      else if (i === current) m.material = this.dim;
      else if (d <= reach) m.material = this.reach;
      else if (d <= leap) m.material = this.leap;
      else m.material = this.dim;
    });
  }
}
