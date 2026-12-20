import type { World } from '../worlds/World';

const FIRST = Date.UTC(2026, 11, 19); // the day of Daily Summit #1
const DAY = 864e5;
const MOVES = 20; // a summit push: about the last 20 rows of stones
const KEY = 'solaris:daily:';

type Cell = 'perfect' | 'good' | 'fall';
const SQUARE: Record<Cell, string> = { perfect: '🟨', good: '🟦', fall: '🟥' };

/** What gets kept and shared: the first finish of the day. */
interface Result { grid: string; from: number; time: number; falls: number; gold: number; score?: number }

/**
 * One short climb a day, the same for everyone: the world and the seed for its
 * mountain and route come from the UTC date. The first finish is the result.
 */
export class Daily {
  readonly number: number;
  /** Index of the day's world in the campaign. */
  readonly base: number;
  readonly world: World;
  start = 0;
  time = 0;
  private last = 0;
  private cells: (Cell | undefined)[] = [];
  private result?: Result;

  constructor(worlds: World[], now = Date.now()) {
    this.number = Math.max(1, Math.floor((now - FIRST) / DAY) + 1);
    this.base = (this.number - 1) % worlds.length;
    const w = worlds[this.base];
    this.world = { ...w, terrain: { ...w.terrain, seed: 1 + ((this.number * 7919) % 9973) } };
    try {
      const saved = localStorage.getItem(KEY + this.number);
      if (saved) this.result = JSON.parse(saved);
    } catch { /* Without storage, today's result lasts for the session. */ }
  }

  get done(): boolean {
    return !!this.result;
  }

  /** The first row: the last rest ledge at least MOVES rows below the summit. */
  startStep(last: number, interval: number): number {
    this.last = last;
    this.start = Math.max(0, Math.floor((last - MOVES) / interval) * interval);
    this.cells = Array(last - this.start).fill(undefined);
    this.time = 0;
    return this.start;
  }

  /** Reaching row `step` (where the boots are). Only the first time counts: gold if every move to it was. */
  move(step: number, perfect: boolean): void {
    const i = step - this.start - 1;
    if (i >= 0 && !this.cells[i]) this.cells[i] = perfect ? 'perfect' : 'good';
  }

  /** A fall while climbing toward row `step`. */
  fall(step: number): void {
    const i = step - this.start - 1;
    if (i >= 0 && i < this.cells.length) this.cells[i] = 'fall';
  }

  /** Keep the first finish of the day. */
  finish(summitM: number): void {
    if (this.result) return;
    const cells = this.cells.map((c) => c ?? 'good');
    const rows: string[] = [];
    for (let i = 0; i < cells.length; i += 10) rows.push(cells.slice(i, i + 10).map((c) => SQUARE[c]).join(''));
    this.result = {
      grid: rows.join('\n'),
      from: Math.round((summitM * this.start) / this.last),
      time: Math.round(this.time),
      falls: cells.filter((c) => c === 'fall').length,
      gold: Math.round((100 * cells.filter((c) => c === 'perfect').length) / Math.max(1, cells.length)),
    };
    try { localStorage.setItem(KEY + this.number, JSON.stringify(this.result)); } catch { /* session only */ }
  }

  /** The result on screen: the grid and a line of stats. */
  /** Today's score: the best of the day is kept with the result. */
  score(points: number): void {
    if (!this.result) return;
    this.result.score = Math.max(this.result.score ?? 0, points);
    try { localStorage.setItem(KEY + this.number, JSON.stringify(this.result)); } catch { /* session only */ }
  }

  summary(): string {
    const r = this.result!;
    const falls = r.falls === 1 ? '1 fall' : r.falls + ' falls';
    return r.grid + '\n' + clock(r.time) + '  ·  ' + falls + '  ·  ' + r.gold + '% gold' +
      (r.score !== undefined ? '\nToday\'s best  ·  ' + r.score.toLocaleString('en-GB') : '');
  }

  /** The text to share, with a link straight to today's climb. */
  shareText(): string {
    const r = this.result!;
    const url = location.origin + location.pathname + '#daily';
    return 'ASCENT // SOLARIS  ·  Daily Summit #' + this.number + '\n' +
      this.world.peak + '  ' + r.from.toLocaleString('en-GB') + ' → ' + this.world.summitM.toLocaleString('en-GB') + ' m\n' +
      this.summary() + '\n' + url;
  }

  /** Time until the next Daily Summit, e.g. "5h 12m". */
  static nextIn(now = Date.now()): string {
    const left = DAY - ((now - FIRST) % DAY + DAY) % DAY;
    const h = Math.floor(left / 36e5), m = Math.floor((left % 36e5) / 6e4);
    return (h ? h + 'h ' : '') + m + 'm';
  }
}

function clock(seconds: number): string {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

/** Share with the phone's share sheet, or copy to the clipboard. Resolves true if copied. */
export async function share(text: string): Promise<boolean> {
  if (navigator.share) {
    try { await navigator.share({ text }); return false; } catch { /* cancelled: fall back to copying */ }
  }
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
