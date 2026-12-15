import type { DifficultyConfig, DifficultyId } from '../types';

export const DIFFICULTY_PRESETS: Record<DifficultyId, DifficultyConfig> = {
  SLOW: {
    id: 'SLOW',
    label: 'Chậm (4-6 tuổi)',
    startSpeed: 9,
    maxSpeed: 12,
    acceleration: 0.04,
    levelLength: 450,
    minWaveGapFactor: 1.25,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Vừa (6-8 tuổi)',
    startSpeed: 12,
    maxSpeed: 16,
    acceleration: 0.06,
    levelLength: 600,
    minWaveGapFactor: 1.0,
  },
  FAST: {
    id: 'FAST',
    label: 'Nhanh (8+ tuổi)',
    startSpeed: 15,
    maxSpeed: 20,
    acceleration: 0.08,
    levelLength: 750,
    minWaveGapFactor: 0.9,
  },
};
