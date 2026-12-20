import { STAGES } from '../fx/Trip';

/**
 * The trip stage, without words: four tiny pips under the altitude, the current
 * one lit. A stage change gives the new pip one short tick, on the beat.
 */
export class StageTick {
  readonly element = document.createElement('div');
  private readonly pips: HTMLElement[] = [];
  private stage = -1;
  private changes = -1;

  constructor(host: HTMLElement) {
    this.element.className = 'stage-tick';
    this.element.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < STAGES.length; i++) {
      const pip = document.createElement('i');
      this.pips.push(pip);
      this.element.append(pip);
    }
    host.append(this.element);
  }

  update(shown: boolean, stage: number, changes: number, vivid: boolean): void {
    this.element.hidden = !shown;
    if (stage !== this.stage) {
      this.stage = stage;
      this.pips.forEach((pip, i) => pip.classList.toggle('lit', i <= stage));
    }
    if (changes !== this.changes) {
      const first = this.changes < 0;
      this.changes = changes;
      if (!first && vivid) this.pips[stage].animate(
        [{ transform: 'scale(2.2)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
    }
  }
}
