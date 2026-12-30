import { region } from './site';

/** Kryształowy las: najwyższe słupy na mapie, ciąg dalszy małego pola przy bazie. */
export const CRYSTALS = region('Kryształy', -58, -27, (s) => {
  s.circles('crystal', [
    [-57, -29, 3, 7.2], [-66.5, -35, 2.3, 5.4], [-49.5, -36, 1.7, 3.8], [-71, -25, 2.6, 6.2], [-62, -20, 1.9, 4.4], [-51.5, -20, 2.1, 4.8],
    [-74.5, -14, 1.7, 3.8], [-57, -11.5, 1.3, 2.8], [-66.5, -10.5, 1.5, 3.2], [-75, -37, 1.5, 3.4], [-44.5, -27.5, 1.5, 3.4], [-58, -39.5, 1.3, 2.8],
  ]);
  s.circles('alienRock', [[-45, -14, 1.8, 2.4], [-64, -28, 1.4, 1.9], [-69, -17.5, 1.3, 1.8], [-44, -41, 1.6, 2.1]]);
  s.barrier(-51.5, -31, 1.1);
  s.barrier(-57, -16, -0.3);
  s.barrier(-70, -41);
  s.bush([-61, -34, 2.5], [-54, -25, 2.4], [-47, -20.5, 2.4]);
  s.rare([-60.8, -26], [-73.5, -20]);
  s.common([-53.5, -36], [-67.5, -30], [-65.5, -15], [-51, -13]);
  s.crate([-70, -29.3], [-54.5, -40.5], [-47.5, -24]);
  s.spawn([-77, -30]);
});

/** Pole anten: wielki maszt w środku i cztery mniejsze na rogach. */
export const RELAY = region('Przekaźnik', -61, 14, (s) => {
  s.circles('antenna', [[-61, 14, 2.2, 12], [-52, 5, 1.5, 9], [-71, 4, 1.5, 9], [-51, 23.5, 1.5, 9], [-72, 24, 1.5, 9]]);
  s.pipes(-56.4, 14.5);
  s.pipes(-65.6, 14.5);
  s.pipes(-61, 9.4, Math.PI / 2);
  s.habitat(-61, 27.5);
  s.container(-75, 14, Math.PI / 2);
  s.container(-46.5, 13.5, 1.3);
  s.generator(-66, 20.5);
  s.generator(-55, 19);
  s.generator(-67.5, 9);
  s.barrier(-61.5, 0.5);
  s.barrier(-44, 3, 1.2);
  s.barrier(-70, 32, 0.4);
  s.barrier(-51.5, 30.5, -0.5);
  s.pod(-76, -4.5);
  s.circle('alienRock', -57.5, 37, 1.8, 2.4);
  s.circle('alienRock', -44, 27, 1.5, 2);
  s.circle('alienRock', -53, -4, 1.5, 2);
  s.circle('crystal', -72, 38.5, 1.3, 2.8);
  s.bush([-76.5, 29, 2.4], [-47, 36, 2.6], [-67, -3, 2.4]);
  s.rare([-61, 17.5]);
  s.common([-61, 32], [-76, 8], [-48, 18], [-64, 40]);
  s.crate([-58.5, 22.9], [-68, 1.5]);
  s.spawn([-77, 36]);
  s.road(-36, 0.5, -46, 1, 4);
  s.road(-46, 1, -58, 11, 4);
  s.pad(-61, 14, 15);
});
