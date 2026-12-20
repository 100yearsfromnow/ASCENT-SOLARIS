// Each digit selects a chord tone (1–5). Dots leave room for the suit pulse.
// The second voice answers on the opposite side of the stereo field.
export interface Voice {
  shift:number;
  pattern:string;
  wave:OscillatorType;
  octave:number;
  decay:number;
  glide:number;
  answer:number;
}
function voice(shift:number,pattern:string,wave:OscillatorType,octave:number,
               decay:number,glide:number,answer:number):Voice{
  return {shift,pattern,wave,octave,decay,glide,answer};
}

export const voices:Record<string,Voice>={
  earth:   voice(  0,'3..4.5....4..2..','triangle', 0,1.06,1.003,3), // ridge calls
  moon:    voice(  5,'5......3....4...','sine',    12,1.58, .998,5), // suspended bells
  mars:    voice( -3,'2..3..2.4..3..1.','triangle', 0, .37, .942,2), // dusty plucks
  mercury: voice(  7,'5.4.3..5.4.3.2..','square',  12, .13,1.059,1), // solar sparks
  venus:   voice( -5,'2....4....3..5..','sine',     0,1.45, .891,4), // melting glissandi
  vesta:   voice(  9,'3.5..2.4..5.2..3','triangle',12, .18, .996,3), // scattered chips
  io:      voice( -7,'1.1..3..1.1..5..','sawtooth',0, .23, .667,2), // vent drums
  titan:   voice(  2,'1.....3..2....4.','sine',   -12,1.69,1.122,5), // submerged calls
  iapetus: voice( -2,'2...5...5...2...','square',   0, .39,1,4), // mirrored halves
  miranda: voice(  4,'2.3.4.5.3.4.5.2.','triangle', 0, .31,1.006,1), // stair canon
  triton:  voice( 10,'5..4.3..4..3.2..','sine',    12, .84,1.189,3), // rising ice
  pluto:   voice(-10,'3..........2....','sine',     0,2.46, .987,6)  // distant beacon
};

export function phrase(v:Voice,tick:number,altitude:number,flow:boolean){
  const degree=Number(v.pattern[tick%16]);
  if(!degree) return;
  const height=Math.min(1,Math.max(0,altitude));
  const level=v.wave==='square'||v.wave==='sawtooth' ? .021 : .054;
  return {
    index:degree-1,
    level:level*(.8+.2*height),
    pan:(tick%16<8?-1:1)*(.24+.48*height),
    echo:level*(.12+.34*height+(flow?.19:0))
  };
}

export function musicLevel(warning:boolean,resting:boolean){
  return warning?.28:resting?.6:1;
}

// The same opening call returns halfway through the eight-bar cycle.
// Each destination answers with a different rhythm and melodic contour.
const replies:Record<string,string>={
  earth:'4..3.2..1...2...', moon:'5.....3...2.....', mars:'2.2..4.3..1.....',
  mercury:'5.4.2..4.5..3...', venus:'3....2..4....1..', vesta:'1..4.2.5...3....',
  io:'1.1.4..1..5.4...', titan:'2.....1..3....2.', iapetus:'5..2..1..2..5...',
  miranda:'1.2.3.5..3..2...', triton:'2...3.4..5...3..', pluto:'3.......1.......'
};
const scale=[62,65,67,69,72];
export function refrain(id:string,step:number){
  const bar=Math.floor(step/16)%8;
  if(bar%4>1) return;
  const rhythm=bar%4===0?'1..2.4..4..3.2..':replies[id];
  const degree=Number(rhythm[step%16]);
  if(!degree) return;
  return scale[degree-1]+voices[id].shift;
}
