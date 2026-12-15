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
});
