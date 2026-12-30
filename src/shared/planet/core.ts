import { region } from './site';

/** Serce kolonii: pierwotna baza wokół reaktora, 84 x 84 m. */
export const CORE = region('Reaktor', 0, 0, (s) => {
  // Rdzeń kolonii: reaktor na placu, wokół moduły z przejściami na wszystkie strony
  s.box('reactor', 0, 0, 7, 7, 5.5);
  s.habitat(-14, -10);
  s.habitat(-14, 9, -Math.PI / 2);
  s.habitat(12, 12);
  s.box('lab', 13, -11, 10, 8, 5);
  s.pipes(-6, 1.5);
  s.pipes(14, -4.5, Math.PI / 2);
  s.barrier(1, -8.5);
  s.barrier(7.5, 3, Math.PI / 2);
  s.barrier(-3, 8, 0.35);
  s.generator(-8, -3.8);
  s.generator(4.5, 7.6);
  s.pod(-6.4, 14.8);

  // Północ: hangar z lądowiskiem i skład kontenerów
  s.box('hangar', 27, -29, 14, 10, 6.5);
  s.box('rover', 23.5, -13.5, 4.2, 2.4, 2.1, 0.5);
  s.barrier(31, -18.5, -0.4);
  s.barrier(21.5, -20);
  s.generator(32.5, -10.5);
  s.container(-1, -21);
  s.container(5.2, -26.4, Math.PI / 2);
  s.container(-5, -29, 0.25);
  s.container(9.5, -34, 0, 2);
  s.container(12.8, -22, 0.15);
  s.barrier(0, -34.5, Math.PI / 2);
  s.circle('antenna', 15, -29, 1.3, 8);
  s.circle('alienRock', -8, -35.5, 1.5, 2);
  s.circle('crystal', 38, -26.5, 1.1, 2.4);

  // Północny zachód: pole kryształów
  s.circles('crystal', [[-29, -29, 2.2, 4.6], [-22, -25, 1.4, 3], [-35, -23, 1.7, 3.6], [-28.5, -21.5, 1.1, 2.2], [-21, -33.5, 1.6, 3.4],
    [-36.5, -34, 1.3, 2.6], [-14, -28, 1, 2], [-13.5, -20, 1.2, 2.2], [-34, -14.5, 1.3, 2.2]]);
  s.circle('alienRock', -27, -36.5, 1.7, 2.2);
  s.circle('alienRock', -23.5, -17, 1.5, 2);

  // Zachód: stacja przekaźnikowa
  s.circle('antenna', -31, -4, 1.5, 9);
  s.box('habitat', -32, 6, 8, 5, 3.4);
  s.container(-24, -4.5, Math.PI / 2);
  s.pod(-24, 3.5);
  s.barrier(-37.5, -0.5, 0.5);
  s.barrier(-23.5, 13, -0.3);

  // Południowy zachód: rozłamany statek
  s.box('shipWreck', -28, 24, 14, 5, 4.2, 0.4);
  s.box('shipWreck', -15.5, 31.5, 7, 4, 3.4, -0.35);
  s.circle('alienRock', -35, 14.5, 1.4, 1.9);
  s.circle('alienRock', -23, 34, 1.3, 1.8);
  s.circle('crystal', -36.5, 32, 1.2, 2.2);
  s.container(-30, 35.5, -0.5);
  s.barrier(-17.5, 23, 1.1);

  // Południe: drugie lądowisko
  s.box('rover', 5, 24, 4.2, 2.4, 2.1, -0.6);
  s.container(-6.5, 25, Math.PI / 2);
  s.barrier(0.5, 33);
  s.barrier(9, 31, 0.9);
  s.generator(-5.5, 33.5);
  s.pod(3.2, 38);
  s.barrier(2, 18, 0.15);
  s.circle('crystal', 12, 22.5, 1, 2);

  // Południowy wschód: obca dżungla
  s.circles('alienPlant', [[24, 24, 1.1, 4.4], [31, 21, 0.9, 3.6], [29.5, 29.5, 1.2, 4.8], [21, 31.5, 0.9, 3.6], [36, 27, 0.9, 3.4],
    [25.5, 37, 1, 4]]);
  s.circle('alienRock', 17, 26.5, 1.6, 2.1);
  s.circle('alienRock', 35.5, 35, 1.9, 2.5);
  s.circle('alienRock', 26, 17, 1.2, 1.6);
  s.circle('crystal', 15.5, 36, 1.2, 2.2);

  // Wschód: wysunięty magazyn
  s.container(26, 2, Math.PI / 2, 2);
  s.container(32.6, 5.5);
  s.container(33, -3, 0.3);
  s.pipes(22, 8.5);
  s.generator(20, -2.5);
  s.pod(34.5, 13);
  s.barrier(38.7, -5.2, Math.PI / 2);
  s.circle('crystal', 37, -15.5, 1.1, 2.2);

  s.bush([27.5, 25, 2.8], [33, 31, 2.6], [21, 27.5, 2.4], [31, 38, 2.6], [-18, -29.5, 2.6], [-32, -18.5, 2.6], [-38, 11, 2.6], [-20, 18, 2.6],
    [20, 17, 2.4], [-7, -15.5, 2.4], [37.5, -21.5, 2.4], [-9, 37.5, 2.6]);
  s.spawn([-12, -38], [38.5, -8], [39, 18], [10, 38.5], [-17, 38], [-39, 21], [-39, -9], [-20, -13.5], [19, 22], [18, 3], [-8, 20], [20, -38]);
  s.rare([0, 5.2], [27, -21.5], [-26, -26], [-20, 28.5]);
  s.common([0, -5.4], [-14, -4.5], [12, 17], [13, -17.5], [0, -25], [-28, -10], [-26, 8.5], [1.5, 28], [26.5, 29.5], [29.5, 1.5]);
  s.crate([-7.6, -9], [19.5, 11.5], [-20, 5], [29, -14], [-31, -34.5], [-24.1, 30.3], [5, 34], [37, 1]);
  s.pad(27, -15.5, 13);
  s.pad(2, 27.5, 13);
  s.road(-7, -6, 8, -6, 4.5);
  s.road(-7.5, 6.5, 8, 6.5, 4.5);
  s.road(-7.5, -8, -7.5, 21, 4);
  s.road(6, -20, 6, 8, 3.5);
  s.road(8, -6, 27, -9, 3.5);
  s.road(-9, 0, -36, 0.5, 4);
  s.road(2, 7, 2, 22, 4);
  s.road(17, 5.5, 37, 9.5, 3.5);
});
