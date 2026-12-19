import * as THREE from 'three';
import type { Breath } from './Breath';
import type { Icon } from '../hazards/Events';

/** 8 × 8 pixel icons for the ring, one per danger. */
const ICONS: Record<Icon, string> = {
  gust:   '........ ######.. ......#. ..#####. ........ #######. .......# .####...',
  frost:  '...#.... .#.#.#.. ..###... ####### ..###... .#.#.#.. ...#.... ........',
  dust:   '.#...#.. ...#...# #...#... ..#...#. #...#... ..#...#. .#...#.. ...#....',
  sun:    '#..#..#. .#.#.#.. ..###... ####### ..###... .#.#.#.. #..#..#. ........',
  heat:   '...##... ...#.... ...##... ...#.... ...##... ..####.. ..####.. ...##...',
  leap:   '...#.... ..###... .#.#.#.. ...#.... ...#.... ..#.#... .#...#.. #.....#.',
  lava:   '...#.... ...##... ..###... ..####.. .#####.. .##.###. .#...##. ..###...',
  rain:   '.#...#.. #...#... ......#. ..#..#.. .#..#... #......# ...#..#. ..#..#..',
  drift:  '...#.... ..#.#... .#...#.. ...#.... ........ ...#.... ........ ...#....',
  fall:   '...#.... ...#.... ...#.... ...#.... #..#..#. .#.#.#.. ..###... ...#....',
  geyser: '.#.#.#.. ..#.#... .#.#.#.. ..###... ...#.... ...#.... ..###... #######.',
  dark:   '..####.. .#....#. #..##..# #.####.# #..##..# .#....#. ..####.. ........',
  flare:  '..###... .#####.. ##.#.##. #..#..#. ...#.... ..###... .#####.. ..###...',
  crack:  '###.#### ..#..... ...#.... ..#.#... .#...#.. #.....#. ........ ........',
};
const NAMES = Object.keys(ICONS) as Icon[];

/** One icon on its own 8 × 8 canvas, for the screens outside the climb. */
export function iconImage(name: Icon): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#FFF0D6';
  ICONS[name].split(' ').forEach((row, y) => { for (let x = 0; x < 8; x++) if (row[x] === '#') c.fillRect(x, y, 1, 1); });
  return canvas;
}

function iconAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8 * NAMES.length; canvas.height = 8;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  NAMES.forEach((name, i) => ICONS[name].split(' ').forEach((row, y) => {
    for (let x = 0; x < 8; x++) if (row[x] === '#') c.fillRect(i*8 + x, y, 1, 1);
  }));
  const map = new THREE.CanvasTexture(canvas);
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.repeat.set(1/NAMES.length, 1);
  return map;
}

const DIM = new THREE.Color(0x7ba7bc);
const LIT = new THREE.Color(0x7fe8f0);
const FLASH = new THREE.Color(0xffffff);
const REST = new THREE.Color(0x53cfff);
const LOW = new THREE.Color(0xffbc53);
const DANGER = new THREE.Color(0xff5340);
const TRACK = new THREE.Color(0x253250);
const FROST = new THREE.Color(0xd4f1ff); // the track frosts over in the cold...
const HEAT = new THREE.Color(0xff7a2e); // ...and glows when the suit overheats
const RAD = new THREE.Color(0xc6ff3d); // dose taken, filling from the bottom of the ring
const RADIUS = 1.15;
const SEGMENTS = 96;

export class SuitRing {
  readonly object = new THREE.Group();
  private readonly arc = makeRing(.032);
  private readonly track = makeRing(.022);
  private readonly dose = makeRing(.022,-Math.PI/2);
  private flash = 0;
  /** The danger icon above the ring. */
  private readonly badge = new THREE.Mesh(new THREE.PlaneGeometry(.3,.3),
    new THREE.MeshBasicMaterial({map:iconAtlas(),transparent:true,depthTest:false,depthWrite:false,fog:false}));
  private level = 0;

  constructor() {
    this.track.renderOrder=9;
    this.track.material.color.copy(TRACK);
    this.dose.material.color.copy(RAD);
    this.dose.geometry.setDrawRange(0,0);
    this.badge.position.set(0,-RADIUS-.26,0); // under the boots, clear of the stones in reach
    this.badge.renderOrder=11;
    this.badge.visible=false;
    this.object.add(this.track,this.dose,this.arc,this.badge);
  }

  /** Show a danger above the ring: level 1 coming (blinks), 2 here (solid red); null hides it. */
  icon(name: Icon | null, level = 1): void {
    this.badge.visible = !!name;
    if (!name) return;
    this.badge.material.map!.offset.x = NAMES.indexOf(name)/NAMES.length;
    this.level = level;
  }

  setHome(x:number,y:number,z:number) {
    this.object.position.set(x,y,z);
  }

  steady() { this.flash=1; }

  /**
   * stress: the suit's thermal load, -1 frozen .. +1 overheated.
   * dose: share of the radiation budget taken; exposed: a flare is reaching the climber.
   */
  update(dt:number, breath:Breath, energy=100, danger=false, resting=false, stress=0, dose=0, exposed=false) {
    this.flash=Math.max(0,this.flash-dt*4);
    this.object.scale.setScalar(.88+.24*breath.value);
    this.arc.geometry.setDrawRange(0,6*Math.ceil(SEGMENTS*energy/100));
    const color=resting ? REST : danger ? DANGER : energy<26 ? LOW : breath.onBreath ? LIT : DIM;
    this.arc.material.color.copy(color).lerp(FLASH,danger?0:this.flash);
    const numb=Math.abs(stress)>=.7 ? .75+.25*Math.sin(performance.now()/90) : 1; // flickers when numb
    this.track.material.color.copy(TRACK).lerp(stress<0?FROST:HEAT,Math.min(1,Math.abs(stress)*1.15)*numb);
    this.dose.geometry.setDrawRange(0,6*Math.ceil(SEGMENTS*Math.min(1,dose)));
    this.dose.material.color.copy(RAD).multiplyScalar(exposed ? .6+.4*Math.sin(performance.now()/45) : dose>=1 ? 1 : .75);
    if (this.badge.visible) {
      const blink = this.level === 1 && Math.sin(performance.now()/110) < 0;
      this.badge.material.color.copy(this.level === 0 ? FROST : DANGER).multiplyScalar(blink ? .45 : 1);
    }
  }
}

function makeRing(width:number,start=Math.PI/2) {
  const material = new THREE.MeshBasicMaterial({depthTest:false,depthWrite:false,fog:false});
  const mesh = new THREE.Mesh(new THREE.RingGeometry(RADIUS-width/2,RADIUS+width/2,SEGMENTS,1,start),material);
  mesh.renderOrder=10;
  return mesh;
}
