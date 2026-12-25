import type { PowerUpType } from '../shared/types.ts';

/**
 * Procedural Web Audio synthesizer for Color Clash.
 * Generates tactile paint pops, splashes, power-up effects, countdown tones,
 * victory fanfares, and an optional upbeat arcade background groove — zero external MP3s needed.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private sfxVolume = 0.65;
  private musicVolume = 0.25;
  private paintStreak = 0;
  private lastPaintAt = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private unlocked = false;

  public configure(opts: {
    soundEnabled: boolean;
    musicEnabled: boolean;
    sfxVolume: number;
    musicVolume: number;
  }): void {
    this.soundEnabled = opts.soundEnabled;
    this.musicEnabled = opts.musicEnabled;
    this.sfxVolume = Math.max(0, Math.min(1, opts.sfxVolume));
    this.musicVolume = Math.max(0, Math.min(1, opts.musicVolume));

    if (!this.musicEnabled || !this.soundEnabled) {
      this.stopMusic();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
  }

  private getCtx(): AudioContext | null {
    if (!this.soundEnabled || !this.unlocked || !this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playPaintTile(isSteal: boolean): void {
    const ctx = this.getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    if (now - this.lastPaintAt < 0.045) return; // gentle rate limit

    if (now - this.lastPaintAt < 0.4) {
      this.paintStreak = Math.min(this.paintStreak + 1, 7);
    } else {
      this.paintStreak = 0;
    }
    this.lastPaintAt = now;

    // Bright pentatonic progression so painting trails feels musical
    const scale = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const baseFreq = scale[this.paintStreak % scale.length];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSteal ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isSteal ? baseFreq * 0.82 : baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(
      isSteal ? baseFreq * 1.18 : baseFreq * 1.35,
      now + 0.065
    );

    const vol = (isSteal ? 0.14 : 0.09) * this.sfxVolume;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isSteal ? 0.11 : 0.08));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playPowerUpPickup(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14 * this.sfxVolume, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playPowerUpActivate(type: PowerUpType): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'bomb') {
      // Sub thump + filtered splash burst
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
      g.gain.setValueAtTime(0.38 * this.sfxVolume, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);

      const bufferSize = Math.floor(ctx.sampleRate * 0.28);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.25);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.28 * this.sfxVolume, now);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      noise.start(now);
      return;
    }

    if (type === 'speed') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);
      filter.frequency.exponentialRampToValueAtTime(2600, now + 0.22);
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.22);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14 * this.sfxVolume, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
      return;
    }

    if (type === 'shield') {
      [392, 587.33, 783.99].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.03);
        g.gain.setValueAtTime(0.0001, now + idx * 0.03);
        g.gain.linearRampToValueAtTime(0.12 * this.sfxVolume, now + idx * 0.03 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.03);
        osc.stop(now + 0.48);
      });
      return;
    }

    // Magnet pulse
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(550, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.28);
    g.gain.setValueAtTime(0.18 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playCountdownTick(value: number): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = value === 0 ? 'triangle' : 'sine';
    const freq = value === 0 ? 880 : 440;
    osc.frequency.setValueAtTime(freq, now);
    if (value === 0) {
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.18);
    }
    const dur = value === 0 ? 0.34 : 0.14;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.2 * this.sfxVolume, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playVictory(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0, d: 0.12 },
      { f: 659.25, t: 0.1, d: 0.12 },
      { f: 783.99, t: 0.2, d: 0.12 },
      { f: 1046.5, t: 0.32, d: 0.42 },
    ];
    melody.forEach((n) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);
      g.gain.setValueAtTime(0.0001, now + n.t);
      g.gain.linearRampToValueAtTime(0.18 * this.sfxVolume, now + n.t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  public playButtonClick(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.05);
    g.gain.setValueAtTime(0.08 * this.sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public startMusic(): void {
    if (this.musicTimer !== null || !this.musicEnabled || !this.soundEnabled) return;
    const bassLine = [146.83, 146.83, 174.61, 196.0, 130.81, 130.81, 164.81, 174.61];
    const arp = [587.33, 440, 523.25, 659.25, 587.33, 392, 523.25, 440];
    this.musicTimer = window.setInterval(() => {
      const ctx = this.getCtx();
      if (!ctx || !this.musicEnabled || this.musicVolume <= 0.01) return;
      const now = ctx.currentTime;
      const i = this.musicStep % bassLine.length;

      // Soft rounded bass pulse
      const bass = ctx.createOscillator();
      const bg = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(bassLine[i], now);
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.075 * this.musicVolume, now + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
      bass.connect(bg);
      bg.connect(ctx.destination);
      bass.start(now);
      bass.stop(now + 0.22);

      // Gentle arcade plink on alternating steps
      if (this.musicStep % 2 === 0) {
        const plink = ctx.createOscillator();
        const pg = ctx.createGain();
        plink.type = 'triangle';
        plink.frequency.setValueAtTime(arp[i], now);
        pg.gain.setValueAtTime(0.0001, now);
        pg.gain.linearRampToValueAtTime(0.032 * this.musicVolume, now + 0.01);
        pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        plink.connect(pg);
        pg.connect(ctx.destination);
        plink.start(now);
        plink.stop(now + 0.15);
      }

      this.musicStep++;
    }, 240);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
