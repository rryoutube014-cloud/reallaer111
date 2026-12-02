// Gentle synthesized Web Audio API feedback for phase transitions & key actions

class NightfallAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(freq: number, durationSec = 0.18, type: OscillatorType = 'sine', volume = 0.06): void {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationSec + 0.02);
    } catch {
      // Ignore audio errors on locked browsers
    }
  }

  public playPhaseChange(phase: string): void {
    if (phase === 'NIGHT') {
      this.playTone(196, 0.35, 'triangle', 0.07);
      setTimeout(() => this.playTone(146.8, 0.45, 'sine', 0.06), 140);
    } else if (phase === 'DAY') {
      this.playTone(392, 0.25, 'sine', 0.06);
      setTimeout(() => this.playTone(523.25, 0.35, 'sine', 0.06), 120);
    } else if (phase === 'VOTING') {
      this.playTone(293.66, 0.22, 'triangle', 0.06);
      setTimeout(() => this.playTone(349.23, 0.28, 'triangle', 0.06), 110);
    } else if (phase === 'GAME_OVER') {
      this.playTone(261.63, 0.25, 'sine', 0.06);
      setTimeout(() => this.playTone(329.63, 0.25, 'sine', 0.06), 110);
      setTimeout(() => this.playTone(392.0, 0.45, 'sine', 0.07), 220);
    }
  }

  public playConfirm(): void {
    this.playTone(587.33, 0.12, 'sine', 0.05);
  }
}

export const soundFx = new NightfallAudio();
