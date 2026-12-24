export type AmbientKind = 'off' | 'desert' | 'stars';

export class GameAudio {
  private ctx: AudioContext | null = null;
  muted = false;
  speechEnabled = false;
  private ambient: AmbientKind = 'off';
  private ambientNodes: Array<AudioNode | OscillatorNode | AudioBufferSourceNode> = [];
  private ambientGain: GainNode | null = null;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
      this.stopAmbient();
    } else if (this.ambient !== 'off') {
      this.startAmbient(this.ambient);
    }
  }

  setSpeechEnabled(enabled: boolean): void {
    this.speechEnabled = enabled;
    if (!enabled) this.stopSpeech();
  }

  unlock(): void {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (!this.muted && this.ambient !== 'off' && !this.ambientGain) this.startAmbient(this.ambient);
      });
    } else if (!this.muted && this.ambient !== 'off' && !this.ambientGain) {
      this.startAmbient(this.ambient);
    }
  }

  setAmbient(kind: AmbientKind): void {
    this.ambient = kind;
    this.stopAmbient();
    if (kind !== 'off' && !this.muted) this.startAmbient(kind);
  }

  speak(text: string, who: 'narrator' | 'prince' | 'rose' | 'adult' = 'narrator'): void {
    if (!this.speechEnabled || this.muted) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = text.replace(/[「」『』《》]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    this.stopSpeech();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'zh-CN';
    utter.rate = who === 'prince' ? 1.05 : who === 'rose' ? 1.08 : 0.95;
    utter.pitch = who === 'prince' ? 1.25 : who === 'rose' ? 1.35 : who === 'adult' ? 0.85 : 1;
    utter.volume = 0.9;
    const voices = window.speechSynthesis.getVoices();
    const zh = voices.find((v) => /zh|chinese|中文/i.test(`${v.lang} ${v.name}`));
    if (zh) utter.voice = zh;
    window.speechSynthesis.speak(utter);
  }

  stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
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

  windGust(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.9, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  engineSputter(): void {
    this.tone([
      { freq: 90, dur: 0.08, type: 'sawtooth', gain: 0.03 },
      { freq: 70, dur: 0.1, type: 'sawtooth', gain: 0.025, delay: 0.1 },
      { freq: 110, dur: 0.07, type: 'square', gain: 0.02, delay: 0.22 },
    ]);
  }

  wrench(): void {
    this.tone([
      { freq: 420, dur: 0.05, type: 'square', gain: 0.03 },
      { freq: 280, dur: 0.08, type: 'triangle', gain: 0.035, delay: 0.04 },
    ]);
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

  starLift(): void {
    this.tone([
      { freq: 523, dur: 0.2, type: 'sine', gain: 0.04 },
      { freq: 784, dur: 0.28, type: 'sine', gain: 0.035, delay: 0.12 },
      { freq: 1046, dur: 0.4, type: 'triangle', gain: 0.03, delay: 0.28 },
    ]);
  }

  private startAmbient(kind: AmbientKind): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx;
    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = kind === 'desert' ? 0.035 : 0.028;
    this.ambientGain.connect(ctx.destination);

    if (kind === 'desert') {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 280;
      filter.Q.value = 0.7;
      src.connect(filter);
      filter.connect(this.ambientGain);
      src.start();
      this.ambientNodes.push(src, filter);
    } else {
      const pad = (freq: number, type: OscillatorType, gainAmt: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.value = gainAmt;
        osc.connect(gain);
        gain.connect(this.ambientGain!);
        osc.start();
        this.ambientNodes.push(osc, gain);
      };
      pad(196, 'sine', 0.012);
      pad(246.94, 'triangle', 0.008);
      pad(392, 'sine', 0.006);
    }
  }

  private stopAmbient(): void {
    for (const node of this.ambientNodes) {
      try {
        if ('stop' in node) (node as AudioBufferSourceNode | OscillatorNode).stop();
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    this.ambientNodes = [];
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // ignore
      }
      this.ambientGain = null;
    }
  }

  private ready(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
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
