import { el, flasher, place } from './dom';
import { icon, weaponIcon } from './icons';
import type { KillCause } from '../../shared/types';

const LIFE = 6;
const MAX = 5;

export function createFeed(root: HTMLElement) {
  const box = el('div', 'da-feed', root);
  const live: { n: HTMLElement; t: number }[] = [];
  return {
    clear(): void { box.replaceChildren(); live.length = 0; },
    add(killer: string | null, victim: string, weapon: KillCause, role: 'killer' | 'victim' | ''): void {
      const n = el('div', `da-kill ${role}`, box);
      if (killer !== null) el('span', 'k', n, killer);
      n.append(weaponIcon(weapon));
      if (killer === null && weapon !== 'storm') n.append(icon('skull', 'sq'));
      el('span', 'v', n, victim);
      live.push({ n, t: LIFE });
      if (live.length > MAX) live.shift()!.n.remove();
    },
    update(dt: number): void {
      for (const l of live) l.t -= dt;
      while (live[0] && live[0].t <= 0) live.shift()!.n.remove();
    },
  };
}

/** Krótki napis nad celownikiem po zabójstwie. */
export function createToast(root: HTMLElement, cls = '') {
  const n = el('div', `da-toast ${cls}`, root);
  const pop = flasher(n, [{ opacity: 0, transform: 'scale(1.25)' }, { opacity: 1, transform: 'scale(1)', offset: 0.08 }, { opacity: 1, transform: 'scale(1)', offset: 0.75 }, { opacity: 0, transform: 'scale(1)' }], 1700);
  return (text: string): void => { n.textContent = text; pop(); };
}

const ARCS = 6;
/** Łuki wokół postaci wskazujące, skąd padł strzał. */
export function createHurtArcs(root: HTMLElement) {
  const layer = el('div', 'da-arcs', root);
  const arcs = Array.from({ length: ARCS }, () => {
    const pivot = el('div', '', layer);
    return { pivot, flash: flasher(el('i', '', pivot), [{ opacity: 1 }, { opacity: 0.9, offset: 0.5 }, { opacity: 0 }], 1100) };
  });
  let next = 0;
  let lastAngle = NaN;
  let lastAt = 0;
  return {
    at: place(layer),
    add(angle: number): void {
      const now = performance.now();
      // Osiem śrucin z jednej strony to jeden łuk
      if (now - lastAt < 90 && Math.abs(angle - lastAngle) < 0.3) return;
      lastAngle = angle;
      lastAt = now;
      const a = arcs[next]!;
      next = (next + 1) % ARCS;
      a.pivot.style.transform = `rotate(${angle}rad)`;
      a.flash();
    },
  };
}
