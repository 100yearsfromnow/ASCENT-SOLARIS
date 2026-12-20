/** ASCENT // SOLARIS brand colours. */
export const NIGHT = '#0B1023';
export const CREAM = '#FFF0D6';
export const ORANGE = '#FF5500';

/**
 * The logo on a 2D canvas: a cream peak inside a tilted orange ring. `size` is
 * the width of its 100 × 100 design box, centred on (cx, cy). The ring's back
 * half goes behind the peak and its front half over it.
 */
export function drawMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, turn = 0): void {
  // `turn` sets the ring orbiting the peak: it rocks about its tilt and a spark rides it.
  const tilt = (-13 + 7 * Math.sin(turn)) * Math.PI / 180, minor = 10 + 3 * Math.sin(2 * turn);
  const ring = (from: number, to: number) => {
    ctx.save();
    ctx.translate(50, 50.5);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 38, minor, 0, from, to);
    ctx.strokeStyle = ORANGE;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  };
  const spark = (front: boolean) => {
    if (!turn || (Math.sin(turn * 1.5) > 0) !== front) return;
    ctx.save();
    ctx.translate(50, 50.5);
    ctx.rotate(tilt);
    ctx.fillStyle = CREAM;
    ctx.fillRect(38 * Math.cos(turn * 1.5) - 2.5, minor * Math.sin(turn * 1.5) - 2.5, 5, 5);
    ctx.restore();
  };
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ring(Math.PI, 2 * Math.PI); // back (upper) half
  spark(false);
  ctx.beginPath();
  ctx.moveTo(50, 22);
  ctx.lineTo(80, 74);
  ctx.lineTo(20, 74);
  ctx.closePath();
  ctx.fillStyle = CREAM;
  ctx.fill();
  ring(0, Math.PI); // front (lower) half
  spark(true);
  ctx.restore();
}

/** The logo as an image for the DOM screens, hidden until shown. */
export function logo(container: HTMLElement): HTMLImageElement {
  const img = document.createElement('img');
  img.src = markUrl();
  img.alt = '';
  img.className = 'brand';
  img.hidden = true;
  container.appendChild(img);
  return img;
}

export function markUrl(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  drawMark(canvas.getContext('2d')!,96,96,192);
  return canvas.toDataURL();
}
