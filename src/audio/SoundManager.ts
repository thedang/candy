const BGM_NOTES_HZ = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 880.0, 783.99]; // C5-E5-G5-E5-D5-E5-A5-G5

export class SoundManager {
  muted = false;
  private ctx: AudioContext | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopBgm();
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playCandy(): void {
    this.playTone(1046.5, 1318.5, 0.11, 'sine', 0.16, 0);
    this.playTone(1318.5, 1568.0, 0.14, 'triangle', 0.12, 0.06);
  }

  playJump(): void {
    this.playTone(280, 620, 0.16, 'sine', 0.18);
  }

  playDuck(): void {
    this.playTone(420, 190, 0.12, 'triangle', 0.14);
  }

  playHit(): void {
    this.playTone(185, 85, 0.22, 'sawtooth', 0.13);
  }

  playTick(): void {
    this.playTone(660, 660, 0.08, 'sine', 0.14);
  }

  playVictory(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((hz, idx) => {
      this.playTone(hz, hz, 0.24, 'triangle', 0.16, idx * 0.09);
    });
  }

  startBgm(): void {
    if (this.muted || this.bgmTimer !== null || typeof window === 'undefined') return;
    this.ensureContext();
    this.bgmStep = 0;
    this.bgmTimer = window.setInterval(() => {
      if (this.muted) return;
      const note = BGM_NOTES_HZ[this.bgmStep % BGM_NOTES_HZ.length];
      this.bgmStep++;
      this.playTone(note, note, 0.18, 'sine', 0.045);
    }, 280);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
