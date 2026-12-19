/** One press per move. A held finger never repeats, and extra fingers are ignored. */
export class Touch {
  constructor(canvas: HTMLCanvasElement, advance: (x:number,y:number) => void) {
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      advance(event.clientX,event.clientY);
    });
    canvas.addEventListener('contextmenu', event => event.preventDefault());
  }
}
