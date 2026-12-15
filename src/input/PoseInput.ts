import type { PlayerId } from '../types';
import { InputManager } from './InputManager';
import { PoseTracker, type Landmark2D } from './PoseTracker';

export interface PoseDetectorLike {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): { landmarks: Landmark2D[][] };
  close(): void;
}

export interface SimulatedBodyOffset {
  xOffset: number; // mirrored X offset from neutral center (-0.18..+0.18)
  yOffset: number; // positive = jump up, negative = squat down (-0.12..+0.12)
}

const POSE_MODEL_CDN =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const SKELETON_EDGES: ReadonlyArray<readonly [number, number]> = [
  [11, 12], // shoulders
  [11, 23],
  [12, 24],
  [23, 24], // hips
  [11, 13],
  [13, 15], // left arm
  [12, 14],
  [14, 16], // right arm
  [23, 25],
  [25, 27], // left leg
  [24, 26],
  [26, 28], // right leg
];

function buildSyntheticPose(mirroredCenterX: number, shoulderY: number, hipY: number): Landmark2D[] {
  // Convert mirroredX back to rawX so PoseTracker's (1 - rawX) mirror transform runs identically to real webcam
  const rawX = 1 - mirroredCenterX;
  const pts: Landmark2D[] = Array.from({ length: 33 }, () => ({
    x: rawX,
    y: shoulderY,
    visibility: 0.95,
  }));

  // Head
  pts[0] = { x: rawX, y: shoulderY - 0.11, visibility: 0.95 };
  // Shoulders
  pts[11] = { x: rawX - 0.055, y: shoulderY, visibility: 0.95 };
  pts[12] = { x: rawX + 0.055, y: shoulderY, visibility: 0.95 };
  // Elbows & wrists
  pts[13] = { x: rawX - 0.085, y: shoulderY + 0.11, visibility: 0.95 };
  pts[14] = { x: rawX + 0.085, y: shoulderY + 0.11, visibility: 0.95 };
  pts[15] = { x: rawX - 0.095, y: shoulderY + 0.21, visibility: 0.95 };
  pts[16] = { x: rawX + 0.095, y: shoulderY + 0.21, visibility: 0.95 };
  // Hips
  pts[23] = { x: rawX - 0.04, y: hipY, visibility: 0.95 };
  pts[24] = { x: rawX + 0.04, y: hipY, visibility: 0.95 };
  // Knees & ankles
  pts[25] = { x: rawX - 0.045, y: hipY + 0.14, visibility: 0.95 };
  pts[26] = { x: rawX + 0.045, y: hipY + 0.14, visibility: 0.95 };
  pts[27] = { x: rawX - 0.045, y: hipY + 0.27, visibility: 0.95 };
  pts[28] = { x: rawX + 0.045, y: hipY + 0.27, visibility: 0.95 };
  return pts;
}

async function createDefaultMediaPipeDetector(): Promise<PoseDetectorLike> {
  const vision = await import('@mediapipe/tasks-vision');
  const baseUrl = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  let fileset;
  try {
    fileset = await vision.FilesetResolver.forVisionTasks(`${baseUrl}mediapipe/wasm`);
  } catch {
    fileset = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm',
    );
  }

  return vision.PoseLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: POSE_MODEL_CDN,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numPoses: 2,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

export class PoseInput {
  readonly tracker = new PoseTracker();
  isRunning = false;
  isSimulated = false;

  private readonly inputManager: InputManager;
  private readonly previewContainer: HTMLElement;
  private readonly detectorFactory: () => Promise<PoseDetectorLike>;

  private detector: PoseDetectorLike | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private pipWrapEl: HTMLElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private calibrating = false;
  private frameCounter = 0;
  private lastVideoTime = -1;
  private lastLandmarks: Landmark2D[][] = [];

  private simP1: SimulatedBodyOffset = { xOffset: 0, yOffset: 0 };
  private simP2: SimulatedBodyOffset = { xOffset: 0, yOffset: 0 };

  constructor(
    inputManager: InputManager,
    previewContainer: HTMLElement,
    detectorFactory: () => Promise<PoseDetectorLike> = createDefaultMediaPipeDetector,
  ) {
    this.inputManager = inputManager;
    this.previewContainer = previewContainer;
    this.detectorFactory = detectorFactory;
  }

