// 소리: 효과음(Web Audio, 지연 없이) + 배경 음악(반복 재생, 부드러운 전환)
import { S } from './store.js';
import { makeSfxBank } from './sfxbank.js';

const SFX = ['stone1', 'stone2', 'stone3', 'click', 'back', 'open', 'confirm', 'error', 'toggle', 'select', 'tick', 'warn', 'block', 'three', 'four',
  'invite', 'drop', 'pop', 'levelup', 'achieve', 'promote', 'star', 'demote', 'sad', 'start', 'boss', 'win', 'lose'];
const base = 'assets/audio/';
// 새 효과음(12/31). 한 줄을 지우면 그 순간은 전 소리로
export const NEW = makeSfxBank(base + 'sfx/new/', {
  stone: { f: ['stone-1', 'stone-2', 'stone-3', 'stone-4', 'stone-5'], v: 1.9 }, // 돌 놓기
  bowl: { f: ['bowl'], v: 1.3 }, // 판을 시작할 때 돌통에서 자르르
});
// 곡마다 잰 크기(LUFS). 파일은 그대로 두고 틀 때 가장 조용한 곡(-16.5)에 맞춰 줄인다(12/24 ffmpeg ebur128)
const LOUD = { beach: -15.7, boss: -16, candy: -16.5, clear_loop: -12.2, dream: -15.3, duel: -15, fail_loop: -11.8, flower: -15.6, game1: -12.5, game2: -11.6, game3: -11.9, magic: -12, map: -15.5, park: -10.7, snowland: -15.7, space: -12, think: -15.9, title: -15.8 };
export const trackGain = n => 10 ** ((-16.5 - (LOUD[n] ?? -16.5)) / 20);

