// Checkpoints have a common approach and exit. The hands lead the boots by
// three rows, so the fork is offered before either pair leaves the spine.
export function traverseWidth(row:number,last:number,interval:number){
  const section=row-row%interval;
  if(section+interval>last) return 0;
  const x=row-section;
  return Math.max(0,Math.min(1,(x-10)/10,(interval-3-x)/10));
}

export function crossing(row:number,last:number,interval:number){
  return row%interval===7 && row-row%interval+interval<=last;
}

export function charge(ms:number){
  return ms>=450 && ms<=1100;
}