  private ensurePipDom(simulated: boolean): void {
    if (typeof document === 'undefined') return;
    if (!this.pipWrapEl) {
      const wrap = document.createElement('div');
      wrap.className = 'pose-pip-wrap';

      const badge = document.createElement('div');
      badge.className = 'pose-pip-badge';
      badge.dataset.pipBadge = '1';
      wrap.appendChild(badge);

      const canvas = document.createElement('canvas');
      canvas.width = 260;
      canvas.height = 195;
      canvas.className = 'pose-pip-canvas';
      wrap.appendChild(canvas);

      // Interactive mouse control inside PiP when in Mac mini Simulator mode
      const updateFromPointer = (ev: PointerEvent): void => {
        if (!this.isSimulated || !this.isRunning) return;
        const rect = canvas.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
        const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));
        const yOffset = (0.45 - ny) * 0.35; // top = jump (+), bottom = squat (-)

        if (this.tracker.getPlayerMode() === 1) {
          this.setSimulatedPose(1, { xOffset: (nx - 0.5) * 0.45, yOffset });
        } else if (nx < 0.5) {
          this.setSimulatedPose(1, { xOffset: (nx - 0.25) * 0.65, yOffset });
        } else {
          this.setSimulatedPose(2, { xOffset: (nx - 0.75) * 0.65, yOffset });
        }
      };

      canvas.addEventListener('pointermove', (ev) => {
        if (ev.buttons > 0 || this.isSimulated) updateFromPointer(ev);
      });
      canvas.addEventListener('pointerleave', () => {
        if (!this.isSimulated) return;
        this.simP1 = { xOffset: 0, yOffset: 0 };
        this.simP2 = { xOffset: 0, yOffset: 0 };
      });

