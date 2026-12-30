import { region } from './site';

/** Kręty wąwóz między bazaltowymi ścianami: trzy wejścia, w środku ciasno i bez drogi ucieczki w bok. */
export const CANYON = region('Wąwóz', -62, -62, (s) => {
  s.circles('alienRock', [
    // Ściana północna, z przerwą w połowie
    [-47.5, -57.5, 3.1, 3.6], [-52, -61, 3, 4.4], [-55.5, -65.5, 3.2, 4], [-58, -71, 2.9, 3.4], [-67, -74, 3, 3.8],
    // Ściana południowa
    [-54, -47.5, 2.8, 3.4], [-59, -49.5, 3.1, 4.2], [-64, -52.5, 3, 4.6], [-68, -56.8, 3.1, 3.8], [-70.5, -62, 2.9, 3.2],
    [-61, -59.5, 1.7, 2.2], [-74.2, -47.5, 2.4, 3], [-48.5, -73.5, 2.6, 3.4], [-43.5, -51, 1.7, 2.3],
  ]);
  s.circles('crystal', [[-63, -66, 1.2, 2.6], [-75.5, -68, 1.3, 2.8], [-50, -54.5, 1, 2]]);
  s.barrier(-68.3, -67.7, 0.6);
  s.barrier(-56, -56.5, 0.9);
  s.barrier(-72, -55);
  s.container(-42, -65.5, 1.3);
  s.bush([-73.5, -73.5, 2.6], [-49, -67.5, 2.6], [-69, -48.5, 2.5]);
  s.rare([-64.8, -62.5], [-59, -54.5]);
  s.common([-49, -51.5], [-62.5, -76], [-76, -58]);
  s.crate([-62.6, -71.7], [-45, -46]);
  s.spawn([-76, -76]);
});

/** Odkrywka w kraterze: wał ze zwału skał, cztery wjazdy, w środku wieża wiertnicza. */
export const MINE = region('Kopalnia', -20, -61, (s) => {
  const [cx, cz, radius] = [-20, -61, 13.6];
  for (let side = 0; side < 4; side++) for (const step of [-1, 0, 1]) {
    const a = side * (Math.PI / 2) + step * 0.29 + 0.12;
    s.circle('alienRock', Math.round((cx + Math.cos(a) * radius) * 10) / 10, Math.round((cz + Math.sin(a) * radius) * 10) / 10, step ? 2 : 2.3, step ? 2.1 : 3);
  }
  s.circle('antenna', cx, cz, 1.7, 10);
  s.pipes(-22.6, -59.5);
  s.pipes(-20, -56.9, Math.PI / 2);
  s.box('rover', -14.5, -64.5, 4.2, 2.4, 2.1, 0.8);
  s.container(-25, -67, 0.5);
  s.generator(-15, -57.5);
  s.circles('crystal', [[-27.5, -56, 1.3, 2.8], [-21.5, -67.5, 1.2, 2.6]]);
  s.container(-35.5, -50, 0.4);
  s.barrier(-9, -48.5, -0.5);
  s.barrier(-36.5, -73.5, 1);
  s.barrier(-21.5, -42);
  s.generator(-5.5, -56.5);
  s.circle('alienRock', -1, -66, 1.6, 2.1);
  s.circle('crystal', -33, -44, 1.1, 2.2);
  s.bush([-38, -57, 2.5], [-8.5, -72.5, 2.6]);
  s.rare([-23, -58]);
  s.common([-16.5, -67.5], [-11, -61.5], [-28, -47.5], [-38, -68]);
  s.crate([-24.2, -63.2], [-31.5, -71]);
  s.spawn([-15, -77.5]);
  s.road(-7, -24, -14, -47, 3.5);
});

/** Port: wielka płyta lądowiska, drugi hangar i terminal. */
export const PORT = region('Lądowisko', 21, -57, (s) => {
  s.box('hangar', 36, -70, 14, 10, 6.5);
  s.habitat(40, -49.5, Math.PI / 2);
  s.box('rover', 17.5, -61, 4.2, 2.4, 2.1, -0.5);
  s.container(6.5, -60.5, Math.PI / 2, 2);
  s.container(3.5, -54, 0.2);
  s.container(11.5, -74, 0.1);
  s.container(19.5, -73.5, -0.15, 2);
  s.barrier(26, -52.5, 0.8);
  s.barrier(12, -51, -0.7);
  s.barrier(22, -45.5);
  s.barrier(26.5, -62, Math.PI / 2);
  s.barrier(35, -57.5);
  s.generator(12, -67.5);
  s.generator(25.5, -68);
  s.generator(31.5, -44);
  s.pod(3.8, -45);
  s.circle('antenna', 5.2, -71, 1.3, 8);
  s.circle('crystal', 43.5, -39, 1.3, 2.6);
  s.bush([44.5, -60, 2.4], [12, -43, 2.4]);
  s.rare([36, -61.5]);
  s.common([22, -57], [8.5, -77], [45.8, -74], [16, -46]);
  s.crate([27.2, -72], [44.8, -66.5], [9.3, -64]);
  s.spawn([2, -77]);
  s.pad(20.5, -57, 21);
  s.road(6, -20, 6, -40, 3.5);
  s.road(6, -40, 14, -48, 3.5);
  s.road(31, -57.5, 36, -64, 5);
});

/** Kampus laboratoriów: trzy kopuły wokół dziedzińca z hodowlą roślin. */
export const LABS = region('Laboratoria', 62, -59, (s) => {
  s.box('lab', 58, -69, 10, 8, 5);
  s.box('lab', 72, -58, 10, 8, 5, Math.PI / 2);
  s.box('lab', 57, -49, 10, 8, 5);
  s.circles('alienPlant', [[59, -58.5, 1.1, 4.4], [64, -56, 0.9, 3.6]]);
  s.circle('generator', 72.5, -70, 1.7, 3.4);
  s.pipes(65.4, -70);
  s.pipes(64.4, -47.5);
  s.generator(70.5, -47.5);
  s.container(49.2, -61, Math.PI / 2);
  s.barrier(53.5, -58.5, Math.PI / 2);
  s.barrier(66.5, -62.5, 0.3);
  s.barrier(48, -42.5, 0.5);
  s.pod(75, -45);
  s.circle('crystal', 49.5, -76, 1.3, 2.8);
  s.circle('alienRock', 58.5, -40.5, 1.7, 2.3);
  s.bush([61, -59, 2.6], [76, -76, 2.6], [67, -42, 2.5]);
  s.rare([63.5, -59.5], [66, -75.5]);
  s.common([58, -63], [57, -43.5], [51, -56], [75, -65.5]);
  s.crate([54.5, -63.2], [66.2, -53.3], [77, -71]);
  s.spawn([76, -39.5]);
  s.road(41, -57.5, 56, -60.5, 4);
  s.road(56, -60.5, 67.5, -58, 5);
  s.road(47, -44, 38, -30, 3.5);
});
