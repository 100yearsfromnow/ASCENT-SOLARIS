import {traverseWidth} from './Traverse';
import { cliffWindow } from './Mountain';
import * as THREE from 'three';
import type { StoneKind, World, Zone } from './World';

/** A stone on the face. Hands and feet both use stones: today's handhold is tomorrow's foothold. */
export interface Stone {
  index: number;
  row: number;
  kind: StoneKind;
  /** Where a hand or boot touches it, a little out from the rock. */
  pos: THREE.Vector3;
}

/** The route: rows of stones from the foot of the face to the summit. */
export interface Route {
  stones: Stone[];
  /** Stones of each row; the last row is the summit stone. */
  rows: Stone[][];
  /** The route's line across the face, x of each row. */
  spine: number[];
  ridgeCount?: number;
  /** Index of the summit row. */
  last: number;
  /** y of row 0 and of the summit row. */
  base: number;
  top: number;
}

/** Limbs, in this order everywhere: left hand, right hand, left foot, right foot. */
export const LH = 0, RH = 1, LF = 2, RF = 3;

const SUMMIT_GAP = 1; // the summit stone sits this far below the summit
const HANDS_ABOVE = 3; // rows from the feet up to the hands in a relaxed stance

/** How tall the route is, before the mountain exists, so the mountain can be painted by altitude. */
export function routeSpan(world: World, summitY: number) {
  const {metresPerRow, exposure, rowGap} = world.climb;
  const last = Math.ceil(world.summitM*exposure/metresPerRow);
  const top = summitY - SUMMIT_GAP;
  return { last, top, base: top - last*rowGap };
}

/** The zone at an altitude in metres. */
export function zoneAt(zones: Zone[], metres: number): number {
  let i = 0;
  while (i+1 < zones.length && metres >= zones[i+1].fromM) i++;
  return i;
}

/**
 * Places rows of stones on the face that looks toward +z, ending in a single
 * summit stone. Every few rows, a ledge for the mandatory rest.
 */
export function placeRoute(world: World, mountain: THREE.Mesh, summit: THREE.Vector3,
                           lean: (drop: number) => number = () => 0): Route {
  const {last, top, base} = routeSpan(world, summit.y);
  const gap = world.climb.rowGap;
  const ledgeEvery = world.hazard?.checkpointSteps ?? 12;
  let seed = world.terrain.seed;
  const random = () => (seed = seed*16807 % 2147483647)/2147483647;
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3(0, 0, -1);
  const origin = new THREE.Vector3();
  const surface = (x: number, y: number): THREE.Vector3 => {
    origin.set(summit.x + x, y, summit.z + 500);
    cliffWindow(mountain, y, 1, 1);
    ray.set(origin, dir);
    const hit = ray.intersectObject(mountain)[0];
    return (hit ? hit.point.clone() : new THREE.Vector3(summit.x + x, y, summit.z)).add(new THREE.Vector3(0, 0, .06));
  };

  const stones: Stone[] = [], rows: Stone[][] = [], spine: number[] = [];
  const phase = random()*6.3;
  const add = (row: number, kind: StoneKind, x: number, y: number) => {
    const s = {index: stones.length, row, kind, pos: surface(x, y)};
    stones.push(s);
    rows[row].push(s);
  };
  for (let r = 0; r <= last; r++) {
    rows.push([]);
    const fade = Math.min(1, r/6, (last-r)/6); // the line starts and ends in the middle
    const y0 = base + r*gap;
    // The line follows the mountain's lean.
    const x = fade*(.5*Math.sin(r*.13 + phase) + .25*Math.sin(r*.047 + 2*phase)) + lean(summit.y - y0);
    spine.push(x);
    const y = y0 + (r && r < last ? (random()-.5)*.12 : 0);
    if (r === last) { add(r, 'summit', lean(summit.y - top), top); continue; }
    if (r % ledgeEvery === 0) { // a ledge: a shelf wide enough for both boots
      add(r, 'ledge', x-.3, y);
      add(r, 'ledge', x+.3, y);
      continue;
    }
    const metres = world.summitM * r / last;
    const zone = world.zones[zoneAt(world.zones, metres)];
    const kind = (): StoneKind => {
      const h = world.hazard;
      if (h?.brittleM !== undefined && metres >= h.brittleM && random() < .11) return 'brittle';
      const weights = Object.entries(zone.stones) as [StoneKind, number][];
      let pick = random()*weights.reduce((sum, [, w]) => sum + w, 0);
      for (const [k, w] of weights) if ((pick -= w) < 0) return k;
      return 'edge';
    };
    // Always a stone each side of the line; sometimes one far out, sometimes one between.
    add(r, kind(), x - .38 - .22*random(), y);
    add(r, kind(), x + .38 + .22*random(), y + (random()-.5)*.08);
    if (random() < .42) add(r, kind(), x + (random() < .5 ? -1 : 1)*(.95 + .25*random()), y + (random()-.5)*.1);
    if (random() < .18) add(r, kind(), x + (random()-.5)*.2, y + (random()-.5)*.1);
  }
  const ridgeCount=stones.length;
  // Append after generation to preserve the original stone IDs and random sequence.
  if(world.id==='earth' || world.id==='moon'){
    for(let r=0;r<last;r++){
      const w=traverseWidth(r,last,ledgeEvery);
      if(!w) continue;
      const x=spine[r]+(world.id==='moon'?4.8:4)*w, y=rows[r][0].pos.y;
      add(r,'jug',x-.38,y);
      add(r,world.id==='moon'?(r%4===0?'crimp':'edge'):r%4===0?'ice':'jug',x+.38,y+.045);
    }
  }
  return {stones, rows, spine, last, base, top, ridgeCount};
}

/**
 * A safe relaxed stance with the feet on `row`: [LH, RH, LF, RF] stone indices.
 * Used to start, to resume and to land after a fall. Avoids crumbling stones.
 */
export function stance(route: Route, row: number, offset=0, traverse=0): number[] {
  const handRow = Math.min(row + HANDS_ABOVE, route.last - 1);
  const pair = (r: number) => {
    if(traverse && traverseWidth(r,route.last,traverse)>0){
      return route.rows[r].slice(-2).map(s=>s.index);
    }
    const x = route.spine[r]+offset;
    const ridge = route.rows[r].filter(s => s.index < (route.ridgeCount ?? Infinity));
    const good = ridge.filter(s => s.kind !== 'brittle');
    const list = good.length ? good : ridge;
    const near = (to: number) => list.reduce((a, b) => Math.abs(b.pos.x - to) < Math.abs(a.pos.x - to) ? b : a);
    return [near(x - .4).index, near(x + .4).index];
  };
  return [...pair(handRow), ...pair(row)];
}
