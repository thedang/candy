import { describe, expect, it } from 'vitest';
import { Landmark2D, PoseTracker } from '../../src/input/PoseTracker';

// MediaPipe Pose indices: 11=left_shoulder, 12=right_shoulder, 23=left_hip, 24=right_hip
function makePose(rawCenterX: number, shoulderY: number, hipY: number): Landmark2D[] {
  const arr: Landmark2D[] = Array.from({ length: 33 }, () => ({ x: rawCenterX, y: shoulderY, visibility: 0.95 }));
  arr[11] = { x: rawCenterX - 0.05, y: shoulderY, visibility: 0.95 };
  arr[12] = { x: rawCenterX + 0.05, y: shoulderY, visibility: 0.95 };
  arr[23] = { x: rawCenterX - 0.04, y: hipY, visibility: 0.95 };
  arr[24] = { x: rawCenterX + 0.04, y: hipY, visibility: 0.95 };
  return arr;
}

describe('PoseTracker', () => {
  it('mirrors raw webcam X (1 - rawX) to assign physical-left player to P1 and maps 3 zones with hysteresis', () => {
    const tracker = new PoseTracker();
    tracker.startCalibration();
    // Kid 1 stands on physical left -> rawX = 0.75 -> mirroredX = 0.25 (< 0.5 => P1)
    // Kid 2 stands on physical right -> rawX = 0.25 -> mirroredX = 0.75 (>= 0.5 => P2)
    for (let i = 0; i < 5; i++) {
      tracker.feedCalibrationFrame([makePose(0.75, 0.4, 0.65), makePose(0.25, 0.42, 0.67)]);
    }
    const cal = tracker.finishCalibration();
    expect(cal.p1?.centerX).toBeCloseTo(0.25);
    expect(cal.p2?.centerX).toBeCloseTo(0.75);

    // P1 steps physically left -> rawX increases to 0.85 -> mirroredX = 0.15 (dx = -0.10 < -(0.065+0.015))
    const evLeft = tracker.processFrame([makePose(0.85, 0.4, 0.65)], 1000);
    expect(evLeft).toEqual([{ playerId: 1, action: 'LANE_LEFT' }]);

    // P1 returns to center -> rawX = 0.75 -> mirroredX = 0.25
    const evCenter = tracker.processFrame([makePose(0.75, 0.4, 0.65)], 1100);
    expect(evCenter).toEqual([{ playerId: 1, action: 'LANE_CENTER' }]);
  });

  it('does not false-trigger DUCK on minor shoulder drop during sideways lean, and enforces 400ms cooldown on JUMP/DUCK', () => {
    const tracker = new PoseTracker();
    tracker.startCalibration();
    // torsoLength = 0.65 - 0.40 = 0.25
    tracker.feedCalibrationFrame([makePose(0.75, 0.4, 0.65)]);
    tracker.finishCalibration();

    // Sideways lean drops shoulder slightly by 0.03 (12% torso < 24% duckThreshold) -> only LANE_LEFT, no DUCK!
    const leanEvents = tracker.processFrame([makePose(0.85, 0.43, 0.68)], 1000);
    expect(leanEvents).toEqual([{ playerId: 1, action: 'LANE_LEFT' }]);

    // Real jump: shoulder rises to 0.33 (dy = +0.07 => 28% torso > 18% jumpThreshold)
    expect(tracker.processFrame([makePose(0.85, 0.33, 0.58)], 1200)).toEqual([{ playerId: 1, action: 'JUMP' }]);
    // Cooldown + re-arm blocks duplicate JUMP 100ms later
    expect(tracker.processFrame([makePose(0.85, 0.32, 0.57)], 1300)).toEqual([]);

    // Return neutral then real squat (shoulder drops to 0.48 => -32% torso < -24% duckThreshold) after 400ms
    tracker.processFrame([makePose(0.85, 0.4, 0.65)], 1500);
    expect(tracker.processFrame([makePose(0.85, 0.48, 0.68)], 1700)).toEqual([{ playerId: 1, action: 'DUCK' }]);
  });

  it('tracks a single centered player across full frame as P1 in 1-player mode', () => {
    const tracker = new PoseTracker();
    tracker.setPlayerMode(1);
    tracker.startCalibration();
    // Single player standing dead-center (rawX = 0.50 -> mirroredX = 0.50)
    tracker.feedCalibrationFrame([makePose(0.5, 0.4, 0.65)]);
    const cal = tracker.finishCalibration();
    expect(cal.p1?.centerX).toBeCloseTo(0.5);
    expect(cal.p2).toBeNull();

    // Steps physically right -> rawX = 0.38 -> mirroredX = 0.62 -> dx = +0.12 -> LANE_RIGHT for P1
    expect(tracker.processFrame([makePose(0.38, 0.4, 0.65)], 1000)).toEqual([
      { playerId: 1, action: 'LANE_RIGHT' },
    ]);
  });
});
