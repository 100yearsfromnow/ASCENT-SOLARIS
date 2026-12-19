import { NIGHT } from './brand';

const CLOSE = .32, OPEN = .42; // seconds

/**
 * The signature transition: the screen closes to a point on the suit ring and
 * opens again on the next scene. The radius steps in whole pixels of the game's grid.
 */
export class Iris {
  private readonly element = document.createElement('div');
  private start = 0;
  private then?: () => void;
  private closing = false;
  private x = 0;
  private y = 0;

  constructor(container: HTMLElement) {
    this.element.className = 'iris';
    this.element.hidden = true;
    container.appendChild(this.element);
  }

  /** Mid-transition: ignore taps. */
  get busy(): boolean { return !this.element.hidden; }

  /** Close on (x, y), in CSS pixels, swap the scene in `then`, and open again. */
  wipe(then: () => void, x = innerWidth/2, y = innerHeight*.48): void {
    if (this.busy) { then(); return; }
    this.then = then;
    this.x = x; this.y = y;
    this.closing = true;
    this.start = performance.now();
    this.element.hidden = false;
    requestAnimationFrame(this.step);
  }

  private readonly step = (now: number) => {
    const t = (now - this.start)/1000;
    const far = Math.hypot(Math.max(this.x, innerWidth - this.x), Math.max(this.y, innerHeight - this.y));
    let k: number;
    if (this.closing) {
      k = 1 - Math.min(1, t/CLOSE);
      if (t >= CLOSE) {
        this.closing = false;
        this.start = now;
        this.then?.();
        this.then = undefined;
      }
    } else {
      k = Math.min(1, t/OPEN);
      if (k >= 1) { this.element.hidden = true; return; }
    }
    const grain = Math.max(3, Math.round(innerWidth/120)); // a pixel of the game
    const r = Math.round(far*k*k/grain)*grain;
    this.element.style.background = 'radial-gradient(circle at '+this.x+'px '+this.y+'px, transparent '+r+'px, '+NIGHT+' '+(r+1)+'px)';
    requestAnimationFrame(this.step);
  };
}
