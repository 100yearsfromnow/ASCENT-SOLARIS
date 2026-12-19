import * as THREE from 'three';

export const MOUNTAIN_SIZE = 260;
export const MOUNTAIN_HEIGHT = 120;
const GRID = 96; // height map resolution (GRID x GRID cells)

/** Limited grey palette, low to high. */
const PALETTE = [0x2a2b2f, 0x3d3f44, 0x55585e, 0x70737a, 0x8d9098, 0xb4b7bd].map((c) => new THREE.Color(c));

/** Deterministic hash noise so the mountain is the same every load. */
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 5; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

/** Height map in 0..1: a central peak roughened by noise. */
export function buildHeightMap(grid = GRID): Float32Array {
  const map = new Float32Array((grid + 1) * (grid + 1));
  for (let j = 0; j <= grid; j++) {
    for (let i = 0; i <= grid; i++) {
      const nx = i / grid - 0.5;
      const ny = j / grid - 0.5;
      const r = Math.sqrt(nx * nx + ny * ny) * 2; // 0 at centre, 1 at edge
      const peak = Math.pow(Math.max(0, 1 - r), 1.8);
      const rough = fbm(nx * 6 + 10, ny * 6 + 10);
      map[j * (grid + 1) + i] = Math.max(0, peak * (0.55 + 0.9 * rough) - 0.05 * rough);
    }
  }
  return map;
}

export function createMountain(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(MOUNTAIN_SIZE, MOUNTAIN_SIZE, GRID, GRID);
  geometry.rotateX(-Math.PI / 2);

  const heights = buildHeightMap();
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < pos.count; k++) pos.setY(k, heights[k] * MOUNTAIN_HEIGHT);

  // Flat shading needs unshared vertices; colour each face by its height band.
  const flat = geometry.toNonIndexed();
  const fpos = flat.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(fpos.count * 3);
  for (let f = 0; f < fpos.count; f += 3) {
    const y = (fpos.getY(f) + fpos.getY(f + 1) + fpos.getY(f + 2)) / 3 / MOUNTAIN_HEIGHT;
    const band = Math.min(PALETTE.length - 1, Math.floor(y * PALETTE.length * 1.1));
    const c = PALETTE[band];
    for (let n = 0; n < 3; n++) colors.set([c.r, c.g, c.b], (f + n) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.computeVertexNormals();
  geometry.dispose();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return new THREE.Mesh(flat, material);
}

/** Flat ground reaching past the fog so the mountain never floats. */
export function createGround(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(4000, 4000);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshLambertMaterial({ color: PALETTE[0] });
  const ground = new THREE.Mesh(geometry, material);
  ground.position.y = -0.5;
  return ground;
}
