import * as THREE from 'three';
import { zoneAt } from './Route';
import type { World } from './World';

const GRID = 112; // cells across the model
const HEIGHT = 1.25; // summit height, as a fraction of the model's radius

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Ridged noise: sharp crests, like the ridges that run down from a high summit. */
function ridges(x: number, y: number): number {
  let sum = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < 6; i++) {
    sum += amp * (1 - Math.abs(2 * valueNoise(x * freq, y * freq) - 1));
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum;
}

/**
 * A model of the world's peak, radius 1, for the turntable before a climb:
 * a ridged massif on a round base, coloured from the world's palette.
 * Its route face looks toward +z.
 */
export function createMassif(world: World) {
  const { roughness, seed } = world.terrain;
  const heightAt = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    if (r >= 1) return 0;
    const peak = Math.pow(1 - r, world.terrain.slope ? .48 + 3*world.terrain.slope : 1.25);
    const rough = ridges(x * 3.2 + seed, z * 3.2 - seed);
    const edge = 1 - THREE.MathUtils.smoothstep(r, 0.82, 1); // falls to the base at the rim
    return HEIGHT * (0.04 + 0.96 * edge) * peak * (0.55 + 0.55 * roughness * rough);
  };

  // Vertex heights on a square grid; triangles are kept only inside the circle.
  const n = GRID + 1;
  const grid: THREE.Vector3[] = [];
  let summit = new THREE.Vector3();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / GRID) * 2 - 1, z = (j / GRID) * 2 - 1;
      const v = new THREE.Vector3(x, heightAt(x, z), z);
      if (v.y > summit.y) summit = v;
      grid.push(v);
    }
  }

  // Each altitude band in the world's own rock, as on the climb.
  const zones = world.zones.map((z) => ({ ...z, paint: [...z.rock, ...z.cover].map((c) => new THREE.Color(c)) }));
  const positions: number[] = [];
  const colors: number[] = [];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const up = e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize().y;
    const h = (a.y + b.y + c.y) / 3 / summit.y;
    const zone = zones[zoneAt(world.zones, h * world.summitM)];
    // Snow or dust settles on gentle faces; steep faces show the band's rock.
    const layer = zone.strata * Math.sin(h * 90);
    const col = (up > 0.86 - zone.snow * 0.3 && h > 0.25) || h > 0.95
      ? zone.paint[up > 0.93 ? 5 : 4]
      : zone.paint[THREE.MathUtils.clamp(Math.floor(0.6 + up * 3.2 + layer), 0, 3)];
    for (const v of [a, b, c]) {
      positions.push(v.x, v.y, v.z);
      colors.push(col.r, col.g, col.b);
    }
  };
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = ((i + 0.5) / GRID) * 2 - 1, z = ((j + 0.5) / GRID) * 2 - 1;
      if (x * x + z * z > 1) continue;
      const a = grid[j * n + i], b = grid[j * n + i + 1], c = grid[(j + 1) * n + i], d = grid[(j + 1) * n + i + 1];
      face(a, c, b);
      face(b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

  // The route: up the +z face from the rim to the summit, winding across it.
  const start = new THREE.Vector3(0.06, 0, 0.9);
  const path: THREE.Vector3[] = [];
  for (let k = 0; k <= 72; k++) {
    const t = k / 72;
    const x = THREE.MathUtils.lerp(start.x, summit.x, t) + Math.sin(t * Math.PI * 5) * 0.06 * (1 - t);
    const z = THREE.MathUtils.lerp(start.z, summit.z, t);
    path.push(new THREE.Vector3(x, heightAt(x, z) + 0.012, z));
  }
  path[path.length - 1].copy(summit).y += 0.012;

  return { mesh, summit, path };
}
