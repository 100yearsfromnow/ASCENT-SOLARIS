/**
 * Menu buttons as holographic stickers. The foil, chromatic edge, shine, tilt and sway
 * are CSS (session.css), coloured by the world palette set here; a press pops the
 * sticker with a spring and throws a few sparks. Hit areas never move: only the
 * label plate inside each button is transformed.
 */
let current:readonly string[]=['#1b1f4a','#6334a9','#99ffff','#ffdf81'];

/** The palette every sticker, panel border and wipe uses: a world's trip palette. */
export function setPalette(hexes:readonly string[]){
  current=hexes;
  const root=document.documentElement.style;
  hexes.forEach((hex,i)=>root.setProperty('--p'+i,hex));
}
export function palette(){ return current; }

const quiet=()=>document.body.classList.contains('quiet') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Pop and sparks for every sticker button inside these roots. */
export function stickers(...roots:HTMLElement[]){
  for(const root of roots) root.addEventListener('pointerdown',e=>{
    const plate=(e.target as HTMLElement).closest('button')?.querySelector<HTMLElement>(':scope > span');
    if(!plate || quiet()) return;
    plate.animate([{scale:'.86'},{scale:'1.12'},{scale:'.97'},{scale:'1'}],{duration:420,easing:'ease-out'});
    const box=plate.getBoundingClientRect();
    for(let i=0;i<7;i++){
      const spark=document.createElement('i');
      spark.className='spark';
      spark.style.left=(e.clientX-box.left)+'px';
      spark.style.top=(e.clientY-box.top)+'px';
      spark.style.background=current[i%4];
      plate.append(spark);
      const a=i/7*Math.PI*2+Math.random()*.6, d=22+Math.random()*20;
      spark.animate([{transform:'translate(0,0) scale(1)',opacity:1},
        {transform:'translate('+Math.cos(a)*d+'px,'+Math.sin(a)*d+'px) scale(.2)',opacity:0}],
        {duration:480,easing:'cubic-bezier(.2,.7,.4,1)'}).onfinish=()=>spark.remove();
    }
  });
}
