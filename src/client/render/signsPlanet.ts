import { CanvasTexture, SRGBColorSpace } from 'three';

export type MarkId = 'lab' | 'hangar' | 'reactor' | 'm1' | 'm2' | 'm3' | 'm4' | 'hazard' | 'cargoA' | 'cargoB' | 'cargoC' | 'screen' | 'ship' | 'solar';
const W = 1024, H = 512;
/** x, y, szerokość, wysokość w pikselach. */
const LAYOUT: Record<MarkId, readonly [number, number, number, number]> = {
  lab: [0, 0, 340, 100], hangar: [344, 0, 340, 100], reactor: [688, 0, 336, 100],
  m1: [0, 104, 160, 100], m2: [164, 104, 160, 100], m3: [328, 104, 160, 100], m4: [492, 104, 160, 100], ship: [656, 104, 368, 100],
  hazard: [0, 208, 512, 48], screen: [516, 208, 250, 140], solar: [770, 208, 250, 140],
  cargoA: [0, 260, 250, 120], cargoB: [254, 260, 250, 120], cargoC: [0, 384, 250, 120],
};
export function markRect(id: MarkId): readonly [number, number, number, number] {
  const [x, y, w, h] = LAYOUT[id];
  return [(x + 2) / W, 1 - (y + h - 2) / H, (x + w - 2) / W, 1 - (y + 2) / H];
}
const FONT = '"Avenir Next Condensed", "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif';

/** Oznaczenia modułów, pasy ostrzegawcze i ekrany. */
export function createMarkAtlas(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('Brak kontekstu 2D');
  const draw = (id: MarkId, fn: (w: number, h: number) => void): void => {
    const [x, y, w, h] = LAYOUT[id];
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    fn(w, h);
    c.restore();
  };
  const label = (s: string, bg: string, fg: string, bar = fg) => (w: number, h: number): void => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = bar; c.fillRect(0, h - 12, w, 6); c.fillRect(0, 6, w, 6);
    c.fillStyle = fg; c.font = `800 ${h * 0.66}px ${FONT}`; c.letterSpacing = '6px';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(s, w / 2 + 3, h * 0.53, w - 24);
  };
  draw('lab', label('LAB', '#1b2a4a', '#8ff0ff')); draw('hangar', label('HANGAR', '#1b2a4a', '#ffc08a')); draw('reactor', label('REAKTOR', '#1b2a4a', '#8ff0ff'));
  (['m1', 'm2', 'm3', 'm4'] as const).forEach((id, i) => draw(id, label(`M${i + 1}`, '#dfe6f2', '#3a3f63', '#ff8a3c')));
  draw('ship', label('DZ-07', '#c9d2e4', '#43496e', '#ff8a3c'));
  draw('hazard', (w, h) => {
    c.fillStyle = '#ff9a4a'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#2b2d47';
    for (let x = -h; x < w; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + h, 0); c.lineTo(x + h + 32, 0); c.lineTo(x + 32, h); c.fill(); }
  });
  const cargo = (s: string, fg: string) => (w: number, h: number): void => {
    c.fillStyle = '#2f3354'; c.fillRect(0, 0, w, h);
    c.strokeStyle = fg; c.lineWidth = 7; c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = fg; c.font = `800 ${h * 0.55}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, w / 2, h * 0.54, w - 40);
  };
  draw('cargoA', cargo('A-12', '#ffd0a0')); draw('cargoB', cargo('B-05', '#b8f4ff')); draw('cargoC', cargo('C-31', '#ffc0ea'));
  draw('screen', (w, h) => {
    c.fillStyle = '#0f3550'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#5fe6ff'; c.lineWidth = 4; c.beginPath();
    for (let x = 12; x < w - 90; x += 6) c.lineTo(x, h * 0.5 + Math.sin(x * 0.13) * Math.sin(x * 0.031) * 38);
    c.stroke();
    c.fillStyle = '#5fe6ff'; for (let i = 0; i < 5; i++) c.fillRect(w - 72, 18 + i * 22, 14 + ((i * 29) % 44), 10);
  });
  draw('solar', (w, h) => {
    c.fillStyle = '#24407e'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#7fa6e6'; c.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { c.beginPath(); c.moveTo((i * w) / 8, 0); c.lineTo((i * w) / 8, h); c.stroke(); }
    for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(0, (i * h) / 4); c.lineTo(w, (i * h) / 4); c.stroke(); }
  });
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
