class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicEnabled = true;
  private ducked = false;

  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private cityGain: GainNode | null = null;
  private cityNoiseStarted = false;

  private musicGain: GainNode | null = null;
  private musicInterval: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx && this.musicEnabled && !this.musicInterval) {
      this.startMusicLoop();
    }
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(m ? 0 : 0.85, now, 0.05);
      }
      if (m && this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      }
      if (m && this.cityGain) {
        this.cityGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (this.ctx && this.musicGain) {
      const target = !enabled || this.muted ? 0 : this.ducked ? 0.016 : 0.05;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
    }
    if (enabled && !this.muted && this.ctx && !this.musicInterval) {
      this.startMusicLoop();
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public setVoiceDucking(speaking: boolean) {
    this.ducked = speaking;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.musicGain) {
      const target =
        !this.musicEnabled || this.muted ? 0 : speaking ? 0.016 : 0.05;
      this.musicGain.gain.setTargetAtTime(target, now, 0.12);
    }
    if (this.cityGain && !this.muted) {
      this.cityGain.gain.setTargetAtTime(speaking ? 0.008 : 0.022, now, 0.12);
    }
  }

  private getDest(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.masterGain ?? ctx.destination;
  }

  private startMusicLoop() {
    if (typeof window === 'undefined' || this.musicInterval) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled && !this.muted ? 0.05 : 0;
      this.musicGain.connect(this.masterGain ?? ctx.destination);
    }

    // Optimum ambient synthwave progression (D minor -> Bb -> C -> A)
    const chords = [
      [146.83, 220.0, 293.66, 349.23],
      [116.54, 174.61, 233.08, 293.66],
      [130.81, 196.0, 261.63, 329.63],
      [110.0, 164.81, 220.0, 277.18],
    ];

    this.musicInterval = window.setInterval(() => {
      if (this.muted || !this.musicEnabled || !this.ctx || !this.musicGain) return;
      if (this.ctx.state !== 'running') return;

      const now = this.ctx.currentTime;
      const chordIdx = Math.floor(this.musicStep / 8) % chords.length;
      const noteIdx = this.musicStep % 4;
      const chord = chords[chordIdx];

      // Warm arpeggio pulse
      const arpOsc = this.ctx.createOscillator();
      const arpGain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      arpOsc.type = 'triangle';
      arpOsc.frequency.setValueAtTime(chord[noteIdx], now);
      arpGain.gain.setValueAtTime(0.001, now);
      arpGain.gain.linearRampToValueAtTime(0.16, now + 0.03);
      arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      arpOsc.connect(filter);
      filter.connect(arpGain);
      arpGain.connect(this.musicGain);
      arpOsc.start(now);
      arpOsc.stop(now + 0.36);

      // Deep sub-bass anchor on beat 0 & 4
      if (this.musicStep % 4 === 0) {
        const bassOsc = this.ctx.createOscillator();
        const bassGain = this.ctx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(chord[0] * 0.5, now);
        bassGain.gain.setValueAtTime(0.001, now);
        bassGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        bassOsc.connect(bassGain);
        bassGain.connect(this.musicGain);
        bassOsc.start(now);
        bassOsc.stop(now + 0.65);
      }

      this.musicStep += 1;
    }, 340);
  }

  public playFootstep(isRunning: boolean) {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isRunning ? 125 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.065);
    gain.gain.setValueAtTime(isRunning ? 0.065 : 0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playImpact(intensity = 0.6) {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.16, Math.max(0.03, intensity * 0.14));
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + intensity * 60, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playJump() {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playPickup(isKey = false) {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const freqs = isKey ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 880];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isKey ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.055);
      gain.gain.setValueAtTime(0.08, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.2);
    });
  }

  public playCheckpoint() {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      gain.gain.setValueAtTime(0.09, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.24);
    });
  }

  public playMissionComplete() {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  public playDamage() {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.18);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playDoorToggle() {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.1);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playVoiceChime() {
    const ctx = this.ensureContext();
    const dest = this.getDest();
    if (!ctx || !dest) return;
    const now = ctx.currentTime;
    [660, 880].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.06);
      gain.gain.setValueAtTime(0.05, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.14);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.15);
    });
  }

  public updateAmbientCity(active: boolean, isDriving: boolean, speedRatio: number) {
    if (this.muted || !this.ctx || !active) {
      if (this.cityGain && this.ctx) {
        this.cityGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }

    if (!this.cityNoiseStarted) {
      this.cityNoiseStarted = true;
      const sampleRate = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.03 * white) / 1.03;
        lastOut = data[i];
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;

      this.cityGain = this.ctx.createGain();
      this.cityGain.gain.value = 0.02;
      src.connect(filter);
      filter.connect(this.cityGain);
      this.cityGain.connect(this.masterGain ?? this.ctx.destination);
      src.start();
    }

    if (this.cityGain) {
      const base = this.ducked ? 0.008 : isDriving ? 0.028 + speedRatio * 0.025 : 0.02;
      this.cityGain.gain.setTargetAtTime(base, this.ctx.currentTime, 0.15);
    }
  }

  public updateEngine(active: boolean, speedRatio: number) {
    if (this.muted || !this.ctx) {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }
    if (active && !this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain ?? this.ctx.destination);
      this.engineOsc.start();
    }
    if (this.engineOsc && this.engineGain && this.engineFilter) {
      const now = this.ctx.currentTime;
      if (!active) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      } else {
        const clamped = Math.min(1.25, Math.max(0, speedRatio));
        this.engineOsc.frequency.setTargetAtTime(52 + clamped * 125, now, 0.06);
        this.engineFilter.frequency.setTargetAtTime(280 + clamped * 520, now, 0.06);
        const targetGain = (this.ducked ? 0.012 : 0.026) + clamped * (this.ducked ? 0.012 : 0.028);
        this.engineGain.gain.setTargetAtTime(targetGain, now, 0.06);
      }
    }
  }
}

export const soundEngine = new SoundEngine();
