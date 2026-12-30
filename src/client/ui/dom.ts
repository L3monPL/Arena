export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', parent?: Node, text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  parent?.appendChild(n);
  return n;
}

/** Zapisuje do DOM tylko zmiany; porównanie jest dużo tańsze niż unieważnienie stylu. */
export function cell<T>(write: (v: T) => void): (v: T) => void {
  let has = false;
  let last: T;
  return (v) => {
    if (has && Object.is(v, last)) return;
    has = true;
    last = v;
    write(v);
  };
}
export const textCell = (n: HTMLElement) => cell<string | number>((v) => { n.textContent = String(v); });
export const classCell = (n: Element, cls: string) => cell<boolean>((v) => { n.classList.toggle(cls, v); });
export const showCell = (n: HTMLElement) => cell<boolean>((v) => { n.hidden = !v; });
/** Szerokość paska przez scaleX, bez przeliczania układu. */
export const barCell = (n: HTMLElement) => {
  const set = cell<number>((v) => { n.style.transform = `scaleX(${v})`; });
  return (v: number): void => set(Math.round(Math.min(1, Math.max(0, v)) * 500) / 500);
};

/** Jednorazowy błysk; poprzedni przebieg na tym samym elemencie jest zastępowany. */
export function flasher(n: Element, frames: Keyframe[], duration: number, easing = 'ease-out'): () => void {
  let a: Animation | null = null;
  return () => {
    a?.cancel();
    a = n.animate(frames, { duration, easing });
  };
}

/** Położenie w pikselach ekranu przez transform. */
export function place(n: HTMLElement) {
  let lx = NaN;
  let ly = NaN;
  let px = NaN;
  let py = NaN;
  return (x: number, y: number): void => {
    // W ruchu ułamki piksela, bo zaokrąglanie widać jako drganie; w bezruchu pełne piksele, żeby tekst był ostry
    const k = Math.abs(x - px) < 0.02 && Math.abs(y - py) < 0.02 ? 1 : 20;
    px = x;
    py = y;
    const rx = Math.round(x * k) / k;
    const ry = Math.round(y * k) / k;
    if (rx === lx && ry === ly) return;
    lx = rx;
    ly = ry;
    n.style.transform = `translate3d(${rx}px,${ry}px,0)`;
  };
}
