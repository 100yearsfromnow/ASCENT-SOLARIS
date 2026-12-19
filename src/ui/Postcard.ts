import type { World } from '../worlds/World';

/** Capture only the WebGL view, after the flag is planted and before the buffer clears. */
export function postcard(view:HTMLCanvasElement, world:World, stars?:number) {
  const card=document.createElement('canvas');
  card.width=900;card.height=1500;
  const c=card.getContext('2d')!;
  c.fillStyle='#fff1ce';
  c.fillRect(0,0,900,1500);
  c.fillStyle='#11172f';
  c.fillRect(18,18,864,1464);
  const scale=Math.min(864/view.width,1260/view.height);
  const w=Math.round(scale*view.width), h=Math.round(scale*view.height);
  c.imageSmoothingEnabled=false;
  c.drawImage(view,(900-w)/2,116+(1260-h)/2,w,h);
  c.fillStyle='#fff1ce';
  c.textAlign='center';
  c.font='bold 43px "DejaVu Sans Mono",monospace';
  c.fillText('A S C E N T  //  S O L A R I S',450,83,798);
  c.font='bold 34px "DejaVu Sans Mono",monospace';
  c.fillText(world.peak.toUpperCase()+'  /  '+world.world.toUpperCase()+'  /  '+world.summitM.toLocaleString('en-GB')+' M',450,1420,794);
  c.font='bold 25px "DejaVu Sans Mono",monospace';
  c.fillText(stars?'★ '.repeat(stars).trim():'F L A G   P L A N T E D',450,1461);
  return card.toDataURL('image/png');
}
