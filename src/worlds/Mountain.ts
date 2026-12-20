import * as THREE from 'three';
import { pixelScale } from '../fx/pixelScale';
import { routeSpan, zoneAt } from './Route';
import { lunarFaults } from './Traverse';
import type { World } from './World';

function noise(x: number, y: number) {
  const n = Math.sin(x * 47.71 + y * 31.19) * 45372.43;
  return n - Math.floor(n);
}
const smooth = THREE.MathUtils.smoothstep;

/** Triangle wave, 0..1: sharp crests and sharp grooves, so buttresses read as arêtes. */
const tri = (x: number) => Math.abs(2 * (x - Math.floor(x + .5)));

// How far the detailed face reaches from the route, metres. The climber's reach is about
// 1.2 m to each side; the face is far wider than that, then curves into the flank.
const SHEET_LEFT = 16, SHEET_RIGHT = 26;
const ROW = .41; // detailed rows, metres apart
const MARGIN = 44; // detailed face below the start of the route
const LEAN = .2; // metres left per metre down

/**
 * The mountain's shape. The summit is at (0, height, 0), the route climbs the face
 * that looks toward +z near x = 0, and the route sits close to the left arête: to
 * its left the rock curves away fast, to its right it spreads into a broad flank.
 */
export function profile(world: World) {
  const {terrain} = world;
  const {height, roughness, seed} = terrain;
  const slope = terrain.slope ?? .26;
  let s = seed;
  const random = () => (s = s * 16807 % 2147483647) / 2147483647;
  const cracks = Array.from({length: 7}, (_, i) => ({
    x: (i % 2 ? -1 : 1) * (4.6 + random() * (i % 2 ? 7 : 19)), width: .7 + random() * .7}));
  const phase = random() * 10;
  /** Half-widths of the mountain at a drop below the summit. */
  const halfWidths = (drop: number) => {
    const ramp = Math.min(1, drop * .6);
    return [ramp * (2.4 + .8 * drop), ramp * (2.7 + 1.25 * drop)] as const;
  };
  /** Off the route the rock gets its big shapes; on the route it stays climbable. */
  const everest=world.id==='earth', lunar=world.id==='moon';
  const span=routeSpan(world,height), interval=world.hazard?.checkpointSteps??12;
  const wild = (x: number) => (everest || lunar) && x>0 ? smooth(x,lunar?6.6:5.6,lunar?9:8) : smooth(Math.abs(x), 2.3, 4.8);
  /** z of the face at x, `drop` metres below the summit. */
  function face(x: number, drop: number, coarse = false) {
    const y = height - drop;
    const [left, right] = halfWidths(drop);
    let z = slope * drop + .58 * Math.min(drop, 1);
    // Left of the route the rock turns away at once, an arête with open sky beyond;
    // to the right it spreads into the broad flank.
    const turn = Math.max(0, -x - 1.9);
    z -= x < 0 ? .45 * turn * turn + .06 * x * x + .3 * x * x / Math.max(left, .5) : .33 * x * x / Math.max(right, .5);
    // A convex shoulder wraps the eastern face away from the main line.
    if(everest) z-=.92*Math.max(0,Math.min(5,x-1.45));
    if(lunar){
      // A broad crater shoulder; transverse scars cut the rim between
      // launch and landing anchors, deeper off-route than under the boots.
      const row=(y-span.base)/world.climb.rowGap;
      const local=((row%interval)+interval)%interval;
      z-=3.1*smooth(x,1.4,6.8);
      for(const fault of lunarFaults){
        const d=Math.abs(local-fault-1.5);
        z-=(.4+1.9*smooth(x,5.5,9))*smooth(x,1.4,3.1)*(1-smooth(d,.5,1.35));
      }
      const bowl=Math.hypot((x-11)/6.5,(local-19)/10);
      z-=3.2*(1-smooth(bowl,.25,1.0))*smooth(x,5.8,8);
      z+=1.1*(1-smooth(Math.abs(bowl-1),.05,.24))*smooth(x,6,8);
    }
    const m = wild(x);
    // Buttresses and arêtes, running up the face.
    z += (.1 + 1.7 * m) * tri(x / (3.3 + .8 * Math.sin(x * .21 + phase)) + .015 * y + phase);
    if (coarse) return z + 3 * (tri(x / 13 + .004 * y) - 1); // never in front of the detailed face
    // Stepped ledges every few metres; the band below juts out as a shelf.
    const step = (lunar?4.2:2.6) + .9 * noise(Math.floor(x / 5) + seed, 1);
    const band = (y + .9 * Math.sin(x * .29 + phase)) / step;
    z += (.06 + .72 * m) * (band - Math.floor(band));
    // Cracks and chimneys.
    for (const c of cracks) z -= 1.5 * m * Math.max(0, 1 - Math.abs(x - c.x) / c.width);
    // Grain on the route, as the old face had.
    const jitter = (noise(x * 2.3 + seed, y * 1.9) - .5) * roughness;
    z += Math.min(drop, 1) * (.14 * jitter + .07 * Math.sin(5 * x + y * 1.8) + .04 * Math.sin(y * 6 + x));
    return z;
  }
  /** The whole mountain leans: lower rock sits further left, so the arête runs diagonally. */
  const lean = (drop: number) => -LEAN * drop;
  return {face, halfWidths, wild, lean, height};
}

