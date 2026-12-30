import './touch.css';
import { icon, type IconName } from '../ui/icons';
import { S } from '../ui/strings';
import type { AirState } from '../../shared/types';
import { link, setDevice } from './link';
import type { Edges, StickState } from './state';

const RADIUS = 56;
/** Wychylenie prawej gałki, od którego pada strzał; poniżej tylko celowanie. */
const FIRE_AT = 0.62;

interface Stick { zone: HTMLElement; base: HTMLElement; knob: HTMLElement; id: number; ox: number; oy: number; x: number; y: number }

function div(cls: string, parent: HTMLElement): HTMLElement {
  const d = document.createElement('div');
  d.className = cls;
  parent.append(d);
  return d;
}

export function createTouch(root: HTMLElement, edges: Edges, signal: AbortSignal) {
  const layer = div('dt', root);
  layer.hidden = true;
  const out: StickState = { mx: 0, mz: 0, aim: null, fire: false, heal: false, jet: false };
  let heal = false;
  let jet = false;
  let on = false;
  const shown = { med: -1, air: 'ground' as AirState };

  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') { setDevice('touch'); layer.hidden = !on; }
  }, { signal, capture: true });

  const makeStick = (side: 'l' | 'r'): Stick => {
    const zone = div(`dt-zone dt-zone-${side}`, layer);
    const base = div('dt-base', zone);
    const s: Stick = { zone, base, knob: div('dt-knob', base), id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    zone.addEventListener('pointerdown', (e) => {
      if (s.id !== -1) return;
      e.preventDefault();
      s.id = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      // Gałka pojawia się pod palcem, więc nie trzeba na nią patrzeć
      s.ox = e.clientX;
      s.oy = e.clientY;
      const r = zone.getBoundingClientRect();
      base.style.transform = `translate(${s.ox - r.left}px,${s.oy - r.top}px)`;
      base.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== s.id) return;
      const dx = e.clientX - s.ox;
      const dy = e.clientY - s.oy;
      const k = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
      s.x = (dx * k) / RADIUS;
      s.y = (dy * k) / RADIUS;
      s.knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      if (side === 'r') base.classList.toggle('fire', Math.hypot(s.x, s.y) > FIRE_AT);
    });
    const end = (e: PointerEvent): void => { if (e.pointerId === s.id) reset(s); };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    return s;
  };
  const reset = (s: Stick): void => {
    s.id = -1;
    s.x = s.y = 0;
    s.knob.style.transform = '';
    s.base.style.transform = '';
    s.base.classList.remove('on', 'fire');
  };
  const left = makeStick('l');
  const right = makeStick('r');

  const button = (cls: string, ic: IconName, label: string, down: () => void, up?: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `dt-btn dt-${cls}`;
    b.setAttribute('aria-label', label);
    b.append(icon(ic));
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); down(); });
    const off = (): void => { b.classList.remove('on'); up?.(); };
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    layer.append(b);
    return b;
  };
  const dash = button('dash', 'dash', S.controls.dash, () => { edges.dash = jet = true; }, () => { jet = false; });
  const med = button('med', 'medkit', S.controls.heal, () => { heal = true; }, () => { heal = false; });
  const bubble = button('bubble', 'bubble', S.controls.bubble, () => { edges.bubble = true; });
  const wave = button('wave', 'wave', S.controls.wave, () => { edges.wave = true; });
  button('rel', 'reload', S.controls.reload, () => { edges.reload = true; });
  button('swap', 'swap', S.controls.swap, () => { edges.swap = 1; });
  const use = button('use', 'hand', S.controls.interact, () => { edges.interact = true; });
  button('pause', 'pause', S.pause.title, () => { link.onPause?.(); });
  button('list', 'list', S.scores.title, () => { link.onScores?.(true); }, () => { link.onScores?.(false); });

  /** W powietrzu zostają gałki i jeden duży, podpisany przycisk. */
  const setAir = (air: AirState): void => {
    shown.air = air;
    const label = air === 'ground' ? S.controls.dash : S.drop.button[air];
    dash.replaceChildren(icon(air === 'ship' ? 'jump' : air === 'fall' ? 'jet' : 'dash'));
    dash.setAttribute('aria-label', label);
    dash.dataset['l'] = label;
    layer.classList.toggle('air', air !== 'ground');
  };

  const release = (): void => { reset(left); reset(right); heal = jet = false; };
  addEventListener('blur', release, { signal });

  return {
    release,
    show(v: boolean): void { on = v; layer.hidden = !v || link.device !== 'touch'; if (!v) release(); },
    poll(): StickState {
      const active = link.device === 'touch';
      if (layer.hidden === (on && active)) layer.hidden = !(on && active);
      use.classList.toggle('off', !link.canInteract);
      med.classList.toggle('off', link.medkits === 0);
      bubble.classList.toggle('off', !link.bubbleReady);
      wave.classList.toggle('off', !link.waveReady);
      if (shown.air !== link.air) setAir(link.air);
      dash.classList.toggle('off', link.air === 'ship' ? !link.doorsOpen : link.air === 'fall' ? link.fuel <= 0 : !link.dashReady);
      // Zmiana wysokości strefy pod palcem przestawiłaby trzymaną gałkę
      if (left.id === -1) layer.classList.toggle('bigmap', link.bigMap);
      if (shown.med !== link.medkits) med.dataset['n'] = String(shown.med = link.medkits);
      out.mx = left.x;
      out.mz = left.y;
      const len = Math.hypot(right.x, right.y);
      out.aim = len > 0.15 ? { x: right.x, z: right.y } : null;
      out.fire = len > FIRE_AT;
      out.heal = heal;
      out.jet = jet;
      return out;
    },
    dispose(): void { layer.remove(); },
  };
}
