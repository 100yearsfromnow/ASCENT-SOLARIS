// Keep the opening moves clear. The first apparitions are intermittent,
// then become persistent near the summit. Hazards bring them closer.
export function visionStrength(progress:number,time:number,hazard:boolean,full:boolean){
  if(full) return 1;
  const x=Math.min(1,Math.max(0,(progress-.06)/.84));
  const climb=x*x*(3-2*x);
  const wave=.5+.5*Math.sin(time*.79+Math.sin(time*.31));
  return Math.min(1,climb*(.38+.62*wave+.48*climb)+(hazard?.23:0));
}