export type Profile = ReturnType<typeof profile>;

/** Columns across the detailed face: dense on the route, coarser out on the flanks. */
function columns() {
  const xs: number[] = [];
  for (let x = -SHEET_LEFT; x < -3; x += .8) xs.push(x);
  for (let x = -3; x < 3; x += .3) xs.push(x);
  for (let x = 3; x <= SHEET_RIGHT; x += .8) xs.push(x);
  return xs;
}

/** Colours of every zone, for the poster shader: rock dark to light, then cover. */
function zonePalette(world: World) {
  const pal: THREE.Color[] = [], info: THREE.Vector2[] = [];
  for (let i = 0; i < 8; i++) {
    const z = world.zones[Math.min(i, world.zones.length - 1)];
    for (const c of [...z.rock, ...z.cover]) pal.push(new THREE.Color(c));
    info.push(new THREE.Vector2(z.snow, z.strata));
  }
  return {pal, info};
}

/**
 * Skewed beds split into large planar wedges. Only the two darker inks are screened.
 */
export function posterMaterial(world: World, instanced = false) {
  const {pal, info} = zonePalette(world);
  const {sun, ambient} = world.sky;
  const lum = (c: string, k: number) => {
    const col = new THREE.Color(c);
    return (col.r * .299 + col.g * .587 + col.b * .114) * k;
  };
  const uniforms = {
    pal: {value: pal}, zoneInfo: {value: info},
    sunDir: {value: new THREE.Vector3(sun.direction[0], sun.direction[1], Math.abs(sun.direction[2]) + .37).normalize()},
    lightScale: {value: Math.PI / Math.max(.05, lum(sun.color, sun.intensity) + lum(ambient.color, ambient.intensity))},
    lunarPeak: {value: world.id==='moon'?world.terrain.height:-1},
    lunarBase: {value: routeSpan(world,world.terrain.height).base},
    lunarGap: {value: world.climb.rowGap},
    lunarInterval: {value: world.hazard?.checkpointSteps??12},
    icePeak: {value: world.id==='earth'?world.terrain.height:-1},
    cream: {value: new THREE.Color('#FFF0D6')},
    occlusion: {value: 1},
    pixelScale,
    // Three bands of height fog, world y; drifting, dithered into the palette.
    hazeY: {value: new THREE.Vector3(-1e4, -1e4, -1e4)},
    hazeColor: {value: new THREE.Color(world.sky.horizon)},
    hazeDensity: {value: world.weather.windKmh > 0 ? .85 : .35},
    hazeTime: {value: 0},
  };
  const material = new THREE.MeshLambertMaterial({flatShading: true});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aInfo;
        varying vec2 vInfo;
        varying vec3 vWorld;`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vInfo = aInfo;
        vec4 posterWorld = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          posterWorld = instanceMatrix * posterWorld;
        #endif
        vWorld = (modelMatrix * posterWorld).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 pal[48];
        uniform vec2 zoneInfo[8];
        uniform vec3 sunDir, cream;
        uniform float icePeak, lunarPeak, lunarBase, lunarGap, lunarInterval;
        uniform float lightScale, occlusion, pixelScale, hazeDensity, hazeTime;
        uniform vec3 hazeY, hazeColor;
        varying vec2 vInfo;
        varying vec3 vWorld;
        float posterHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float posterNoise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3. - 2. * f);
          return mix(mix(posterHash(i), posterHash(i + vec2(1, 0)), u.x),
                     mix(posterHash(i + vec2(0, 1)), posterHash(i + vec2(1, 1)), u.x), u.y);
        }`)
      .replace('#include <opaque_fragment>', `
        vec3 nW = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        int zi = int(vInfo.x + .5);
        float L = dot(outgoingLight, vec3(.299, .587, .114)) * lightScale;
        vec2 px = floor(gl_FragCoord.xy / pixelScale);
        float checker = mod(px.x + px.y, 2.);
        vec2 q = vec2(vWorld.x + .6 * vWorld.z, vWorld.y);
        // Project onto the face, with staggered joints and a diagonal fracture per slab.
        if(lunarPeak>0.) {
          // Larger impact-fractured plates rather than sedimentary beds.
          q=vec2(q.x*.72+.55*q.y,q.y*.58-.29*q.x);
        }
        float bed = (q.y + .18*q.x + .27*abs(mod(q.x,4.)-2.)) / 1.65;
        float row = floor(bed), v = fract(bed);
        float col = q.x/2.65 + .42*v + posterHash(vec2(row,3.));
        float u = fract(col);
        float seed = posterHash(vec2(floor(col),row));
        float cut = mix(.18,.48,seed) + .51*u;
        float side = step(cut,v);
        float light = fract(seed*3.7 + side*.47);
        // Keep cast shadows but suppress the small triangles' lighting variations.
        int tone = int(min(3.,floor(4.*light + .22*clamp(L-.55,-1.,1.))));
        tone = max(0,tone);
        float crevice = occlusion * 1.2 * max(0., -vInfo.y);
        if (L < .09 || crevice > .85) tone = min(tone,1);
        int base = zi*6;
        vec3 posterColor = pal[base+tone];
        // Vertical ice flutes follow the physical shoulder, even as the camera turns.
        float east=vWorld.x+${LEAN.toFixed(2)}*(icePeak-vWorld.y);
        if(icePeak>0. && east>1.58+.23*sin(q.y*1.7)){
          float flute=fract(east*1.36+.21*sin(q.y*.82)+.12*v);
          vec3 blue=tone==0?vec3(.013,.057,.16):tone==1?vec3(.023,.24,.42):
            tone==2?vec3(.12,.61,.81):vec3(.56,.91,1.);
          posterColor=flute<.068?vec3(.025,.15,.32):blue;
        }
        if(lunarPeak>0.){
          float x=vWorld.x+0.2*(lunarPeak-vWorld.y);
          float shade=smoothstep(1.8,6.4,x);
          if(shade>.45) tone=max(0,tone-1);
          // Render the geological scar as a continuous shadow, not another HUD marker.
          float local=mod((vWorld.y-lunarBase)/lunarGap,lunarInterval);
          float edge=.19*sin(x*1.3)+.10*sin(x*4.);
          float fault=min(abs(local-16.5+edge),abs(local-26.5+edge));
          if(x>2.+.25*sin(vWorld.y*2.) && fault<.82) tone=0;
          posterColor=pal[base+tone];
        }
        if (tone < 2) {
          vec2 dotCell = mod(px,4.)-1.5;
          if (tone==0 && dot(dotCell,dotCell)<1.) posterColor=pal[base+1];
          if (tone==1 && checker<.5) posterColor=mix(posterColor,pal[base],.58);
        } else {
          float strata = fract(3.*v+.12*u+.04*sin(5.*q.x));
          if (strata < .055 && u < .45+.45*seed) posterColor=pal[base+tone-1];
          // One pixel along the upper lip, on the illuminated side only.
          float lip = side>.5 ? 1.-v : cut-v;
          if (lip < .85*fwidth(bed)*pixelScale && dot(nW,sunDir)>.25) posterColor=cream;
        }
        // Height fog: three soft drifting layers.
        float fog = 0.;
        for (int i = 0; i < 3; i++) {
          float h = (vWorld.y - hazeY[i]) / (2.2 + float(i));
          float drift = posterNoise(vec2(vWorld.x * .12 + hazeTime * (.18 + .07 * float(i)), vWorld.z * .1 + float(i) * 7.));
          fog = max(fog, exp(-h * h) * (.45 + .55 * drift));
        }
        fog *= hazeDensity;
        posterColor=mix(posterColor,hazeColor,.32*fog);
        gl_FragColor = vec4(posterColor, diffuseColor.a);`);
  };
  material.customProgramCacheKey = () => 'poster' + (instanced ? 'i' : '');
  return {material, uniforms};
}

