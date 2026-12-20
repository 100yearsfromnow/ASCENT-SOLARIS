/**
 * The rover's route between two worlds: the real bodies it passes, in order, and the
 * real distance. Distances from the Sun in AU (mean orbits); a world's own AU comes
 * from its JSON (`sky.sun.au`).
 */
export type Landmark={name:string;kind:'planet'|'belt'|'jupiter'|'saturn';au:number;color:number};

const AU_KM=149_597_871;
/** Earth to the Moon, km: the shortest leg. */
export const MOON_KM=384_400;

export const BODIES:readonly Landmark[]=[
  {name:'Mercury',kind:'planet',au:.39,color:0xa49c94},
  {name:'Venus',kind:'planet',au:.72,color:0xe8c98a},
  {name:'Earth',kind:'planet',au:1,color:0x4f86d9},
  {name:'Mars',kind:'planet',au:1.52,color:0xc1532f},
  {name:'Asteroid belt',kind:'belt',au:2.7,color:0x9d8f7d},
  {name:'Jupiter',kind:'jupiter',au:5.2,color:0xd9a066},
  {name:'Saturn',kind:'saturn',au:9.58,color:0xe3c98f},
  {name:'Uranus',kind:'planet',au:19.2,color:0x9fe3e6},
  {name:'Neptune',kind:'planet',au:30.1,color:0x4062d8}
];
/** The belt spans 2.1 to 3.3 AU: a trip that enters it passes through shards. */
const BELT=[2.1,3.3];

/**
 * The bodies the rover meets, in order: those past the origin's orbit up to and
 * including the destination's (Io's journey ends at Jupiter, Titan's at Saturn),
 * never the two worlds themselves (`skip`: their names).
 */
export function between(from:number,to:number,skip:readonly string[]=[]):Landmark[]{
  const lo=Math.min(from,to), hi=Math.max(from,to), e=.005;
  const out=BODIES.filter(b=>!skip.includes(b.name) && (b.kind==='belt'?
    hi>BELT[0] && lo<BELT[1] && !(lo>=BELT[0] && hi<=BELT[1]) :
    from<to?b.au>from+e && b.au<=to+e : b.au<from-e && b.au>=to-e));
  return from<=to?out:out.reverse();
}

/** The straight-line distance between the two orbits, km; the Moon's own leg when they share one. */
export function distanceKm(from:number,to:number){
  return Math.max(MOON_KM,Math.round(Math.abs(to-from)*AU_KM));
}

/** "12,345,678 km", grouped for reading at a glance. */
export function km(n:number){ return Math.round(n).toLocaleString('en-GB')+' km'; }
