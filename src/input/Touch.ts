/** One press anywhere. A held finger never repeats, and extra fingers are ignored. */
export class Touch {
  constructor(canvas: HTMLCanvasElement, advance: () => void) {
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      advance();
    });
    canvas.addEventListener('contextmenu', event => event.preventDefault());
  }
}
