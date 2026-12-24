export class GameAudio {
  private ctx: AudioContext | null = null;
  muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  unlock(): void {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  chime(): void {
    this.tone([
      { freq: 784, dur: 0.12, type: 'sine', gain: 0.05 },
      { freq: 1174, dur: 0.18, type: 'triangle', gain: 0.035, delay: 0.06 },
    ]);
  }

  pop(): void {
    this.tone([
      { freq: 220, dur: 0.08, type: 'square', gain: 0.03 },
      { freq: 520, dur: 0.12, type: 'triangle', gain: 0.04, delay: 0.03 },
    ]);
  }

  whoosh(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.28, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 680;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  crayon(): void {
    this.tone([{ freq: 640, dur: 0.05, type: 'triangle', gain: 0.02 }]);
  }

  woodTap(): void {
    this.tone([
      { freq: 180, dur: 0.07, type: 'square', gain: 0.035 },
      { freq: 320, dur: 0.08, type: 'triangle', gain: 0.03, delay: 0.02 },
    ]);
  }

  laugh(): void {
    this.tone([
      { freq: 520, dur: 0.08, type: 'sine', gain: 0.04 },
      { freq: 660, dur: 0.1, type: 'sine', gain: 0.035, delay: 0.08 },
    ]);
  }

  upgrade(): void {
    this.tone([
      { freq: 392, dur: 0.16, type: 'triangle', gain: 0.045 },
      { freq: 523, dur: 0.18, type: 'triangle', gain: 0.04, delay: 0.08 },
      { freq: 659, dur: 0.28, type: 'sine', gain: 0.05, delay: 0.16 },
    ]);
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensure();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    return this.ctx;
  }

  private tone(
    notes: Array<{ freq: number; dur: number; type: OscillatorType; gain: number; delay?: number }>,
  ): void {
    const ctx = this.ready();
    if (!ctx) return;
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.value = note.freq;
      const start = ctx.currentTime + (note.delay ?? 0);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(note.gain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + note.dur + 0.02);
    }
  }
}
