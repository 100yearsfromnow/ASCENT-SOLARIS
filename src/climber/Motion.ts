// Remap only the visible fall. The recovery clock still runs in real time.
export function dropFraction(t:number){
  return t*t*(.32+.68*t);
}

// Zero position and velocity at both ends, including interrupted leap landings.
export function lift(t:number){
  const arc=4*t*(1-t);
  return arc*arc;
}

export function settle(seconds:number){
  return Math.sin(24*seconds)*Math.exp(-11*seconds);
}

export function chalkGravity(gravity:number){
  return 9.81*gravity;
}
