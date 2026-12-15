import type { InputAction, InputEvent, LaneIndex, PlayerId, PlayerMode } from '../types';

export interface Landmark2D {
  x: number;
  y: number;
  visibility?: number;
}

export interface PoseSensitivity {
  laneOffset: number;
  jumpThreshold: number;
  duckThreshold: number;
  cooldownMs: number;
}

export const DEFAULT_POSE_SENSITIVITY: PoseSensitivity = {
  laneOffset: 0.065,
  jumpThreshold: 0.18,
  duckThreshold: 0.24,
  cooldownMs: 400,
};

export interface PlayerCalibration {
  centerX: number;
  baseShoulderY: number;
  torsoLength: number;
}

interface ExtractedBody {
  bodyCenterX: number;
  shoulderY: number;
  torsoLength: number;
}

interface PlayerRuntimeState {
  currentLane: LaneIndex;
  jumpArmed: boolean;
  duckArmed: boolean;
  lastJumpMs: number;
  lastDuckMs: number;
}

const HYSTERESIS = 0.015;
const MIN_VISIBILITY = 0.45;

function extractMirroredBody(landmarks: Landmark2D[]): ExtractedBody | null {
  if (landmarks.length <= 24) return null;
  const ls = landmarks[11];
  const rs = landmarks[12];
  const lh = landmarks[23];
  const rh = landmarks[24];

  const visOk = (lm: Landmark2D | undefined): lm is Landmark2D =>
    !!lm && (lm.visibility === undefined || lm.visibility >= MIN_VISIBILITY);

  if (!visOk(ls) || !visOk(rs) || !visOk(lh) || !visOk(rh)) {
    return null;
  }

  const shoulderX = (1 - ls.x + (1 - rs.x)) * 0.5;
  const hipX = (1 - lh.x + (1 - rh.x)) * 0.5;
  const bodyCenterX = (shoulderX + hipX) * 0.5;
  const shoulderY = (ls.y + rs.y) * 0.5;
  const hipY = (lh.y + rh.y) * 0.5;
  const torsoLength = Math.max(0.08, hipY - shoulderY);

  return { bodyCenterX, shoulderY, torsoLength };
}

function laneToAction(lane: LaneIndex): InputAction {
  if (lane === -1) return 'LANE_LEFT';
  if (lane === 1) return 'LANE_RIGHT';
  return 'LANE_CENTER';
}

export class PoseTracker {
  private sensitivity: PoseSensitivity;
  private playerMode: PlayerMode = 2;

  private p1Samples: ExtractedBody[] = [];
  private p2Samples: ExtractedBody[] = [];

  private p1Cal: PlayerCalibration | null = null;
  private p2Cal: PlayerCalibration | null = null;

  private p1Runtime: PlayerRuntimeState = this.createRuntime();
  private p2Runtime: PlayerRuntimeState = this.createRuntime();

  constructor(sensitivity: Partial<PoseSensitivity> = {}) {
    this.sensitivity = { ...DEFAULT_POSE_SENSITIVITY, ...sensitivity };
  }

  private createRuntime(): PlayerRuntimeState {
    return {
      currentLane: 0,
      jumpArmed: true,
      duckArmed: true,
      lastJumpMs: -Infinity,
      lastDuckMs: -Infinity,
    };
  }

  setPlayerMode(mode: PlayerMode): void {
    this.playerMode = mode;
  }

  getPlayerMode(): PlayerMode {
    return this.playerMode;
  }

  setSensitivity(patch: Partial<PoseSensitivity>): void {
    this.sensitivity = { ...this.sensitivity, ...patch };
  }

  getSensitivity(): PoseSensitivity {
    return { ...this.sensitivity };
  }

  getCalibrations(): { p1: PlayerCalibration | null; p2: PlayerCalibration | null } {
    return { p1: this.p1Cal, p2: this.p2Cal };
  }

  private assignBodies(rawPoses: Landmark2D[][]): { p1: ExtractedBody | null; p2: ExtractedBody | null } {
    const bodies: ExtractedBody[] = [];
    for (const pose of rawPoses) {
      const body = extractMirroredBody(pose);
      if (body) bodies.push(body);
    }

    if (this.playerMode === 1) {
      // Single player: pick largest visible torso anywhere in frame
      let best: ExtractedBody | null = null;
      for (const b of bodies) {
        if (!best || b.torsoLength > best.torsoLength) best = b;
      }
      return { p1: best, p2: null };
    }

    // Two players: split mirrored frame at x = 0.5, pick largest torso in each half
    let bestP1: ExtractedBody | null = null;
    let bestP2: ExtractedBody | null = null;
    for (const b of bodies) {
      if (b.bodyCenterX < 0.5) {
        if (!bestP1 || b.torsoLength > bestP1.torsoLength) bestP1 = b;
      } else {
        if (!bestP2 || b.torsoLength > bestP2.torsoLength) bestP2 = b;
      }
    }
    return { p1: bestP1, p2: bestP2 };
  }

