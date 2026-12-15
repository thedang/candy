import { describe, expect, it } from 'vitest';
import { WavePlanner } from '../../src/core/Spawner';
import { computeEntityAABB } from '../../src/entities/TrackEntities';

describe('WavePlanner & Entity Hitboxes', () => {
  it('produces identical waves for P1 and P2 given the same seed and ends with FINISH_CASTLE', () => {
    const p1 = new WavePlanner(4242, 300);
    const p2 = new WavePlanner(4242, 300);
    const w1 = p1.nextWavesUpTo(320, 12);
    const w2 = p2.nextWavesUpTo(320, 12);

    expect(w1).toEqual(w2);
    expect(w1.at(-1)?.kind).toBe('FINISH_CASTLE');
    expect(w1.at(-1)?.spawnDistance).toBe(300);
  });

  it('ensures consecutive waves keep at least one reachable survivable lane within 1 lane step and safe Z gap', () => {
    const planner = new WavePlanner(99, 1500);
    const items = planner.nextWavesUpTo(1500, 15);
    const obstacleWaves = new Map<number, typeof items>();
    for (const item of items) {
      if (item.kind === 'LOW_BAR' || item.kind === 'HIGH_GATE' || item.kind === 'FULL_BLOCK') {
        const list = obstacleWaves.get(item.waveIndex) ?? [];
        list.push(item);
        obstacleWaves.set(item.waveIndex, list);
      }
    }

    let prevPassable: number[] = [-1, 0, 1];
    let prevDist = 0;
    for (const [, wave] of obstacleWaves) {
      const dist = wave[0].spawnDistance;
      if (prevDist > 0) expect(dist - prevDist).toBeGreaterThanOrEqual(15 * 1.15 - 0.01);

      const fullBlocked = new Set(wave.filter((x) => x.kind === 'FULL_BLOCK').map((x) => x.lane));
      const passable = ([-1, 0, 1] as const).filter((lane) => !fullBlocked.has(lane));
      expect(passable.length).toBeGreaterThanOrEqual(1);
      const reachable = passable.some((lane) => prevPassable.some((prev) => Math.abs(lane - prev) <= 1));
      expect(reachable).toBe(true);

      prevPassable = passable;
      prevDist = dist;
    }
  });

  it('aligns obstacle AABB clearances with jump peak (2.2m) and duck height (0.8m)', () => {
    const low = computeEntityAABB('LOW_BAR', 0, 0, 0);
    const high = computeEntityAABB('HIGH_GATE', 0, 0, 0);
    const block = computeEntityAABB('FULL_BLOCK', 0, 0, 0);

    expect(low.maxY).toBeLessThanOrEqual(0.85);
    expect(high.minY).toBeGreaterThanOrEqual(1.0);
    expect(block.maxY).toBeGreaterThanOrEqual(2.5);
  });
});
