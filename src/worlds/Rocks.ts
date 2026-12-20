import * as THREE from 'three';
import { models } from '../climber/Rig';
import type { Profile } from './Mountain';
import type { Route } from './Route';

/** The rock kit in public/models: meshopt-compressed, untextured, about one unit across. */
export const KIT = {
  buttress: 'RockButtress.glb',
  overhang: 'Rockoverhang.glb',
  ledge: 'Rockledge.glb',
  mesa: 'Mesa.glb',
} as const;
export type Piece = keyof typeof KIT;

const loaded = new Map<Piece, Promise<THREE.BufferGeometry>>();

/** The first mesh of a kit file, with its node transform baked in. Loaded once per session. */
function geometry(piece: Piece) {
  let p = loaded.get(piece);
  if (!p) {
    p = models.loadAsync(import.meta.env.BASE_URL + 'models/' + KIT[piece]).then(gltf => {
      gltf.scene.updateMatrixWorld(true);
      let found: THREE.BufferGeometry | undefined;
      gltf.scene.traverse(node => {
        if (!found && node instanceof THREE.Mesh) {
          found = (node.geometry as THREE.BufferGeometry).clone().applyMatrix4(node.matrixWorld);
        }
      });
      const g = (found ?? new THREE.BoxGeometry(1, .7, .9)).toNonIndexed();
      g.deleteAttribute('uv');
      g.computeVertexNormals();
      return g;
    });
    loaded.set(piece, p);
  }
  return p;
}

export interface Placement { position: THREE.Vector3; rotation: number; scale: THREE.Vector3; zone: number }

/**
 * One InstancedMesh per piece. It draws a stand-in until the kit has loaded, then the
 * real piece, with the same instances. `aInfo` carries each instance's zone colours.
 */
export function instances(piece: Piece, list: Placement[], material: THREE.Material) {
  const stand = new THREE.BoxGeometry(1, .7, .9).toNonIndexed();
  const info = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
  list.forEach((p, i) => info.setXY(i, p.zone, 0));
  stand.setAttribute('aInfo', info);
  const mesh = new THREE.InstancedMesh(stand, material, Math.max(1, list.length));
  mesh.count = list.length;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach((p, i) => mesh.setMatrixAt(i, m.compose(p.position, q.setFromAxisAngle(up, p.rotation), p.scale)));
  mesh.receiveShadow = true;
  mesh.visible = false; // the stand-in box is never shown
  geometry(piece).then(g => {
    const real = g.clone();
    real.setAttribute('aInfo', info);
    mesh.geometry.dispose();
    mesh.geometry = real;
    mesh.computeBoundingSphere();
    mesh.visible = list.length > 0;
  }).catch(() => { /* the mountain reads without its kit */ });
  return mesh;
}

/**
 * Where the kit goes on the face, seeded per world: buttresses out on the flanks,
 * overhangs above and beside the line, a ledge block under every rest ledge.
 * Nothing sits on the route or over a stone.
 */
export function scatter(seed: number, shape: Profile, route: Route, zoneOf: (x: number, y: number) => number) {
  let s = seed * 7 + 3;
  const random = () => (s = s * 16807 % 2147483647) / 2147483647;
  const {height} = shape;
  const out: Record<'buttress' | 'overhang' | 'ledge', Placement[]> = {buttress: [], overhang: [], ledge: []};
  const low = route.base - 36, high = route.top - 3;
  // The stones' reach from the route's line, plus a margin.
  const clear = (x: number, y: number, half: number) => {
    const r = Math.round((y - route.base) / (route.top - route.base) * route.last);
    for (let k = r - 3; k <= r + 3; k++) {
      const row = route.rows[Math.max(0, Math.min(route.last, k))];
      for (const stone of row) if (Math.abs(stone.pos.x - shape.lean(height - stone.pos.y) - x) < half + .9) return false;
    }
    return true;
  };
  // x is across the face, from the route's line; the face leans with the mountain.
  const onFace = (x: number, y: number, sink: number) =>
    new THREE.Vector3(x + shape.lean(height - y), y, shape.face(x, height - y) - sink);

  for (let i = 0; i < 34; i++) {
    const right = random() < .72;
    const [left, wide] = shape.halfWidths(height - (low + random() * (high - low)));
    const x = right ? 4.5 + random() * Math.min(20, wide - 5) : -(4 + random() * Math.max(1, left - 5));
    const y = low + random() * (high - low);
    const sx = 2.4 + random() * 4.5, sy = 3.5 + random() * 7, sz = 1.6 + random() * 2.6;
    if (!clear(x, y, sx / 2)) continue;
    out.buttress.push({position: onFace(x, y, sz * .3), rotation: (random() - .5) * 1.1,
      scale: new THREE.Vector3(sx, sy, sz), zone: zoneOf(x, y)});
  }
  for (let i = 0; i < 22; i++) {
    const y = low + 8 + random() * (high - low - 8);
    const r = Math.round((y - route.base) / (route.top - route.base) * route.last);
    const spine = (route.spine[Math.max(0, Math.min(route.last, r))] ?? 0) - shape.lean(height - y);
    const sx = 1.8 + random() * 2.2;
    const x = spine + (random() < .6 ? 1 : -1) * (2.2 + sx / 2 + random() * 3);
    if (!clear(x, y, sx / 2)) continue;
    out.overhang.push({position: onFace(x, y, .25), rotation: (random() - .5) * .6,
      scale: new THREE.Vector3(sx, .9 + random() * 1.1, 1.2 + random() * 1.1), zone: zoneOf(x, y)});
  }
  // The camera looks left across the arête. Anchor at its tangent, before the
  // flank curves behind the wall. Keep the inside tips clear of the hand line.
  const skyline = ['buttress','overhang','ledge','buttress','overhang'] as const;
  for (let y=route.base-10, i=0; y<high; y+=2.7+random()*1.4, i++) {
    const piece=skyline[i%skyline.length];
    const width=2.6+random()*1.45;
    const tall=piece==='buttress';
    const x=-1.95-width*.5;
    const position=onFace(x,y,0);
    position.z=shape.face(-2.25,height-y)-.55;
    out[piece].push({position,rotation:(random()-.5)*.4,
      scale:new THREE.Vector3(width,tall?4.6:piece==='ledge'?1.25:2.5,tall?2.4:2),
      zone:zoneOf(x,y)});
  }
  route.rows.forEach((row, r) => {
    if (!r || row[0].kind !== 'ledge') return;
    const [a, b] = row;
    const x = (a.pos.x + b.pos.x) / 2, y = Math.min(a.pos.y, b.pos.y);
    out.ledge.push({position: new THREE.Vector3(x, y - .3, (a.pos.z + b.pos.z) / 2 - .12), rotation: 0,
      scale: new THREE.Vector3(2.2, .55, .95), zone: zoneOf(x, y)});
  });
  return out;
}
