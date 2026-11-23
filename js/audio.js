// 소리: 효과음(Web Audio, 지연 없이) + 배경 음악(반복 재생, 부드러운 전환)
import { S } from './store.js';

const SFX = ['stone1', 'stone2', 'stone3', 'click', 'back', 'open', 'confirm', 'error', 'toggle', 'select', 'tick', 'warn', 'block', 'three', 'four',
  'invite', 'drop', 'pop', 'levelup', 'achieve', 'promote', 'star', 'demote', 'sad', 'start', 'boss', 'win', 'lose'];
const base = 'assets/audio/';

class Sound {
  constructor() { this.ctx = null; this.buf = {}; this.el = null; this.cur = null; this.ducked = false; this.unlocked = false; this.loading = null; }
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination);
      this.setVolumes();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.loading = Promise.all(SFX.map(n => this.load(n)));
    } catch (e) { console.warn('audio', e); }
    if (this.pendingBgm) { const b = this.pendingBgm; this.pendingBgm = null; this.bgm(b, true); }
  }
  async load(n) {
    try {
      const r = await fetch(base + 'sfx/' + n + '.mp3');
      const ab = await r.arrayBuffer();
      this.buf[n] = await new Promise((ok, no) => this.ctx.decodeAudioData(ab, ok, no));
    } catch (e) { /* 없는 소리는 무시 */ }
  }
  setVolumes() {
    if (this.gain) this.gain.gain.value = S.settings.sfx;
    if (this.el) this.el.volume = this.ducked ? S.settings.bgm * 0.25 : S.settings.bgm;
  }
  play(n, { rate = 1, vol = 1 } = {}) {
    if (!this.ctx || !this.buf[n] || S.settings.sfx <= 0) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const src = this.ctx.createBufferSource(); src.buffer = this.buf[n]; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(this.gain); src.start();
  }
  stone(kind = 'stone') {
    if (kind === 'stone') this.play('stone' + (1 + Math.floor(Math.random() * 3)), { rate: 0.94 + Math.random() * 0.1, vol: 1 });
    else this.play(kind, { rate: 0.95 + Math.random() * 0.1 });
  }
  // 배경 음악
  bgm(name, force) {
    if (!this.unlocked) { this.pendingBgm = name; return; }
    if (this.cur === name && !force && this.el) return;
    this.cur = name;
    const old = this.el;
    if (old) this.fade(old, old.volume, 0, 600, () => { old.pause(); old.src = ''; });
    if (!name) { this.el = null; return; }
    const el = new Audio(base + 'bgm/' + name + '.mp3');
    el.loop = true; el.volume = 0; el.preload = 'auto';
    this.el = el;
    const target = () => (this.ducked ? 0.25 : 1) * S.settings.bgm;
    el.play().then(() => this.fade(el, 0, target(), 900)).catch(() => {});
  }
  fade(el, a, b, ms, done) {
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms);
      try { el.volume = Math.max(0, Math.min(1, a + (b - a) * k)); } catch (e) {}
      if (k < 1) requestAnimationFrame(step); else done && done();
    };
    requestAnimationFrame(step);
  }
  duck(on) {
    this.ducked = on;
    if (this.el) this.fade(this.el, this.el.volume, (on ? 0.25 : 1) * S.settings.bgm, 300);
  }
  // 짧은 효과음 동안 배경 음악을 줄였다가 다시
  jingle(n, ms = 2500) { this.duck(true); this.play(n); clearTimeout(this._dt); this._dt = setTimeout(() => this.duck(false), ms); }
}
export const sound = new Sound();
document.addEventListener('visibilitychange', () => {
  if (!sound.el) return;
  if (document.hidden) sound.el.pause(); else sound.el.play().catch(() => {});
});
