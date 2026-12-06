// Procedural WebAudio Foley Engine (#48) — zero binary assets, rate-limited granular synthesis

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  public muted = false;

  private lastExplosionMs = 0;
  private lastSparkMs = 0;
  private lastFizzMs = 0;
  private lastGeigerMs = 0;
  private lastAmbientMs = 0;

  public unlock(): void {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 0.6);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuf = buf;
      } catch {
        this.ctx = null;
      }
    } else if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (!m) this.unlock();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  public playExplosion(power = 5): void {
    if (this.muted || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const tMs = this.nowMs();
    if (tMs - this.lastExplosionMs < 95) return;
    this.lastExplosionMs = tMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(480, 180 + power * 24), now);
    filter.frequency.exponentialRampToValueAtTime(48, now + 0.38);

    const gain = this.ctx.createGain();
    const peak = Math.min(0.32, 0.08 + power * 0.02);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.44);
  }

  public playSpark(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const tMs = this.nowMs();
    if (tMs - this.lastSparkMs < 80) return;
    this.lastSparkMs = tMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1600 + Math.random() * 1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playFizz(): void {
    if (this.muted || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const tMs = this.nowMs();
    if (tMs - this.lastFizzMs < 130) return;
    this.lastFizzMs = tMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400, now);
    filter.Q.setValueAtTime(2.5, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.15);
  }

  public playGeiger(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const tMs = this.nowMs();
    if (tMs - this.lastGeigerMs < 42) return;
    this.lastGeigerMs = tMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2900, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.016);
  }

  public emitAmbient(fireCount: number, waterFlowCount: number): void {
    if (this.muted || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const tMs = this.nowMs();
    if (tMs - this.lastAmbientMs < 240) return;
    this.lastAmbientMs = tMs;

    if (fireCount > 12) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100 + Math.random() * 800, now);
      bp.Q.setValueAtTime(1.4, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.min(0.04, fireCount * 0.00018), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(bp).connect(gain).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.18);
    } else if (waterFlowCount > 30) {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(750 + Math.random() * 450, now);
      lp.Q.setValueAtTime(1.1, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.min(0.024, waterFlowCount * 0.00006), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(lp).connect(gain).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.2);
    }
  }
}
