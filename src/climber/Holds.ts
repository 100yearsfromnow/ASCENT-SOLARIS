import type { StoneKind } from '../worlds/World';

/** How a hold feels under the glove: sets the contact sound and the chalk. */
export type Texture = 'rock' | 'ice' | 'crumble' | 'shelf';

/**
 * What each kind of stone offers a climber. Scores run 0..1, higher is better.
 * `hand` and `boot` scale the stamina a move onto it costs; `penalty` steers
 * the suggested move away from it.
 */
export interface Hold {
  /** How much weight a hand can hang on it: a jug is deep, a crimp a fingertip. */
  grip: number;
  /** How well it takes a boot and keeps the body steady over it. */
  stability: number;
  /** Friction: low-friction stones only stick on gold when wet, numb or hot. */
  friction: number;
  /** 1 never fails; a brittle stone crumbles a few seconds after it is loaded. */
  reliability: number;
  texture: Texture;
  hand: number;
  boot: number;
  penalty: number;
}

export const HOLDS: Record<StoneKind, Hold> = {
  jug:     { grip: 1,   stability: .95, friction: .9,  reliability: 1,   texture: 'rock',    hand: .75,  boot: .9,   penalty: 0 },
  edge:    { grip: .8,  stability: .85, friction: .8,  reliability: 1,   texture: 'rock',    hand: 1,    boot: .95,  penalty: .05 },
  crimp:   { grip: .5,  stability: .7,  friction: .85, reliability: 1,   texture: 'rock',    hand: 1.35, boot: 1.15, penalty: .15 },
  sloper:  { grip: .55, stability: .55, friction: .4,  reliability: 1,   texture: 'rock',    hand: 1.25, boot: 1.1,  penalty: .3 },
  ice:     { grip: .6,  stability: .5,  friction: .12, reliability: 1,   texture: 'ice',     hand: 1.15, boot: 1.1,  penalty: .55 },
  brittle: { grip: .75, stability: .45, friction: .7,  reliability: .25, texture: 'crumble', hand: 1,    boot: 1,    penalty: 1.6 },
  ledge:   { grip: 1,   stability: 1,   friction: 1,   reliability: 1,   texture: 'shelf',   hand: .8,   boot: .8,   penalty: 0 },
  summit:  { grip: 1,   stability: 1,   friction: 1,   reliability: 1,   texture: 'shelf',   hand: .5,   boot: 1,    penalty: -9 },
};

/** The conditions that make a smooth stone slick. */
export interface Grip { numb: boolean; temperature: number }

/**
 * A move onto this stone holds only on gold: ice always; for a hand, also any
 * stone while numb or overheating, and a sloper once the rock is warm and sweaty.
 */
export function slick(kind: StoneKind, hand: boolean, c: Grip): boolean {
  if (kind === 'ice') return true;
  return hand && (c.numb || (kind === 'sloper' && c.temperature > 15));
}

/** The player's message for a slip off a slick stone. */
export function slipReason(kind: StoneKind, c: Grip & { stress: number }): string {
  if (kind === 'ice') return 'Ice  ·  Grip it on gold';
  if (c.numb) return c.stress < 0 ? 'Numb hands  ·  Grip on gold' : 'Suit overheating  ·  Grip on gold';
  return 'Wet sloper  ·  Grip it on gold';
}
