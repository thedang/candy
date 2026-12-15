import { describe, expect, it } from 'vitest';
import { PLAYER_CONSTANTS, PlayerLogic } from '../../src/entities/PlayerLogic';

describe('PlayerLogic', () => {
  it('clamps relative MOVE_LEFT/RIGHT and obeys absolute LANE_* actions with smooth X lerp', () => {
    const p = new PlayerLogic(1, -5.5);
    p.handleAction('MOVE_LEFT');
    p.handleAction('MOVE_LEFT'); // clamped at -1
    expect(p.targetLane).toBe(-1);

    p.update(0.5, 12, 600);
    expect(p.currentX).toBeCloseTo(-5.5 - PLAYER_CONSTANTS.LANE_WIDTH, 1);

    p.handleAction('LANE_RIGHT');
    expect(p.targetLane).toBe(1);
  });

  it('shrinks AABB height to 0.8 during 0.6s DUCKING and restores 1.7 after', () => {
    const p = new PlayerLogic(1, -5.5);
    expect(p.getWorldAABB().maxY).toBeCloseTo(1.7);

    p.handleAction('DUCK');
    expect(p.posture).toBe('DUCKING');
    expect(p.getWorldAABB().maxY).toBeCloseTo(0.8);

    p.update(0.65, 12, 600);
    expect(p.posture).toBe('RUNNING');
    expect(p.getWorldAABB().maxY).toBeCloseTo(1.7);
  });

  it('fast-falls into DUCKING when DUCK pressed mid-jump and cancels DUCKING into JUMPING when JUMP pressed', () => {
    const p = new PlayerLogic(1, -5.5);
    p.handleAction('JUMP');
    p.update(0.15, 12, 600);
    expect(p.y).toBeGreaterThan(0.5);

    p.handleAction('DUCK'); // mid-air cancel -> fast-fall queued duck
    expect(p.velocityY).toBe(PLAYER_CONSTANTS.FAST_FALL_VELOCITY);
    p.update(0.2, 12, 600); // lands
    expect(p.y).toBe(0);
    expect(p.posture).toBe('DUCKING');

    p.handleAction('JUMP'); // cancel duck immediately into jump
    expect(p.posture).toBe('JUMPING');
    expect(p.velocityY).toBe(PLAYER_CONSTANTS.JUMP_VELOCITY);
  });

  it('deducts 1 heart, grants 1.5s invincibility, and stops at 0 hearts', () => {
    const p = new PlayerLogic(2, 5.5);
    expect(p.takeHit()).toBe(true);
    expect(p.hearts).toBe(2);
    expect(p.takeHit()).toBe(false); // blocked by i-frames

    p.update(1.6, 12, 600);
    expect(p.takeHit()).toBe(true);
    p.update(1.6, 12, 600);
    expect(p.takeHit()).toBe(true);
    expect(p.hearts).toBe(0);
    expect(p.posture).toBe('STOPPED');
    expect(p.isActive()).toBe(false);
  });

  it('supports configurable maxHearts clamped between 1 and 10', () => {
    const p = new PlayerLogic(1, -5.5);
    p.reset(10);
    expect(p.hearts).toBe(10);
    expect(p.maxHearts).toBe(10);

    p.reset(99);
    expect(p.hearts).toBe(10);
    expect(p.maxHearts).toBe(10);

    p.reset(0);
    expect(p.hearts).toBe(1);
    expect(p.maxHearts).toBe(1);
  });
});
