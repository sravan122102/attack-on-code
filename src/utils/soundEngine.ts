// Zero-dependency Web Audio API 8-bit chiptune synthesizer
// Produces crisp retro arcade feedback for stickman test-case advances, knockdowns, and high scores.

class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(next: boolean) {
    this.enabled = next;
  }

  public isEnabled() {
    return this.enabled;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
    gainPeak = 0.06,
    delaySec = 0,
    slideToFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playClick() {
    this.playTone(540, 0.045, 'square', 0.035);
  }

  public playCompileStart() {
    this.playTone(330, 0.07, 'triangle', 0.05, 0);
    this.playTone(440, 0.07, 'triangle', 0.05, 0.07);
  }

  public playTestPass(stepIndex: number) {
    // Ascending pentatonic coin chime as stickman jumps forward & gains a life
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const base = scale[stepIndex % scale.length];
    this.playTone(base, 0.08, 'square', 0.045, 0);
    this.playTone(base * 1.25, 0.11, 'square', 0.04, 0.065);
  }

  public playVictoryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.08, 0.16, 0.25, 0.38, 0.48];
    const durations = [0.09, 0.09, 0.09, 0.14, 0.1, 0.32];
    notes.forEach((n, idx) => {
      this.playTone(n, durations[idx], 'square', 0.05, delays[idx]);
    });
  }

  public playKnockdown() {
    // Descending arcade fall + thud
    this.playTone(420, 0.22, 'sawtooth', 0.055, 0, 110);
    this.playTone(140, 0.16, 'square', 0.05, 0.2, 65);
  }

  public playCompileError() {
    this.playTone(185, 0.12, 'sawtooth', 0.05, 0);
    this.playTone(150, 0.2, 'sawtooth', 0.05, 0.13);
  }

  public playJoinContest() {
    this.playTone(440, 0.07, 'square', 0.04, 0);
    this.playTone(659.25, 0.07, 'square', 0.04, 0.075);
    this.playTone(880, 0.16, 'square', 0.045, 0.15);
  }

  public playRankUp() {
    this.playTone(698.46, 0.06, 'triangle', 0.045, 0);
    this.playTone(932.33, 0.12, 'triangle', 0.045, 0.06);
  }
}

export const soundEngine = new ArcadeSoundEngine();
