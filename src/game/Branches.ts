export const paths=['Safe','Technical','Extreme'] as const;
export type Path=typeof paths[number];
export const routes={
  Safe:{cost:.72,offset:-.36,points:1},
  Technical:{cost:1,offset:0,points:2},
  Extreme:{cost:1.28,offset:.36,points:3}
};

// Each section ends at a shared ledge, including on the shortest route. The three
// forks are spread over the ledges that still have a whole section above them.
export function forks(last:number,interval:number){
  const ledges=Math.max(1,Math.floor((last-4)/interval)-1);
  return [1,Math.max(1,Math.round((1+ledges)/2)),ledges].map(j=>j*interval);
}

export function branchStep(path:Path,row:number,last:number,interval:number){
  const position=row%interval;
  const gap=row+5<last && (path==='Extreme'
    ? position===2 || position===interval-3
    : path==='Technical' && position===Math.floor(interval/2));
  return {gap,row:Math.min(last,row+(gap?2:1))};
}

export class Branches {
  readonly choices:Path[]=[];
  readonly ledges:number[];
  constructor(last:number,interval:number,row:number,snapshot:string|null){
    this.ledges=forks(last,interval);
    for(const [i,ledge] of this.ledges.entries()){
      if(ledge>row) break;
      const choice=snapshot?.split(',')[i] as Path;
      if(paths.includes(choice)) this.choices.push(choice);
      else if(ledge<row) this.choices.push('Technical'); // older saves
      else break;
    }
  }
  get active(){return this.choices.at(-1);}
  get next(){return this.ledges[this.choices.length];}
  rewardAt(row:number){
    const start=this.ledges[this.choices.length-1];
    if(row===start+this.ledges[0]) return this.active;
  }
}

// Fictional field notes, one for each world and line.
export const notes:Record<string,string[]>={
  earth:['A rope vanishes into blue ice. It is still warm.','Three sets of tracks converge into my own.','A brass compass points straight up.'],
  moon:['A boot print pressed into the underside of a rock.','My shadow left a handprint in the dust.','A silver pin engraved with tomorrow’s date.'],
  mars:['A clay tile bearing a map of the ridge.','A doorway sealed from the inside with red sand.','The towers hum the tune from base camp.'],
  mercury:['A lens with twelve pupils.','A sundial carved on the dark side of a slab.','A mirror reflects an eclipse behind my eyes.'],
  venus:['A drop of metal climbs my glove.','The rock exhales through a golden seam.','A bell tolls from inside the mountain.'],
  vesta:['A pebble orbits the knot in my rope.','Two shards lock around an empty handprint.','An entire crater folds into my palm.'],
  io:['A sulphur flower opens on the beat.','My pulse reaches the vent before my wrist.','The lava spells out my call sign.'],
  titan:['A scale glints under the amber rain.','Something below taps back twice.','The lake opens one enormous eye.'],
  iapetus:['A white stone casts two black shadows.','A line of frost splits my reflection.','The eclipse leaves a ring inside the rock.'],
  miranda:['A stair returns to the same ledge.','A ladder hangs from its own lowest rung.','I can see my boots climbing overhead.'],
  triton:['A plume freezes around a strand of hair.','My reflection takes off its helmet.','A voice in the ice counts down backwards.'],
  pluto:['A matchbox holds a single moving star.','The last beacon is transmitting my breath.','In the dark, a rope leads back to Everest.']
};

export function journalStats(found:Set<string>){
  let points=0;
  for(const id of Object.keys(notes)) for(const path of paths)
    if(found.has(id+'/'+path)) points+=routes[path].points;
  const rank=points>=72?'Solaris':points>=36?'Navigator':points>=12?'Pathfinder':points>=3?'Scout':'Explorer';
  return {points,rank};
}
