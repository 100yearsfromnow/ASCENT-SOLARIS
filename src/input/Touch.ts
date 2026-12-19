/**
 * The one control, as raw gestures. Screen coordinates are CSS pixels, y down.
 * - tap: quick touch and release
 * - holdStart / holdEnd: press and hold (grip), then release
 * - swipe: a fast flick (leap), from a tap or out of a hold
 */
export interface GestureHandlers {
  tap(x: number, y: number): void;
  holdStart(x: number, y: number): void;
  holdEnd(): void;
  /** Unit direction of the flick, screen space (y down). */
  swipe(dx: number, dy: number): void;
}

const HOLD_MS = 200; // press this long without moving = grip
const SLOP_PX = 12; // movement allowed before a press stops counting as tap/hold
const FLICK_MS = 150; // a swipe is measured over the last moment of the touch...
const FLICK_PX = 35; // ...and must travel at least this far in it

/** Reads one finger at a time; extra fingers are ignored. */
export class Touch {
  private pointer = -1;
  private startX = 0;
  private startY = 0;
  private moved = false;
  private holding = false;
  private holdTimer = 0;
  // Point the flick is measured from: refreshed as the finger moves.
  private anchorX = 0;
  private anchorY = 0;
  private anchorT = 0;
  private lastX = 0;
  private lastY = 0;
  private lastT = 0;

  constructor(
    el: HTMLElement,
    private readonly on: GestureHandlers,
  ) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.cancel(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down(e: PointerEvent): void {
    if (this.pointer !== -1) return;
    e.preventDefault();
    this.pointer = e.pointerId;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    this.startX = this.anchorX = this.lastX = e.clientX;
    this.startY = this.anchorY = this.lastY = e.clientY;
    this.anchorT = this.lastT = e.timeStamp;
    this.moved = false;
    this.holding = false;
    this.holdTimer = window.setTimeout(() => {
      if (this.moved) return;
      this.holding = true;
      this.on.holdStart(this.startX, this.startY);
    }, HOLD_MS);
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.pointer) return;
    if (Math.hypot(e.clientX - this.startX, e.clientY - this.startY) > SLOP_PX) this.moved = true;
    if (e.timeStamp - this.anchorT > FLICK_MS) {
      this.anchorX = this.lastX;
      this.anchorY = this.lastY;
      this.anchorT = this.lastT;
    }
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.lastT = e.timeStamp;
  }

  private up(e: PointerEvent): void {
    if (e.pointerId !== this.pointer) return;
    this.move(e);
    this.end();
    const dx = e.clientX - this.anchorX;
    const dy = e.clientY - this.anchorY;
    const dist = Math.hypot(dx, dy);
    if (dist >= FLICK_PX) this.on.swipe(dx / dist, dy / dist);
    else if (!this.moved && !this.holding) this.on.tap(e.clientX, e.clientY);
  }

  private cancel(e: PointerEvent): void {
    if (e.pointerId === this.pointer) this.end();
  }

  private end(): void {
    clearTimeout(this.holdTimer);
    if (this.holding) this.on.holdEnd();
    this.holding = false;
    this.pointer = -1;
  }
}
