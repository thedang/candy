export type PlayerId = 1 | 2;
export type PlayerMode = 1 | 2;
export type LaneIndex = -1 | 0 | 1;

export type InputAction =
  | 'MOVE_LEFT'
  | 'MOVE_RIGHT'
  | 'LANE_LEFT'
  | 'LANE_CENTER'
  | 'LANE_RIGHT'
  | 'JUMP'
  | 'DUCK';

export interface InputEvent {
  playerId: PlayerId;
  action: InputAction;
}

export type GameState = 'MENU' | 'CALIBRATING' | 'PLAYING' | 'VICTORY' | 'GAMEOVER';

export type DifficultyId = 'SLOW' | 'MEDIUM' | 'FAST' | 'TURBO' | 'ROCKET' | 'LIGHTSPEED';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  levelTitle: string;
  startSpeed: number;
  maxSpeed: number;
  acceleration: number;
  levelLength: number;
  minWaveGapFactor: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export type ObstacleKind = 'LOW_BAR' | 'HIGH_GATE' | 'FULL_BLOCK';
export type CollectibleKind = 'LOLLIPOP' | 'DONUT' | 'STAR';
export type SpawnItemKind = ObstacleKind | CollectibleKind | 'FINISH_CASTLE';
