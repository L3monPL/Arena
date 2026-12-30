import type { RenderView } from '../contracts';
import { cell, classCell, el, textCell } from './dom';
import type { Roster } from './names';
import { S } from './strings';

const TIP_TIME = 5;
/** Lot promu od prawego górnego rogu do lądowiska na planecie. */
const PATH = 'M1660 110C1290 20 930 210 1075 690';

const STARS = Array.from({ length: 90 }, (_, i) => {
  const x = (i * 619) % 1600, y = (i * 353) % 900, r = i % 11 === 0 ? 2.4 : i % 3 === 0 ? 1.5 : 1;
  return `<circle cx="${x}" cy="${y}" r="${r}" opacity="${0.25 + (i % 5) * 0.14}"/>`;
}).join('');

const SCENE = `<defs>
<radialGradient id="da-l-air" gradientUnits="userSpaceOnUse" cx="1180" cy="1180" r="720"><stop offset=".85" stop-color="#35e0ff" stop-opacity=".5"/><stop offset=".91" stop-color="#6f5cff" stop-opacity=".2"/><stop offset="1" stop-color="#6f5cff" stop-opacity="0"/></radialGradient>
<radialGradient id="da-l-land" gradientUnits="userSpaceOnUse" cx="960" cy="760" r="900"><stop stop-color="#7a63b4"/><stop offset=".4" stop-color="#4a3f86"/><stop offset="1" stop-color="#15123a"/></radialGradient>
<clipPath id="da-l-disc"><circle cx="1180" cy="1180" r="620"/></clipPath></defs>
<g fill="#dff4ff">${STARS}</g>
<circle cx="1180" cy="1180" r="720" fill="url(#da-l-air)"/><circle cx="1180" cy="1180" r="620" fill="url(#da-l-land)"/>
<g clip-path="url(#da-l-disc)" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path fill="#2a2747" opacity=".55" d="M540 900L690 790L830 830L900 905L800 1000H520ZM1240 610L1400 570L1560 700L1500 790L1370 745L1290 690ZM1330 850L1480 830L1640 960H1290Z"/>
<g stroke="#2a2458" stroke-width="7" fill="#3b3366"><ellipse cx="905" cy="722" rx="46" ry="20"/><ellipse cx="1230" cy="800" rx="62" ry="28"/><ellipse cx="1010" cy="850" rx="30" ry="13"/><ellipse cx="1180" cy="618" rx="26" ry="8"/></g>
<g stroke="#35e0ff" stroke-width="4"><path d="M690 790L770 772L800 735L872 752M770 772L790 812L850 822"/><path d="M1290 690L1345 672L1400 700L1470 682M1400 700L1420 740"/></g>
<g stroke="#ff4fc8" stroke-width="4"><path d="M930 905L985 880L1060 892L1110 858L1190 868M1060 892L1080 930"/><path d="M1370 745L1420 790L1500 790L1550 830"/></g></g>
<circle cx="1180" cy="1180" r="620" fill="none" stroke="#aef2ff" stroke-width="3" opacity=".75"/>
<g fill="none" stroke="#35e0ff" stroke-width="4"><ellipse cx="1075" cy="700" rx="46" ry="17"/><ellipse class="da-l-ping" cx="1075" cy="700" rx="46" ry="17"/></g>
<path d="${PATH}" fill="none" stroke="#aef2ff" stroke-width="3" stroke-dasharray="3 15" stroke-linecap="round" opacity=".6"/>
<path class="da-l-trail" d="${PATH}" pathLength="1" fill="none" stroke="#ff4fc8" stroke-width="6" stroke-dasharray="1 1"/>
<g class="da-l-ship"><path class="da-l-flame" d="M-50 -11L-104 0L-50 11Z" fill="#ff8a3c"/><path d="M-50 -7L-78 0L-50 7Z" fill="#fff2c9"/>
<path d="M-34 -13L-54 -44H-26L12 -15ZM-34 13L-54 44H-26L12 15Z" fill="#8d9ac4"/><path d="M-54 -44H-26L-22 -40H-51ZM-54 44H-26L-22 40H-51Z" fill="#ff8a3c"/>
<path d="M-52 -15L22 -17Q54 -13 66 0Q54 13 22 17L-52 15Z" fill="#dfe6f2"/><path d="M-52 3H64Q52 13 22 17L-52 15Z" fill="#a9b4d4"/><path d="M26 -10Q46 -8 52 0Q46 5 26 5Z" fill="#12365a"/><path d="M-36 -5H12" stroke="#35e0ff" stroke-width="4"/></g>`;

