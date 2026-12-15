import { describe, expect, it } from 'vitest';
import { loadSettings, saveSettings } from '../../src/core/Difficulty';
import { DEFAULT_POSE_SENSITIVITY } from '../../src/input/PoseTracker';

describe('Persisted living-room settings', () => {
  it('falls back to safe kid-friendly defaults on corrupt/missing storage and clamps bounds', () => {
    const empty = loadSettings({ getItem: () => null });
    expect(empty.difficulty).toBe('MEDIUM');
    expect(empty.playerMode).toBe(2);
    expect(empty.maxHearts).toBe(3);
    expect(empty.muted).toBe(false);
    expect(empty.sensitivity).toEqual(DEFAULT_POSE_SENSITIVITY);

    const corrupt = loadSettings({
      getItem: () =>
        '{"difficulty":"INSANE","playerMode":9,"maxHearts":99,"sensitivity":{"laneOffset":-5,"jumpThreshold":2}}',
    });
    expect(corrupt.difficulty).toBe('MEDIUM');
    expect(corrupt.playerMode).toBe(2);
    expect(corrupt.maxHearts).toBe(10);
    expect(corrupt.sensitivity.laneOffset).toBeGreaterThanOrEqual(0.03);
    expect(corrupt.sensitivity.jumpThreshold).toBeLessThanOrEqual(0.35);

    const mem = new Map<string, string>();
    saveSettings(
      { ...empty, difficulty: 'TURBO', playerMode: 1, maxHearts: 8, muted: true },
      { setItem: (k, v) => mem.set(k, v) },
    );
    const roundtrip = loadSettings({ getItem: (k) => mem.get(k) ?? null });
    expect(roundtrip.difficulty).toBe('TURBO');
    expect(roundtrip.playerMode).toBe(1);
    expect(roundtrip.maxHearts).toBe(8);
    expect(roundtrip.muted).toBe(true);
  });
});
