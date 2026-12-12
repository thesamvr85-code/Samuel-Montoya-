const SOUNDS = {
  soft: { freq: 380, type: 'lowpass', dur: 0.14, vol: 0.5 },
  stone: { freq: 900, type: 'bandpass', dur: 0.11, vol: 0.55 },
  wood: { freq: 620, type: 'bandpass', dur: 0.12, vol: 0.5 },
  sand: { freq: 1400, type: 'highpass', dur: 0.13, vol: 0.4 }
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.noise = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate * 0.25;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  burst(kind, volScale, durScale) {
    if (!this.ctx) return;
    const s = SOUNDS[kind] || SOUNDS.soft;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = s.type;
    f.frequency.value = s.freq * (0.85 + Math.random() * 0.3);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    const vol = s.vol * volScale;
    const dur = s.dur * durScale;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  breakBlock(kind) {
    this.burst(kind, 1, 1);
    this.burst(kind, 0.6, 1.6);
  }

  placeBlock(kind) {
    this.burst(kind, 0.8, 0.6);
  }

  step(kind) {
    this.burst(kind, 0.22, 0.5);
  }

  jump() {
    this.burst('soft', 0.15, 0.4);
  }

  hurt() {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(300, t);
    o.frequency.exponentialRampToValueAtTime(130, t + 0.22);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.26);
  }

  win() {
    if (!this.ctx) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const t = this.ctx.currentTime + i * 0.16;
      o.type = 'triangle';
      o.frequency.value = n;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  }
}
