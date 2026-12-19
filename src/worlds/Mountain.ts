import * as THREE from 'three';
import { zoneAt } from './Route';
import type { World } from './World';

function noise(x: number, y: number) {
  const n = Math.sin(x * 47.71 + y * 31.19) * 45372.43;
  return n - Math.floor(n);
}

/**
 * Horizontal rings around a narrow buttress. The front stays continuous for route raycasts.
 * Rock is painted by the world's zones: `base` is the y where the route (and 0 m) starts.
 */
export function createMountain(world: World, base: number) {
  const {terrain, zones, summitM} = world;
  const {height, roughness, seed, size} = terrain;
  const summit = new THREE.Vector3(0, height, 0);
  const sides = 48;
  const rows = Math.ceil(height / .41);
  const length = (2*rows-1)*sides*9;
  const vertices = new Float32Array(length), colors = new Float32Array(length);
  let cursor=0;
  const paints = zones.map(z => [...z.rock, ...z.cover].map(c => new THREE.Color(c)));
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  function face(p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) {
    const n = a.subVectors(q,p).cross(b.subVectors(r,p)).normalize();
    const light = -world.side * n.x * .85 + n.y * .55; // lit from the sun's side
    const band = Math.sin(4*p.y + p.x*1.5) * .15;
    // A ragged line between zones, so one rock gives way to the next.
    const metres = summitM * (p.y - base) / (height - base);
    const zone = zoneAt(zones, metres + (noise(p.x*3.1 + seed, p.y*1.7) - .5) * 260);
    const {snow, strata} = zones[zone];
    const layers = strata * Math.sin(p.y*7.3 + .6*Math.sin(p.x*2.7)); // bedding planes
    const grain = (noise(p.x*13.7, p.y*11.3) - .5) * .7; // per-face texture
    const covered = n.y > .63 + band - snow*.45 || noise(p.x*5.3, p.y*9.1) < snow*.1;
    const tone = covered ? (light > .53 ? 5 : 4)
      : THREE.MathUtils.clamp(Math.floor(1.4 + light*2.9 + band + layers + grain),0,3);
    for (const v of [p,q,r]) {
      v.toArray(vertices,cursor);
      paints[zone][tone].toArray(colors,cursor);
      cursor+=3;
    }
  }

  let previous: THREE.Vector3[] = [];
  for (let j=0;j<=rows;j++) {
    const row: THREE.Vector3[] = [];
    const drop = j * height / rows;
    const width = Math.min(1,drop*.9) * (2.14 + .30*Math.sin(drop*.22) + .14*Math.sin(drop*1.8))
      + Math.max(0,drop-height*.92)*size/(height*3);
    for (let i=0;i<sides;i++) {
      const theta = 2*Math.PI*i/sides;
      const s = Math.sin(theta), c = Math.cos(theta);
      const jitter = (noise(i+seed,j)-.5)*roughness;
      const x = (width + .21*jitter)*s;
      const y = height-drop + (j ? .28*(noise(j+seed,i)-.5) : 0);
      const z = (.26*drop + Math.min(drop,1)*.58)
        - (1-c)*(.64 + .03*Math.min(drop,38)) - Math.pow(Math.max(0,-c),2)*.5*Math.min(drop,40) + Math.min(drop,1)*
          (.19*jitter + .08*Math.sin(5*x + y*1.8) + .045*Math.sin(y*6+x));
      row.push(j ? new THREE.Vector3(x,y,z) : summit);
    }
    if (j) for (let i=0;i<sides;i++) {
      const k = (i+1)%sides;
      face(previous[i], row[i], row[k]);
      if (j>1) face(previous[i],row[k],previous[k]);
    }
    previous = row;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.computeVertexNormals();
  geo.userData.rowSize = sides*6;
  geo.userData.rows = rows;
  geo.userData.height = height;
  const material = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true});
  const mesh = new THREE.Mesh(geo,material);
  mesh.receiveShadow = true;
  return {mesh,summit};
}


// Limit raycasts and drawing to the relevant horizontal strips of the cliff.
export function cliffWindow(mesh: THREE.Mesh, y: number, below: number, above: number) {
  const g=mesh.geometry;
  const {height,rows,rowSize}=g.userData;
  const start=Math.max(0,Math.floor((height-y-above)*rows/height)-1);
  const end=Math.min(rows,Math.ceil((height-y+below)*rows/height)+1);
  const first=Math.max(0,start*rowSize-rowSize/2);
  g.setDrawRange(first, end*rowSize-rowSize/2-first);
}
