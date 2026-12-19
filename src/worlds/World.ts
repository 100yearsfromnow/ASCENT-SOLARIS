/** Hex colour string, e.g. "#ff8800". */
export type Hex = string;

/** Shape of a world JSON file in src/worlds. One file = one world. */
export interface World {
  id: string;
  world: string;
  peak: string;
  /** Real summit altitude, metres. */
  summitM: number;
  /** Surface gravity at the summit, m/s². Drives leap reach, leap and fall timing. */
  gravity: number;
  /** Typical summit air temperature during the climb, °C. */
  temperatureC: number;
  /** Rough radiation dose rate at the summit, µSv/h. */
  radiationUSvH: number;
  weather: { windKmh: number; gustKmh: number };
  sky: {
    top: Hex;
    horizon: Hex;
    stars: number;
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
  };
  /** Height-map mountain, in game metres. */
  terrain: { size: number; height: number; roughness: number; seed: number };
  hazard: { type: string; everySec: number; lastsSec: number };
  /** Holds bottom to top as [x, y] metres: x across the face, y up from the first hold. Last = summit. */
  route: [number, number][];
  notes?: string;
}
