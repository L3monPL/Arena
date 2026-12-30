import { Color } from 'three';
import type { PartOpts } from '../geo';

export const HULL = 0xdfe6f2, HULL_DARK = 0x3a4060, TEAL = 0x35e0ff, MAGENTA = 0xff4fc8, ORANGE = 0xff8a3c;

/**
 * Świecąca część: material.ts czyta ujemną metaliczność jako siłę świecenia.
 * Od ok. 1,5 zaczyna łapać ją bloom; więcej niż 3 wypala kolor do bieli. Kolor jest wcześniej nasycany,
 * bo korekcja tonów rozjaśnia go z powrotem do pastelu.
 */
export function glow(c: number, power = 2.2): Pick<PartOpts, 'metal' | 'rough' | 'shade'> & { c: number } {
  const k = new Color(c), m = Math.max(k.r, k.g, k.b);
  k.setRGB((k.r / m) ** 1.9 * m, (k.g / m) ** 1.9 * m, (k.b / m) ** 1.9 * m);
  return { c: k.getHex(), metal: -power * 0.75, rough: 0.5, shade: [1, 1] };
}
