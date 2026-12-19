import * as THREE from 'three';
import { LF, LH, RF, RH, type Route, type Stone } from '../worlds/Route';
import { HOLDS } from './Holds';

/**
 * What a body can do with three limbs on the rock and one free. Distances are
 * game metres, on a climber about 1.8 m tall. A stance that is already outside
 * a limit (after a dyno, say) may stay there, but a move must not make it worse.
 */
const SPAN = 2.45; // highest hand to lowest boot, fully stretched
const CROUCH = .95; // lowest hand to highest boot, at least
const HANDS_Y = 1.3, FEET_Y = 1.15; // between the two hands, the two boots
const HANDS_X = 1.5, FEET_X = 1.3;
const LEAN = .9; // hands over boots, sideways
const CROSS = .25; // how far a limb may cross over its partner
const STEP = 1.7; // the furthest one limb travels in a static move, from solid footing

export interface Move {
  limb: number;
  stone: Stone;
  /** A jump: further than a static reach, both boots leave the rock. */
  dyno: boolean;
  /** 0 relaxed .. 1 fully stretched, after the move. */
  stretch: number;
}

/** Extra reach for a dyno: low gravity gives far longer jumps. */
export function dynoReach(gravity: number): number {
  return .5*THREE.MathUtils.clamp(9.81/gravity, 1, 3);
}

const metrics = new Float32Array(9), before = new Float32Array(9);
function measure(p: THREE.Vector3[], out: Float32Array) {
  const top = Math.max(p[LH].y, p[RH].y), low = Math.min(p[LH].y, p[RH].y);
  out[0] = top - Math.min(p[LF].y, p[RF].y) - SPAN;
  out[1] = CROUCH - (low - Math.max(p[LF].y, p[RF].y));
  out[2] = Math.abs(p[LH].y - p[RH].y) - HANDS_Y;
  out[3] = Math.abs(p[LF].y - p[RF].y) - FEET_Y;
  out[4] = Math.abs(p[LH].x - p[RH].x) - HANDS_X;
  out[5] = Math.abs(p[LF].x - p[RF].x) - FEET_X;
  out[6] = Math.abs((p[LH].x + p[RH].x - p[LF].x - p[RF].x)/2) - LEAN;
  out[7] = p[LH].x - p[RH].x - CROSS;
  out[8] = p[LF].x - p[RF].x - CROSS;
}

/** Works out the stones each limb can reach from where the limbs are now. */
export class Reach {
  /** Every legal move from the current stance. */
  readonly moves: Move[] = [];
  private readonly points = [0,1,2,3].map(() => new THREE.Vector3());

  constructor(private readonly route: Route, private readonly gravity: number) {}

  /** holds: the stone under each limb, [LH, RH, LF, RF]. Gone stones can't be used. */
  update(holds: number[], gone: (index: number) => boolean): void {
    const {stones, rows} = this.route;
    this.moves.length = 0;
    for (let i = 0; i < 4; i++) this.points[i].copy(stones[holds[i]].pos);
    measure(this.points, before);
    const lowest = Math.min(stones[holds[LF]].row, stones[holds[RF]].row);
    const dyno = dynoReach(this.gravity);
    // Reach depends on the body: boots on solid stones push a hand further than boots on ice.
    const footing = (HOLDS[stones[holds[LF]].kind].stability + HOLDS[stones[holds[RF]].kind].stability) / 2;
    const step = STEP * (.85 + .15 * footing);
    for (let r = Math.max(0, lowest - 2); r <= Math.min(rows.length - 1, lowest + 10); r++) {
      for (const stone of rows[r]) for (let limb = 0; limb < 4; limb++) {
        if (holds[limb] === stone.index || gone(stone.index)) continue;
        if (limb >= 2 && stone.kind === 'summit') continue;
        const from = stones[holds[limb]].pos;
        const travel = from.distanceTo(stone.pos);
        if (travel > step + (limb < 2 ? dyno : 0)) continue;
        const saved = this.points[limb];
        this.points[limb] = stone.pos;
        measure(this.points, metrics);
        this.points[limb] = saved;
        let ok = true, jump = false;
        for (let k = 0; k < 9 && ok; k++) {
          if (metrics[k] <= 0 || metrics[k] <= before[k] + 1e-4) continue;
          // Only the span may be pushed past a static reach, by a hand going up: a dyno.
          if (k === 0 && limb < 2 && stone.pos.y > from.y && metrics[0] <= dyno) jump = true;
          else ok = false;
        }
        if (!ok || (!jump && travel > step)) continue;
        if (travel > step) jump = true;
        this.moves.push({limb, stone, dyno: jump, stretch: THREE.MathUtils.clamp(1 + metrics[0]/.9, 0, 1.5)});
      }
    }
  }

  /**
   * The move a tap on this stone means: above the hips it takes a hand, below
   * a foot, the one on the stone's side first.
   */
  pick(stone: Stone, center: THREE.Vector3): Move | undefined {
    const high = stone.pos.y > center.y - .05;
    const left = stone.pos.x < center.x;
    const order = high ? (left ? [LH, RH, LF, RF] : [RH, LH, RF, LF]) : (left ? [LF, RF, LH, RH] : [RF, LF, RH, LH]);
    for (const limb of order) {
      const move = this.moves.find(m => m.limb === limb && m.stone === stone);
      if (move) return move;
    }
  }

  /**
   * A good next move, to circle for a new climber: the most height for the
   * effort, preferring solid stones and a relaxed body. Usually both hands go
   * up, then both boots, as on real rock. `limb` keeps to one limb; `allow`
   * filters out moves the game won't take (past a ledge, say).
   */
  suggest(holds: number[], limb = -1, allow?: (m: Move) => boolean): Move | undefined {
    const {stones} = this.route;
    let best: Move | undefined, score = -Infinity;
    for (const m of this.moves) {
      const gain = m.stone.pos.y - stones[holds[m.limb]].pos.y;
      if (m.dyno || gain < .25 || (limb >= 0 && m.limb !== limb) || (allow && !allow(m))) continue;
      const s = gain - .8*Math.max(0, m.stretch - .8) - HOLDS[m.stone.kind].penalty - (m.limb < 2 ? .05 : 0);
      if (s > score) { score = s; best = m; }
    }
    return best;
  }
}
