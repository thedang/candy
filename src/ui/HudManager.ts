import type { DifficultyId, PlayerMode } from '../types';
import type { HudSnapshot, PlayerHudState } from '../core/GameEngine';
import { DIFFICULTY_ORDER, DIFFICULTY_PRESETS } from '../core/Difficulty';

export interface HudCallbacks {
  onStartKeyboard: () => void;
  onStartCamera: () => void;
  onStartSimulator: () => void;
  onReplay: () => void;
  onBackToMenu: () => void;
  onSelectDifficulty: (id: DifficultyId) => void;
  onSelectPlayerMode: (mode: PlayerMode) => void;
  onChangeMaxHearts: (hearts: number) => void;
}

function renderHearts(hearts: number, maxHearts: number): string {
  let out = '';
  for (let i = 0; i < maxHearts; i++) {
    out += i < hearts ? '<span>❤️</span>' : '<span class="heart-lost">❤️</span>';
  }
  return out;
}

export class HudManager {
  private readonly p1Card: HTMLElement;
  private readonly p1HeartsEl: HTMLElement;
  private readonly p1ScoreEl: HTMLElement;

  private readonly p2Card: HTMLElement;
  private readonly p2HeartsEl: HTMLElement;
  private readonly p2ScoreEl: HTMLElement;

  private readonly levelTitleEl: HTMLElement;
  private readonly progressFillEl: HTMLElement;
  private readonly markerP1El: HTMLElement;
  private readonly markerP2El: HTMLElement;
  private readonly totalScoreEl: HTMLElement;
  private readonly controlsPillEl: HTMLElement;

  private readonly startModal: HTMLElement;
  private readonly keyGuideGridEl: HTMLElement;
  private readonly cameraErrorEl: HTMLElement;
  private readonly calibrationOverlayEl: HTMLElement;
  private readonly calibrationNumberEl: HTMLElement;
  private readonly endModal: HTMLElement;
  private readonly endTitleEl: HTMLElement;
  private readonly endSubtitleEl: HTMLElement;
  private readonly summaryScoresEl: HTMLElement;
  private readonly endP1ScoreEl: HTMLElement;
  private readonly endP1StatusEl: HTMLElement;
  private readonly endP2BoxEl: HTMLElement;
  private readonly endP2ScoreEl: HTMLElement;
  private readonly endP2StatusEl: HTMLElement;

  private readonly diffButtons: HTMLButtonElement[] = [];
  private readonly modeButtons: HTMLButtonElement[] = [];
  private readonly heartsRangeEl: HTMLInputElement;
  private readonly heartsValueEl: HTMLElement;