  startCalibration(): void {
    this.p1Samples = [];
    this.p2Samples = [];
    this.p1Runtime = this.createRuntime();
    this.p2Runtime = this.createRuntime();
  }

  feedCalibrationFrame(rawPoses: Landmark2D[][]): { p1Ready: boolean; p2Ready: boolean } {
    const { p1, p2 } = this.assignBodies(rawPoses);
    if (p1) this.p1Samples.push(p1);
    if (p2) this.p2Samples.push(p2);
    return {
      p1Ready: this.p1Samples.length > 0,
      p2Ready: this.playerMode === 1 ? true : this.p2Samples.length > 0,
    };
  }

  private averageSamples(samples: ExtractedBody[], fallbackCenterX: number): PlayerCalibration {
    if (samples.length === 0) {
      return { centerX: fallbackCenterX, baseShoulderY: 0.42, torsoLength: 0.22 };
    }
    let sumX = 0;
    let sumY = 0;
    let sumTorso = 0;
    for (const s of samples) {
      sumX += s.bodyCenterX;
      sumY += s.shoulderY;
      sumTorso += s.torsoLength;
    }
    const n = samples.length;
    return {
      centerX: sumX / n,
      baseShoulderY: sumY / n,
      torsoLength: Math.max(0.08, sumTorso / n),
    };
  }

  finishCalibration(): { p1: PlayerCalibration | null; p2: PlayerCalibration | null } {
    const p1Fallback = this.playerMode === 1 ? 0.5 : 0.25;
    this.p1Cal = this.averageSamples(this.p1Samples, p1Fallback);
    this.p2Cal = this.playerMode === 1 ? null : this.averageSamples(this.p2Samples, 0.75);
    this.p1Runtime = this.createRuntime();
    this.p2Runtime = this.createRuntime();
    return { p1: this.p1Cal, p2: this.p2Cal };
  }

  private evaluatePlayer(
    playerId: PlayerId,
    body: ExtractedBody | null,
    cal: PlayerCalibration | null,
    rt: PlayerRuntimeState,
    timestampMs: number,
    out: InputEvent[],
  ): void {
    if (!body || !cal) return;

    // 1. 3-Zone horizontal lane mapping with hysteresis
    const dx = body.bodyCenterX - cal.centerX;
    const enterThreshold = this.sensitivity.laneOffset + HYSTERESIS;
    const exitThreshold = Math.max(0.01, this.sensitivity.laneOffset - HYSTERESIS);

    let nextLane: LaneIndex = rt.currentLane;
    if (rt.currentLane === 0) {
      if (dx < -enterThreshold) nextLane = -1;
      else if (dx > enterThreshold) nextLane = 1;
    } else if (rt.currentLane === -1) {
      if (dx > -exitThreshold) nextLane = dx > enterThreshold ? 1 : 0;
    } else if (rt.currentLane === 1) {
      if (dx < exitThreshold) nextLane = dx < -enterThreshold ? -1 : 0;
    }

    if (nextLane !== rt.currentLane) {
      rt.currentLane = nextLane;
      out.push({ playerId, action: laneToAction(nextLane) });
    }

    // 2. Torso-normalized vertical jump / duck detection with re-arm & cooldown
    // Note: image Y increases downward, so positive dy = moved UP (jump), negative dy = moved DOWN (duck)
    const normalizedDy = (cal.baseShoulderY - body.shoulderY) / cal.torsoLength;
    const jumpRearm = this.sensitivity.jumpThreshold * 0.45;
    const duckRearm = -this.sensitivity.duckThreshold * 0.45;

    if (normalizedDy < jumpRearm) {
      rt.jumpArmed = true;
    }
    if (normalizedDy > duckRearm) {
      rt.duckArmed = true;
    }

    if (
      rt.jumpArmed &&
      normalizedDy > this.sensitivity.jumpThreshold &&
      timestampMs - rt.lastJumpMs >= this.sensitivity.cooldownMs
    ) {
      rt.jumpArmed = false;
      rt.lastJumpMs = timestampMs;
      out.push({ playerId, action: 'JUMP' });
    } else if (
      rt.duckArmed &&
      normalizedDy < -this.sensitivity.duckThreshold &&
      timestampMs - rt.lastDuckMs >= this.sensitivity.cooldownMs
    ) {
      rt.duckArmed = false;
      rt.lastDuckMs = timestampMs;
      out.push({ playerId, action: 'DUCK' });
    }
  }

  processFrame(rawPoses: Landmark2D[][], timestampMs: number): InputEvent[] {
    const events: InputEvent[] = [];
    const { p1, p2 } = this.assignBodies(rawPoses);
    this.evaluatePlayer(1, p1, this.p1Cal, this.p1Runtime, timestampMs, events);
    if (this.playerMode === 2) {
      this.evaluatePlayer(2, p2, this.p2Cal, this.p2Runtime, timestampMs, events);
    }
    return events;
  }
}
