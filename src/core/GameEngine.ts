import type { DifficultyConfig, DifficultyId, GameState, PlayerId, PlayerMode } from '../types';
import { InputManager } from '../input/InputManager';
import { clampHearts, PLAYER_CONSTANTS, PlayerLogic, type PlayerPosture } from '../entities/PlayerLogic';
import { computeEntityAABB, isCollectibleKind, isObstacleKind } from '../entities/TrackEntities';
import { DIFFICULTY_PRESETS } from './Difficulty';
import { intersectsAABB } from './Collision';
import { WavePlanner, type SpawnDescriptor } from './Spawner';

export interface GameHooks {
  onSpawn?: (playerId: PlayerId, desc: SpawnDescriptor, playerDistance: number) => void;
  onDespawn?: (playerId: PlayerId, id: number) => void;
  onResetEntities?: () => void;
  onCandy?: (playerId: PlayerId, score: number) => void;
  onHit?: (playerId: PlayerId, heartsLeft: number) => void;
  onJump?: (playerId: PlayerId) => void;
  onDuck?: (playerId: PlayerId) => void;
  onPlayerFinish?: (playerId: PlayerId) => void;
  onStateChange?: (state: GameState) => void;
}

export interface PlayerHudState {
  hearts: number;
  score: number;
  candies: number;
  progress: number;
  posture: PlayerPosture;
}

export interface HudSnapshot {
  state: GameState;
  levelTitle: string;
  difficulty: DifficultyId;
  playerMode: PlayerMode;
  maxHearts: number;
  p1: PlayerHudState;
  p2: PlayerHudState;
  countdownSeconds: number;
}

interface TrackSimState {
  player: PlayerLogic;
  planner: WavePlanner;
  items: Map<number, SpawnDescriptor>;
  candies: number;
  prevDistance: number;
  notifiedFinish: boolean;
}

const SPAWN_LOOKAHEAD = 105;
const DESPAWN_BEHIND = 12;

export class GameEngine {
  state: GameState = 'MENU';
  readonly p1 = new PlayerLogic(1, -5.5);
  readonly p2 = new PlayerLogic(2, 5.5);

  private readonly hooks: GameHooks;
  private readonly unsubInput: () => void;
  private difficulty: DifficultyConfig = DIFFICULTY_PRESETS.MEDIUM;
  private playerMode: PlayerMode = 2;
  private maxHearts: number = PLAYER_CONSTANTS.MAX_HEARTS;
  private currentSpeed = DIFFICULTY_PRESETS.MEDIUM.startSpeed;
  private countdownSeconds = 0;
  private pendingSeed: number | undefined;
  private sim1: TrackSimState;
  private sim2: TrackSimState;

  constructor(inputManager: InputManager, hooks: GameHooks = {}) {
    this.hooks = hooks;
    this.sim1 = this.createSim(this.p1, 1);
    this.sim2 = this.createSim(this.p2, 1);

    this.unsubInput = inputManager.on((ev) => {
      if (this.state !== 'PLAYING') return;
      const effectivePlayerId: PlayerId = this.playerMode === 1 ? 1 : ev.playerId;
      const target = effectivePlayerId === 1 ? this.p1 : this.p2;
      const prevPosture = target.posture;
      target.handleAction(ev.action);
      if (ev.action === 'JUMP' && prevPosture !== 'JUMPING' && target.posture === 'JUMPING') {
        this.hooks.onJump?.(effectivePlayerId);
      } else if (ev.action === 'DUCK' && target.posture === 'DUCKING') {
        this.hooks.onDuck?.(effectivePlayerId);
      }
    });
  }

  private createSim(player: PlayerLogic, seed: number): TrackSimState {
    return {
      player,
      planner: new WavePlanner(seed, this.difficulty.levelLength),
      items: new Map(),
      candies: 0,
      prevDistance: 0,
      notifiedFinish: false,
    };
  }

  setDifficulty(id: DifficultyId): void {
    this.difficulty = DIFFICULTY_PRESETS[id];
  }

  setPlayerMode(mode: PlayerMode): void {
    this.playerMode = mode;
    if (this.state === 'MENU') {
      this.p1.reset(this.maxHearts);
      this.p2.reset(this.maxHearts);
    }
  }

  getPlayerMode(): PlayerMode {
    return this.playerMode;
  }

  setMaxHearts(hearts: number): void {
    this.maxHearts = clampHearts(hearts);
    if (this.state === 'MENU') {
      this.p1.reset(this.maxHearts);
      this.p2.reset(this.maxHearts);
    }
  }

  getMaxHearts(): number {
    return this.maxHearts;
  }

  getDifficulty(): DifficultyConfig {
    return this.difficulty;
  }

  getLastScrollDeltas(): { p1: number; p2: number } {
    return {
      p1: this.p1.distance - this.sim1.prevDistance,
      p2: this.p2.distance - this.sim2.prevDistance,
    };
  }

  startCalibrationCountdown(seconds = 3, seed?: number): void {
    this.countdownSeconds = seconds;
    this.pendingSeed = seed;
    this.setState('CALIBRATING');
  }