  private lastP1HeartsKey = '';
  private lastP2HeartsKey = '';
  private lastMode: PlayerMode | null = null;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    root.innerHTML = `
      <div class="hud-top">
        <div class="hud-card player-card" data-p1-card>
          <div class="player-avatar avatar-p1">🍓</div>
          <div class="player-meta">
            <div class="player-name">BÉ 1</div>
            <div class="player-hearts" data-p1-hearts></div>
            <div class="player-score" data-p1-score>🍬 0 • 0 điểm</div>
          </div>
        </div>

        <div class="hud-card center-card">
          <div class="level-title" data-level-title>MÀN 1 - LÂU ĐÀI KẸO</div>
          <div class="progress-track">
            <div class="progress-fill" data-progress-fill style="width: 0%"></div>
            <div class="progress-marker marker-p1" data-marker-p1 style="left: 0%">1</div>
            <div class="progress-marker marker-p2" data-marker-p2 style="left: 0%">2</div>
          </div>
          <div class="total-score" data-total-score>0 điểm</div>
        </div>

        <div class="hud-card player-card" data-p2-card>
          <div class="player-avatar avatar-p2">🧁</div>
          <div class="player-meta">
            <div class="player-name">BÉ 2</div>
            <div class="player-hearts" data-p2-hearts></div>
            <div class="player-score" data-p2-score>🍬 0 • 0 điểm</div>
          </div>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="controls-pill" data-controls-pill></div>
      </div>

      <div class="modal-backdrop" data-start-modal>
        <div class="modal-card">
          <div class="modal-badge">🍭 CANDY RUN — LÂU ĐÀI KẸO</div>
          <h1 class="modal-title">CANDY RUN 2P</h1>
          <p class="modal-subtitle">Chọn chế độ chơi, số tim (tối đa 10) và tốc độ rồi chạy về Lâu Đài Kẹo!</p>

          <div class="setting-block">
            <div class="setting-label">Chế độ chơi</div>
            <div class="mode-row">
              <button type="button" class="diff-btn" data-mode="1">👤 1 Người</button>
              <button type="button" class="diff-btn active" data-mode="2">👥 2 Người</button>
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-label-row">
              <span class="setting-label">❤️ Số tim tối đa</span>
              <span class="hearts-pill" data-hearts-value>3 tim</span>
            </div>
            <div class="hearts-control-row">
              <button type="button" class="step-btn" data-hearts-dec aria-label="Giảm tim">−</button>
              <input type="range" min="1" max="10" step="1" value="3" class="hearts-range" data-hearts-range />
              <button type="button" class="step-btn" data-hearts-inc aria-label="Tăng tim">+</button>
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-label">Chọn Màn & Tốc độ</div>
            <div class="difficulty-row" data-diff-row>
              ${DIFFICULTY_ORDER
                .map(
                  (id) =>
                    `<button type="button" class="diff-btn${id === 'MEDIUM' ? ' active' : ''}" data-diff="${id}">${DIFFICULTY_PRESETS[id].label}</button>`,
                )
                .join('')}
            </div>
          </div>

          <div class="key-guide-grid" data-key-guide-grid></div>

          <div class="start-actions">
            <button type="button" class="primary-btn" data-start-btn>⌨️ Chơi Bàn Phím</button>
            <button type="button" class="camera-btn" data-camera-btn>📷 Chơi Camera</button>
          </div>
          <div>
            <button type="button" class="sim-btn" data-sim-btn>🧪 Test Giả Lập Camera (Không cần Webcam)</button>
          </div>
          <div class="camera-error hidden" data-camera-error></div>
        </div>
      </div>

      <div class="calibration-overlay hidden" data-calibration-overlay>
        <div class="calibration-card">
          <div class="calibration-label">🧍 Đứng thẳng vào khung Camera để căn chỉnh nhé!</div>
          <div class="calibration-number" data-calibration-number>3</div>
        </div>
      </div>

      <div class="modal-backdrop hidden" data-end-modal>
        <div class="modal-card">
          <div class="modal-badge">🏰 TỔNG KẾT MÀN 1</div>
          <h2 class="modal-title" data-end-title>HOÀN THÀNH!</h2>
          <p class="modal-subtitle" data-end-subtitle></p>

          <div class="summary-scores" data-summary-scores>
            <div class="summary-box">
              <div class="tag-p1">🍓 BÉ 1</div>
              <div class="big-score" data-end-p1-score>0</div>
              <div class="status-tag" data-end-p1-status></div>
            </div>
            <div class="summary-box" data-end-p2-box>
              <div class="tag-p2">🧁 BÉ 2</div>
              <div class="big-score" data-end-p2-score>0</div>
              <div class="status-tag" data-end-p2-status></div>
            </div>
          </div>

          <div class="end-actions">
            <button type="button" class="primary-btn" data-replay-btn>Chơi lại</button>
            <button type="button" class="secondary-btn" data-menu-btn>⚙️ Cài đặt</button>
          </div>
        </div>
      </div>
    `;

    this.p1Card = root.querySelector('[data-p1-card]')!;
    this.p1HeartsEl = root.querySelector('[data-p1-hearts]')!;
    this.p1ScoreEl = root.querySelector('[data-p1-score]')!;
    this.p2Card = root.querySelector('[data-p2-card]')!;
    this.p2HeartsEl = root.querySelector('[data-p2-hearts]')!;
    this.p2ScoreEl = root.querySelector('[data-p2-score]')!;

    this.levelTitleEl = root.querySelector('[data-level-title]')!;
    this.progressFillEl = root.querySelector('[data-progress-fill]')!;
    this.markerP1El = root.querySelector('[data-marker-p1]')!;
    this.markerP2El = root.querySelector('[data-marker-p2]')!;
    this.totalScoreEl = root.querySelector('[data-total-score]')!;
    this.controlsPillEl = root.querySelector('[data-controls-pill]')!;

    this.startModal = root.querySelector('[data-start-modal]')!;
    this.keyGuideGridEl = root.querySelector('[data-key-guide-grid]')!;
    this.cameraErrorEl = root.querySelector('[data-camera-error]')!;
    this.calibrationOverlayEl = root.querySelector('[data-calibration-overlay]')!;
    this.calibrationNumberEl = root.querySelector('[data-calibration-number]')!;
    this.endModal = root.querySelector('[data-end-modal]')!;
    this.endTitleEl = root.querySelector('[data-end-title]')!;
    this.endSubtitleEl = root.querySelector('[data-end-subtitle]')!;
    this.summaryScoresEl = root.querySelector('[data-summary-scores]')!;
    this.endP1ScoreEl = root.querySelector('[data-end-p1-score]')!;
    this.endP1StatusEl = root.querySelector('[data-end-p1-status]')!;
    this.endP2BoxEl = root.querySelector('[data-end-p2-box]')!;
    this.endP2ScoreEl = root.querySelector('[data-end-p2-score]')!;
    this.endP2StatusEl = root.querySelector('[data-end-p2-status]')!;

