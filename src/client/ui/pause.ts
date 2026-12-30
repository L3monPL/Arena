import type { Settings } from '../contracts';
import { el, showCell } from './dom';
import { settingsForm } from './settings';
import { S } from './strings';

export function createPause(root: HTMLElement, settings: Settings, changed: () => void, leave: () => void, restart: () => void) {
  const box = el('div', 'da-pause', root);
  box.hidden = true;
  const card = el('div', 'da-card', box);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', S.pause.title);
  const title = el('h2', '', card, S.pause.title);
  el('p', 'da-note', card, S.pause.note);
  const main = el('div', 'da-stack', card);
  const sub = el('div', 'da-stack', card);
  const btn = (parent: HTMLElement, text: string, cls: string, fn: () => void): HTMLButtonElement => {
    const b = el('button', cls, parent, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  };
  const page = (settingsOpen: boolean): void => {
    main.hidden = settingsOpen;
    sub.hidden = !settingsOpen;
    title.textContent = settingsOpen ? S.settings.title : S.pause.title;
  };
  const sf = settingsForm(settings, changed);
  const close = (): void => {
    box.hidden = true;
    // Fokus na ukrytym przycisku łapałby Spację zamiast uniku
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const resume = btn(main, S.pause.resume, 'da-play', close);
  btn(main, S.pause.settings, 'da-btn', () => { sf.refresh(); page(true); });
  const again = btn(main, S.pause.restart, 'da-btn', () => { close(); restart(); });
  again.hidden = true;
  btn(main, S.pause.leave, 'da-btn', () => { close(); leave(); });
  sub.append(sf.root);
  btn(sub, S.pause.back, 'da-btn', () => { page(false); resume.focus(); });

  return {
    /** „Nowa gra” ma sens tylko dla tego, kto już odpadł. */
    canRestart: showCell(again),
    get open() { return !box.hidden; },
    toggle(): void {
      if (!box.hidden) return close();
      page(false);
      box.hidden = false;
      resume.focus();
    },
    close,
  };
}
