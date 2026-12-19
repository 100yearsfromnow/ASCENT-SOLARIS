import { CREAM, ORANGE } from './brand';

const H = 96; // pixels tall, on the game's grid

/**
 * The altitude tape up the right edge: rest ledges as ticks, the summit at the
 * top, you in orange. On Mercury, dawn rises from the bottom.
 */
export class Tape {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private key = '';

  constructor(container: HTMLElement) {
    this.canvas.className = 'tape';
    this.canvas.width = 7;
    this.canvas.height = H + 6;
    this.canvas.hidden = true;
    this.ctx = this.canvas.getContext('2d')!;
    container.appendChild(this.canvas);
  }

  hide(): void { this.canvas.hidden = true; }

  /** step and last in rows; ledges every `every` rows; sun: dawn's row, or -Infinity. */
  draw(step: number, last: number, every: number, sun = -Infinity): void {
    this.canvas.hidden = false;
    const y = (row: number) => 3 + Math.round(H*(1 - Math.max(0, Math.min(last, row))/last));
    const key = y(step) + ':' + (sun > -1e9 ? y(sun) : '') + ':' + last;
    if (key === this.key) return; // redraw only when something moved
    this.key = key;
    const c = this.ctx;
    c.clearRect(0, 0, 7, H + 6);
    c.fillStyle = '#ffffff40';
    c.fillRect(3, 3, 1, H);
    if (sun > -1e9 && sun > 0) {
      c.fillStyle = '#fff2b8';
      c.fillRect(2, y(sun), 3, H + 3 - y(sun));
    }
    c.fillStyle = CREAM;
    c.fillRect(3, y(step), 1, H + 3 - y(step));
    for (let r = every; r < last; r += every) c.fillRect(1, y(r), 5, 1);
    c.fillRect(2, 1, 3, 1); // the summit
    c.fillRect(3, 0, 1, 1);
    c.fillRect(1, 2, 5, 1);
    c.fillStyle = ORANGE;
    c.fillRect(1, y(step) - 1, 5, 3);
  }
}
