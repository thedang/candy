import type { CollectibleKind, LaneIndex, ObstacleKind, SpawnItemKind } from '../types';
import { createSeededRng } from './prng';

export interface SpawnDescriptor {
  id: number;
  waveIndex: number;
  kind: SpawnItemKind;
  lane: LaneIndex;
  spawnDistance: number;
  yOffset: number;
}

const LANES: readonly LaneIndex[] = [-1, 0, 1];
const COLLECTIBLES: readonly CollectibleKind[] = ['LOLLIPOP', 'DONUT', 'STAR'];
const OBSTACLES: readonly ObstacleKind[] = ['LOW_BAR', 'HIGH_GATE', 'FULL_BLOCK'];

export class WavePlanner {
  private readonly rng: () => number;
  private readonly levelLength: number;
  private nextId = 1;
  private waveIndex = 0;
  private nextWaveDistance = 25;
  private finishSpawned = false;
  private prevPassableLanes: LaneIndex[] = [-1, 0, 1];

  constructor(seed: number, levelLength: number) {
    this.rng = createSeededRng(seed);
    this.levelLength = levelLength;
  }

  private pickCollectible(): CollectibleKind {
    const idx = Math.floor(this.rng() * COLLECTIBLES.length);
    return COLLECTIBLES[idx];
  }

  nextWavesUpTo(targetDistance: number, currentSpeed: number, gapFactor = 1.0): SpawnDescriptor[] {
    const spawned: SpawnDescriptor[] = [];
    const lastObstacleCutoff = this.levelLength - 18;

    while (this.nextWaveDistance <= targetDistance && this.nextWaveDistance <= lastObstacleCutoff) {
      const dist = this.nextWaveDistance;
      const waveIdx = this.waveIndex++;

      // Pick at least one guaranteed passable lane reachable within 1 step from previous passable lanes
      const reachableCandidates = LANES.filter((lane) =>
        this.prevPassableLanes.some((prev) => Math.abs(lane - prev) <= 1),
      );
      const guaranteedLane =
        reachableCandidates[Math.floor(this.rng() * reachableCandidates.length)] ?? 0;

      const laneKinds = new Map<LaneIndex, ObstacleKind | 'EMPTY'>();

      // Guaranteed lane can be EMPTY (50%), LOW_BAR (25%), or HIGH_GATE (25%)
      const gRoll = this.rng();
      if (gRoll < 0.5) {
        laneKinds.set(guaranteedLane, 'EMPTY');
      } else if (gRoll < 0.75) {
        laneKinds.set(guaranteedLane, 'LOW_BAR');
      } else {
        laneKinds.set(guaranteedLane, 'HIGH_GATE');
      }

      let fullBlocks = 0;
      for (const lane of LANES) {
        if (lane === guaranteedLane) continue;
        const roll = this.rng();
        if (roll < 0.35) {
          laneKinds.set(lane, 'EMPTY');
        } else {
          let obs = OBSTACLES[Math.floor(this.rng() * OBSTACLES.length)];
          if (obs === 'FULL_BLOCK' && fullBlocks >= 2) {
            obs = 'LOW_BAR';
          }
          if (obs === 'FULL_BLOCK') fullBlocks++;
          laneKinds.set(lane, obs);
        }
      }

      // Emit obstacles and candy guides
      const passableNow: LaneIndex[] = [];
      for (const lane of LANES) {
        const kind = laneKinds.get(lane) ?? 'EMPTY';
        if (kind !== 'FULL_BLOCK') {
          passableNow.push(lane);
        }
        if (kind !== 'EMPTY') {
          spawned.push({
            id: this.nextId++,
            waveIndex: waveIdx,
            kind,
            lane,
            spawnDistance: dist,
            yOffset: 0,
          });
        }

        // Candy placement teaches the kid where to move/jump/duck
        if (kind === 'EMPTY' && this.rng() < 0.65) {
          const candy = this.pickCollectible();
          spawned.push({
            id: this.nextId++,
            waveIndex: waveIdx,
            kind: candy,
            lane,
            spawnDistance: dist,
            yOffset: 0.7,
          });
        } else if (kind === 'LOW_BAR' && this.rng() < 0.7) {
          spawned.push({
            id: this.nextId++,
            waveIndex: waveIdx,
            kind: 'STAR',
            lane,
            spawnDistance: dist,
            yOffset: 1.65,
          });
        } else if (kind === 'HIGH_GATE' && this.rng() < 0.7) {
          spawned.push({
            id: this.nextId++,
            waveIndex: waveIdx,
            kind: 'DONUT',
            lane,
            spawnDistance: dist,
            yOffset: 0.45,
          });
        }
      }

      this.prevPassableLanes = passableNow.length > 0 ? passableNow : [0];
      const waveGap = Math.max(14, currentSpeed * 1.15 * gapFactor);
      this.nextWaveDistance += waveGap;
    }

    if (!this.finishSpawned && targetDistance >= this.levelLength) {
      this.finishSpawned = true;
      spawned.push({
        id: this.nextId++,
        waveIndex: this.waveIndex++,
        kind: 'FINISH_CASTLE',
        lane: 0,
        spawnDistance: this.levelLength,
        yOffset: 0,
      });
    }

    return spawned;
  }
}