    this.heartsRangeEl = root.querySelector('[data-hearts-range]')!;
    this.heartsValueEl = root.querySelector('[data-hearts-value]')!;

    root.querySelector('[data-start-btn]')!.addEventListener('click', () => {
      this.setCameraError(null);
      callbacks.onStartKeyboard();
    });
    root.querySelector('[data-camera-btn]')!.addEventListener('click', () => {
      this.setCameraError(null);
      callbacks.onStartCamera();
    });
    root.querySelector('[data-sim-btn]')!.addEventListener('click', () => {
      this.setCameraError(null);
      callbacks.onStartSimulator();
    });
    root.querySelector('[data-replay-btn]')!.addEventListener('click', () => {
      callbacks.onReplay();
    });
    root.querySelector('[data-menu-btn]')!.addEventListener('click', () => {
      callbacks.onBackToMenu();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      this.diffButtons.push(btn);
      btn.addEventListener('click', () => {
        callbacks.onSelectDifficulty(btn.dataset.diff as DifficultyId);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      this.modeButtons.push(btn);
      btn.addEventListener('click', () => {
        callbacks.onSelectPlayerMode(Number(btn.dataset.mode) as PlayerMode);
      });
    });

    this.heartsRangeEl.addEventListener('input', () => {
      callbacks.onChangeMaxHearts(Number(this.heartsRangeEl.value));
    });
    root.querySelector('[data-hearts-dec]')!.addEventListener('click', () => {
      callbacks.onChangeMaxHearts(Number(this.heartsRangeEl.value) - 1);
    });
    root.querySelector('[data-hearts-inc]')!.addEventListener('click', () => {
      callbacks.onChangeMaxHearts(Number(this.heartsRangeEl.value) + 1);
    });
  }

  setCameraError(message: string | null): void {
    if (!message) {
      this.cameraErrorEl.textContent = '';
      this.cameraErrorEl.classList.add('hidden');
      return;
    }
    this.cameraErrorEl.textContent = message;
    this.cameraErrorEl.classList.remove('hidden');
  }

  private renderPlayer(
    card: HTMLElement,
    heartsEl: HTMLElement,
    scoreEl: HTMLElement,
    data: PlayerHudState,
    maxHearts: number,
    playerId: 1 | 2,
  ): void {
    const key = `${data.hearts}/${maxHearts}`;
    if (playerId === 1 && this.lastP1HeartsKey !== key) {
      this.lastP1HeartsKey = key;
      heartsEl.innerHTML = renderHearts(data.hearts, maxHearts);
    } else if (playerId === 2 && this.lastP2HeartsKey !== key) {
      this.lastP2HeartsKey = key;
      heartsEl.innerHTML = renderHearts(data.hearts, maxHearts);
    }
    scoreEl.textContent = `🍬 ${data.candies} • ${data.score} điểm`;
    card.classList.toggle('is-stopped', data.posture === 'STOPPED');
  }

  private renderModeCopy(mode: PlayerMode): void {
    if (this.lastMode === mode) return;
    this.lastMode = mode;

    if (mode === 1) {
      this.controlsPillEl.innerHTML = `
        <span><strong class="tag-p1">CHƠI 1 MÌNH:</strong> A / D hoặc ← / → Né làn • W / ↑ Nhảy • S / ↓ Cúi</span>
      `;
      this.keyGuideGridEl.classList.add('solo');
      this.keyGuideGridEl.innerHTML = `
        <div class="key-guide-box">
          <div class="tag-p1">🍓 BÉ 1 (Chế độ 1 Người)</div>
          <div>Dùng <strong>A / D / W / S</strong> hoặc <strong>← / → / ↑ / ↓</strong> đều điều khiển được!</div>
        </div>
      `;
    } else {
      this.controlsPillEl.innerHTML = `
        <span><strong class="tag-p1">BÉ 1:</strong> A / D Né làn • W Nhảy • S Cúi</span>
        <span><strong class="tag-p2">BÉ 2:</strong> ← / → Né làn • ↑ Nhảy • ↓ Cúi</span>
      `;
      this.keyGuideGridEl.classList.remove('solo');
      this.keyGuideGridEl.innerHTML = `
        <div class="key-guide-box">
          <div class="tag-p1">🍓 BÉ 1 (Đường Trái)</div>
          <div>A / D: Trái / Phải • W: Nhảy • S: Cúi</div>
        </div>
        <div class="key-guide-box">
          <div class="tag-p2">🧁 BÉ 2 (Đường Phải)</div>
          <div>← / →: Trái / Phải • ↑: Nhảy • ↓: Cúi</div>
        </div>
      `;
    }
  }

  render(snapshot: HudSnapshot): void {
    const isSolo = snapshot.playerMode === 1;
    this.renderModeCopy(snapshot.playerMode);

    this.renderPlayer(this.p1Card, this.p1HeartsEl, this.p1ScoreEl, snapshot.p1, snapshot.maxHearts, 1);
    this.p2Card.classList.toggle('hidden-card', isSolo);
    if (!isSolo) {
      this.renderPlayer(this.p2Card, this.p2HeartsEl, this.p2ScoreEl, snapshot.p2, snapshot.maxHearts, 2);
    }

    this.levelTitleEl.textContent = snapshot.levelTitle;
    const p1Pct = Math.round(snapshot.p1.progress * 100);
    const p2Pct = Math.round(snapshot.p2.progress * 100);
    const leadPct = isSolo ? p1Pct : Math.max(p1Pct, p2Pct);
    this.progressFillEl.style.width = `${leadPct}%`;
    this.markerP1El.style.left = `${p1Pct}%`;
    this.markerP1El.classList.toggle('solo-marker', isSolo);
    this.markerP2El.style.left = `${p2Pct}%`;
    this.markerP2El.classList.toggle('hidden', isSolo);

    const total = isSolo ? snapshot.p1.score : snapshot.p1.score + snapshot.p2.score;
    this.totalScoreEl.textContent = `${total} điểm`;

    // Sync settings controls
    this.heartsRangeEl.value = String(snapshot.maxHearts);
    this.heartsValueEl.textContent = `${snapshot.maxHearts} tim`;
    for (const btn of this.diffButtons) {
      btn.classList.toggle('active', btn.dataset.diff === snapshot.difficulty);
    }
    for (const btn of this.modeButtons) {
      btn.classList.toggle('active', Number(btn.dataset.mode) === snapshot.playerMode);
    }

    this.startModal.classList.toggle('hidden', snapshot.state !== 'MENU');
    this.calibrationOverlayEl.classList.toggle('hidden', snapshot.state !== 'CALIBRATING');
    if (snapshot.state === 'CALIBRATING') {
      this.calibrationNumberEl.textContent = String(Math.max(1, Math.ceil(snapshot.countdownSeconds)));
    }
    const isEnded = snapshot.state === 'VICTORY' || snapshot.state === 'GAMEOVER';
    this.endModal.classList.toggle('hidden', !isEnded);

    if (isEnded) {
      this.summaryScoresEl.classList.toggle('solo', isSolo);
      this.endP2BoxEl.classList.toggle('hidden', isSolo);

      if (snapshot.state === 'VICTORY') {
        this.endTitleEl.textContent = '🎉 ĐẾN LÂU ĐÀI KẸO RỒI!';
        if (isSolo) {
          this.endSubtitleEl.textContent = `Xuất sắc! Bé đã hoàn thành màn chơi với ${snapshot.p1.score} điểm!`;
        } else {
          this.endSubtitleEl.textContent =
            snapshot.p1.score > snapshot.p2.score
              ? 'Bé 1 giành điểm cao hơn — Cả hai bé giỏi quá!'
              : snapshot.p2.score > snapshot.p1.score
                ? 'Bé 2 giành điểm cao hơn — Cả hai bé giỏi quá!'
                : 'Hai bé hòa điểm siêu đỉnh!';
        }
      } else {
        this.endTitleEl.textContent = isSolo ? '🍬 CỐ LÊN NHÉ!' : '🍬 CỐ LÊN NHÉ HAI BÉ!';
        this.endSubtitleEl.textContent = isSolo
          ? 'Hết tim mất rồi — Bấm Chơi lại để chinh phục Lâu Đài Kẹo nhé!'
          : 'Cả hai bé đều hết tim rồi — Bấm Chơi lại để chinh phục Lâu Đài Kẹo!';
      }

      this.endP1ScoreEl.textContent = `${snapshot.p1.score} điểm`;
      this.endP1StatusEl.textContent =
        snapshot.p1.posture === 'FINISHED' ? '🏆 Đã về đích' : '💫 Hết tim';
      this.endP2ScoreEl.textContent = `${snapshot.p2.score} điểm`;
      this.endP2StatusEl.textContent =
        snapshot.p2.posture === 'FINISHED' ? '🏆 Đã về đích' : '💫 Hết tim';
    }
  }
}

