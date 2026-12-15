import type { AABB, InputAction, LaneIndex, PlayerId } from '../types';

export type PlayerPosture = 'RUNNING' | 'JUMPING' | 'DUCKING' | 'STOPPED' | 'FINISHED';

export const PLAYER_CONSTANTS = {
  LANE_WIDTH: 1.8,
  MIN_HEARTS: 1,
  MAX_HEARTS: 3,
  MAX_HEARTS_LIMIT: 10,
  INVINCIBLE_DURATION: 1.5,
  DUCK_DURATION: 0.6,
  JUMP_VELOCITY: 11.5,
  GRAVITY: 30,
  FAST_FALL_VELOCITY: -28,
  LANE_LERP_SPEED: 14,
  CANDY_SCORE: 100,
} as const;

export function clampHearts(value: number): number {
  const rounded = Math.round(value);
  return Math.max(PLAYER_CONSTANTS.MIN_HEARTS, Math.min(PLAYER_CONSTANTS.MAX_HEARTS_LIMIT, rounded));
}

export class PlayerLogic {
  readonly playerId: PlayerId;
  readonly trackCenterX: number;

  targetLane: LaneIndex = 0;
  currentX: number;
  y = 0;
  velocityY = 0;
  maxHearts: number = PLAYER_CONSTANTS.MAX_HEARTS;
  hearts: number = PLAYER_CONSTANTS.MAX_HEARTS;
  score = 0;
  distance = 0;
  invincibleTimer = 0;
  duckTimer = 0;
  posture: PlayerPosture = 'RUNNING';
  private queuedDuckOnLand = false;

  constructor(playerId: PlayerId, trackCenterX: number) {
    this.playerId = playerId;
    this.trackCenterX = trackCenterX;
    this.currentX = trackCenterX;
  }

  reset(maxHearts: number = this.maxHearts): void {
    this.targetLane = 0;
    this.currentX = this.trackCenterX;
    this.y = 0;
    this.velocityY = 0;
    this.maxHearts = clampHearts(maxHearts);
    this.hearts = this.maxHearts;
    this.score = 0;
    this.distance = 0;
    this.invincibleTimer = 0;
    this.duckTimer = 0;
    this.posture = 'RUNNING';
    this.queuedDuckOnLand = false;
  }

  isActive(): boolean {
    return this.posture !== 'STOPPED' && this.posture !== 'FINISHED';
  }

  handleAction(action: InputAction): void {
    if (!this.isActive()) return;

    switch (action) {
      case 'MOVE_LEFT':
        this.targetLane = Math.max(-1, this.targetLane - 1) as LaneIndex;
        break;
      case 'MOVE_RIGHT':
        this.targetLane = Math.min(1, this.targetLane + 1) as LaneIndex;
        break;
      case 'LANE_LEFT':
        this.targetLane = -1;
        break;
      case 'LANE_CENTER':
        this.targetLane = 0;
        break;
      case 'LANE_RIGHT':
        this.targetLane = 1;
        break;
      case 'JUMP':
        if (this.posture === 'RUNNING' || this.posture === 'DUCKING') {
          this.duckTimer = 0;
          this.queuedDuckOnLand = false;
          this.posture = 'JUMPING';
          this.velocityY = PLAYER_CONSTANTS.JUMP_VELOCITY;
        }
        break;
      case 'DUCK':
        if (this.posture === 'JUMPING') {
          this.velocityY = PLAYER_CONSTANTS.FAST_FALL_VELOCITY;
          this.queuedDuckOnLand = true;
        } else if (this.posture === 'RUNNING' || this.posture === 'DUCKING') {
          this.posture = 'DUCKING';
          this.duckTimer = PLAYER_CONSTANTS.DUCK_DURATION;
        }
        break;
    }
  }

  update(dt: number, runSpeed: number, levelLength: number): void {
    if (this.invincibleTimer > 0) {
      this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    }

    if (!this.isActive()) return;

    const targetX = this.trackCenterX + this.targetLane * PLAYER_CONSTANTS.LANE_WIDTH;
    const lerpFactor = Math.min(1, PLAYER_CONSTANTS.LANE_LERP_SPEED * dt);
    this.currentX += (targetX - this.currentX) * lerpFactor;

    if (this.posture === 'JUMPING') {
      this.y += this.velocityY * dt;
      this.velocityY -= PLAYER_CONSTANTS.GRAVITY * dt;
      if (this.y <= 0) {
        this.y = 0;
        this.velocityY = 0;
        if (this.queuedDuckOnLand) {
          this.queuedDuckOnLand = false;
          this.posture = 'DUCKING';
          this.duckTimer = PLAYER_CONSTANTS.DUCK_DURATION;
        } else {
          this.posture = 'RUNNING';
        }
      }
    } else if (this.posture === 'DUCKING') {
      this.duckTimer -= dt;
      if (this.duckTimer <= 0) {
        this.duckTimer = 0;
        this.posture = 'RUNNING';
      }
    }

    this.distance = Math.min(levelLength, this.distance + runSpeed * dt);
    if (this.distance >= levelLength) {
      this.posture = 'FINISHED';
      this.y = 0;
      this.velocityY = 0;
      this.duckTimer = 0;
    }
  }

  takeHit(): boolean {
    if (!this.isActive() || this.invincibleTimer > 0) return false;

    this.hearts = Math.max(0, this.hearts - 1);
    this.invincibleTimer = PLAYER_CONSTANTS.INVINCIBLE_DURATION;
    if (this.hearts === 0) {
      this.posture = 'STOPPED';
      this.y = 0;
      this.velocityY = 0;
      this.duckTimer = 0;
    }
    return true;
  }

  collectCandy(points: number = PLAYER_CONSTANTS.CANDY_SCORE): void {
    if (!this.isActive()) return;
    this.score += points;
  }

  getWorldAABB(): AABB {
    const halfW = 0.35;
    const halfD = 0.3;
    const height = this.posture === 'DUCKING' ? 0.8 : 1.7;
    return {
      minX: this.currentX - halfW,
      maxX: this.currentX + halfW,
      minY: this.y,
      maxY: this.y + height,
      minZ: -halfD,
      maxZ: halfD,
    };
  }
}
