import { describe, expect, it } from 'vitest';
import { MATCH, PLAYER } from '../src/shared/config';
import { PLANET as MAP } from '../src/shared/mapPlanet';
import { pushOut } from '../src/shared/movement';
import { match, shrink } from './sim-helpers';

describe('burza', () => {
  it('dla wielu ziaren każde koło mieści się w poprzednim, a jego środek jest w wolnym miejscu mapy', () => {
    const ticks = MATCH.stages.reduce((s, d) => s + d.wait + d.shrink, 0) * 30 + 30;
    for (let seed = 1; seed <= 25; seed++) {
      const { sim, world, get } = match(['a', 'b'], MAP, seed);
      let stages = 0, free = false, target = { x: NaN, z: NaN }, prev = { x: 0, z: 0, r: MATCH.startRadius as number };
      for (let i = 0; i < ticks; i++) {
        // Nieśmiertelni, żeby mecz dotrwał do ostatniego koła.
        get('a').hp = get('b').hp = PLAYER.maxHp;
        sim.step();
        for (const e of sim.drainEvents()) if (e.t === 'zone' && !e.shrinking) stages++;
        const z = world.zone;
        if (!z) throw new Error('brak burzy');
        // Zwykły warunek zamiast expect: sprawdzeń są setki tysięcy.
        const inside = Math.hypot(z.x - prev.x, z.z - prev.z) + z.r <= prev.r + 1e-6
          && Math.hypot(z.nextX - z.x, z.nextZ - z.z) + z.nextR <= z.r + 1e-6;
        // Cel zmienia się tylko z etapem, a przegląd całej mapy co tick trwał dłużej niż sama symulacja
        if (z.nextX !== target.x || z.nextZ !== target.z) {
          target = { x: z.nextX, z: z.nextZ };
          free = Math.max(Math.abs(z.nextX), Math.abs(z.nextZ)) <= MAP.half - PLAYER.radius
            && !MAP.obstacles.some((o) => pushOut(z.nextX, z.nextZ, PLAYER.radius, o));
        }
        if (!inside || !free) throw new Error(`złe koło, ziarno ${seed}: ${JSON.stringify(z)}`);
        prev = { x: z.x, z: z.z, r: z.r };
      }
      expect(stages).toBe(MATCH.stages.length - 1);
      expect(world.zone).toMatchObject({ r: 0, timeLeft: 0, shrinking: false });
    }
  }, 30_000);

  it('rani co sekundę z pominięciem pancerza i tarczy, a śmierć nie jest niczyją zasługą', () => {
    const g = match(['a', 'b', 'c']), a = g.get('a');
    shrink(g);
    Object.assign(a, { x: 41, z: 41, armor: 50, shieldT: 9 });
    const { dps } = MATCH.stages[0];
    expect(g.run(30).filter((e) => e.t === 'stormHit')).toMatchObject([{ target: 'a', damage: dps }]);
    expect([a.hp, a.armor]).toEqual([PLAYER.maxHp - dps, 50]);
    a.hp = 1;
    expect(g.run(30)).toContainEqual(expect.objectContaining({ t: 'kill', by: null, target: 'a', weapon: 'storm' }));
  });
});
