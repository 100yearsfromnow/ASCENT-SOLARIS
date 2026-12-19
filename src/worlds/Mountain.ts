import * as THREE from 'three';
import type { World } from './World';

const GRID = 128; // height map resolution (GRID x GRID cells)
const FINE = 0.15; // cell size at the summit relative to an even grid
const COVER_SLOPE = 0.8; // faces flatter than this (normal.y) hold snow/dust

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

function fbm(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

/** Height at world x, z (game metres): a central peak roughened by noise. */
function heightFn(terrain: World['terrain']): (x: number, z: number) => number {
  const { size, height, roughness, seed } = terrain;
  return (x, z) => {
    const nx = x / size;
    const nz = z / size;
    const r = Math.sqrt(nx * nx + nz * nz) * 2; // 0 at centre, 1 at edge
    const peak = Math.pow(Math.max(0, 1 - r), 1.8);
    const rough = fbm(nx * 6 + seed, nz * 6 + seed, 8);
    return Math.max(0, peak * (1 - roughness / 2 + roughness * rough) - 0.05 * rough) * height;
  };
}

/** Grid spacing: fine near the summit (where the climb is), coarse toward the edges. */
function warp(s: number): number {
  return FINE * s + (1 - FINE) * s * s * s;
}

/** The world's mountain, coloured by height and slope from its palette, plus its summit point. */
export function createMountain(
  terrain: World['terrain'],
  palette: World['palette'],
): { mesh: THREE.Mesh; summit: THREE.Vector3; rocks: THREE.InstancedMesh } {
  const geometry = new THREE.PlaneGeometry(2, 2, GRID, GRID);
  geometry.rotateX(-Math.PI / 2);

  const heightAt = heightFn(terrain);
  const half = terrain.size / 2;
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const summit = new THREE.Vector3(0, -Infinity, 0);
  for (let k = 0; k < pos.count; k++) {
    const x = warp(pos.getX(k)) * half;
    const z = warp(pos.getZ(k)) * half;
    const y = heightAt(x, z);
    pos.setXYZ(k, x, y, z);
    if (y > summit.y) summit.set(x, y, z);
  }

  // Flat shading needs unshared vertices; colour each face by height and slope.
  const flat = geometry.toNonIndexed();
  geometry.dispose();
  const fpos = flat.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(fpos.count * 3);
  const rock = palette.rock.map((c) => new THREE.Color(c));
  const cover = palette.cover.map((c) => new THREE.Color(c));
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let f = 0; f < fpos.count; f += 3) {
    a.fromBufferAttribute(fpos, f);
    b.fromBufferAttribute(fpos, f + 1).sub(a);
    c.fromBufferAttribute(fpos, f + 2).sub(a);
    const up = Math.abs(b.cross(c).normalize().y);
    const h = (a.y + fpos.getY(f + 1) + fpos.getY(f + 2)) / 3 / summit.y;
    const bands = up > COVER_SLOPE && h > 0.05 ? cover : rock;
    const col = bands[Math.min(bands.length - 1, Math.floor(h * bands.length))];
    for (let n = 0; n < 3; n++) colors.set([col.r, col.g, col.b], (f + n) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.computeVertexNormals();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return { mesh: new THREE.Mesh(flat, material), summit, rocks: scatterRocks(summit, heightAt, rock) };
}

/** Loose rocks on the climbing face below the summit: close-up texture, one draw call. */
function scatterRocks(
  summit: THREE.Vector3,
  heightAt: (x: number, z: number) => number,
  colors: THREE.Color[],
  count = 900,
  radius = 26,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ flatShading: true }),
    count,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const r = radius * Math.sqrt(hash(i, 1));
    const a = (hash(i, 2) - 0.5) * Math.PI * 1.2; // mostly on the route's (+z) side
    p.set(summit.x + Math.sin(a) * r, 0, summit.z + Math.cos(a) * r);
    p.y = heightAt(p.x, p.z);
    const size = 0.1 + 0.35 * hash(i, 3) ** 2;
    s.set(size * (0.8 + hash(i, 4)), size * (0.5 + 0.5 * hash(i, 5)), size * (0.8 + hash(i, 6)));
    q.setFromEuler(e.set(hash(i, 7) * 3, hash(i, 8) * 3, hash(i, 9) * 3));
    mesh.setMatrixAt(i, m.compose(p, q, s));
    mesh.setColorAt(i, colors[1 + Math.floor(hash(i, 10) * (colors.length - 1))]);
  }
  return mesh;
}

/** Flat ground reaching past the fog so the mountain never floats. */
export function createGround(color: string): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(4000, 4000);
  geometry.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
  ground.position.y = -0.5;
  return ground;
}
