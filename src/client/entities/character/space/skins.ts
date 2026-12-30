export interface SpaceDef {
  suit: number;
  /** Twarde płyty na torsie, barkach i goleniach. */
  plate: number;
  dark: number;
  gloves: number;
  boots: number;
  /** Świecące akcenty kombinezonu. */
  glow: number;
  visor: number;
  coat?: { color: number; trim: number };
  /** Pasy peleryny od dołu do góry. */
  stripes?: number[];
  scarf?: number;
  hair?: number;
  helmet: 'crest' | 'pods' | 'spire' | 'wings' | 'fins' | 'miner' | 'ring' | 'hex';
  shell: number;
  mark: number;
  pack: 'slim' | 'roll' | 'staff' | 'tanks' | 'jets' | 'orb' | 'none';
  /** Kolor ostrza miecza, inny dla każdego skina. */
  blade: number;
}

/** Kolejność jak w BODIES. */
export const SPACE_SKINS: SpaceDef[] = [
  { // Komandor: granatowy płaszcz, kremowy hełm z grzebieniem
    suit: 0x7f8fb4, plate: 0xf0e4c8, dark: 0x2a3350, gloves: 0xd9a845, boots: 0x33416a, glow: 0x35c8ff, visor: 0x3fd0ff,
    coat: { color: 0x2f5fb4, trim: 0xe8b44a }, scarf: 0xe04a34,
    helmet: 'crest', shell: 0xf4e8cc, mark: 0x2f5fb4, pack: 'slim', blade: 0x3f7dff,
  },
  { // Zwiadowczyni: turkusowa peleryna, rudy warkocz, dwie anteny
    suit: 0xe9f0ee, plate: 0x1f9c93, dark: 0x174a4c, gloves: 0xf08a3a, boots: 0x1c6a68, glow: 0xffb04a, visor: 0xffc060,
    stripes: [0xf6d27a, 0x22b0a4, 0x22b0a4, 0x22b0a4, 0xf0f6ee, 0x22b0a4, 0x1a8a84, 0x1a8a84, 0x22b0a4], hair: 0xe0561c,
    helmet: 'pods', shell: 0x23b3a8, mark: 0xf08a3a, pack: 'roll', blade: 0x2ff0e0,
  },
  // Jaśniejszy fiolet, bo grunt planety też jest fioletowy
  { // Widmo: wysoki, smukły, wydłużony hełm i kryształowa laska
    suit: 0x6a5a94, plate: 0xb49ae0, dark: 0x241d38, gloves: 0xd8d0ec, boots: 0x3a3058, glow: 0xb06cff, visor: 0xc58aff,
    coat: { color: 0x7a5cc8, trim: 0xd0b4ff }, scarf: 0xb070ff,
    helmet: 'spire', shell: 0x9478dc, mark: 0xd9a8ff, pack: 'staff', blade: 0xa24dff,
  },
  { // Kapitan: złoty hełm ze skrzydłami i czerwona peleryna ze złotą lamówką
    suit: 0xf3e9d2, plate: 0xf5b52e, dark: 0x4a2a20, gloves: 0xd23c26, boots: 0x7a3420, glow: 0xffd24a, visor: 0x3fe0b0,
    stripes: [0xf5b52e, 0xe0402a, 0xe0402a, 0xe0402a, 0xe0402a, 0xe0402a, 0xe0402a, 0xe0402a, 0xe0402a, 0xf5b52e],
    helmet: 'wings', shell: 0xf2bd4a, mark: 0xe0402a, pack: 'none', blade: 0xffc21f,
  },
  { // Tropicielka: zielony pancerz, płetwy hełmu, blond kucyk
    suit: 0xb9c8a4, plate: 0x5aa83c, dark: 0x22381f, gloves: 0x3f6a30, boots: 0x345228, glow: 0xb8ff4a, visor: 0xf0ff5a,
    coat: { color: 0x5aa83c, trim: 0xe9e2b0 }, hair: 0xf7d468,
    helmet: 'fins', shell: 0x58a83a, mark: 0xf2ecc4, pack: 'jets', blade: 0x3dff5a,
  },
  { // Górnik: krępy, pomarańczowy skafander, butle i reflektor
    suit: 0xf07a2a, plate: 0xe8dcc0, dark: 0x3a3f52, gloves: 0x4f7fb4, boots: 0x4a5268, glow: 0xffe08a, visor: 0x7fd0ff,
    helmet: 'miner', shell: 0xf0a040, mark: 0x4f7fb4, pack: 'tanks', blade: 0xff7a1f,
  },
  { // Magnatka: purpurowy płaszcz i złoty pierścień wokół hełmu
    suit: 0xf3dfe8, plate: 0xf6c04c, dark: 0x4a1838, gloves: 0xf6ead8, boots: 0x7a1c50, glow: 0x3ff0dc, visor: 0x4ff0e0,
    coat: { color: 0xd63484, trim: 0xf6c04c },
    helmet: 'ring', shell: 0xd63484, mark: 0xf6c04c, pack: 'orb', blade: 0xff4fc8,
  },
  { // Łowca nagród: biały płaszcz, czarny sześciokątny hełm z czerwoną krawędzią
    suit: 0x4a4650, plate: 0x2c2a34, dark: 0x1c1a22, gloves: 0x2c2a34, boots: 0x26242c, glow: 0xff3a30, visor: 0xff4a3a,
    coat: { color: 0xe8e4e0, trim: 0xc8281c }, scarf: 0xd8301f,
    helmet: 'hex', shell: 0x2e2b36, mark: 0xff3a30, pack: 'slim', blade: 0xff2a2a,
  },
];
