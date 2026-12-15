import { describe, expect, it } from 'vitest';
import { InputManager } from '../../src/input/InputManager';
import { GameEngine } from '../../src/core/GameEngine';

function advanceSeconds(engine: GameEngine, seconds: number): void {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i++) {
    engine.step(0.05);
  }
}

describe('GameEngine 2P lifecycle', () => {
  it('continues P2 run to VICTORY after P1 loses all 3 hearts', () => {
    const bus = new InputManager();
    const engine = new GameEngine(bus);
    engine.setDifficulty('FAST');
    engine.startMatch(12345);

    engine.p1.takeHit();
    advanceSeconds(engine, 1.6);
    engine.p1.takeHit();
    advanceSeconds(engine, 1.6);
    engine.p1.takeHit();
    expect(engine.p1.posture).toBe('STOPPED');
    expect(engine.state).toBe('PLAYING');

    const p1StoppedDist = engine.p1.distance;

    for (let i = 0; i < 1200 && engine.state === 'PLAYING'; i++) {
      engine.p2.invincibleTimer = 1.0;
      engine.step(0.05);
    }

    expect(engine.p1.distance).toBe(p1StoppedDist);
    expect(engine.p2.posture).toBe('FINISHED');
    expect(engine.state).toBe('VICTORY');
  });

  it('transitions to GAMEOVER when both players lose all 3 hearts', () => {
    const bus = new InputManager();
    const engine = new GameEngine(bus);
    engine.startMatch(7);

    for (const p of [engine.p1, engine.p2]) {
      p.hearts = 1;
      p.invincibleTimer = 0;
      p.takeHit();
    }
    const snap = engine.step(0.016);
    expect(snap.state).toBe('GAMEOVER');
  });

  it('supports 1-player mode with up to 10 hearts and maps both WASD & Arrow inputs to P1', () => {
    const bus = new InputManager();
    const spawnedForP2: number[] = [];
    const engine = new GameEngine(bus, {
      onSpawn: (playerId, desc) => {
        if (playerId === 2) spawnedForP2.push(desc.id);
      },
    });

    engine.setPlayerMode(1);
    engine.setMaxHearts(10);
    engine.startMatch(55);

    const startSnap = engine.getSnapshot();
    expect(startSnap.playerMode).toBe(1);
    expect(startSnap.maxHearts).toBe(10);
    expect(startSnap.p1.hearts).toBe(10);
    expect(spawnedForP2).toHaveLength(0);

    // ArrowRight (emitted as playerId 2) also controls P1 in solo mode
    bus.emit(2, 'MOVE_RIGHT');
    expect(engine.p1.targetLane).toBe(1);

    // P1 losing all hearts ends solo match immediately as GAMEOVER
    engine.p1.hearts = 1;
    engine.p1.invincibleTimer = 0;
    engine.p1.takeHit();
    expect(engine.step(0.016).state).toBe('GAMEOVER');
  });

  it('provides 6 ascending speed tiers including 3 high-speed levels (TURBO, ROCKET, LIGHTSPEED)', () => {
    const bus = new InputManager();
    const engine = new GameEngine(bus);
    const orderedIds = ['SLOW', 'MEDIUM', 'FAST', 'TURBO', 'ROCKET', 'LIGHTSPEED'] as const;

    let prevStart = 0;
    let prevMax = 0;
    for (const id of orderedIds) {
      engine.setDifficulty(id);
      const cfg = engine.getDifficulty();
      expect(cfg.startSpeed).toBeGreaterThan(prevStart);
      expect(cfg.maxSpeed).toBeGreaterThan(prevMax);
      prevStart = cfg.startSpeed;
      prevMax = cfg.maxSpeed;
    }

    expect(prevStart).toBeGreaterThanOrEqual(35);
    expect(engine.getSnapshot().levelTitle).toContain('MÀN 6');
  });
});
