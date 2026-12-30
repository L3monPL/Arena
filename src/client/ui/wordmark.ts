import { S } from './strings';

/** Litery z grubej kreski o ściętych rogach. Bez pobierania fontu i tak samo na każdym systemie. */
const W = 62;
const STROKE = 15;
/** Osie kresek w polu 62 × 100, z marginesem na grubość. */
const LETTERS: Record<string, string> = {
  D: 'M8 8H40L54 22V78L40 92H8M8 34V92',
  U: 'M8 0V78L22 92H40L54 78V0',
  S: 'M54 8H22L8 22V36L22 50H40L54 64V78L40 92H8',
  T: 'M0 8H62M31 26V100',
  A: 'M8 100V26L26 8H36L54 26V100M22 64H54',
  R: 'M8 100V34M8 8H40L54 22V42L42 54H22M36 54L54 76V100',
  E: 'M56 8H22L8 22V78L22 92H56M24 50H48',
  N: 'M8 100V8H16L46 92H54V0',
};

export function wordmark(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('preserveAspectRatio', 'xMinYMid meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', S.title);
  svg.setAttribute('class', 'da-wordmark');
  const words = S.title.toUpperCase().split(' ');
  const gap = 9;
  const width = Math.max(...words.map((w) => w.length * (W + gap) - gap));
  let d = '';
  words.forEach((word, row) => {
    const n = word.length;
    // Krótsze słowo ma szersze litery, więc oba wiersze równają do obu krawędzi
    const k = (width - gap * (n - 1)) / (n * W);
    [...word].forEach((ch, i) => {
      if (LETTERS[ch]) d += `<path transform="translate(${i * (W * k + gap)},${row * 116}) scale(${k},1)" d="${LETTERS[ch]}"/>`;
    });
  });
  svg.setAttribute('viewBox', `-4 -4 ${width + 8} ${words.length * 116}`);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'url(#da-logo)');
  svg.setAttribute('stroke-width', String(STROKE));
  // Gradient liczy się w układzie litery, więc każdy wiersz przechodzi od bieli do turkusu. Orbita ma ciemny odstęp, żeby przecinała napis.
  const h = words.length * 116, orbit = `M${width + 2} 8C${width * 0.9} ${h * 0.44} ${width * 0.42} ${h * 0.6} 0 ${h * 0.5}`;
  svg.innerHTML = `<linearGradient id="da-logo" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset=".3" stop-color="#fff"/><stop offset="1" stop-color="#35e0ff"/></linearGradient>${d}
<path d="${orbit}" stroke="#0a0d28" stroke-width="13"/><path d="${orbit}" stroke="#ff4fc8" stroke-width="4.5" stroke-linecap="round"/><circle cx="${width + 2}" cy="8" r="9" fill="#ff4fc8" stroke="#0a0d28" stroke-width="5"/>`;
  return svg;
}
