import { describe, expect, it } from 'vitest';
import { CandyTrack, wrapSceneryZ } from '../../src/core/Track';
import { computeCameraFov, HORIZON_HILLS } from '../../src/core/SceneManager';

describe('CandyTrack & Camera Framing', () => {
  it('wraps scrolling scenery Z seamlessly within [minZ, maxZ)', () => {
    expect(wrapSceneryZ(16, -80, 15)).toBeCloseTo(-79);
    expect(wrapSceneryZ(-10, -80, 15)).toBeCloseTo(-10);
  });

  it('scrolls P1 and P2 tracks independently so a stopped player track stands still', () => {
    const t1 = new CandyTrack(1, -5.5);
    const t2 = new CandyTrack(2, 5.5);
    const initialT1 = [...t1.stripePositionsZ];
    const initialT2 = [...t2.stripePositionsZ];

    t1.update(0);   // P1 stopped
    t2.update(6.5); // P2 running
    expect(t1.stripePositionsZ).toEqual(initialT1);
    expect(t2.stripePositionsZ).not.toEqual(initialT2);
  });

  it('widens vertical camera FOV on narrower aspect ratios so outer lanes X=+-7.3 stay framed', () => {
    const wideFov = computeCameraFov(16 / 9);
    const narrowFov = computeCameraFov(4 / 3);
    expect(narrowFov).toBeGreaterThan(wideFov);
    expect(wideFov).toBeGreaterThanOrEqual(50);
    expect(narrowFov).toBeLessThanOrEqual(80);
  });

  it('keeps all horizon hills completely outside outer tracks and side trees (|x| - sx >= 13)', () => {
    expect(HORIZON_HILLS.length).toBeGreaterThan(0);
    for (const hill of HORIZON_HILLS) {
      expect(Math.abs(hill.x) - hill.sx).toBeGreaterThanOrEqual(13);
    }
  });
});
