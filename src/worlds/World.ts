/** Hex colour string, e.g. "#ff8800". */
export type Hex = string;

/** The kinds of stone on a route. */
export type StoneKind = 'jug' | 'edge' | 'crimp' | 'sloper' | 'ice' | 'brittle' | 'ledge' | 'summit';

/**
 * A band of the mountain, from one altitude up to the next zone. Rock colour,
 * the stones you find, temperature, wind and sky change from band to band.
 */
export interface Zone {
  /** Altitude this band starts at, metres. */
  fromM: number;
  /** Shown once as you climb into it, e.g. "Yellow Band  ·  marble". */
  name: string;
  /** Air (or, without air, rock surface) temperature at fromM, °C. Blends to the next zone. */
  temperatureC: number;
  /** Mean wind at fromM, km/h. */
  windKmh: number;
  /** Background dose rate at fromM, µSv/h (cosmic rays, the solar wind). Blends to the next zone. */
  radiationUSvH?: number;
  /** Steep faces, dark to light. */
  rock: [Hex, Hex, Hex, Hex];
  /** Gentle faces (snow, dust, moss), dark to light. */
  cover: [Hex, Hex];
  /** How much of the face is under cover, 0..1. */
  snow: number;
  /** Strength of horizontal rock bands, 0..1. */
  strata: number;
  /** Relative chance of each kind of stone in this band. */
  stones: Partial<Record<'jug' | 'edge' | 'crimp' | 'sloper' | 'ice', number>>;
  /** The sky seen from this band (worlds with air). Blends to the next zone. */
  sky?: { top: Hex; horizon: Hex; fog: [number, number] };
}

/** A planet or moon hanging in the sky. */
export interface SkyBody {
  /** earth: oceans and clouds; banded: a gas or ice giant; rock: a cratered moon. */
  kind: 'earth' | 'banded' | 'rock';
  /** Dark, mid and light tones (unused for earth). */
  colors?: [Hex, Hex, Hex];
  /** Saturn's rings. */
  rings?: boolean;
  direction: [number, number, number];
  /** Angular radius, radians (enlarged for the composition). */
  radius: number;
}

/** Shape of a world JSON file in src/worlds. One file = one world. */
export interface World {
  id: string;
  world: string;
  peak: string;
  /** "I", "II" ... and the chapter's title, shown on the briefing. */
  chapter: string;
  /** Real summit altitude, metres. */
  summitM: number;
  /** Surface gravity at the summit, m/s². Drives leap reach, leap and fall timing. */
  gravity: number;
  /** Typical summit temperature during the climb, °C. */
  temperatureC: number;
  /** Which side the wall is seen from: 1 right, -1 left. Consecutive worlds alternate. */
  side: 1 | -1;
  /** The Sun's apparent size against Earth's (1 / distance in AU). */
  sunScale: number;
  /** The suit copes down to coldC and up to heatC (feels-like), °C. */
  suit?: { coldC: number; heatC: number };
  /** Rough radiation dose rate at the summit, µSv/h. */
  radiationUSvH?: number;
  /** How radiation plays on this world: dose budget, clock and solar flares. */
  radiation?: import('../hazards/Radiation').RadiationRules;
  /** This world's signature danger: what it is and how it plays. */
  danger: { icon: import('../hazards/Events').Icon; line: string; event?: import('../hazards/Events').EventRules };
  weather: { windKmh: number; gustKmh: number; particles?: Hex };
  sky: {
    top: Hex;
    horizon: Hex;
    stars: number;
    /** plains: an airless cratered surface far below; ranges: ridgelines under a sky dome. */
    ground: 'plains' | 'ranges';
    /** Thunderheads and lightning (Earth). */
    storms?: boolean;
    body?: SkyBody;
    /** Fog near and far, metres. */
    fog: [number, number];
    sun: { color: Hex; intensity: number; direction: [number, number, number] };
    ambient: { color: Hex; intensity: number };
  };
  palette: {
    /** Steep faces, low to high. */
    rock: Hex[];
    /** Gentle faces (snow, dust, ice), low to high. */
    cover: Hex[];
    /** Holds: out of reach, leapable, reachable. */
    holds: [Hex, Hex, Hex];
    /** The world's colour on the passport. */
    stamp: Hex;
  };
  /** Height-map mountain, in game metres. */
  terrain: { size: number; height: number; roughness: number; seed: number };
  hazard: import('../hazards/Ascent').Conditions;
  /**
   * The route: rows of stones up the face. A row stands for metresPerRow of real
   * ascent (times exposure); rows are rowGap game metres apart.
   */
  climb: { metresPerRow: number; exposure: number; rowGap: number };
  /** Bands of the mountain, lowest first; the first starts at 0 m. */
  zones: Zone[];
  opening: string;
  ending: string[];
  notes?: string;
}

/** Mirror a world seen from the left, so its light and sky match the wall. */
export function prepare(world: World): World {
  if (world.side === 1) return world;
  const flip = (d: [number, number, number]): [number, number, number] => [-d[0], d[1], d[2]];
  const sky = { ...world.sky, sun: { ...world.sky.sun, direction: flip(world.sky.sun.direction) } };
  if (sky.body) sky.body = { ...sky.body, direction: flip(sky.body.direction) };
  return { ...world, sky };
}