  startMatch(seed: number = Math.floor(Math.random() * 1_000_000) + 1): void {
    this.p1.reset(this.maxHearts);
    this.p2.reset(this.maxHearts);
    this.currentSpeed = this.difficulty.startSpeed;
    this.countdownSeconds = 0;
    this.hooks.onResetEntities?.();
    this.sim1 = this.createSim(this.p1, seed);
    this.sim2 = this.createSim(this.p2, seed);

    if (this.playerMode === 1) {
      this.p2.hearts = 0;
      this.p2.posture = 'STOPPED';
    }

    this.setState('PLAYING');

    // Pre-populate initial waves visible ahead
    this.spawnAhead(this.sim1);
    if (this.playerMode === 2) {
      this.spawnAhead(this.sim2);
    }
  }

  private setState(next: GameState): void {
    if (this.state === next) return;
    this.state = next;
    this.hooks.onStateChange?.(next);
  }

  private spawnAhead(sim: TrackSimState): void {
    const newDescs = sim.planner.nextWavesUpTo(
      sim.player.distance + SPAWN_LOOKAHEAD,
      this.currentSpeed,
      this.difficulty.minWaveGapFactor,
    );
    for (const desc of newDescs) {
      sim.items.set(desc.id, desc);
      this.hooks.onSpawn?.(sim.player.playerId, desc, sim.player.distance);
    }
  }

  private stepSim(sim: TrackSimState, dt: number): void {
    sim.prevDistance = sim.player.distance;
    sim.player.update(dt, this.currentSpeed, this.difficulty.levelLength);

    if (sim.player.posture === 'FINISHED' && !sim.notifiedFinish) {
      sim.notifiedFinish = true;
      this.hooks.onPlayerFinish?.(sim.player.playerId);
    }

    if (!sim.player.isActive()) return;

    this.spawnAhead(sim);

    const playerBox = sim.player.getWorldAABB();
    for (const [id, desc] of sim.items) {
      const worldZ = -(desc.spawnDistance - sim.player.distance);
      if (worldZ > DESPAWN_BEHIND) {
        sim.items.delete(id);
        this.hooks.onDespawn?.(sim.player.playerId, id);
        continue;
      }

      // Broad-phase Z filter before AABB check
      if (Math.abs(worldZ) > 2.2) continue;

      const worldX = sim.player.trackCenterX + desc.lane * PLAYER_CONSTANTS.LANE_WIDTH;
      const itemBox = computeEntityAABB(desc.kind, worldX, desc.yOffset, worldZ);

      if (!intersectsAABB(playerBox, itemBox)) continue;

      if (isCollectibleKind(desc.kind)) {
        sim.player.collectCandy(PLAYER_CONSTANTS.CANDY_SCORE);
        sim.candies += 1;
        sim.items.delete(id);
        this.hooks.onDespawn?.(sim.player.playerId, id);
        this.hooks.onCandy?.(sim.player.playerId, sim.player.score);
      } else if (isObstacleKind(desc.kind)) {
        const damaged = sim.player.takeHit();
        if (damaged) {
          sim.items.delete(id);
          this.hooks.onDespawn?.(sim.player.playerId, id);
          this.hooks.onHit?.(sim.player.playerId, sim.player.hearts);
        }
      }
    }
  }

  step(rawDt: number): HudSnapshot {
    const dt = Math.max(0, Math.min(rawDt, 0.05));

    if (this.state === 'CALIBRATING') {
      this.countdownSeconds = Math.max(0, this.countdownSeconds - dt);
      if (this.countdownSeconds <= 0) {
        this.startMatch(this.pendingSeed);
      }
      return this.getSnapshot();
    }

    if (this.state === 'PLAYING') {
      this.currentSpeed = Math.min(
        this.difficulty.maxSpeed,
        this.currentSpeed + this.difficulty.acceleration * dt,
      );

      this.stepSim(this.sim1, dt);
      if (this.playerMode === 2) {
        this.stepSim(this.sim2, dt);
      }

      const p1Done = !this.p1.isActive();
      const p2Done = this.playerMode === 1 || !this.p2.isActive();
      if (p1Done && p2Done) {
        if (this.p1.posture === 'FINISHED' || (this.playerMode === 2 && this.p2.posture === 'FINISHED')) {
          this.setState('VICTORY');
        } else {
          this.setState('GAMEOVER');
        }
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): HudSnapshot {
    const len = this.difficulty.levelLength;
    return {
      state: this.state,
      levelTitle: this.difficulty.levelTitle,
      difficulty: this.difficulty.id,
      playerMode: this.playerMode,
      maxHearts: this.maxHearts,
      countdownSeconds: this.countdownSeconds,
      p1: {
        hearts: this.p1.hearts,
        score: this.p1.score,
        candies: this.sim1.candies,
        progress: Math.min(1, this.p1.distance / len),
        posture: this.p1.posture,
      },
      p2: {
        hearts: this.p2.hearts,
        score: this.p2.score,
        candies: this.sim2.candies,
        progress: Math.min(1, this.p2.distance / len),
        posture: this.p2.posture,
      },
    };
  }

  dispose(): void {
    this.unsubInput();
  }
}
