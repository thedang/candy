import type { PersistedSettings } from '../core/Difficulty';
import { DEFAULT_POSE_SENSITIVITY, type PoseSensitivity } from '../input/PoseTracker';

export interface SettingsPanelCallbacks {
  onToggleMute: (muted: boolean) => void;
  onSensitivityChange: (sensitivity: PoseSensitivity) => void;
  onRecalibrate: () => void;
}

export class SettingsPanel {
  private readonly muteBtn: HTMLButtonElement;
  private readonly drawerEl: HTMLElement;
  private readonly laneInput: HTMLInputElement;
  private readonly laneValEl: HTMLElement;
  private readonly jumpInput: HTMLInputElement;
  private readonly jumpValEl: HTMLElement;
  private readonly duckInput: HTMLInputElement;
  private readonly duckValEl: HTMLElement;

  private muted: boolean;
  private sensitivity: PoseSensitivity;

  constructor(container: HTMLElement, initial: PersistedSettings, callbacks: SettingsPanelCallbacks) {
    this.muted = initial.muted;
    this.sensitivity = { ...initial.sensitivity };

    const wrap = document.createElement('div');
    wrap.className = 'floating-tools';
    wrap.innerHTML = `
      <div class="tool-buttons">
        <button type="button" class="tool-pill" data-mute-btn></button>
        <button type="button" class="tool-pill" data-tuner-toggle>⚙️ Độ nhạy Camera</button>
      </div>

      <div class="tuner-drawer hidden" data-tuner-drawer>
        <div class="tuner-title">🎛️ Tinh chỉnh Camera Phòng Khách</div>

        <label class="tuner-row">
          <span>Bước sang làn <strong data-lane-val></strong></span>
          <input type="range" min="0.03" max="0.14" step="0.005" data-lane-input />
        </label>

        <label class="tuner-row">
          <span>Độ nhạy Nhảy <strong data-jump-val></strong></span>
          <input type="range" min="0.10" max="0.35" step="0.01" data-jump-input />
        </label>

        <label class="tuner-row">
          <span>Độ nhạy Cúi <strong data-duck-val></strong></span>
          <input type="range" min="0.14" max="0.40" step="0.01" data-duck-input />
        </label>

        <div class="tuner-actions">
          <button type="button" class="tuner-action-btn" data-recal-btn>🔄 Căn chỉnh 3s</button>
          <button type="button" class="tuner-action-btn" data-reset-btn>↩️ Mặc định</button>
        </div>
      </div>
    `;

    container.appendChild(wrap);

    this.muteBtn = wrap.querySelector('[data-mute-btn]')!;
    this.drawerEl = wrap.querySelector('[data-tuner-drawer]')!;
    this.laneInput = wrap.querySelector('[data-lane-input]')!;
    this.laneValEl = wrap.querySelector('[data-lane-val]')!;
    this.jumpInput = wrap.querySelector('[data-jump-input]')!;
    this.jumpValEl = wrap.querySelector('[data-jump-val]')!;
    this.duckInput = wrap.querySelector('[data-duck-input]')!;
    this.duckValEl = wrap.querySelector('[data-duck-val]')!;

    this.syncUI();

    this.muteBtn.addEventListener('click', () => {
      this.muted = !this.muted;
      this.syncUI();
      callbacks.onToggleMute(this.muted);
    });

    wrap.querySelector('[data-tuner-toggle]')!.addEventListener('click', () => {
      this.drawerEl.classList.toggle('hidden');
    });

    const onSliderChange = (): void => {
      this.sensitivity = {
        ...this.sensitivity,
        laneOffset: Number(this.laneInput.value),
        jumpThreshold: Number(this.jumpInput.value),
        duckThreshold: Number(this.duckInput.value),
      };
      this.syncUI();
      callbacks.onSensitivityChange({ ...this.sensitivity });
    };

    this.laneInput.addEventListener('input', onSliderChange);
    this.jumpInput.addEventListener('input', onSliderChange);
    this.duckInput.addEventListener('input', onSliderChange);

    wrap.querySelector('[data-recal-btn]')!.addEventListener('click', () => {
      callbacks.onRecalibrate();
    });

    wrap.querySelector('[data-reset-btn]')!.addEventListener('click', () => {
      this.sensitivity = { ...DEFAULT_POSE_SENSITIVITY };
      this.syncUI();
      callbacks.onSensitivityChange({ ...this.sensitivity });
    });
  }

  private syncUI(): void {
    this.muteBtn.textContent = this.muted ? '🔇 Tắt tiếng' : '🔊 Âm thanh';
    this.laneInput.value = String(this.sensitivity.laneOffset);
    this.laneValEl.textContent = `${Math.round(this.sensitivity.laneOffset * 200)}%`;
    this.jumpInput.value = String(this.sensitivity.jumpThreshold);
    this.jumpValEl.textContent = `${Math.round(this.sensitivity.jumpThreshold * 100)}%`;
    this.duckInput.value = String(this.sensitivity.duckThreshold);
    this.duckValEl.textContent = `${Math.round(this.sensitivity.duckThreshold * 100)}%`;
  }
}
