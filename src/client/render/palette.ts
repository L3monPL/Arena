/** Kolonia na obcej planecie: biel kadłubów, granat konstrukcji, turkus i magenta świateł. */
export const SPACE_PAL = {
  hull: 0xd3dbea, hullWarm: 0xe2e4ea, hullGrey: 0x98a3c0, frame: 0x4a5078, dark: 0x2b2e4c, metal: 0x6c7498, orange: 0xff8a3c,
  cyan: 0x35e0ff, cyanDim: 0x1fa6c4, pink: 0xff4fc8, amber: 0xffb566, screen: 0x123a55, stem: 0x3f6f86, leaf: 0x2f8f94, scorch: 0x3a3650,
} as const;
export const SPACE_ROCK = [0x4b4478, 0x453f70, 0x564c86, 0x40406f] as const;
/** Barwa kryształu i rośliny; ta sama reguła wybiera poświatę malowaną na ziemi. */
export const isPink = (id: number): boolean => id % 3 === 0;
