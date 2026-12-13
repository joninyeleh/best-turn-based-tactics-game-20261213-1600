// Procedural WebAudio: synthesized effects and a quiet ember-toned music loop.
// No audio files; everything is oscillators and filtered noise.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, duration, { type = 'sine', volume = 0.2, slideTo = null, delay = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  noise(duration, { volume = 0.15, filterFreq = 1200, delay = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(t0);
  }

  click() { this.tone(660, 0.06, { type: 'triangle', volume: 0.12 }); }
  select() { this.tone(520, 0.08, { type: 'triangle', volume: 0.14, slideTo: 780 }); }
  step() { this.noise(0.05, { volume: 0.05, filterFreq: 500 }); }
  sword() { this.noise(0.16, { volume: 0.2, filterFreq: 2600 }); this.tone(180, 0.12, { type: 'sawtooth', volume: 0.06, slideTo: 70 }); }
  bow() { this.tone(900, 0.18, { type: 'sine', volume: 0.1, slideTo: 300 }); }
  fire() { this.noise(0.45, { volume: 0.22, filterFreq: 700 }); this.tone(90, 0.4, { type: 'sawtooth', volume: 0.08, slideTo: 45 }); }
  heal() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.22, { type: 'sine', volume: 0.12, delay: i * 0.09 })); }
  shield() { this.tone(240, 0.25, { type: 'triangle', volume: 0.16, slideTo: 360 }); }
  hit() { this.noise(0.1, { volume: 0.18, filterFreq: 900 }); this.tone(140, 0.1, { type: 'square', volume: 0.07, slideTo: 80 }); }
  miss() { this.noise(0.14, { volume: 0.08, filterFreq: 3200 }); }
  death() { this.tone(320, 0.5, { type: 'triangle', volume: 0.16, slideTo: 60 }); }
  turn() { this.tone(392, 0.14, { type: 'triangle', volume: 0.12 }); this.tone(523, 0.18, { type: 'triangle', volume: 0.12, delay: 0.12 }); }
  victory() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', volume: 0.16, delay: i * 0.16 })); }
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.4, { type: 'triangle', volume: 0.15, delay: i * 0.2 })); }

  startMusic() {
    if (this.musicTimer || !this.ensure()) return;
    // Slow D-minor arpeggio, quiet enough to sit under the battle.
    const chords = [
      [146.8, 220, 293.7, 349.2],
      [130.8, 196, 261.6, 329.6],
      [116.5, 174.6, 233.1, 293.7],
      [110, 164.8, 220, 277.2],
    ];
    const playStep = () => {
      if (this.muted) return;
      const chord = chords[Math.floor(this.musicStep / 4) % chords.length];
      const note = chord[this.musicStep % 4];
      this.tone(note, 1.4, { type: 'triangle', volume: 0.045 });
      if (this.musicStep % 8 === 0) this.tone(chord[0] / 2, 2.8, { type: 'sine', volume: 0.06 });
      this.musicStep += 1;
    };
    playStep();
    this.musicTimer = setInterval(playStep, 620);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
