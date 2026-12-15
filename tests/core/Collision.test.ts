import { describe, expect, it } from 'vitest';
import { intersectsAABB } from '../../src/core/Collision';

describe('intersectsAABB', () => {
  it('detects 3D box overlap and rejects separated boxes on any axis', () => {
    const a = { minX: -1, maxX: 1, minY: 0, maxY: 2, minZ: -1, maxZ: 1 };
    expect(intersectsAABB(a, { minX: 0.5, maxX: 2, minY: 1, maxY: 3, minZ: -0.5, maxZ: 0.5 })).toBe(true);
    expect(intersectsAABB(a, { minX: -1, maxX: 1, minY: 2.05, maxY: 3, minZ: -1, maxZ: 1 })).toBe(false);
    expect(intersectsAABB(a, { minX: 1.1, maxX: 2, minY: 0, maxY: 2, minZ: -1, maxZ: 1 })).toBe(false);
  });
});