class Sound {
  constructor() { this.ctx = null; this.buf = {}; this.el = null; this.cur = null; this.ducked = false; this.unlocked = false; this.loading = null; }
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    // 아이폰 무음 스위치에서도 소리가 나게
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination);
      this.setVolumes();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.loading = Promise.all([NEW.load(this.ctx), ...SFX.map(n => this.load(n))]);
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
  // 음악 크기 = 설정 × 잠깐 줄이기 × 곡별 맞춤. 아이폰은 audio.volume이 안 먹으므로 GainNode로 조절한다
  level(el = this.el) { return (this.ducked ? 0.35 : 1) * S.settings.bgm * (el?._lv ?? 1); }
  setVolumes() {
    if (this.gain) this.gain.gain.value = S.settings.sfx;
    const el = this.el; if (!el) return;
    this.fade(el, this.level(el), 60);
    if (S.settings.bgm <= 0) setTimeout(() => { if (el === this.el && S.settings.bgm <= 0) el.pause(); }, 90);
    else if (el.paused && !document.hidden) el.play().catch(() => {});
  }
  wire(el) {
    if (!this.ctx) return;
    try { const src = this.ctx.createMediaElementSource(el), g = this.ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(this.ctx.destination); el._g = g; el.volume = 1; }
    catch (e) { console.warn('음악은 예전 방식으로', e); el._g = null; }
  }
  play(n, { rate = 1, vol = 1 } = {}) {
    if (!this.ctx || !this.buf[n] || S.settings.sfx <= 0) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const src = this.ctx.createBufferSource(); src.buffer = this.buf[n]; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(this.gain); src.start();
  }
  // 돌 소리: 내 돌은 조금 높게, 상대 돌은 조금 낮게
  stone(kind = 'stone', mine = true) {
    const rate = (mine ? 1.04 : 0.92) * (0.98 + Math.random() * 0.04);
    this._st = ((this._st || 0) + 1 + (Math.random() * 2 | 0)) % 3; // 셋을 돌려 가며 같은 소리가 잇달아 나지 않게
    const wood = vol => { if (this.ctx && S.settings.sfx > 0 && !NEW.play(this.ctx, this.gain, 'stone', { rate, vol })) this.play('stone' + (1 + this._st), { rate, vol }); };
    if (kind === 'stone') wood(1);
    else { this.play(kind, { rate }); wood(0.45); }
    this.tone(150 * rate, 0.07, 0.16, 'sine', 90); // 빈 나무판의 '통'
  }
  // 판을 시작할 때: 여는 소리에 돌통 소리를 겹친다
  start() { this.play('start'); if (this.ctx && S.settings.sfx > 0) NEW.play(this.ctx, this.gain, 'bowl', { at: 0.12 }); }
  // 코드로 만든 짧은 음(줄이 자라는 도미솔, 이긴 다섯 돌)
  tone(f, dur = 0.09, vol = 0.2, type = 'triangle', to = 0, delay = 0) {
    if (!this.ctx || S.settings.sfx <= 0 || this.ctx.state !== 'running') return;
    delay += this._late || 0;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    if (delay > 0.05) this.keep(o);
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.05);
    o.connect(g); g.connect(this.gain); o.start(t); o.stop(t + dur + 0.08);
  }
  // 코드로 만든 소음(먼지·바람·얼음). to가 있으면 그 높이로 쓸려 간다
  noise(dur = 0.2, vol = 0.2, freq = 800, q = 1, delay = 0, to = 0) {
    if (!this.ctx || S.settings.sfx <= 0 || this.ctx.state !== 'running') return;
    delay += this._late || 0;
    if (!this._nz) { const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this._nz = b; }
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    if (delay > 0.05) this.keep(s);
    s.buffer = this._nz; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.gain); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
  }
  // fn 안에서 만드는 소리를 모두 sec초 늦춘다
  later(sec, fn) { this._late = sec; try { fn(); } finally { this._late = 0; } }
  // 아직 나지 않은 소리는 기억해 두었다가 화면을 떠나거나 무를 때 거둔다
  keep(n) { (this._wait = this._wait || new Set()).add(n); n.onended = () => this._wait.delete(n); }
  hush() { for (const n of this._wait || []) try { n.stop(); } catch (e) {} this._wait?.clear(); }
  // 배경 음악
  bgm(name, force) {
    if (!this.unlocked) { this.pendingBgm = name; return; }
    if (this.cur === name && !force && this.el) return;
    this.cur = name;
    const old = this.el;
    if (old) this.fade(old, 0, 600, () => { old.pause(); old.src = ''; try { old._g?.disconnect(); } catch (e) {} });
    if (!name) { this.el = null; return; }
    const el = new Audio(base + 'bgm/' + name + '.mp3');
    el.loop = true; el.volume = 0; el.preload = 'auto'; el._lv = trackGain(name);
    this.wire(el);
    this.el = el;
    if (S.settings.bgm <= 0) return;
    el.play().then(() => this.fade(el, this.level(el), 900)).catch(() => {});
  }
  fade(el, to, ms, done) {
    clearTimeout(el._ft); el._fade = (el._fade || 0) + 1;
    if (el._g) {
      const g = el._g.gain, t = this.ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + ms / 1000);
      if (done) el._ft = setTimeout(done, ms + 30);
      return;
    }
    const id = el._fade, t0 = performance.now(), a = el.volume;
    const step = (t) => {
      if (id !== el._fade) return;
      const k = Math.max(0, Math.min(1, (t - t0) / ms));
      try { el.volume = Math.max(0, Math.min(1, a + (to - a) * k)); } catch (e) {}
      if (k < 1) requestAnimationFrame(step); else done && done();
    };
    requestAnimationFrame(step);
  }
  duck(on) {
    this.ducked = on;
    if (this.el) this.fade(this.el, this.level(), on ? 60 : 500);
  }
  // 음악 단추가 보는 값: 지금 정말 음악이 나는가
  live() { return !!this.el && !this.el.paused && (!this.el._g || this.ctx?.state === 'running'); }
  // 짧은 효과음 동안 배경 음악을 줄였다가 다시
  jingle(n, ms = 2500) { this.duck(true); this.play(n); clearTimeout(this._dt); this._dt = setTimeout(() => this.duck(false), ms); }
}
export const sound = new Sound();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && sound.ctx && sound.ctx.state !== 'running') sound.ctx.resume().catch(() => {});
  if (!sound.el) return;
  if (document.hidden) sound.el.pause(); else if (S.settings.bgm > 0) sound.el.play().catch(() => {});
});
// 전화나 다른 앱이 소리를 가져갔다 돌아오면 다음 손짓에 다시 깨운다
addEventListener('pointerup', () => { if (sound.ctx && sound.ctx.state !== 'running') sound.ctx.resume().catch(() => {}); if (sound.el?.paused && S.settings.bgm > 0 && !document.hidden) sound.el.play().catch(() => {}); }, true);