      this.previewContainer.appendChild(wrap);
      this.pipWrapEl = wrap;
      this.canvasEl = canvas;
      this.ctx = canvas.getContext('2d');
    }

    const badge = this.pipWrapEl.querySelector<HTMLElement>('[data-pip-badge]');
    if (badge) {
      badge.textContent = simulated ? '🧪 GIẢ LẬP CAM (Rê chuột để né/nhảy/cúi)' : '📷 CAMERA TRỰC TIẾP';
    }
    this.pipWrapEl.classList.remove('hidden');
  }

  async enable(): Promise<{ ok: boolean; error?: string }> {
    if (
      typeof document === 'undefined' ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return {
        ok: false,
        error: 'Không tìm thấy webcam (máy không có camera hoặc trình duyệt chưa hỗ trợ).',
      };
    }

    this.disable();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
        audio: false,
      });

      const video = document.createElement('video');
      video.playsInline = true;
      video.muted = true;
      video.srcObject = stream;
      await video.play();

      const detector = await this.detectorFactory();

      this.stream = stream;
      this.videoEl = video;
      this.detector = detector;
      this.isSimulated = false;
      this.isRunning = true;
      this.lastVideoTime = -1;
      this.ensurePipDom(false);

      return { ok: true };
    } catch (err) {
      this.disable();
      const detail = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        error: `Không mở được Camera (${detail}). Bạn có thể dùng chế độ Giả lập Camera hoặc Bàn phím!`,
      };
    }
  }

  enableSimulator(): void {
    this.disable();
    this.isSimulated = true;
    this.isRunning = true;
    this.simP1 = { xOffset: 0, yOffset: 0 };
    this.simP2 = { xOffset: 0, yOffset: 0 };
    this.ensurePipDom(true);
  }

  setSimulatedPose(playerId: PlayerId, offset: SimulatedBodyOffset): void {
    if (playerId === 1) this.simP1 = offset;
    else this.simP2 = offset;
  }

  setCalibrating(active: boolean): void {
    if (active && !this.calibrating) {
      this.tracker.startCalibration();
    } else if (!active && this.calibrating) {
      this.tracker.finishCalibration();
    }
    this.calibrating = active;
  }

  private getSimulatedPoses(): Landmark2D[][] {
    const isSolo = this.tracker.getPlayerMode() === 1;
    const p1Center = (isSolo ? 0.5 : 0.25) + this.simP1.xOffset;
    const p1ShoulderY = 0.4 - this.simP1.yOffset;
    const p1HipY = Math.min(0.92, p1ShoulderY + 0.25);
    const poses: Landmark2D[][] = [buildSyntheticPose(p1Center, p1ShoulderY, p1HipY)];

    if (!isSolo) {
      const p2Center = 0.75 + this.simP2.xOffset;
      const p2ShoulderY = 0.4 - this.simP2.yOffset;
      const p2HipY = Math.min(0.92, p2ShoulderY + 0.25);
      poses.push(buildSyntheticPose(p2Center, p2ShoulderY, p2HipY));
    }
    return poses;
  }

  stepSimulatedFrame(timestampMs: number): void {
    if (!this.isRunning || !this.isSimulated) return;
    const poses = this.getSimulatedPoses();
    this.lastLandmarks = poses;
    this.consumeLandmarks(poses, timestampMs);
    this.drawPipOverlay();
  }

  processVideoFrame(timestampMs: number): void {
    if (!this.isRunning) return;

    if (this.isSimulated) {
      this.stepSimulatedFrame(timestampMs);
      return;
    }

    if (!this.videoEl || !this.detector || this.videoEl.readyState < 2) return;

    this.frameCounter++;
    // Run MediaPipe inference on alternating animation frames (~30Hz) to keep WebGL locked at 60fps
    if (this.frameCounter % 2 === 0 && this.videoEl.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = this.videoEl.currentTime;
      const result = this.detector.detectForVideo(this.videoEl, timestampMs);
      this.lastLandmarks = result.landmarks ?? [];
      this.consumeLandmarks(this.lastLandmarks, timestampMs);
    }

    this.drawPipOverlay();
  }

  private consumeLandmarks(landmarks: Landmark2D[][], timestampMs: number): void {
    if (this.calibrating) {
      this.tracker.feedCalibrationFrame(landmarks);
      return;
    }
    const events = this.tracker.processFrame(landmarks, timestampMs);
    for (const ev of events) {
      this.inputManager.emit(ev.playerId, ev.action);
    }
  }

  private drawPipOverlay(): void {
    if (!this.ctx || !this.canvasEl) return;
    const ctx = this.ctx;
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;
    const isSolo = this.tracker.getPlayerMode() === 1;

    ctx.clearRect(0, 0, w, h);

    if (!this.isSimulated && this.videoEl && this.videoEl.readyState >= 2) {
      ctx.save();
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.videoEl, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 0, w, h);
    }

    // Center split line in 2P mode
    if (!isSolo) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.restore();
    }

    // Calibrated 3-zone guide ticks
    const cals = this.tracker.getCalibrations();
    const offset = this.tracker.getSensitivity().laneOffset;
    const drawGuides = (centerX: number | undefined, color: string): void => {
      if (centerX === undefined) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      for (const gx of [centerX - offset, centerX + offset]) {
        ctx.beginPath();
        ctx.moveTo(gx * w, 24);
        ctx.lineTo(gx * w, h - 8);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawGuides(cals.p1?.centerX, 'rgba(255, 95, 162, 0.55)');
    if (!isSolo) drawGuides(cals.p2?.centerX, 'rgba(46, 196, 241, 0.55)');

    // Draw mirrored stick-figure skeletons
    for (const pose of this.lastLandmarks) {
      const ls = pose[11];
      const rs = pose[12];
      if (!ls || !rs) continue;
      const mx = (1 - ls.x + (1 - rs.x)) * 0.5;
      const color = isSolo || mx < 0.5 ? '#ff5fa2' : '#2ec4f1';

      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const [a, b] of SKELETON_EDGES) {
        const pa = pose[a];
        const pb = pose[b];
        if (!pa || !pb) continue;
        ctx.moveTo((1 - pa.x) * w, pa.y * h);
        ctx.lineTo((1 - pb.x) * w, pb.y * h);
      }
      ctx.stroke();

      // Head dot
      const nose = pose[0];
      if (nose) {
        ctx.fillStyle = '#ffe047';
        ctx.beginPath();
        ctx.arc((1 - nose.x) * w, nose.y * h, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Half-frame player labels
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = '#ffffff';
    if (isSolo) {
      ctx.fillText('BÉ 1 (1P)', 8, h - 8);
    } else {
      ctx.fillText('BÉ 1', 8, h - 8);
      ctx.fillText('BÉ 2', w / 2 + 8, h - 8);
    }
  }

  disable(): void {
    this.isRunning = false;
    this.isSimulated = false;
    this.calibrating = false;
    this.lastLandmarks = [];

    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    if (this.detector) {
      this.detector.close();
      this.detector = null;
    }
    if (this.pipWrapEl) {
      this.pipWrapEl.classList.add('hidden');
    }
  }
}
