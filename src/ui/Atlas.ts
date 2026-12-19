import { CREAM, ORANGE } from './brand';
import type { World } from '../worlds/World';

const W = 240, H = 474; // the passport, in pixels of the game's grid
const COLS = 3, CELL_W = 72, CELL_H = 84, LEFT = 6, GRID = 100;
const FONT = '"Pixelify Sans","DejaVu Sans Mono",monospace';

export type Pick = { world: number } | 'launch';

/**
 * The expedition passport: a stamp for each of the twelve worlds, filled in as
 * you plant flags. Tap a stamp you have reached to climb it again; the button
 * launches the rover to the next world.
 */
export class Atlas {
  readonly canvas = document.createElement('canvas');
  private worlds: World[] = [];
  private open: boolean[] = [];
  private launch = false;

  /** logo: the brand image, placed over the canvas above its header. */
  constructor(container: HTMLElement, private readonly logo: HTMLImageElement) {
    this.canvas.width = W;
    this.canvas.height = H;
    addEventListener('resize', () => { if (!this.canvas.hidden) this.place(); });
    this.canvas.className = 'atlas';
    this.canvas.hidden = true;
    this.canvas.setAttribute('aria-label', 'Expedition passport');
    container.appendChild(this.canvas);
  }

  get shown(): boolean { return !this.canvas.hidden; }

  hide(): void {
    this.canvas.hidden = true;
    this.logo.hidden = true;
  }

  private get fit() {
    const scale = Math.min(innerWidth / W, innerHeight / H);
    return { scale, x: (innerWidth - W * scale) / 2, y: (innerHeight - H * scale) / 2 };
  }

  /** Centre the logo at the top of the canvas as it is fitted to the screen. */
  private place(): void {
    const { scale, y } = this.fit;
    const size = Math.min(64, 34 * scale);
    Object.assign(this.logo.style, { top: Math.round(y + 22 * scale - size / 2) + 'px', width: size + 'px', height: size + 'px' });
  }

  /** What a tap at (x, y) CSS pixels lands on. */
  hit(x: number, y: number): Pick | undefined {
    const f = this.fit;
    const px = (x - f.x) / f.scale, py = (y - f.y) / f.scale;
    if (this.launch && py > 438 && py < 468) return 'launch';
    const col = Math.floor((px - LEFT) / (CELL_W + 4)), row = Math.floor((py - GRID) / (CELL_H + 2));
    const i = row * COLS + col;
    if (col >= 0 && col < COLS && row >= 0 && i < this.worlds.length && this.open[i]) return { world: i };
  }

