import type { KillCause } from '../../shared/types';

const WIDE = '0 0 64 24';
const SQ = '0 0 24 24';
/** Tylko stałe z tego pliku trafiają do innerHTML. */
const ICONS = {
  blaster: [WIDE, '<path d="M16 5h27l3 2.500h7v4h-7L43 14H28l-1.500 2.500h-4L20 22h-8l3.500-9H13V8z"/><path d="M27 8h14M27 11h14" stroke="#0007" stroke-width="1.300"/><rect x="54.500" y="8" width="6" height="3" rx="1.500" fill="#35e0ff"/>'],
  scatter: [WIDE, '<path d="M3 9l8-3h29v11H27l-2 5h-7l2-5h-7l-8 4H3z"/><path d="M41 5l9-2v18l-9-3z"/><path d="M30 6v11M35 6v11" stroke="#0007" stroke-width="1.500"/><circle cx="55" cy="6" r="2" fill="#ff4fc8"/><circle cx="59" cy="12" r="2" fill="#ff4fc8"/><circle cx="55" cy="18" r="2" fill="#ff4fc8"/>'],
  rifle: [WIDE, '<path d="M2 9l9-3h30v2.500h15v4H41V15H29l-2 6h-6l1.500-6H14l-7 5H2z"/><path d="M20 2h13v2.500H20z"/><path d="M17 10.500h20" stroke="#35e0ff" stroke-width="2"/><rect x="57.500" y="9" width="5" height="3" rx="1.500" fill="#35e0ff"/>'],
  lance: [WIDE, '<path d="M2 10l8-2h22v7H20l-2 6h-5l1.500-6L9 17H2z"/><path d="M32 6h28v2.500H32zM32 14.500h28V17H32z"/><path d="M34 11.500h29" stroke="#35e0ff" stroke-width="2.200"/><path d="M42 6v11M52 6v11" stroke="currentColor" stroke-width="2"/>'],
  rotary: [WIDE, '<path d="M4 5h22v12h-8l-2 5h-6l2-5H4z"/><path d="M26 4h30v3H26zM26 9.500h33v3H26zM26 15h30v3H26z"/><path d="M34 3v16M49 3v16" stroke="currentColor" stroke-width="3"/><circle cx="15" cy="11" r="3.600" fill="#ff4fc8"/>'],
  saber: [WIDE, '<rect x="2" y="8.500" width="17" height="7" rx="2"/><path d="M7 8.500v7M11 8.500v7" stroke="#0007" stroke-width="1.600"/><rect x="19" y="6.500" width="2.500" height="11" rx="1"/><rect x="22.500" y="9.500" width="40" height="5" rx="2.500" fill="#35e0ff"/><rect x="24" y="11.200" width="37" height="1.600" rx=".8" fill="#fff"/>'],
  medkit: [SQ, '<path d="M8 2h8v3h2.500A1.500 1.500 0 0 1 20 6.500v14a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 20.500v-14A1.500 1.500 0 0 1 5.500 5H8z"/><path d="M10.500 8.500h3v3.200h3.200v3h-3.200v3.200h-3v-3.200H7.300v-3h3.200z" fill="#ff4fc8"/>'],
  storm: [SQ, '<path d="M14 1L4 13.500h6.500L8.500 23 20 9.500h-7z"/>'],
  stim: [SQ, '<path d="M9 1h6v3H9zM10.800 4h2.400v3h-2.400zM7.500 7h9v12h-9z"/><path d="M9.500 11h5v6h-5z" fill="#35e0ff"/><path d="M11.200 19h1.600v4.500h-1.600z"/>'],
  dash: [SQ, '<path d="M9 4h5l6 8-6 8H9l6-8z"/><path d="M2 7h6M1 12h9M2 17h6" stroke="currentColor" stroke-width="2.2"/>'],
  jump: [SQ, '<path d="M2 1.5h20v3H2z"/><path d="M9.500 7h5v7H20l-8 8.500L4 14h5.500z"/>'],
  jet: [SQ, '<path d="M4 5.500a3.500 3.500 0 0 1 7 0V15H4zM13 5.500a3.500 3.500 0 0 1 7 0V15h-7z"/><path d="M10 7h4v4h-4z"/><path d="M4.800 16.500h5.400l-2.700 7zM13.800 16.500h5.400l-2.700 7z" fill="#ffb35c"/>'],
  reload: [SQ, '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M20.500 2v7h-7z"/>'],
  swap: [SQ, '<path d="M3 8h13V4l6 6H3zM21 16H8v4l-6-6h19z"/>'],
  hand: [SQ, '<path d="M8 12V5.200a1.300 1.300 0 0 1 2.600 0V10h.700V3.300a1.300 1.300 0 0 1 2.600 0V10h.700V4.500a1.300 1.300 0 0 1 2.600 0V11h.700V7.300a1.300 1.300 0 0 1 2.600 0V15c0 5-2.500 7.500-6.500 7.500-3.500 0-5-1.500-6.500-4l-3.300-5.300c-.900-1.600 1.200-2.800 2.300-1.500z"/>'],
  lock: [SQ, '<path d="M7.500 10V7.500a4.500 4.500 0 0 1 9 0V10" fill="none" stroke="currentColor" stroke-width="2.600"/><path d="M4.500 10h15v12h-15z"/>'],
  arrow: [SQ, '<path d="M8 3l10 9-10 9z"/>'],
  pause: [SQ, '<path d="M6 4h4.500v16H6zM13.500 4H18v16h-4.500z"/>'],
  list: [SQ, '<path d="M3 4h18v3.500H3zM3 10.200h18v3.500H3zM3 16.500h18V20H3z"/>'],
  skull: [SQ, '<path d="M12 2c5.500 0 9 3.500 9 8.500 0 3-1.300 4.800-3 6V21H6v-4.500c-1.700-1.200-3-3-3-6C3 5.500 6.500 2 12 2z"/><g fill="#0a1230"><circle cx="8.300" cy="11" r="2.300"/><circle cx="15.700" cy="11" r="2.300"/><path d="M12 13.500l1.300 2.800h-2.600zM9.300 18h1v3h-1zM13.700 18h1v3h-1z"/></g>'],
  shield: [SQ, '<path d="M12 1.500l9 3V12c0 5-3.500 8.500-9 10.500C6.500 20.500 3 17 3 12V4.500z"/>'],
  bubble: [SQ, '<circle cx="12" cy="12" r="10" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><path d="M6 10.500A6.500 6.500 0 0 1 11 5.600" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="9.500" r="2.300"/><path d="M7.500 17.500c0-3 2-4.700 4.500-4.700s4.500 1.700 4.500 4.700z"/>'],
  wave: [SQ, '<circle cx="4" cy="12" r="2.600"/><path d="M8.500 7a7 7 0 0 1 0 10M13 4a11.500 11.500 0 0 1 0 16M17.500 1.500a16 16 0 0 1 0 21" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>'],
  planet: ['0 0 62 52', '<circle cx="31" cy="27" r="16"/><path d="M17 20.500a16 16 0 0 1 28 0z" fill="#fff" opacity=".45"/><path d="M15.500 31C6 35.500 1.500 40 3.200 42.300c2.800 3.700 18.500-.600 34-9.700S62 13.700 59.300 10.300C57.500 8 51 9 43 12.300" fill="none" stroke="#ff4fc8" stroke-width="3" stroke-linecap="round"/><path d="M52 27l1.700 4.300L58 33l-4.300 1.700L52 39l-1.700-4.300L46 33l4.300-1.700zM11 5l1.300 3.200 3.200 1.300-3.200 1.300L11 14l-1.300-3.200L6.500 9.500l3.200-1.300z" fill="#fff"/>'],
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, cls = ''): SVGSVGElement {
  const [box, body] = ICONS[name];
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', box);
  s.setAttribute('fill', 'currentColor');
  s.setAttribute('aria-hidden', 'true');
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = body;
  return s;
}
/** Broń palna ma szeroki rysunek, burza kwadratowy. */
export const weaponIcon = (w: KillCause): SVGSVGElement => icon(w, w === 'storm' ? 'sq' : '');
