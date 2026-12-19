import * as THREE from 'three';
import type { World } from './World';

function noise(x: number, y: number) {
  const n = Math.sin(x * 47.71 + y * 31.19) * 45372.43;
  return n - Math.floor(n);
}

/** Horizontal rings around a narrow buttress. The front stays continuous for route raycasts. */
export function createMountain(terrain: World['terrain'], palette: World['palette']) {
  const {height, roughness, seed, size} = terrain;
  const summit = new THREE.Vector3(0, height, 0);
  const vertices: number[] = [], colors: number[] = [];
  const stone = [...palette.rock, ...palette.cover].map(c => new THREE.Color(c));
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  function face(p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) {
    const n = a.subVectors(q,p).cross(b.subVectors(r,p)).normalize();
    const light = -n.x * .85 + n.y * .55;
    const band = Math.sin(4*p.y + p.x*1.5) * .15;
    const tone = n.y > .63 + band ? (light > .53 ? 5 : 4)
      : THREE.MathUtils.clamp(Math.floor(1.4 + light*2.9 + band),0,3);
    for (const v of [p,q,r]) {
      vertices.push(v.x,v.y,v.z);
      colors.push(stone[tone].r,stone[tone].g,stone[tone].b);
    }
  }
  const sides = 80;
  let previous: THREE.Vector3[] = [];
  for (let j=0;j<=120;j++) {
    const row: THREE.Vector3[] = [];
    const drop = j < 100 ? j*.41 : 41 + (height-41)*(j-100)/20;
    const width = Math.min(1,drop*.9) * (1.72 + .024*drop + .17*Math.sin(drop*1.8))
      + Math.max(0,drop-41)*size/(height*3);
    for (let i=0;i<sides;i++) {
      const theta = 2*Math.PI*i/sides;
      const s = Math.sin(theta), c = Math.cos(theta);
      const jitter = (noise(i+seed,j)-.5)*roughness;
      const x = (width + .21*jitter)*s;
      const y = height-drop + (j ? .28*(noise(j+seed,i)-.5) : 0);
      const z = (.26*drop + Math.min(drop,1)*.58)
        - (1-c)*(.64 + .03*drop) - Math.pow(Math.max(0,-c),2)*.5*drop + Math.min(drop,1)*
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
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true});
  const mesh = new THREE.Mesh(geo,material);
  mesh.receiveShadow = true;
  return {mesh,summit};
}
