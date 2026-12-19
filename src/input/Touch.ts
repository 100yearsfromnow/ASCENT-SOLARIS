export function classify(ms:number, dx:number, dy:number){
  if(dy<=-32 && -dy>=Math.abs(dx)) return 'swipe';
  if(ms>=200) return 'hold';
  return Math.hypot(dx,dy)<14 ? 'tap' : 'ignore';
}

export class Touch {
  constructor(canvas:HTMLCanvasElement, classic:()=>boolean,
              advance:(x:number,y:number,swipe:boolean,beat:number)=>void, brace:(on:boolean)=>void, sample:()=>number){
    let id=-1, x=0, y=0, start=0, timer=0, beat=0;
    const cancel=()=>{
      clearTimeout(timer);
      id=-1;
      brace(false);
    };
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0 || id!==-1) return;
      e.preventDefault();
      beat=sample();
      if(classic()) return advance(e.clientX,e.clientY,false,beat);
      id=e.pointerId;
      canvas.setPointerCapture(id);
      x=e.clientX; y=e.clientY; start=e.timeStamp;
      timer=window.setTimeout(()=>brace(true),200);
    });
    canvas.addEventListener('pointerup',e=>{
      if(id!==e.pointerId) return;
      const action=classify(e.timeStamp-start,e.clientX-x,e.clientY-y);
      cancel();
      if(action==='tap'||action==='swipe') advance(x,y,action==='swipe',beat);
    });
    for(const name of ['pointercancel','lostpointercapture'] as const)
      canvas.addEventListener(name,e=>{ if(id===e.pointerId) cancel(); });
    window.addEventListener('blur',cancel);
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
  }
}
