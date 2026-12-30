import { region } from './site';

const TURN = Math.PI / 2;

/** Labirynt kontenerów: proste alejki, dużo narożników i zasadzek. */
export const DEPOT = region('Magazyny', 62, -16, (s) => {
  for (const [x, z, rot = 0, levels = 1] of [
    [49.5, -33], [57.5, -33, 0, 2], [74, -33], [66, -31.7, TURN], [66, -26.7, TURN, 2], [50.5, -26, TURN, 2], [58.5, -26.5], [58.5, -24.1, 0, 2], [73.5, -26.5],
    [50, -18.5], [73, -20, 0, 2],
    [52, -6.5, 0, 2], [60, -6.5], [60, -4.1], [74.5, -7.5, TURN], [67.5, -5.5, TURN, 2], [51.5, 0.5], [73, 1.5, 0, 2], [60.5, 2],
  ] as [number, number, number?, (1 | 2)?][]) s.container(x, z, rot, levels);
  s.box('rover', 59.5, -14, 4.2, 2.4, 2.1, 0.12);
  s.barrier(66.5, -17.5, 0.2);
  s.barrier(47.5, -11.5, TURN);
  s.barrier(75.5, -14, TURN);
  s.generator(44.5, -21.5);
  s.generator(66, -11.5);
  s.pod(44.5, 1);
  s.bush([76.5, -37.5, 2.3], [46, -5.5, 2.3]);
  s.rare([62.2, -28.5], [70.9, -3.5]);
  s.common([54, -29.5], [76, -23], [56, -10.5], [64, -1]);
  s.crate([69.3, -23.8], [54.9, -15.5], [56.1, -0.8]);
  s.spawn([44.5, -13]);
  s.road(27, -9, 46, -14, 3.5);
  s.road(46, -14, 78, -14, 6);
});

/** Elektrownia: cztery wielkie zbiorniki połączone rurociągiem. */
export const PLANT = region('Elektrownia', 61, 23, (s) => {
  s.circles('generator', [[56, 17, 2.4, 4.8], [66, 17, 2.4, 4.8], [56, 28, 2.4, 4.8], [66, 28, 2.4, 4.8]]);
  s.pipes(61, 17, 0, 5.4);
  s.pipes(56, 22.5, TURN, 6.3);
  s.habitat(74, 14, TURN);
  s.container(75, 25, TURN);
  s.container(47, 21, 0.3);
  s.generator(49, 12);
  s.generator(49.5, 31.5);
  s.generator(72.5, 32.5);
  s.barrier(61, 32.5);
  s.barrier(61, 11, 0.2);
  s.barrier(70.5, 22.8, TURN);
  s.barrier(44.5, 28.5, 1.1);
  s.circle('alienRock', 66, 37, 1.8, 2.4);
  s.circle('alienRock', 43.5, 14.5, 1.4, 1.9);
  s.circle('crystal', 54.5, 38, 1.3, 2.6);
  s.bush([76, 33.5, 2.4], [49.5, 25.5, 2.4]);
  s.rare([59.5, 23]);
  s.common([66, 8.5], [70.5, 27], [45, 34], [60, 37.5]);
  s.crate([62.5, 25.5], [77.3, 20.7]);
  s.spawn([77, 38]);
  s.road(37, 9.5, 52, 23, 3.5);
  s.pad(61, 22.5, 19);
});
