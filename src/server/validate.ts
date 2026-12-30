import { SKIN_COUNT } from '../shared/config';
import type { ClientMsg } from '../shared/protocol';
import { isStyle } from '../shared/style';
import type { InputCmd } from '../shared/types';

export const MAX_CMDS = 10;
export const MAX_NAME = 16;
const MAX_SEQ = 2 ** 31;

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isSkin = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < SKIN_COUNT;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Znaki sterujące, formatujące (np. odwracanie kierunku tekstu), surogaty i separatory wierszy wypadają. */
export function cleanName(raw: string): string {
  const s = raw.slice(0, 200).normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\p{M}{3,}/gu, '').replace(/\s+/gu, ' ').trim();
  return [...s].slice(0, MAX_NAME).join('').trim() || 'Astronauta';
}

function parseCmd(v: unknown): InputCmd | null {
  if (!isDict(v)) return null;
  const { seq, mx, mz, aim, aimDist, fire, heal, reload, interact, dash, bubble, wave, jet, slot } = v;
  if (!isNum(seq) || !Number.isInteger(seq) || seq < 1 || seq > MAX_SEQ) return null;
  if (!isNum(mx) || !isNum(mz) || !isNum(aim) || !isNum(aimDist) || Math.abs(aim) > 1000) return null;
  if (typeof fire !== 'boolean' || typeof heal !== 'boolean' || typeof reload !== 'boolean'
    || typeof interact !== 'boolean' || typeof dash !== 'boolean'
    || typeof bubble !== 'boolean' || typeof wave !== 'boolean' || typeof jet !== 'boolean') return null;
  if (slot !== -1 && slot !== 0 && slot !== 1 && slot !== 2 && slot !== 3) return null;
  return {
    seq, mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1), aim, aimDist: clamp(aimDist, 0, 100),
    fire, heal, reload, interact, dash, bubble, wave, jet, slot,
  };
}

/** Zwraca nowy, sprawdzony obiekt albo null. Nigdy nie rzuca. */
export function parseClientMsg(text: string): ClientMsg | null {
  let v: unknown;
  try { v = JSON.parse(text); } catch { return null; }
  if (!isDict(v)) return null;
  switch (v.t) {
    case 'join':
      if (!isNum(v.v) || typeof v.name !== 'string') return null;
      return { t: 'join', v: v.v, name: cleanName(v.name), ...(isSkin(v.skin) ? { skin: v.skin } : {}), ...(isStyle(v.style) ? { style: v.style } : {}) };
    case 'input': {
      if (!Array.isArray(v.cmds) || v.cmds.length < 1 || v.cmds.length > MAX_CMDS) return null;
      const cmds: InputCmd[] = [];
      for (const raw of v.cmds as unknown[]) {
        const c = parseCmd(raw);
        if (!c) return null;
        cmds.push(c);
      }
      return { t: 'input', cmds };
    }
    case 'ping':
      return isNum(v.at) ? { t: 'ping', at: v.at } : null;
    default:
      return null;
  }
}
