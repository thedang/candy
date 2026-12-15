import type { DifficultyConfig, DifficultyId, PlayerMode } from '../types';
import { clampHearts, PLAYER_CONSTANTS } from '../entities/PlayerLogic';
import { DEFAULT_POSE_SENSITIVITY, type PoseSensitivity } from '../input/PoseTracker';

export interface PersistedSettings {
  difficulty: DifficultyId;
  playerMode: PlayerMode;
  maxHearts: number;
  muted: boolean;
  sensitivity: PoseSensitivity;
}

const SETTINGS_STORAGE_KEY = 'candy-run-2p:settings';

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export const DIFFICULTY_ORDER: readonly DifficultyId[] = [
  'SLOW',
  'MEDIUM',
  'FAST',
  'TURBO',
  'ROCKET',
  'LIGHTSPEED',
];

export const DIFFICULTY_PRESETS: Record<DifficultyId, DifficultyConfig> = {
  SLOW: {
    id: 'SLOW',
    label: 'Màn 1 • Chậm',
    levelTitle: 'MÀN 1 - LÂU ĐÀI KẸO',
    startSpeed: 10,
    maxSpeed: 14,
    acceleration: 0.05,
    levelLength: 450,
    minWaveGapFactor: 1.25,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Màn 2 • Vừa',
    levelTitle: 'MÀN 2 - THUNG LŨNG KẸO',
    startSpeed: 14,
    maxSpeed: 19,
    acceleration: 0.07,
    levelLength: 600,
    minWaveGapFactor: 1.05,
  },
  FAST: {
    id: 'FAST',
    label: 'Màn 3 • Nhanh',
    levelTitle: 'MÀN 3 - CẦU VỒNG TỐC ĐỘ',
    startSpeed: 18,
    maxSpeed: 24,
    acceleration: 0.09,
    levelLength: 750,
    minWaveGapFactor: 0.95,
  },
  TURBO: {
    id: 'TURBO',
    label: 'Màn 4 • Siêu Tốc ⚡',
    levelTitle: 'MÀN 4 - ĐƯỜNG ĐUA SIÊU TỐC',
    startSpeed: 24,
    maxSpeed: 31,
    acceleration: 0.12,
    levelLength: 950,
    minWaveGapFactor: 0.92,
  },
  ROCKET: {
    id: 'ROCKET',
    label: 'Màn 5 • Tên Lửa 🚀',
    levelTitle: 'MÀN 5 - CAO TỐC TÊN LỬA',
    startSpeed: 30,
    maxSpeed: 38,
    acceleration: 0.15,
    levelLength: 1150,
    minWaveGapFactor: 0.9,
  },
  LIGHTSPEED: {
    id: 'LIGHTSPEED',
    label: 'Màn 6 • Ánh Sáng 🔥',
    levelTitle: 'MÀN 6 - VŨ TRỤ ÁNH SÁNG',
    startSpeed: 37,
    maxSpeed: 46,
    acceleration: 0.18,
    levelLength: 1400,
    minWaveGapFactor: 0.88,
  },
};

export function loadSettings(storage?: Pick<Storage, 'getItem'>): PersistedSettings {
  const defaults: PersistedSettings = {
    difficulty: 'MEDIUM',
    playerMode: 2,
    maxHearts: PLAYER_CONSTANTS.MAX_HEARTS,
    muted: false,
    sensitivity: { ...DEFAULT_POSE_SENSITIVITY },
  };

  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return defaults;

  try {
    const raw = store.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;

    const difficulty: DifficultyId =
      parsed.difficulty && parsed.difficulty in DIFFICULTY_PRESETS ? parsed.difficulty : defaults.difficulty;
    const playerMode: PlayerMode = parsed.playerMode === 1 || parsed.playerMode === 2 ? parsed.playerMode : 2;
    const maxHearts =
      typeof parsed.maxHearts === 'number' && Number.isFinite(parsed.maxHearts)
        ? clampHearts(parsed.maxHearts)
        : defaults.maxHearts;
    const muted = typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted;
    const s = parsed.sensitivity;

    return {
      difficulty,
      playerMode,
      maxHearts,
      muted,
      sensitivity: {
        laneOffset: clampNumber(s?.laneOffset, 0.03, 0.14, DEFAULT_POSE_SENSITIVITY.laneOffset),
        jumpThreshold: clampNumber(s?.jumpThreshold, 0.1, 0.35, DEFAULT_POSE_SENSITIVITY.jumpThreshold),
        duckThreshold: clampNumber(s?.duckThreshold, 0.14, 0.4, DEFAULT_POSE_SENSITIVITY.duckThreshold),
        cooldownMs: clampNumber(s?.cooldownMs, 200, 800, DEFAULT_POSE_SENSITIVITY.cooldownMs),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(
  settings: PersistedSettings,
  storage?: Pick<Storage, 'setItem'>,
): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}