/**
 * The climbing face: a wide sheet of rock rows, front-facing for the route's raycasts.
 * Rows run down from the summit, so cliffWindow can draw only the strips near the climber.
 * Behind it, a low-poly massif carries the whole mountain down into the plain.
 */
export function createMountain(world: World, base: number) {
  const {terrain, zones, summitM} = world;
  const {height, seed} = terrain;
  const shape = profile(world);
  const summit = new THREE.Vector3(0, height, 0);
  const depth = Math.min(height, height - base + MARGIN);
  const rows = Math.ceil(depth / ROW);
  const xs = columns();
  const cols = xs.length;
  const zoneOf = (x: number, y: number) => {
    const metres = summitM * (y - base) / (height - base);
    return zoneAt(zones, metres + (noise(x * 3.1 + seed, y * 1.7) - .5) * 260);
  };

  // The grid of points first, so crests (convex points) can be found for the rim.
  const grid: THREE.Vector3[][] = [];
  for (let j = 0; j <= rows; j++) {
    const drop = j * ROW;
    const [left, right] = shape.halfWidths(drop);
    const row: THREE.Vector3[] = [];
    for (const x0 of xs) {
      const x = x0 < 0 ? Math.max(x0, -left) : Math.min(x0, right);
      const y = height - drop + (j ? .2 * (noise(j + seed, x0) - .5) * shape.wild(x) : 0);
      row.push(j ? new THREE.Vector3(x + shape.lean(drop), y, shape.face(x, drop)) : summit.clone());
    }
    grid.push(row);
  }
  const ridge = (j: number, i: number) => {
    if (!j || j >= rows || !i || i >= cols - 1) return 0;
    const p = grid[j][i];
    const around = (grid[j][i - 1].z + grid[j][i + 1].z + grid[j - 1][i].z + grid[j + 1][i].z) / 4;
    const d = p.z - around;
    return d > .16 ? 1 : d < -.3 ? -1 : 0; // a crest, a crevice, or neither
  };
  const crest = grid.map((row, j) => row.map((_, i) => ridge(j, i)));

  const triangles = rows * (cols - 1) * 2;
  const vertices = new Float32Array(triangles * 9), info = new Float32Array(triangles * 6);
  let v = 0, f = 0;
  const put = (j: number, i: number, zone: number) => {
    grid[j][i].toArray(vertices, v); v += 3;
    info[f++] = zone; info[f++] = crest[j][i];
  };
  for (let j = 1; j <= rows; j++) for (let i = 0; i < cols - 1; i++) {
    const p = grid[j][i];
    const zone = zoneOf(p.x, p.y);
    // Wound so the front faces +z, toward the camera.
    put(j - 1, i, zone); put(j, i, zone); put(j, i + 1, zone);
    put(j - 1, i, zone); put(j, i + 1, zone); put(j - 1, i + 1, zone);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  geo.computeVertexNormals();
  geo.userData = {rowSize: (cols - 1) * 6, rows, step: ROW, top: height};
  const poster = posterMaterial(world);
  const mesh = new THREE.Mesh(geo, poster.material);
  mesh.receiveShadow = true;
  const massif = createMassif(shape, depth + 260, poster.material, zoneOf);
  return {mesh, massif, summit, profile: shape, material: poster};
}

/** The whole mountain, low poly, a little behind the detailed face. Always drawn. */
function createMassif(shape: Profile, depth: number, material: THREE.Material,
                      zoneOf: (x: number, y: number) => number) {
  const {height} = shape;
  const FRONT = 30, BACK = 12, ROWS = 46;
  const ring: THREE.Vector3[][] = [];
  for (let j = 0; j <= ROWS; j++) {
    const drop = depth * Math.pow(j / ROWS, 1.7);
    const [left, right] = shape.halfWidths(drop);
    const y = height - drop;
    const row: THREE.Vector3[] = [];
    for (let i = 0; i <= FRONT; i++) {
      const u = i / FRONT;
      const x = -left + (left + right) * u;
      // Tucked behind the detailed face where they overlap, flush beyond it.
      const tuck = 1.4 * (1 - smooth(x, SHEET_RIGHT - 4, SHEET_RIGHT + 8)) * smooth(x, -SHEET_LEFT, -SHEET_LEFT + 4);
      row.push(new THREE.Vector3(x + shape.lean(drop), y, shape.face(x, drop, true) - tuck));
    }
    const a = row[0], b = row[FRONT];
    const cx = (a.x + b.x) / 2, rx = (b.x - a.x) / 2, cz = Math.min(a.z, b.z);
    for (let i = 1; i < BACK; i++) {
      const t = Math.PI * i / BACK;
      row.push(new THREE.Vector3(cx + rx * Math.cos(t), y, cz - rx * .8 * Math.sin(t)));
    }
    ring.push(j ? row : row.map(() => new THREE.Vector3(0, height, 0)));
  }
  const n = FRONT + BACK;
  const positions: number[] = [], info: number[] = [];
  for (let j = 1; j <= ROWS; j++) for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    const p = ring[j][i], zone = zoneOf(p.x, p.y);
    for (const q of [ring[j - 1][i], ring[j][i], ring[j][k], ring[j - 1][i], ring[j][k], ring[j - 1][k]]) {
      positions.push(q.x, q.y, q.z);
      info.push(zone, 0);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

// Limit raycasts and drawing to the horizontal strips of the face around y.
export function cliffWindow(mesh: THREE.Mesh, y: number, below: number, above: number) {
  const g = mesh.geometry;
  const {top, rows, rowSize, step} = g.userData;
  const start = THREE.MathUtils.clamp(Math.floor((top - y - above) / step) - 1, 0, rows);
  const end = THREE.MathUtils.clamp(Math.ceil((top - y + below) / step) + 1, 0, rows);
  g.setDrawRange(start * rowSize, Math.max(0, end - start) * rowSize);
}