  /**
   * flags: worlds summited; stars: best result on each; next: the world the
   * rover flies to; launch: show the launch button.
   */
  show(worlds: World[], flags: Set<string>, stars: Map<string, number>, next: number, launch: boolean): void {
    this.worlds = worlds;
    this.open = worlds.map((w, i) => i === 0 || flags.has(w.id) || flags.has(worlds[i - 1].id));
    this.launch = launch;
    this.canvas.hidden = false;
    this.logo.hidden = false;
    this.place();
    const c = this.canvas.getContext('2d')!;
    const fill = (color: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
    const text = (str: string, x: number, y: number, color: string, px = 8, align: CanvasTextAlign = 'center') => {
      c.fillStyle = color; c.font = '500 ' + px + 'px ' + FONT; c.textAlign = align; c.fillText(str, x, y);
    };
    fill('#070b1c', 0, 0, W, H);
    let seed = 237;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 700; i++) fill(i % 9 ? '#1a2140' : '#6d7690', Math.floor(random() * W), Math.floor(random() * H));
    // The wordmark under the logo: cream, with an orange "//".
    c.font = '700 8px ' + FONT;
    c.textAlign = 'left';
    const words: [string, string][] = [['ASCENT ', CREAM], ['//', ORANGE], [' SOLARIS', CREAM]];
    let wx = W / 2 - words.reduce((sum, [t]) => sum + c.measureText(t).width, 0) / 2;
    for (const [t, color] of words) { c.fillStyle = color; c.fillText(t, wx, 52); wx += c.measureText(t).width; }
    text('EXPEDITION PASSPORT', W / 2, 72, CREAM, 13);
    text(flags.size + ' / ' + worlds.length + '  FLAGS PLANTED', W / 2, 87, '#a7b6d0', 8);

    worlds.forEach((w, i) => {
      const x = LEFT + (i % COLS) * (CELL_W + 4), y = GRID + Math.floor(i / COLS) * (CELL_H + 2);
      const done = flags.has(w.id), open = this.open[i], here = i === next && !done;
      // The stamp's edge: dotted while locked, cream once reached, orange where you're headed.
      const edge = here ? ORANGE : done ? CREAM : open ? '#8d96b4' : '#2c3456';
      for (let k = 0; k < CELL_W; k++) if (open || k % 3 === 0) { fill(edge, x + k, y); fill(edge, x + k, y + CELL_H - 1); }
      for (let k = 0; k < CELL_H; k++) if (open || k % 3 === 0) { fill(edge, x, y + k); fill(edge, x + CELL_W - 1, y + k); }
      if (!open) {
        text('?', x + CELL_W / 2, y + 36, '#3a4468', 14);
        text(w.chapter.split('  ')[0], x + CELL_W / 2, y + 74, '#3a4468', 8);
        return;
      }
      planet(c, x + CELL_W / 2, y + 26, [13, 10, 11, 9, 12, 7, 9, 12, 8, 8, 10, 8][i] ?? 10, w.palette.stamp, i, done);
      text(w.world.toUpperCase(), x + CELL_W / 2, y + 54, here ? ORANGE : CREAM, 8);
      text(w.summitM.toLocaleString('en-GB') + ' m', x + CELL_W / 2, y + 65, '#a7b6d0', 8);
      const s = stars.get(w.id) ?? 0;
      if (done) for (let k = 0; k < 3; k++) star(c, x + CELL_W / 2 - 10 + k * 10, y + 74, k < s ? '#ffdf81' : '#3a4468');
      if (done) { fill(CREAM, x + CELL_W - 15, y + 6, 1, 14); fill(ORANGE, x + CELL_W - 14, y + 6, 8, 5); }
    });
    if (launch) {
      for (let k = 0; k < 200; k++) { fill(ORANGE, 20 + k, 440); fill(ORANGE, 20 + k, 466); }
      for (let k = 0; k < 27; k++) { fill(ORANGE, 20, 440 + k); fill(ORANGE, 219, 440 + k); }
      fill('#101637', 21, 441, 198, 25);
      text('LAUNCH  →  ' + worlds[next].world.toUpperCase(), W / 2, 457, CREAM, 10);
    } else text('TAP A WORLD TO CLIMB IT', W / 2, 457, '#a7b6d0', 8);
    // Canvas text can't wait for a web font: draw again once the font is in.
    const font = '500 8px "Pixelify Sans"';
    if (!document.fonts.check(font)) void document.fonts.load(font).then(() => {
      if (this.shown && document.fonts.check(font)) this.show(worlds, flags, stars, next, launch);
    });
  }
}

/** A lit pixel sphere in the world's colour. Done worlds shine; others are dimmed. */
function planet(c: CanvasRenderingContext2D, x: number, y: number, r: number, tint: string, i: number, done: boolean): void {
  c.globalAlpha = done ? 1 : .7;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const z = Math.sqrt(r * r - dx * dx - dy * dy);
    if (!Number.isFinite(z)) continue;
    const l = (z * .58 - dx * .57 - dy * .65) / r;
    const band = Math.sin(dy * .68 + Math.sin(dx * .4) * .9 + i);
    c.fillStyle = tint;
    if (i === 0 && band + Math.sin(dx * .51) > .7) c.fillStyle = '#77d3ae';
    c.fillRect(x + dx, y + dy, 1, 1);
    c.fillStyle = l < .24 ? '#090e27cd' : l < .54 || band > .78 ? '#11143c55' : l > .92 ? '#fffbe144' : '#0000';
    c.fillRect(x + dx, y + dy, 1, 1);
  }
  c.globalAlpha = 1;
}

/** A five-pixel star. */
function star(c: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  c.fillStyle = color;
  c.fillRect(x - 2, y - 1, 5, 1);
  c.fillRect(x - 1, y - 2, 3, 3);
  c.fillRect(x, y - 3, 1, 1);
  c.fillRect(x - 2, y + 1, 1, 1);
  c.fillRect(x + 2, y + 1, 1, 1);
}
