import type { Color } from 'three';
import { BLADE_COLOR_COUNT } from '../../../shared/style';

/** Kolejność jak w S.style.color; pozycja 0 to kolor postaci, a za listą jest tęczowy. */
const HEX = [0x2f74ff, 0x2ff0e0, 0x3dff5a, 0xffd21f, 0xff7a1f, 0xff2a2a, 0xff4fc8, 0xa24dff, 0xdfeaff] as const;
const RAINBOW = BLADE_COLOR_COUNT - 1;

export const setBladeColor = (out: Color, pick: number, own: number): Color => out.setHex(HEX[pick - 1] ?? own);
export const isRainbow = (pick: number): boolean => pick === RAINBOW;
export const rainbow = (out: Color, time: number): Color => out.setHSL((time * 0.35) % 1, 1, 0.55);
