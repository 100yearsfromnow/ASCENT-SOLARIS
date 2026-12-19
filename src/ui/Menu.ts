import { logo } from './brand';

export interface Choice { label: string; action: () => void; primary?: boolean; note?: string }

/**
 * The title screen over the spinning peak: the logo, the wordmark and a few
 * choices. The first time, the suit boots: its ring draws itself, then the menu.
 */
export class Menu {
  readonly element = document.createElement('div');
  private readonly list = document.createElement('div');
  private readonly line = document.createElement('div');
  private booted = false;

  constructor(container: HTMLElement) {
    this.element.className = 'menu';
    this.element.hidden = true;
    const mark = logo(this.element);
    mark.className = 'menu-logo';
    mark.hidden = false;
    const word = document.createElement('h1');
    word.innerHTML = 'ASCENT <b>//</b> SOLARIS';
    const tag = document.createElement('p');
    tag.className = 'tagline';
    tag.textContent = 'Twelve worlds. One climber. No rope.';
    this.list.className = 'choices';
    this.line.className = 'boot';
    this.element.append(this.line, mark, word, tag, this.list);
    container.appendChild(this.element);
  }

  get open(): boolean { return !this.element.hidden; }

  show(choices: Choice[], foot = ''): void {
    this.list.replaceChildren(...choices.map(c => {
      const b = document.createElement('button');
      b.className = c.primary ? 'choice primary' : 'choice';
      b.textContent = c.label;
      if (c.note) {
        const n = document.createElement('small');
        n.textContent = c.note;
        b.append(n);
      }
      b.onclick = c.action;
      return b;
    }));
    const f = document.createElement('p');
    f.className = 'foot';
    f.textContent = foot;
    this.list.append(f);
    this.element.hidden = false;
    if (this.booted) return;
    // Suit boot: the ring draws, a status line, then the title comes up.
    this.booted = true;
    this.element.classList.add('booting');
    this.line.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40"/></svg><span>SUIT ONLINE  ·  O₂ 100%  ·  GRIP 100%</span>';
    const done = () => this.element.classList.remove('booting');
    setTimeout(done, 1700);
    this.element.addEventListener('pointerdown', done, { once: true });
  }

  hide(): void { this.element.hidden = true; }
}
