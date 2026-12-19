/**
 * Weight and balance of a climber on four contacts, in the order left hand,
 * right hand, left boot, right boot. Pure numbers, no allocations: the game
 * calls it after every move, the climber model uses it for its hips.
 */
export interface Point { x: number; y: number }

export interface Balance {
  /** Share of the body's weight on the boots, .12..72. The rest hangs on the hands. */
  feet: number;
  /** How far the hands are off to the side of the boots, metres. */
  lean: number;
  /** Highest hand over lowest boot, as a share of a full stretch. */
  stretch: number;
  /** 0 swinging .. 1 planted: good footing under the hips. */
  steady: number;
  /** How fast hanging still restores stamina, relative to a relaxed stance (~1). */
  rest: number;
}

const SPAN = 2.45; // highest hand to lowest boot, fully stretched (as in Reach)

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function emptyBalance(): Balance {
  return { feet: .5, lean: 0, stretch: .6, steady: 1, rest: 1 };
}

/**
 * footing: mean stability of the boots' stones; grip: mean grip of the hands'
 * stones (both 0..1, from HOLDS); gravity: Earth = 1. Hanging is cheap in low
 * gravity, on jugs and with the boots under the hips; costly when stretched,
 * leaning out, or hanging on crimps and slopers.
 */
export function balance(p: readonly Point[], footing: number, grip: number, gravity: number, out: Balance): Balance {
  const handsX = (p[0].x + p[1].x) / 2, feetX = (p[2].x + p[3].x) / 2;
  const top = Math.max(p[0].y, p[1].y), low = Math.min(p[2].y, p[3].y);
  out.stretch = Math.min(1.3, Math.max(0, (top - low) / SPAN));
  out.lean = Math.abs(handsX - feetX);
  const off = smooth(.3, .9, out.lean);
  out.feet = Math.min(.72, Math.max(.12, .68 * footing * (1.25 - .6 * out.stretch) - .25 * off));
  out.steady = Math.min(1, Math.max(0, footing * (1 - .7 * off) * (1.15 - .3 * out.stretch)));
  const load = (1 - out.feet) * (1.25 - .65 * grip) * Math.min(1, Math.max(.3, Math.sqrt(gravity)));
  out.rest = Math.min(1.25, Math.max(.25, 1.4 - 1.25 * load));
  return out;
}

/** The highest row a limb may reach before the next rest ledge: boots stop on it, hands just above. */
export function limbCap(limb: number, row: number, interval: number, last: number, handsAbove = 3): number {
  const ledge = Math.min(last, row - row % interval + interval);
  return limb < 2 ? Math.min(last, ledge + handsAbove + 1) : ledge;
}

/**
 * A stride's holds: each limb takes its place in the next stance unless it
 * already holds a higher row there, so a placed hand or a high step is never
 * pulled back down. A kept limb may not cross over its partner.
 */
export function keepHigher(next: readonly number[], grips: readonly number[],
  row: (stone: number) => number, x: (stone: number) => number, out: number[]): number[] {
  for (let i = 0; i < 4; i++) out[i] = row(grips[i]) > row(next[i]) ? grips[i] : next[i];
  for (const [l, r] of [[0, 1], [2, 3]]) {
    if (x(out[l]) - x(out[r]) > .25) { out[l] = next[l]; out[r] = next[r]; }
  }
  return out;
}
