import { describe, expect, it, vi } from 'vitest';
import { InputManager } from '../../src/input/InputManager';
import { PoseInput } from '../../src/input/PoseInput';

describe('PoseInput lifecycle, fallback & simulator mode', () => {
  it('returns friendly Vietnamese error and stays disabled when getUserMedia is unavailable', async () => {
    const bus = new InputManager();
    const host = { appendChild: vi.fn(), innerHTML: '' } as unknown as HTMLElement;
    const poseInput = new PoseInput(bus, host, async () => ({
      detectForVideo: () => ({ landmarks: [] }),
      close: () => {},
    }));

    const result = await poseInput.enable();
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
    expect(poseInput.isRunning).toBe(false);
  });

  it('supports Mac mini simulated camera mode feeding real PoseTracker calibration and lane/jump events', () => {
    const bus = new InputManager();
    const events: Array<{ playerId: number; action: string }> = [];
    bus.on((e) => events.push(e));

    const host = { appendChild: vi.fn(), innerHTML: '' } as unknown as HTMLElement;
    const poseInput = new PoseInput(bus, host);
    poseInput.tracker.setPlayerMode(2);

    poseInput.enableSimulator();
    expect(poseInput.isRunning).toBe(true);
    expect(poseInput.isSimulated).toBe(true);

    // Calibrate simulated players in neutral pose
    poseInput.setCalibrating(true);
    poseInput.stepSimulatedFrame(100);
    poseInput.setCalibrating(false);

    // Move simulated P1 left & trigger jump -> emits through real PoseTracker into InputManager
    poseInput.setSimulatedPose(1, { xOffset: -0.1, yOffset: 0 });
    poseInput.stepSimulatedFrame(500);
    poseInput.setSimulatedPose(1, { xOffset: -0.1, yOffset: 0.08 });
    poseInput.stepSimulatedFrame(1000);

    expect(events).toEqual([
      { playerId: 1, action: 'LANE_LEFT' },
      { playerId: 1, action: 'JUMP' },
    ]);

    poseInput.disable();
    expect(poseInput.isRunning).toBe(false);
  });
});