/** Ekran oczekiwania na mecz: zasłania mapę przez całą fazę `waiting`. */
export function createLoading(root: HTMLElement, leave: () => void) {
  const box = el('div', 'da-load gone', root);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1600 900');
  svg.setAttribute('preserveAspectRatio', 'xMaxYMax slice');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = SCENE;
  box.append(svg);
  const path = svg.querySelector<SVGPathElement>('.da-l-trail')!, ship = svg.querySelector<SVGGElement>('.da-l-ship')!;

  const info = el('div', 'da-l-info', box);
  const title = textCell(el('h2', '', info));
  const count = textCell(el('p', 'da-l-count', info));
  const list = el('ul', '', info);
  const tip = el('p', 'da-l-tip', box);
  const setTip = cell<number>((i) => {
    tip.textContent = S.loading.tips[i]!;
    tip.animate([{ opacity: 0 }, { opacity: 1 }], 350);
  });
  const quit = el('button', 'da-btn da-l-quit', box, S.pause.leave);
  quit.type = 'button';
  quit.addEventListener('click', leave);

  const gone = classCell(box, 'gone');
  let on = false, total = 0, shown = 0, time = 0, first = 0, listed = -1;

  const names = (roster: Roster, selfId: string | null): void => {
    if (roster.version === listed) return;
    listed = roster.version;
    list.replaceChildren();
    for (const r of roster.rows) el('li', r.id === selfId ? 'me' : r.isBot ? 'bot' : '', list, r.name);
  };

  const fly = (k: number): void => {
    const len = path.getTotalLength(), a = path.getPointAtLength(k * len), b = path.getPointAtLength(Math.min(len, k * len + 2)), c = path.getPointAtLength(Math.max(0, k * len - 2));
    const deg = Math.atan2(b.y - c.y, b.x - c.x) * 180 / Math.PI;
    // Im bliżej planety, tym mniejszy prom
    ship.setAttribute('transform', `translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${deg.toFixed(1)}) scale(${(1.5 - k * 1.05).toFixed(3)})`);
    path.style.strokeDashoffset = String(1 - k);
  };
  const show = (v: boolean): void => {
    if (v && !on) {
      total = shown = time = 0;
      first = Math.floor(Math.random() * S.loading.tips.length);
      title(S.loading.joining);
      count('');
      fly(0);
    }
    on = v;
    gone(!v);
  };

  return {
    get open() { return on; },
    show,
    update(view: RenderView, dt: number, roster: Roster): void {
      show(view.phase === 'waiting');
      if (!on) return;
      const alone = view.startCount < 2, left = Math.max(0, view.timeLeft);
      title(alone ? S.loading.alone : S.loading.startsIn(Math.ceil(left)));
      count(S.loading.players(view.startCount));
      names(roster, view.selfId);
      time += dt;
      setTip((first + Math.floor(time / TIP_TIME)) % S.loading.tips.length);
      total = Math.max(total, left);
      const goal = alone || total <= 0 ? 0 : 1 - left / total;
      // Online czas przychodzi skokami ze stanem gry, więc prom go dogania
      shown += (goal - shown) * Math.min(1, dt * 8);
      fly(shown);
    },
  };
}
