import { link, setDevice } from './link';
import type { Edges } from './state';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

function isField(t: EventTarget | null): boolean {
  return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName));
}

export function createKeyboardMouse(canvas: HTMLCanvasElement, edges: Edges, enabled: () => boolean, signal: AbortSignal) {
  const held = new Set<string>();
  let mouseFire = false;
  let lastWheel = 0;
  let lastTouch = -Infinity;
  let travel = 0;
  const release = (): void => { held.clear(); mouseFire = false; };

  addEventListener('keydown', (e) => {
    if (!enabled() || isField(e.target)) return;
    // Skróty przeglądarki (np. Cmd+R) nie mogą uruchamiać akcji w grze
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const known = e.code in MOVE || ['Space', 'KeyR', 'KeyE', 'KeyG', 'KeyQ', 'KeyC', 'Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code);
    if (!known) return;
    e.preventDefault();
    if (e.repeat) return;
    setDevice('mouse');
    held.add(e.code);
    switch (e.code) {
      case 'Space': edges.dash = true; break;
      case 'KeyR': edges.reload = true; break;
      case 'KeyE': edges.interact = true; break;
      case 'KeyG': edges.wave = true; break;
      case 'KeyC': edges.bubble = true; break;
      case 'Digit1': edges.slot = 0; break;
      case 'Digit2': edges.slot = 1; break;
      case 'Digit3': edges.slot = 2; break;
      case 'Digit4': edges.slot = 3; break;
    }
  }, { signal });
  addEventListener('keyup', (e) => {
    held.delete(e.code);
    // macOS nie wysyła keyup klawiszy puszczonych przy wciśniętym Cmd
    if (e.key === 'Meta') release();
  }, { signal });
  addEventListener('blur', release, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); }, { signal });

  for (const t of ['pointerdown', 'pointerup'] as const)
    addEventListener(t, (e) => { if (e.pointerType === 'touch') lastTouch = performance.now(); }, { signal, capture: true });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    // Przeglądarka dosyła sztuczne ruchy myszy po dotknięciu i zmianie układu; sterowanie przejmuje dopiero prawdziwy ruch
    if (link.device !== 'mouse') {
      if (performance.now() - lastTouch < 800) return;
      travel += Math.min(8, Math.abs(e.movementX) + Math.abs(e.movementY));
      if (travel < 24) return;
    }
    travel = 0;
    setDevice('mouse');
    link.pointer.x = e.clientX;
    link.pointer.y = e.clientY;
  }, { signal });
  // mousedown, nie pointerdown: drugi przycisk przy trzymanym pierwszym nie wywołuje pointerdown
  canvas.addEventListener('mousedown', (e) => {
    if (!enabled() || link.device === 'touch') return;
    e.preventDefault();
    link.pointer.x = e.clientX;
    link.pointer.y = e.clientY;
    if (e.button === 0) { mouseFire = true; edges.fire = true; }
    else if (e.button === 2) edges.wave = true;
  }, { signal });
  addEventListener('mouseup', (e) => { if (e.button === 0) mouseFire = false; }, { signal });
  addEventListener('contextmenu', (e) => { if (!isField(e.target)) e.preventDefault(); }, { signal });
  addEventListener('wheel', (e) => {
    if (!enabled()) return;
    e.preventDefault();
    // Gładzik wysyła dziesiątki zdarzeń na jeden gest
    if (Math.abs(e.deltaY) < 4 || e.timeStamp - lastWheel < 180) return;
    lastWheel = e.timeStamp;
    edges.swap = e.deltaY > 0 ? 1 : -1;
  }, { signal, passive: false });

  return {
    release,
    move(out: { mx: number; mz: number }): void {
      let x = 0;
      let z = 0;
      for (const c of held) {
        const m = MOVE[c];
        if (m) { x += m[0]; z += m[1]; }
      }
      x = Math.sign(x);
      z = Math.sign(z);
      const l = Math.hypot(x, z) || 1;
      out.mx = x / l;
      out.mz = z / l;
    },
    get fire() { return mouseFire; },
    get jet() { return held.has('Space'); },
    get heal() { return held.has('KeyQ'); },
  };
}
