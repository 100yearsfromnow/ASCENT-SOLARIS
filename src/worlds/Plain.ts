import * as THREE from 'three';
import type { World } from './World';

/**
 * The plain far below the face, with the features in the world's `landscape` JSON
 * (craters, maria, mesas, vents, lava, lakes, dunes, ice, dust devils), fading into
 * the haze through the scene fog. One merged mesh, flat colours from the lowest zone,
 * plus one small animated mesh for dust devils or plumes.
 */
export function createPlain(world: World, mesaHome: (list: THREE.Vector3[], sizes: THREE.Vector3[]) => void) {
  const land = world.landscape ?? {};
  const zone = world.zones[0];
  const rock = zone.rock.map(c => new THREE.Color(c)), cover = zone.cover.map(c => new THREE.Color(c));
  let s = world.terrain.seed * 13 + 5;
  const random = () => (s = s * 16807 % 2147483647) / 2147483647;
  const positions: number[] = [], colors: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, col: THREE.Color) => {
    for (const p of [a, b, c]) { positions.push(p.x, p.y, p.z); colors.push(col.r, col.g, col.b); }
  };
  const RINGS = 22, SEG = 40, INNER = 24, OUTER = 1300;
  const radius = (k: number) => INNER + (OUTER - INNER) * Math.pow(k / RINGS, 1.8);
  const ground = (r: number, a: number) => {
    const swell = 5 * Math.sin(a * 5 + r * .013) + 3 * Math.sin(a * 13 - r * .021);
    return new THREE.Vector3(Math.cos(a) * r, swell * Math.min(1, r / 200), Math.sin(a) * r);
  };
  // Ground: three tones, chosen in patches.
  for (let k = 0; k < RINGS; k++) for (let i = 0; i < SEG; i++) {
    const a0 = i / SEG * Math.PI * 2, a1 = (i + 1) / SEG * Math.PI * 2;
    const p = ground(radius(k), a0), q = ground(radius(k), a1), r = ground(radius(k + 1), a0), t = ground(radius(k + 1), a1);
    const tone = (x: number) => rock[1 + Math.floor((Math.sin(x * 3.7 + k * 1.3) * .5 + .5) * 2.99) % 3];
    tri(p, r, t, tone(i));
    tri(p, t, q, tone(i + .5));
  }
  const lift = .6;
  /** A flat irregular patch on the ground. */
  const patch = (x: number, z: number, size: number, col: THREE.Color, sides = 9, stretch = 1) => {
    const c = new THREE.Vector3(x, lift, z);
    const pts = Array.from({length: sides}, (_, i) => {
      const a = i / sides * Math.PI * 2, rr = size * (.65 + .35 * random());
      return new THREE.Vector3(x + Math.cos(a) * rr * stretch, lift, z + Math.sin(a) * rr);
    });
    for (let i = 0; i < sides; i++) tri(c, pts[(i + 1) % sides], pts[i], col);
  };
  const spot = () => {
    const a = random() * Math.PI * 2, r = 70 + random() * 900;
    return [Math.cos(a) * r, Math.sin(a) * r, r] as const;
  };
  // Craters: a dark floor and a rim, lit on the sun side.
  const sun = new THREE.Vector2(world.sky.sun.direction[0], world.sky.sun.direction[2]).normalize();
  for (let n = 0; n < (land.craters ?? 0); n++) {
    const [x, z] = spot(), size = 6 + random() * random() * 70;
    patch(x, z, size * .9, rock[0], 12);
    const SIDES = 14;
    for (let i = 0; i < SIDES; i++) {
      const a0 = i / SIDES * Math.PI * 2, a1 = (i + 1) / SIDES * Math.PI * 2;
      const o0 = new THREE.Vector3(x + Math.cos(a0) * size * 1.15, lift, z + Math.sin(a0) * size * 1.15);
      const o1 = new THREE.Vector3(x + Math.cos(a1) * size * 1.15, lift, z + Math.sin(a1) * size * 1.15);
      const top0 = new THREE.Vector3(x + Math.cos(a0) * size, lift + size * .14, z + Math.sin(a0) * size);
      const top1 = new THREE.Vector3(x + Math.cos(a1) * size, lift + size * .14, z + Math.sin(a1) * size);
      const facing = -(Math.cos(a0) * sun.x + Math.sin(a0) * sun.y); // inner wall faces the sun
      tri(o0, top1, top0, facing > 0 ? rock[3] : rock[1]);
      tri(o0, o1, top1, facing > 0 ? rock[3] : rock[1]);
    }
  }
  for (let n = 0; n < (land.maria ?? 0); n++) { const [x, z] = spot(); patch(x, z, 60 + random() * 160, rock[0], 11); }
  for (let n = 0; n < (land.lava ?? 0); n++) {
    const [x, z] = spot();
    patch(x, z, 20 + random() * 70, cover[0], 10, 1.6);
    patch(x + 4, z - 3, 8 + random() * 20, cover[1], 7, 1.6);
  }
  for (let n = 0; n < (land.lakes ?? 0); n++) {
    const [x, z] = spot();
    patch(x, z, 25 + random() * 90, new THREE.Color(world.sky.horizon).lerp(rock[0], .55), 12, 1.3);
  }
  for (let n = 0; n < (land.ice ?? 0); n++) { const [x, z] = spot(); patch(x, z, 30 + random() * 120, cover[1], 10, 2); }
  for (let n = 0; n < (land.dunes ?? 0); n++) {
    const [x, z] = spot();
    for (let k = 0; k < 6; k++) patch(x + k * 14, z + k * 5, 9, k % 2 ? cover[0] : rock[2], 5, 4);
  }
  // Vents: low dark cones with a bright throat.
  for (let n = 0; n < (land.vents ?? 0); n++) {
    const [x, z] = spot(), size = 10 + random() * 24;
    const top = new THREE.Vector3(x, size * .7, z);
    for (let i = 0; i < 7; i++) {
      const a0 = i / 7 * Math.PI * 2, a1 = (i + 1) / 7 * Math.PI * 2;
      tri(new THREE.Vector3(x + Math.cos(a0) * size, 0, z + Math.sin(a0) * size), top,
        new THREE.Vector3(x + Math.cos(a1) * size, 0, z + Math.sin(a1) * size), i % 2 ? rock[0] : rock[1]);
    }
    patch(x, z, size * .22, cover[1], 6);
    // The throat sits on the cone's top.
    for (let i = positions.length - 18 * 3 + 1; i < positions.length; i += 3) positions[i] = size * .7 + .2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const plain = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide}));
  plain.renderOrder = -1;

  // Mesas, placed here and drawn by the rock kit's instanced mesh.
  const mesas: THREE.Vector3[] = [], sizes: THREE.Vector3[] = [];
  for (let n = 0; n < (land.mesas ?? 0); n++) {
    const [x, z] = spot(), w = 28 + random() * 70;
    mesas.push(new THREE.Vector3(x, w * .2, z));
    sizes.push(new THREE.Vector3(w, w * (.4 + random() * .4), w * (.7 + random() * .4)));
  }
  mesaHome(mesas, sizes);

  const group = new THREE.Group();
  group.add(plain);
  const devils = land.devils ?? 0;
  let update = (_dt: number) => {};
  if (devils) {
    const cone = new THREE.CylinderGeometry(9, 1.5, 70, 8, 6, true).translate(0, 35, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: {time: {value: 0}, a: {value: cover[0]}, b: {value: cover[1]}},
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        uniform float time;
        varying float band;
        void main(){
          vec3 p = position;
          float twist = time * 2.4 + p.y * .09;
          p.xz = mat2(cos(twist), -sin(twist), sin(twist), cos(twist)) * p.xz;
          p.x += 4. * sin(time * .7 + p.y * .05);
          band = p.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `
        uniform vec3 a, b;
        uniform float time;
        varying float band;
        void main(){
          float k = step(.5, fract(band * .08 - time * .8));
          gl_FragColor = vec4(mix(a, b, k), .55 * smoothstep(70., 30., band));
        }`,
    });
    const swirl = new THREE.Group();
    for (let n = 0; n < devils; n++) {
      const [x, z] = spot();
      const m = new THREE.Mesh(cone, material);
      m.position.set(x * .5, 0, z * .5);
      swirl.add(m);
    }
    group.add(swirl);
    let walk = 0;
    update = dt => {
      material.uniforms.time.value += dt;
      walk += dt * .01;
      swirl.rotation.y = walk;
    };
  }
  return {group, update};
}
