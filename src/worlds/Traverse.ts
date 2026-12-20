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

// Two impact scars on each complete section of the lunar crater line.
export const lunarFaults=[15,25] as const;
export function lunarFault(row:number,last:number,interval:number){
  return row-row%interval+interval<=last && lunarFaults.some(n=>n===row%interval);
}
export function lunarStep(row:number,last:number,interval:number){
  const gap=lunarFault(row,last,interval);
  return {gap,row:Math.min(last,row+(gap?3:1))};
}
export function lunarBootCap(row:number,last:number,interval:number,rim:boolean){
  const local=row%interval, base=row-local;
  if(base+interval>last) return last;
  const stops=rim?lunarFaults:[7];
  return Math.min(last,base+(stops.find(n=>n>=local)??interval));
}
export function lunarLaunch(swipe:boolean,charged:boolean,timing:number,minTiming:number){
  return !swipe || !charged?'charge':timing<minTiming?'timing':'land';
}
