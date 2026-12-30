import { WEAPONS } from '../../shared/config';
import type { KillCause } from '../../shared/types';
import { S } from './strings';

export const causeName = (w: KillCause): string => w === 'storm' ? S.royale.storm : WEAPONS[w].name;
