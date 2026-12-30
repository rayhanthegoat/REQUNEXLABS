// Procedural Web Audio API sound effects (disabled by default until user enables)

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;

  setEnabled(value: boolean) {
    this.enabled = value;
  }

  isEnabled() {
    return this.enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.08, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.playTone(540, 0.05, 'triangle', 0.04);
  }

  playBuy() {
    this.playTone(440, 0.12, 'triangle', 0.07, 0);
    this.playTone(659.25, 0.18, 'sine', 0.08, 0.07);
  }

  playSell(profitable: boolean) {
    if (profitable) {
      this.playTone(523.25, 0.12, 'triangle', 0.07, 0);
      this.playTone(659.25, 0.12, 'triangle', 0.07, 0.06);
      this.playTone(783.99, 0.22, 'sine', 0.08, 0.12);
    } else {
      this.playTone(392, 0.14, 'triangle', 0.06, 0);
      this.playTone(329.63, 0.2, 'sine', 0.06, 0.08);
    }
  }

  playReward() {
    this.playTone(587.33, 0.1, 'sine', 0.07, 0);
    this.playTone(783.99, 0.1, 'sine', 0.07, 0.08);
    this.playTone(1046.5, 0.26, 'triangle', 0.08, 0.16);
  }

  playLevelUp() {
    this.playTone(440, 0.12, 'triangle', 0.08, 0);
    this.playTone(554.37, 0.12, 'triangle', 0.08, 0.08);
    this.playTone(659.25, 0.12, 'triangle', 0.08, 0.16);
    this.playTone(880, 0.32, 'sine', 0.09, 0.24);
  }

  playError() {
    this.playTone(210, 0.14, 'sawtooth', 0.05, 0);
  }
}

export const soundEngine = new SoundEngine();
