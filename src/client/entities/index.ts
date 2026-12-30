import type { CreateEntityLayer } from '../contracts';
import { Entities } from './layer';

export const createEntityLayer: CreateEntityLayer = (scene, map, q) => new Entities(scene, map, q);
