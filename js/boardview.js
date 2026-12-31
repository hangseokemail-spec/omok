// 바둑판 그리기와 터치 입력 (캔버스)
import { EMPTY, BLACK, WHITE, ROCK } from './engine/core.js';
import { inInk } from './engine/rules.js';
import { STONES, BOARDS } from './data.js';
import { S } from './store.js';
import { BoardFx } from './boardfx.js';
import { calm } from './fx.js';

const HOSHI = { 9: [[2, 2], [6, 2], [2, 6], [6, 6], [4, 4]], 11: [[2, 2], [8, 2], [2, 8], [8, 8], [5, 5]], 13: [[3, 3], [9, 3], [3, 9], [9, 9], [6, 6]], 15: [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]], 19: [3, 9, 15].flatMap(y => [3, 9, 15].map(x => [x, y])) };
const ease = t => 1 - Math.pow(1 - t, 3);
// 돌이 판에 착 붙는 크기 변화: 1.20 → 0.94 → 1.04 → 1 (170ms)
const DROP = [[0, 1.2], [0.45, 0.94], [0.75, 1.04], [1, 1]];
// 넷을 막는 돌: 높은 데서 내려꽂혀(95ms) 눌렸다 펴진다
const SLAM = [[0, 2.3], [0.34, 0.86], [0.6, 1.08], [1, 1]];
const along = (keys, k) => { for (let i = 1; i < keys.length; i++) if (k <= keys[i][0]) { const [t0, a] = keys[i - 1], [t1, b] = keys[i]; return a + (b - a) * (k - t0) / (t1 - t0); } return keys[keys.length - 1][1]; };
const HOLD_MS = 180, LOUPE = 108, LOUPE_UP = 72, TINY = 24, HOLD_TINY = 450; // 180ms 누르고 있으면 손가락 위에 3×3칸 돋보기

