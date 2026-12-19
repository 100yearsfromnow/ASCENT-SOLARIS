import type { World } from '../worlds/World';
import { CREAM, drawMark, ORANGE } from './brand';

/** Capture only the WebGL view, after the flag is planted and before the buffer clears. */
export function postcard(view:HTMLCanvasElement, world:World, stars?:number) {
  const card=document.createElement('canvas');
  card.width=900;card.height=1500;
  const c=card.getContext('2d')!;
  c.fillStyle='#fff1ce';
  c.fillRect(0,0,900,1500);
  c.fillStyle='#11172f';
  c.fillRect(18,18,864,1464);
  // The view sits under the logo and title, above the peak's name.
  const scale=Math.min(864/view.width,1226/view.height);
  const w=Math.round(scale*view.width), h=Math.round(scale*view.height);
  c.imageSmoothingEnabled=false;
  c.drawImage(view,(900-w)/2,150+(1226-h)/2,w,h);
  drawMark(c,450,58,70);
  title(c,128);
  c.fillStyle='#fff1ce';
  c.textAlign='center';
  c.font='700 34px "Pixelify Sans","DejaVu Sans Mono",monospace';
  c.fillText(world.peak.toUpperCase()+'  /  '+world.world.toUpperCase()+'  /  '+world.summitM.toLocaleString('en-GB')+' M',450,1420,794);
  c.font='700 25px "Pixelify Sans","DejaVu Sans Mono",monospace';
  c.fillText(stars?'★ '.repeat(stars).trim():'F L A G   P L A N T E D',450,1461);
  return card.toDataURL('image/png');
}

/** "A S C E N T  //  S O L A R I S" in cream with an orange "//", centred, within 798 px. */
function title(c:CanvasRenderingContext2D, y:number) {
  const parts:[string,string][]=[['A S C E N T  ',CREAM],['//',ORANGE],['  S O L A R I S',CREAM]];
  c.font='700 43px "Pixelify Sans","DejaVu Sans Mono",monospace';
  c.textAlign='left';
  const widths=parts.map(([t])=>c.measureText(t).width);
  const total=widths.reduce((a,b)=>a+b,0);
  c.save();
  c.translate(450,y);
  c.scale(Math.min(1,798/total),1);
  let x=-total/2;
  parts.forEach(([t,color],i)=>{ c.fillStyle=color; c.fillText(t,x,0); x+=widths[i]; });
  c.restore();
}
