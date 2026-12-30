import type { Look } from './style';
import type { GameEvent, InputCmd, Snapshot } from './types';

export const PROTOCOL_VERSION = 9;
export type ClientMsg =
  | ({ t: 'join'; v: number; name: string } & Look)
  | { t: 'input'; cmds: InputCmd[] }
  | { t: 'ping'; at: number };
export type ServerMsg =
  | { t: 'welcome'; id: string; tickRate: number }
  | { t: 'snap'; s: Snapshot; e: GameEvent[] }
  | { t: 'pong'; at: number }
  | { t: 'error'; code: 'full' | 'version' | 'bad_message' };
