const KEY = 'solaris:photosensitivity';

/**
 * A one-time photosensitivity notice on first launch. The trip builds slowly and
 * never flashes the whole screen more than three times a second, but it does
 * pulse and invert colours.
 */
export function photosensitivityNotice(host: HTMLElement): void {
  try { if (localStorage.getItem(KEY)) return; } catch { /* private browsing: show it each launch */ }
  const box = document.createElement('div');
  box.className = 'comfort';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Photosensitivity warning');
  const text = document.createElement('p');
  text.textContent = 'Photosensitivity warning. This game uses pulsing colours, screen distortion and brief colour inversions that may affect people with photosensitive epilepsy. Turn on Reduce Motion to calm them.';
  const ok = document.createElement('button');
  ok.textContent = 'Continue';
  ok.onclick = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* keep in memory */ }
    box.remove();
  };
  box.append(text, ok);
  host.append(box);
  ok.focus();
}
