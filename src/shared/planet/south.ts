import { region } from './site';

const TURN = Math.PI / 2;

/** Wielki wrak: rozerwany kadłub na końcu bruzdy, części rozrzucone dookoła. */
export const WRECK = region('Wrak', -52, 57, (s) => {
  s.box('shipWreck', -50, 58, 22, 7.5, 5.8, 0.45);
  s.box('shipWreck', -69, 46.5, 9, 6, 4.6, 0.3);
  s.box('shipWreck', -30, 72, 8, 5, 3.8, -0.6);
  s.container(-44, 73, 0.3);
  s.container(-61, 65.5, -0.7);
  s.container(-37, 51, 0.9);
  s.barrier(-57, 46, 0.4);
  s.barrier(-28.5, 58, 1.2);
  s.barrier(-70.5, 56, 1);
  s.barrier(-51, 69.5, 0.5);
  s.pod(-25, 65);
  s.circles('alienRock', [[-73, 64, 1.9, 2.5], [-67, 73.5, 2.1, 2.8], [-46, 44.5, 1.7, 2.3], [-28, 47.5, 1.7, 2.2], [-35.5, 62.5, 1.5, 2]]);
  s.circles('crystal', [[-75.5, 74, 1.3, 2.8], [-54.5, 75, 1.4, 3]]);
  s.generator(-61.5, 56.5);
  s.bush([-75.5, 57, 2.5], [-37, 68, 2.5], [-31, 53, 2.4], [-59, 72, 2.4]);
  s.rare([-63.5, 52], [-47.3, 64.2]);
  s.common([-50, 49.5], [-66.5, 60], [-38, 76], [-33, 65.5]);
  s.crate([-67.5, 66], [-41, 56.2], [-25, 53]);
  s.spawn([-77, 78]);
});

/** Osiedle: dwa rzędy modułów mieszkalnych przy ulicy i placyk w środku. */
export const TOWN = region('Osiedle', 2, 59, (s) => {
  for (const [x, z, rot = 0] of [[-7, 48], [-7, 58.5], [-7, 70], [11, 48], [11, 70], [22.5, 58, TURN], [-18, 64, TURN]] as [number, number, number?][]) s.habitat(x, z, rot);
  s.box('rover', 2, 47, 4.2, 2.4, 2.1, 1.35);
  s.pod(11.5, 57);
  s.pod(24, 48);
  s.generator(16, 62.5);
  s.generator(-14.5, 53.5);
  s.generator(2, 75.5);
  s.barrier(1.5, 53.5);
  s.barrier(0, 64.3, 0.3);
  s.barrier(6, 63, TURN);
  s.barrier(-13, 45, 0.4);
  s.container(22.5, 69.5, 0.2);
  s.circle('alienRock', -17, 74.5, 1.6, 2.1);
  s.circle('crystal', 29, 63.5, 1.2, 2.4);
  s.bush([-16.5, 48.5, 2.4], [17, 75.5, 2.5], [17.5, 52.5, 2.3]);
  s.rare([2.5, 59]);
  s.common([-7, 53.5], [11, 65.5], [-12.5, 76], [26.8, 54.5]);
  s.crate([-3.5, 65.4], [15, 57.5], [5.5, 52.2]);
  s.spawn([5, 77.5]);
  s.road(2, 40.5, 2, 77, 4.5);
  s.road(4, 58.5, 19, 58.5, 4);
  s.pad(2, 58.5, 11);
});

/** Gęsta dżungla: najwięcej krzaków, słaba widoczność, w środku rozbita kapsuła. */
export const JUNGLE = region('Dżungla', 57, 60, (s) => {
  s.circles('alienPlant', [[46, 49, 1.3, 5.2], [57.5, 47.5, 1.1, 4.4], [70, 49, 1.3, 5.2], [38, 57, 1.1, 4.4], [52, 57.5, 1.4, 5.6], [64, 58, 1.2, 4.8],
    [75, 60.5, 1.1, 4.4], [44.5, 67, 1.3, 5.2], [57, 69.5, 1.4, 5.6], [68, 69, 1.2, 4.8], [35.5, 70, 1.1, 4.4], [50, 75.5, 1, 4], [75.5, 74, 1.2, 4.8]]);
  s.circles('alienRock', [[63.5, 51.5, 1.8, 2.4], [44, 58.5, 1.7, 2.3], [70, 62.5, 1.7, 2.3], [38.5, 48, 1.7, 2.2], [63.5, 75, 1.6, 2.1]]);
  s.circles('crystal', [[51, 67, 1.2, 2.6], [76, 43, 1.3, 2.6]]);
  s.pod(58.5, 62.5);
  s.barrier(48.5, 43.5, 0.5);
  s.barrier(66, 43);
  s.barrier(39.5, 75, -0.4);
  s.bush([49, 53, 2.8], [59.5, 56.5, 2.6], [67, 54, 2.5], [41, 62.5, 2.7], [54, 63, 2.5], [63, 65.5, 2.7], [73.5, 67, 2.6], [47.5, 71.5, 2.6]);
  s.rare([56, 60.5], [72, 55.5]);
  s.common([42, 53], [48, 62.5], [66.5, 64.5], [40, 70.5], [70, 75.5]);
  s.crate([54.5, 53.5], [68, 58.5], [54, 74]);
  s.spawn([30, 78], [77.5, 77.5]);
});
