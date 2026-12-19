import * as THREE from 'three';
import { HANDS_ABOVE, type Route, type Stone } from '../worlds/Route';

/** A tap on a stone: the hands go to it, the body and boots follow. */
export interface Move {
  stone: Stone;
  /** Rows the hands climb. */
  rows: number;
  /** Past a long reach the body jumps for it: only gold makes it. */
  leap: boolean;
}

const REACH = 2; // rows a hand can reach without jumping
const WIDE = 1.65; // furthest a stone can be to the side of the hands, game metres

/** Extra rows a leap reaches: low gravity gives far longer jumps. */
export function leapRows(gravity: number): number {
  return THREE.MathUtils.clamp(Math.floor(1.2 * Math.sqrt(9.81 / gravity)), 1, 4);
}

/** Works out the stones the hands can reach from where the body is now. */
export class Reach {
  /** Every move from the current stance, nearest rows first. */
  readonly moves: Move[] = [];
  private readonly leap: number;
  /** Near-zero gravity: a long reach off the gold pushes you off the wall, so suggest short ones. */
  private readonly light: boolean;

  constructor(private readonly route: Route, gravity: number) {
    this.leap = leapRows(gravity);
    this.light = gravity < .5;
  }

  /**
   * step: the boots' row; x: between the hands; ledge: the next rest ledge,
   * which no move may climb past (or the summit). Gone stones can't be used.
   */
  update(step: number, x: number, ledge: number, gone: (index: number) => boolean): void {
    const {rows, last} = this.route;
    this.moves.length = 0;
    const hands = Math.min(step + HANDS_ABOVE, last - 1);
    for (let r = hands + 1; r <= Math.min(last, hands + REACH + this.leap); r++) {
      if (r < last && r - HANDS_ABOVE > ledge) break; // a rest ledge can't be skipped
      for (const stone of rows[r]) {
        if (gone(stone.index) || Math.abs(stone.pos.x - x) > WIDE) continue;
        this.moves.push({stone, rows: r - hands, leap: r - hands > REACH});
      }
    }
  }

  /**
   * A good next move, to circle: height for the effort, solid stones, near the
   * line. `avoid` marks stones about to be dangerous (lava, a geyser).
   */
  suggest(x: number, avoid?: (stone: Stone) => boolean): Move | undefined {
    let best: Move | undefined, score = -Infinity;
    for (const m of this.moves) {
      if (m.leap) continue;
      const s = m.rows*(m.rows > 1 && (this.light || PENALTY[m.stone.kind] > .1) ? .4 : 1) - PENALTY[m.stone.kind]
        - .25*Math.abs(m.stone.pos.x - x) - (avoid?.(m.stone) ? 5 : 0);
      if (s > score) { score = s; best = m; }
    }
    return best;
  }
}

const PENALTY: Record<Stone['kind'], number> = {
  jug: 0, edge: .05, ledge: 0, summit: -9, crimp: .2, sloper: .35, ice: .7, brittle: 1.6,
};
