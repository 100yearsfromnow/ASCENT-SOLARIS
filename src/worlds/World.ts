/** Hex colour string, e.g. "#ff8800". */
export type Hex = string;

/** The kinds of stone on a route. Hands and feet both use them. */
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

/** Shape of a world JSON file in src/worlds. One file = one world. */
export interface World {
  id: string;
  world: string;
  peak: string;
  /** Expedition summit altitude, metres. */
  summitM: number;
  /** Surface gravity at the summit, m/s². Drives dyno reach, leap and fall timing. */
  gravity: number;
  /** Typical summit air temperature during the climb, °C. */
  temperatureC: number;
  /** Rough radiation dose rate at the summit, µSv/h. */
  radiationUSvH?: number;
  /** How radiation plays on this world: dose budget, clock and solar flares. */
  radiation?: import('../hazards/Radiation').RadiationRules;
  /** Optional `spray`: what a tremor throws from a vent beside the line. */
  weather: { windKmh: number; gustKmh: number; spray?: 'lava' | 'geyser' };
  sky: {
    top: Hex;
    horizon: Hex;
    stars: number;
    earth?: { direction: [number, number, number]; radius: number };
    /** Fog near and far, metres. */
    fog: [number, number];
    /** `au`: distance from the Sun, astronomical units; the disc is drawn at its true size. */
    sun: { color: Hex; intensity: number; direction: [number, number, number]; au?: number };
    ambient: { color: Hex; intensity: number };
  };
  palette: {
    /** Steep faces, low to high. */
    rock: Hex[];
    /** Gentle faces (snow, dust, ice), low to high. */
    cover: Hex[];
    /** Holds: out of reach, leapable, reachable. */
    holds: [Hex, Hex, Hex];
  };
  /** Height-map mountain, in game metres. */
  terrain: { size: number; height: number; roughness: number; seed: number; slope?: number };
  /** The plain far below: how many of each feature it shows. */
  landscape?: {
    craters?: number; maria?: number; mesas?: number; vents?: number; lava?: number;
    lakes?: number; dunes?: number; ice?: number; devils?: number;
  };
  hazards: import('../hazards/Encounter').Hazard[];
  hazard?: import('../hazards/Ascent').Conditions;
  /**
   * The route: rows of stones up the face. A row stands for metresPerRow of real
   * ascent (times exposure); rows are rowGap game metres apart.
   */
  climb: { metresPerRow: number; exposure: number; rowGap: number };
  /** Summit score for one, two and three stars (src/game/Flow.ts). */
  scoreStars: [number, number, number];
  /** Bands of the mountain, lowest first; the first starts at 0 m. */
  zones: Zone[];
  recordings?: string[];
  signal: string;
  sighting: string;
  thought: string;
  opening: string;
  ending: string[];
  notes?: string;
}
