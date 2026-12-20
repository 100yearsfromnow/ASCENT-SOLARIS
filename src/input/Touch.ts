export function classify(ms:number, dx:number, dy:number){
  if(dy<=-32 && -dy>=Math.abs(dx)) return 'swipe';
  if(Math.abs(dx)>=46 && Math.abs(dx)>1.3*Math.abs(dy)) return dx>0?'right':'left';
  if(dy>=48 && dy>1.3*Math.abs(dx)) return 'down';
  if(ms>=200) return 'hold';
  return Math.hypot(dx,dy)<14 ? 'tap' : 'ignore';
}

/** A press that starts on a limb becomes a drag once it travels this far, in CSS pixels. */
export const DRAG=10;

/** Direct control of one limb: grab a hand or boot on the climber and drop it on a stone. */
export interface Limbs {
  /** The limb under the pointer, or -1. */
  grab(x:number,y:number):number;
  drag(limb:number,x:number,y:number):void;
  /** Place the limb on the stone under the pointer. False when there is none: the drag is then a gesture. */
  drop(limb:number,x:number,y:number,beat:number):boolean;
  release():void;
}

export type KeyAction='climb'|'leap'|'brace'|'pause'|'limb';

/** Keyboard: Space or Enter climbs, W or ↑ leaps, hold Shift, S or ↓ to brace, Q E A D move one limb. */
export function keyAction(code:string):{action:KeyAction;limb?:number}|undefined{
  switch(code){
    case 'Space': case 'Enter': case 'NumpadEnter': return {action:'climb'};
    case 'KeyW': case 'ArrowUp': return {action:'leap'};
    case 'ShiftLeft': case 'ShiftRight': case 'KeyS': case 'ArrowDown': return {action:'brace'};
    case 'Escape': case 'KeyP': return {action:'pause'};
    case 'KeyQ': return {action:'limb',limb:0};
    case 'KeyE': return {action:'limb',limb:1};
    case 'KeyA': return {action:'limb',limb:2};
    case 'KeyD': return {action:'limb',limb:3};
  }
}

export class Touch {
  constructor(canvas:HTMLCanvasElement, classic:()=>boolean,
              advance:(x:number,y:number,swipe:boolean,beat:number,ms?:number)=>void, brace:(on:boolean)=>void, sample:()=>number,
              limbs?:Limbs, keys?:(action:KeyAction,down:boolean,limb?:number)=>void,
              gesture?:(direction:'right'|'left'|'down',beat:number)=>void){
    let id=-1, x=0, y=0, start=0, timer=0, beat=0, limb=-1, dragging=false;
    const cancel=()=>{
      clearTimeout(timer);
      if(dragging) limbs?.release();
      id=-1; limb=-1; dragging=false;
      canvas.style.cursor='';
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
      limb=limbs?.grab(x,y) ?? -1;
      timer=window.setTimeout(()=>brace(true),200);
    });
    canvas.addEventListener('pointermove',e=>{
      if(id===-1){
        // A mouse shows which limbs can be taken.
        if(e.pointerType==='mouse' && limbs && !classic()) canvas.style.cursor=limbs.grab(e.clientX,e.clientY)>=0?'grab':'';
        return;
      }
      if(id!==e.pointerId || limb<0) return;
      if(!dragging && Math.hypot(e.clientX-x,e.clientY-y)>=DRAG){
        dragging=true;
        clearTimeout(timer);
        brace(false);
        canvas.style.cursor='grabbing';
      }
      if(dragging) limbs?.drag(limb,e.clientX,e.clientY);
    });
    canvas.addEventListener('pointerleave',()=>{ if(id===-1) canvas.style.cursor=''; });
    canvas.addEventListener('pointerup',e=>{
      if(id!==e.pointerId) return;
      if(dragging){
        const held=limb;
        dragging=false; // the drop decides; cancel() must not release twice
        const placed=limbs!.drop(held,e.clientX,e.clientY,Math.max(beat,sample()));
        if(!placed){
          limbs!.release();
          // Dragged off any stone: still a swipe up if it was one.
          if(classify(e.timeStamp-start,e.clientX-x,e.clientY-y)==='swipe') advance(x,y,true,beat,e.timeStamp-start);
        }
        cancel();
        return;
      }
      const action=classify(e.timeStamp-start,e.clientX-x,e.clientY-y);
      cancel();
      if(action==='tap'||action==='swipe') advance(x,y,action==='swipe',beat,e.timeStamp-start);
      else if(action==='right'||action==='left'||action==='down') gesture?.(action,beat);
    });
    for(const name of ['pointercancel','lostpointercapture'] as const)
      canvas.addEventListener(name,e=>{ if(id===e.pointerId) cancel(); });
    window.addEventListener('blur',()=>{ cancel(); keys?.('brace',false); });
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    if(!keys) return;
    const typing=(t:EventTarget|null)=>t instanceof HTMLElement &&
      (t.isContentEditable || ['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(t.tagName));
    window.addEventListener('keydown',e=>{
      if(e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if(gesture && !classic() && (e.code==='ArrowLeft' || e.code==='ArrowRight')){
        e.preventDefault();
        if(!e.repeat) gesture(e.code==='ArrowLeft'?'left':'right',sample());
        return;
      }
      const k=keyAction(e.code);
      if(!k) return;
      e.preventDefault();
      if(e.repeat) return; // a held key never repeats a move
      keys(k.action,true,k.limb);
    });
    window.addEventListener('keyup',e=>{
      const k=keyAction(e.code);
      if(k?.action==='brace') keys(k.action,false);
    });
  }
}