export class BoardView {
  constructor(wrap, { onCell, colorToMove }) {
    this.wrap = wrap; this.onCell = onCell; this.colorToMove = colorToMove;
    this.cv = document.createElement('canvas'); this.cv.className = 'board-canvas';
    wrap.appendChild(this.cv);
    this.cx = this.cv.getContext('2d');
    this.b = null; this.anims = []; this.hl = {}; this.ghost = null; this.locked = false; this.win = null; this.showNumbers = false; this.viewMoves = null;
    this.stone = STONES[0]; this.skin = BOARDS[0];
    this.fx = new BoardFx(this);
    this.dust = []; this.glows = []; this.rule = null; this.spells = null; this.onPick = null; this.marks = null; this.press = null;
    this.cv.addEventListener('pointerdown', e => this.down(e));
    this.cv.addEventListener('pointermove', e => { if (this.press) this.drag(e); else if (e.pointerType === 'mouse') this.hover(e); });
    this.cv.addEventListener('pointerup', e => this.up(e));
    this.cv.addEventListener('pointercancel', () => this.cancelPress());
    this.cv.addEventListener('contextmenu', e => e.preventDefault());
    this.cv.addEventListener('pointerleave', () => { if (!this.press && this.ghost && this.ghost.hover) { this.ghost = null; this.draw(); } });
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(wrap);
  }
  destroy() { this.dead = true; this.cancelPress(); this.fx.destroy(); this.ro.disconnect(); cancelAnimationFrame(this.raf); }
  setSkins(stoneId, boardId) {
    this.stone = STONES.find(s => s.id === stoneId) || STONES[0];
    this.skin = BOARDS.find(s => s.id === boardId) || BOARDS[0];
    this.cv.style.background = this.skin.bg;
    this.draw();
  }
  setBoard(b) { this.b = b; this.win = null; this.anims = []; this.dust = []; this.glows = []; this.hl = {}; this.ghost = null; this.fall = 0; this.fx.clear(); this.layout(); }
  layout() {
    if (!this.b) return;
    const r = this.wrap.getBoundingClientRect();
    const size = Math.max(120, Math.min(r.width, r.height));
    const dpr = Math.min(2.5, devicePixelRatio || 1);
    this.px = size; this.dpr = dpr;
    this.cv.width = size * dpr; this.cv.height = size * dpr; this.cv.style.width = size + 'px'; this.cv.style.height = size + 'px';
    this.cell = size / this.b.size;
    this.fx.layout();
    this.draw();
  }
  tapDouble() {
    const m = S.settings.tapMode;
    if (m === 'single') return false; if (m === 'double') return true;
    return this.cell < 30 && matchMedia('(pointer: coarse)').matches;
  }
  // 19줄 판을 휴대폰에서 볼 때처럼 칸이 손가락보다 훨씬 작으면: 누르자마자 돋보기를 보여 주고, 겨눈 자리는 '여기에 두기' 단추로 놓는다
  tiny() { return this.cell < TINY && this.tapDouble(); }
  putAimed() {
    const q = this.ghost; if (!q?.pick || this.press || this.locked) return;
    this.ghost = null; this.draw(); if (this.empty([q.x, q.y])) this.onCell(q.x, q.y);
  }
  cellAt(e) {
    const r = this.cv.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / this.cell), y = Math.floor((e.clientY - r.top) / this.cell);
    if (x < 0 || y < 0 || x >= this.b.size || y >= this.b.size) return null;
    return [x, y];
  }
  hover(e) {
    if (this.locked || !this.b) return;
    const c = this.cellAt(e);
    if (!c || this.b.cells[c[1] * this.b.size + c[0]] !== EMPTY) { if (this.ghost?.hover) { this.ghost = null; this.draw(); } return; }
    if (!this.ghost || this.ghost.x !== c[0] || this.ghost.y !== c[1]) { this.ghost = { x: c[0], y: c[1], hover: true }; this.draw(); }
  }
  // 누르면 바로 그 칸에 흐린 돌이 보이고, 떼면 놓인다. 판 밖에서 떼면 취소
  down(e) {
    if (this.locked || !this.b || this.press) return;
    const c = this.cellAt(e); if (!c) return;
    if (this.onPick) { this.onPick(c[0], c[1]); return; }
    if (this.canAim && !this.canAim()) { this.onCell(c[0], c[1]); return; }
    e.preventDefault();
    const old = this.ghost && !this.ghost.hover ? [this.ghost.x, this.ghost.y] : null;
    this.press = { id: e.pointerId, cell: c, old, held: false, x: e.clientX, y: e.clientY };
    try { this.cv.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.pointerType !== 'mouse') this.press.t = setTimeout(() => { if (this.press) { this.press.held = true; this.showLoupe(); } }, this.tiny() ? HOLD_TINY : HOLD_MS);
    this.aim(c);
    if (e.pointerType !== 'mouse' && this.tiny()) this.showLoupe();
  }
  empty(c) { return !!c && this.b.cells[c[1] * this.b.size + c[0]] === EMPTY; }
  aim(c) { this.ghost = this.empty(c) ? { x: c[0], y: c[1], pick: true } : null; this.draw(); }
  drag(e) {
    const p = this.press; if (e.pointerId !== p.id) return;
    p.x = e.clientX; p.y = e.clientY;
    const c = this.cellAt(e), same = c && p.cell && c[0] === p.cell[0] && c[1] === p.cell[1];
    if (!same && (c || p.cell)) { p.cell = c; this.aim(c); }
    if (p.held || this.loupe) this.showLoupe();
  }
  up(e) {
    const p = this.press; if (!p || e.pointerId !== p.id) return;
    const c = p.cell; this.endPress();
    if (this.locked || !this.empty(c)) { this.ghost = null; this.draw(); return; }
    // 칸이 작은 판에서 톡 누르기는 한 번 더 눌러 확인한다. 돋보기로 겨눈 것은 바로 놓는다
    if (!p.held && this.tapDouble() && !(p.old && p.old[0] === c[0] && p.old[1] === c[1])) { this.draw(); return; }
    this.ghost = null; this.draw();
    this.onCell(c[0], c[1]);
  }
  endPress() { if (this.press) clearTimeout(this.press.t); this.press = null; if (this.loupe) { this.loupe.remove(); this.loupe = null; } }
  cancelPress() { if (!this.press) return; this.endPress(); this.ghost = null; this.draw(); }
  showLoupe() {
    const p = this.press; if (!p) return;
    if (!this.loupe) {
      this.loupe = document.createElement('canvas'); this.loupe.className = 'loupe';
      this.loupe.width = this.loupe.height = LOUPE * 2; this.loupe.style.background = this.skin.bg;
      document.body.appendChild(this.loupe);
    }
    const L = this.loupe, c = p.cell;
    L.hidden = !c; if (!c) return;
    const top = p.y - LOUPE_UP - LOUPE;
    L.style.left = Math.max(6, Math.min(innerWidth - LOUPE - 6, p.x - LOUPE / 2)) + 'px';
    L.style.top = Math.max(6, top) + 'px';
    const g = L.getContext('2d'), k = this.cell * this.dpr;
    g.clearRect(0, 0, L.width, L.height);
    g.drawImage(this.cv, (c[0] - 1) * k, (c[1] - 1) * k, k * 3, k * 3, 0, 0, L.width, L.height);
    g.strokeStyle = this.ghost ? '#d9466c' : 'rgba(90,70,60,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(LOUPE, LOUPE, LOUPE * 0.36, 0, 6.283); g.stroke();
  }
  // 돌 놓기: 눌렸다 펴지고, 먼지 여섯 알이 옆으로 튀고, 이웃 돌이 살짝 움찔한다. from이 있으면 젤리에서 미끄러져 온다
  drop(x, y, { from = null, slam = false } = {}) {
    const t0 = performance.now();
    slam = slam && !from && !calm();
    this.anims.push({ x, y, t0, ms: from ? 330 : slam ? 280 : 170, from, slam });
    if (!calm()) {
      const at = t0 + (from ? 160 : slam ? 95 : 0);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + Math.random() * 0.6; this.dust.push({ x, y, a, v: 0.5 + Math.random() * 0.35, t0: at }); }
      this.nudge = { x, y, t0: at };
    }
    this.kick();
  }
  // 줄이 자랄 때 빛이 한 번 지나간다
  glow(line, strong) { this.glows.push({ line, t0: performance.now(), ms: strong ? 620 : 420, strong }); this.kick(); }
  // 이긴 줄: 돌이 차례로 뛰고 별자리가 된다. 진 판(sad)은 낮고 느리게
  setWin(line, { sad = false } = {}) { const t0 = performance.now(); this.fx.clear(); this.win = { line, t0, sad }; this.fx.play('stars', { line, win: !sad }); this.kick(); return this.fx.list[0]?.ms || 900; }
  // 무르기: 돌아가기 전 수의 움직임을 모두 거둔다
  calmDown() { this.anims = []; this.dust = []; this.glows = []; this.nudge = null; this.fall = 0; this.fx.clear(); }
  setHL(h) { this.hl = h || {}; this.kick(); }
  lookRGB(L) { return L.tone === 'mine' ? '255,196,0' : L.strong ? '255,45,70' : '255,120,30'; }
  lookUnder(L, pulse) {
    const g = this.cx, c = this.cell;
    if (L.area) {
      const [x0, y0, x1, y1] = L.area, pad = c * 0.1;
      g.save(); g.fillStyle = `rgba(255,225,90,${0.14 + 0.12 * pulse})`; g.strokeStyle = `rgba(255,185,0,${0.65 + 0.35 * pulse})`;
      g.lineWidth = Math.max(2, c * 0.09); g.setLineDash([c * 0.28, c * 0.18]);
      g.beginPath();
      const X = x0 * c + pad, Y = y0 * c + pad, W = (x1 - x0 + 1) * c - pad * 2, H = (y1 - y0 + 1) * c - pad * 2;
      if (g.roundRect) g.roundRect(X, Y, W, H, c * 0.4); else g.rect(X, Y, W, H);
      g.fill(); g.stroke(); g.restore();
    }
    const rgb = this.lookRGB(L);
    for (const line of L.lines || []) {
      if (!line.length) continue;
      const a = line[0], z = line[line.length - 1];
      g.save(); g.lineCap = 'round'; g.shadowColor = `rgb(${rgb})`; g.shadowBlur = c * 0.5;
      g.strokeStyle = `rgba(${rgb},${0.22 + 0.2 * pulse})`; g.lineWidth = c * 0.98;
      g.beginPath(); g.moveTo(this.pos(a[0]), this.pos(a[1])); g.lineTo(this.pos(z[0]) + 0.01, this.pos(z[1])); g.stroke(); g.restore();
    }
  }
  lookOver(L, pulse) {
    const g = this.cx, rgb = this.lookRGB(L);
    g.save(); g.shadowColor = `rgb(${rgb})`; g.shadowBlur = this.cell * 0.35;
    for (const line of L.lines || []) for (const [x, y] of line) this.ring(x, y, `rgba(${rgb},${0.7 + 0.3 * pulse})`, 0.53, 3.5);
    g.restore();
  }
  kick() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(t => this.frame(t)); }
  frame(t) {
    this.raf = 0;
    const fx = this.fx.tick(t);
    this.draw(t);
    const busy = fx || this.anims.some(a => t - a.t0 < a.ms) || this.dust.length || this.glows.length || this.marks || this.rule?.warn || this.fall && t - this.fall < 400 || (this.win && t - this.win.t0 < 4000) || (this.hl.danger?.length || this.hl.warn?.length || this.hl.hint || this.hl.best || this.hl.look || this.hl.warnLook);
    this.anims = this.anims.filter(a => t - a.t0 < a.ms); this.dust = this.dust.filter(d => t - d.t0 < 260); this.glows = this.glows.filter(d => t - d.t0 < d.ms);
    if (busy) this.kick();
  }
  pos(i) { return (i + 0.5) * this.cell; }
  draw(t = performance.now()) {
    const b = this.b; if (!b) return;
    const aimed = !!(this.ghost?.pick && !this.press && this.tiny() && (!this.canAim || this.canAim()));
    if (aimed !== !!this.aimed) { this.aimed = aimed; this.onAim?.(aimed); }
    const g = this.cx, n = b.size, c = this.cell, dpr = this.dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.px, this.px);
    // 선
    g.strokeStyle = this.skin.line; g.lineWidth = Math.max(1, c * 0.035); g.globalAlpha = 0.85;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      g.moveTo(this.pos(0), this.pos(i)); g.lineTo(this.pos(n - 1), this.pos(i));
      g.moveTo(this.pos(i), this.pos(0)); g.lineTo(this.pos(i), this.pos(n - 1));
    }
    g.stroke(); g.globalAlpha = 1;
    g.fillStyle = this.skin.line;
    for (const [x, y] of HOSHI[n] || []) { g.beginPath(); g.arc(this.pos(x), this.pos(y), c * 0.09, 0, 6.283); g.fill(); }
    // 경고·힌트 표시 (깜빡임)
    const pulse = 0.5 + 0.5 * Math.sin(t / 180);
    for (const [x, y] of this.hl.warn || []) this.ring(x, y, `rgba(255,170,0,${0.35 + 0.5 * pulse})`, 0.42, 3);
    for (const [x, y] of this.hl.danger || []) { this.disc(x, y, `rgba(255,40,60,${0.18 + 0.25 * pulse})`, 0.46); this.ring(x, y, `rgba(255,40,60,${0.6 + 0.4 * pulse})`, 0.44, 3); }
    // '이걸 잘 봐!' (힌트·위험 알림): 돌 아래에 빛나는 띠·네모
    for (const L of [this.hl.warnLook, this.hl.look]) if (L) this.lookUnder(L, pulse);
    // 쌍삼(3-3) 금수 자리: ✕
    for (const [x, y] of this.hl.ban || []) this.cross(x, y, 'rgba(120,60,200,0.75)', 0.24);
    this.drawFloor(t, pulse);
    this.fx.each('under', g, t);
    // 돌
    const moves = this.viewMoves || b.moves;
    const num = new Map();
    if (this.showNumbers) moves.forEach((m, i) => num.set(m[0] + ',' + m[1], i + 1));
    const cells = this.viewMoves ? this.cellsFrom(this.viewMoves) : b.cells;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = cells[y * n + x];
      if (v === ROCK) { this.rockAt(x, y); continue; }
      if (v !== BLACK && v !== WHITE || this.win?.line.some(p => p[0] === x && p[1] === y)) continue; // 이긴 다섯은 아래에서 따로 그린다
      let sc = 1, ox = 0, oy = 0;
      const a = this.anims.find(a => a.x === x && a.y === y);
      if (a) {
        let el = t - a.t0;
        if (a.from) { const k = ease(Math.min(1, Math.max(0, el / 160))); ox = (a.from[0] - x) * c * (1 - k); oy = (a.from[1] - y) * c * (1 - k); el -= 160; }
        sc = el < 0 ? 1.06 : a.slam ? along(SLAM, Math.min(1, el / 280)) : along(DROP, Math.min(1, el / 170));
      } else if (this.nudge && t - this.nudge.t0 < 110 && t > this.nudge.t0 && Math.max(Math.abs(x - this.nudge.x), Math.abs(y - this.nudge.y)) === 1) {
        const k = Math.sin(3.14 * (t - this.nudge.t0) / 110) * 1.5; ox = (x - this.nudge.x) * k; oy = (y - this.nudge.y) * k;
      }
      if (this.fx.list.length) { const [mx, my] = this.fx.move(x, y, t); ox += mx; oy += my; }
      const gl = this.glows.find(q => q.line.some(p => p[0] === x && p[1] === y));
      if (gl) sc *= 1 + (gl.strong ? 0.1 : 0.06) * Math.sin(3.14 * Math.min(1, (t - gl.t0) / gl.ms));
      this.stoneAt(x, y, v, sc, false, ox, oy);
      if (this.spells?.shields.some(q => q.x === x && q.y === y)) this.shieldAt(x, y);
      const k = num.get(x + ',' + y);
      if (k) { g.fillStyle = v === BLACK ? '#fff' : '#222'; g.font = `bold ${c * 0.36}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, this.pos(x), this.pos(y) + 1); }
    }
    for (const L of [this.hl.warnLook, this.hl.look]) if (L) this.lookOver(L, pulse);
    for (const q of this.glows) this.glowLine(q, t);
    // 화면이 잠깐 밀리면 지난 먼지가 남아 있을 수 있어 k >= 1도 거른다
    for (const d of this.dust) { const k = (t - d.t0) / 260; if (k < 0 || k >= 1) continue; g.fillStyle = `rgba(150,110,60,${0.5 * (1 - k)})`; g.beginPath(); g.arc(this.pos(d.x) + Math.cos(d.a) * c * (0.42 + d.v * k), this.pos(d.y) + Math.sin(d.a) * c * (0.42 + d.v * k), c * 0.07 * (1 - k * 0.5), 0, 6.283); g.fill(); }
    // 마지막 수
    const lm = moves[moves.length - 1];
    if (lm && !this.win && !this.showNumbers && !(this.rule && !this.viewMoves && inInk(this.rule, lm[0], lm[1]))) { g.fillStyle = '#ff3b5c'; g.beginPath(); g.arc(this.pos(lm[0]), this.pos(lm[1]), c * 0.11, 0, 6.283); g.fill(); }
    // 이긴 줄 빛내기
    if (this.win) {
      const dt = t - this.win.t0, sad = this.win.sad, step = sad ? 150 : 90, ms = sad ? 360 : 260, still = calm();
      const L = this.win.line;
      this.fx.each('mid', g, t);
      g.save(); g.shadowColor = sad ? '#9fbcff' : '#ffd700'; g.shadowBlur = Math.min(sad ? 8 : 18, c * 0.6);
      g.strokeStyle = sad ? 'rgba(190,210,255,.9)' : 'rgba(255,215,0,.95)'; g.lineWidth = c * (sad ? 0.1 : 0.16); g.lineCap = 'round';
      const shown = Math.min(L.length, Math.floor(dt / step) + 1);
      const link = () => { g.beginPath(); g.moveTo(this.pos(L[0][0]), this.pos(L[0][1])); for (let i = 1; i < shown; i++) g.lineTo(this.pos(L[i][0]), this.pos(L[i][1])); if (shown > 1) g.stroke(); };
      link();
      for (let i = 0; i < shown; i++) this.ring(L[i][0], L[i][1], sad ? '#c3d4ff' : '#ffd700', 0.5, sad ? 3 : 4);
      g.restore();
      L.forEach(([x, y], i) => { // 다섯 돌이 차례로 뛴다. 진 판에서는 고개를 숙이듯 살짝 눌린다
        const e = dt - i * step, h = !still && e >= 0 && e < ms ? Math.sin(3.14 * e / ms) : 0;
        this.stoneAt(x, y, b.cells[y * n + x], 1 + (sad ? -0.1 : 0.28) * h, false, 0, sad ? c * 0.08 * h : -c * 0.55 * h);
      });
      g.save(); g.lineCap = 'round'; g.strokeStyle = sad ? 'rgba(170,195,255,.85)' : 'rgba(255,215,0,.95)'; g.lineWidth = c * (sad ? 0.07 : 0.1); link(); g.restore(); // 빛은 돌 아래, 이은 선은 돌 위
    }
    if (!this.win) this.drawOver(t, pulse);
    // 마법 오목: 고를 수 있는 칸
    if (this.marks) for (const [x, y] of this.marks.cells) { this.disc(x, y, `rgba(${this.marks.rgb},${0.16 + 0.14 * pulse})`, 0.46); this.ring(x, y, `rgba(${this.marks.rgb},${0.6 + 0.4 * pulse})`, 0.48, 3); }
    // 복기: 최선수와 실수
    if (this.hl.best) { const [x, y] = this.hl.best; this.ghostStone(x, y, this.hl.bestColor || BLACK, 0.45); this.ring(x, y, `rgba(0,160,255,${0.6 + 0.4 * pulse})`, 0.5, 4); }
    if (this.hl.mistake) { const [x, y] = this.hl.mistake; this.ring(x, y, 'rgba(255,40,60,.9)', 0.52, 3); }
    // 힌트
    if (this.hl.hint) { const [x, y] = this.hl.hint; this.ghostStone(x, y, this.colorToMove(), 0.4 + 0.3 * pulse); this.ring(x, y, `rgba(40,200,90,${0.6 + 0.4 * pulse})`, 0.5, 4); }
    // 미리보기
    if (this.ghost) { this.ghostStone(this.ghost.x, this.ghost.y, this.colorToMove(), this.ghost.pick ? 0.6 : 0.35); if (this.ghost.pick) this.ring(this.ghost.x, this.ghost.y, 'rgba(255,255,255,.95)', 0.5, 2.5); }
  }
  cellsFrom(moves) {
    const n = this.b.size, a = new Int8Array(n * n);
    for (let i = 0; i < this.b.cells.length; i++) if (this.b.cells[i] === ROCK) a[i] = ROCK;
    for (const [x, y, c] of moves) a[y * n + x] = c;
    return a;
  }
  disc(x, y, col, r) { const g = this.cx; g.fillStyle = col; g.beginPath(); g.arc(this.pos(x), this.pos(y), this.cell * r, 0, 6.283); g.fill(); }
  cross(x, y, col, r) { const g = this.cx, cx = this.pos(x), cy = this.pos(y), d = this.cell * r; g.strokeStyle = col; g.lineWidth = Math.max(2, this.cell * 0.09); g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - d, cy - d); g.lineTo(cx + d, cy + d); g.moveTo(cx + d, cy - d); g.lineTo(cx - d, cy + d); g.stroke(); }
  ring(x, y, col, r, w) { const g = this.cx; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(this.pos(x), this.pos(y), this.cell * r, 0, 6.283); g.stroke(); }
  ghostStone(x, y, color, alpha) { const g = this.cx; g.save(); g.globalAlpha = alpha; this.stoneAt(x, y, color, 1, true); g.restore(); }
  glowLine(q, t) {
    const g = this.cx, k = Math.min(1, (t - q.t0) / q.ms), a = q.line[0], z = q.line[q.line.length - 1];
    const X = this.pos(a[0]) + (this.pos(z[0]) - this.pos(a[0])) * k, Y = this.pos(a[1]) + (this.pos(z[1]) - this.pos(a[1])) * k;
    g.save(); g.lineCap = 'round'; g.globalAlpha = 0.85 * (1 - k * k); g.strokeStyle = '#ffd34d'; g.lineWidth = this.cell * (q.strong ? 0.22 : 0.15); g.shadowColor = '#ffc400'; g.shadowBlur = 12;
    g.beginPath(); g.moveTo(this.pos(a[0]), this.pos(a[1])); g.lineTo(X + 0.01, Y); g.stroke(); g.restore();
  }
  rockAt(x, y) {
    const g = this.cx, c = this.cell, X = this.pos(x), Y = this.pos(y), P = [[-0.42, 0.2], [-0.34, -0.14], [-0.08, -0.36], [0.24, -0.28], [0.42, 0.06], [0.34, 0.32], [-0.26, 0.36]];
    const shape = (dx, dy) => { g.beginPath(); P.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](X + a * c + dx, Y + b * c + dy)); g.closePath(); };
    g.lineJoin = 'round'; g.fillStyle = 'rgba(0,0,0,.22)'; shape(c * 0.04, c * 0.07); g.fill();
    g.fillStyle = '#a79c92'; g.strokeStyle = '#6b5545'; g.lineWidth = Math.max(1.5, c * 0.05); shape(0, 0); g.fill(); g.stroke();
    g.fillStyle = '#c6bcb1'; g.beginPath(); g.moveTo(X - 0.26 * c, Y - 0.1 * c); g.lineTo(X - 0.06 * c, Y - 0.28 * c); g.lineTo(X + 0.18 * c, Y - 0.2 * c); g.lineTo(X - 0.02 * c, Y - 0.04 * c); g.closePath(); g.fill();
  }
  // 바닥에 깔리는 것: 젤리 칸, 도토리·먹물 예고
  drawFloor(t, pulse) {
    const r = this.rule, g = this.cx, c = this.cell; if (!r || this.viewMoves) return;
    for (const j of r.jelly) {
      const X = this.pos(j.x), Y = this.pos(j.y), s = c * 0.42;
      g.save(); g.translate(X, Y); g.fillStyle = 'rgba(255,126,170,.62)'; g.strokeStyle = '#c9446f'; g.lineWidth = Math.max(1.5, c * 0.05);
      g.beginPath(); if (g.roundRect) g.roundRect(-s, -s, s * 2, s * 2, c * 0.16); else g.rect(-s, -s, s * 2, s * 2); g.fill(); g.stroke();
      g.rotate(Math.atan2(j.dy, j.dx)); g.strokeStyle = '#fff'; g.lineWidth = Math.max(2.5, c * 0.12); g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(-c * 0.2, 0); g.lineTo(c * 0.2, 0); g.moveTo(c * 0.04, -c * 0.16); g.lineTo(c * 0.2, 0); g.lineTo(c * 0.04, c * 0.16); g.stroke(); g.restore();
    }
    if (!r.warn || this.win) return;
    const X = this.pos(r.warn.x), Y = this.pos(r.warn.y), h = r.kind === 'ink' ? c * 1.46 : c * 0.46;
    g.save(); g.setLineDash([c * 0.2, c * 0.14]); g.lineWidth = Math.max(2, c * 0.08);
    g.strokeStyle = r.kind === 'ink' ? 'rgba(80,55,130,.9)' : 'rgba(150,80,20,.9)'; g.fillStyle = r.kind === 'ink' ? `rgba(80,55,130,${0.1 + 0.12 * pulse})` : `rgba(120,65,20,${0.2 + 0.2 * pulse})`;
    g.beginPath(); if (r.kind === 'ink') { if (g.roundRect) g.roundRect(X - h, Y - h, h * 2, h * 2, c * 0.4); else g.rect(X - h, Y - h, h * 2, h * 2); } else g.arc(X, Y, h * (0.8 + 0.2 * pulse), 0, 6.283);
    g.fill(); g.stroke(); g.restore();
  }
  // 돌 위에 덮이는 것: 떨어진 도토리, 먹물, 얼음
  drawOver(t, pulse) {
    const g = this.cx, c = this.cell, r = this.viewMoves ? null : this.rule, k = this.fall ? Math.max(0, Math.min(1, (t - this.fall) / 200)) : 1;
    const wait = this.fall && t < this.fall; // 큰 장면이 판에 닿기 전
    if (r?.on && r.kind === 'acorn' && !wait) this.acornAt(this.pos(r.on.x), this.pos(r.on.y), c * (0.7 - 0.26 * k));
    if (r?.on && r.kind === 'ink' && !wait) this.inkAt(this.pos(r.on.x), this.pos(r.on.y), c * 1.5 * (0.4 + 0.6 * ease(k)));
    for (const i of this.spells?.ice || []) {
      const X = this.pos(i.x), Y = this.pos(i.y), s = c * 0.42;
      g.save(); g.fillStyle = 'rgba(178,228,255,.9)'; g.strokeStyle = '#4a9cc2'; g.lineWidth = Math.max(1.5, c * 0.06);
      g.beginPath(); if (g.roundRect) g.roundRect(X - s, Y - s, s * 2, s * 2, c * 0.12); else g.rect(X - s, Y - s, s * 2, s * 2); g.fill(); g.stroke();
      g.strokeStyle = '#fff'; g.lineCap = 'round'; g.beginPath(); g.moveTo(X - s * 0.6, Y - s * 0.1); g.lineTo(X - s * 0.1, Y - s * 0.6); g.stroke();
      g.fillStyle = '#1f5f80'; g.font = `bold ${c * 0.42}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.ceil(i.left / 2), X + c * 0.04, Y + c * 0.06); g.restore();
    }
  }
  acornAt(X, Y, s, g = this.cx) {
    g.save(); g.translate(X, Y); g.lineWidth = Math.max(1.5, s * 0.12); g.strokeStyle = '#5b3414'; g.lineJoin = 'round';
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(s * 0.08, s * 0.78, s * 0.6, s * 0.2, 0, 0, 6.283); g.fill();
    g.fillStyle = '#d18a3f'; g.beginPath(); g.moveTo(-s * 0.62, -s * 0.16); g.quadraticCurveTo(-s * 0.6, s * 0.7, 0, s * 0.92); g.quadraticCurveTo(s * 0.6, s * 0.7, s * 0.62, -s * 0.16); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7c4a20'; g.beginPath(); g.ellipse(0, -s * 0.26, s * 0.8, s * 0.42, 0, 0, 6.283); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -s * 0.66); g.lineTo(s * 0.1, -s * 0.94); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(-s * 0.28, s * 0.26, s * 0.1, s * 0.24, 0.3, 0, 6.283); g.fill(); g.restore();
  }
  inkAt(X, Y, s, g = this.cx, ask = true) {
    g.save(); g.fillStyle = '#3b2f5c'; g.beginPath();
    if (g.roundRect) g.roundRect(X - s * 0.96, Y - s * 0.96, s * 1.92, s * 1.92, s * 0.42); else g.rect(X - s, Y - s, s * 2, s * 2);
    g.fill();
    for (const [a, b, q] of [[-0.8, -0.82, 0.2], [0.84, -0.7, 0.18], [0.7, 0.86, 0.22], [-0.86, 0.66, 0.16]]) { g.beginPath(); g.arc(X + a * s, Y + b * s, q * s, 0, 6.283); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(X - s * 0.42, Y - s * 0.5, s * 0.3, s * 0.14, -0.6, 0, 6.283); g.fill();
    if (ask) { g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `${s * 0.7}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', X, Y + s * 0.06); } g.restore();
  }
  shieldAt(x, y) { const g = this.cx, c = this.cell; g.save(); g.setLineDash([c * 0.18, c * 0.1]); this.ring(x, y, '#2f9e6b', 0.5, Math.max(2.5, c * 0.09)); g.restore(); }
  stoneAt(x, y, color, sc = 1, flat = false, ox = 0, oy = 0) {
    const g = this.cx, cxp = this.pos(x) + ox, cyp = this.pos(y) + oy, r = this.cell * 0.46 * sc;
    const sk = this.stone, cols = color === BLACK ? sk.b : sk.w;
    if (!flat) { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.arc(cxp + r * 0.12, cyp + r * 0.16, r, 0, 6.283); g.fill(); }
    let fill;
    if (sk.rainbow && color === WHITE && g.createConicGradient) {
      fill = g.createConicGradient(0, cxp, cyp);
      ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff595e'].forEach((c, i) => fill.addColorStop(i / 5, c));
    } else {
      fill = g.createRadialGradient(cxp - r * 0.35, cyp - r * 0.4, r * 0.1, cxp, cyp, r);
      fill.addColorStop(0, cols[0]); fill.addColorStop(1, cols[1]);
    }
    g.fillStyle = fill; g.beginPath(); g.arc(cxp, cyp, r, 0, 6.283); g.fill();
    if (sk.mark) { g.fillStyle = color === BLACK ? 'rgba(255,255,255,.75)' : 'rgba(80,60,0,.6)'; g.font = `${r * 0.9}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sk.mark, cxp, cyp + 1); }
    // 반짝임
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cxp - r * 0.35, cyp - r * 0.42, r * 0.28, r * 0.16, -0.6, 0, 6.283); g.fill();
  }
}
