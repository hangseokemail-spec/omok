// 바둑판 그리기와 터치 입력 (캔버스)
import { EMPTY, BLACK, WHITE, ROCK } from './engine/core.js';
import { STONES, BOARDS } from './data.js';
import { S } from './store.js';

const HOSHI = { 9: [[2, 2], [6, 2], [2, 6], [6, 6], [4, 4]], 11: [[2, 2], [8, 2], [2, 8], [8, 8], [5, 5]], 13: [[3, 3], [9, 3], [3, 9], [9, 9], [6, 6]], 15: [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]] };
const ease = t => 1 - Math.pow(1 - t, 3);

export class BoardView {
  constructor(wrap, { onCell, colorToMove }) {
    this.wrap = wrap; this.onCell = onCell; this.colorToMove = colorToMove;
    this.cv = document.createElement('canvas'); this.cv.className = 'board-canvas';
    wrap.appendChild(this.cv);
    this.cx = this.cv.getContext('2d');
    this.b = null; this.anims = []; this.hl = {}; this.ghost = null; this.locked = false; this.win = null; this.showNumbers = false; this.viewMoves = null;
    this.stone = STONES[0]; this.skin = BOARDS[0];
    this.cv.addEventListener('pointerdown', e => this.down(e));
    this.cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.hover(e); });
    this.cv.addEventListener('pointerleave', () => { if (this.ghost && this.ghost.hover) { this.ghost = null; this.draw(); } });
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(wrap);
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }
  setSkins(stoneId, boardId) {
    this.stone = STONES.find(s => s.id === stoneId) || STONES[0];
    this.skin = BOARDS.find(s => s.id === boardId) || BOARDS[0];
    this.cv.style.background = this.skin.bg;
    this.draw();
  }
  setBoard(b) { this.b = b; this.win = null; this.anims = []; this.hl = {}; this.ghost = null; this.layout(); }
  layout() {
    if (!this.b) return;
    const r = this.wrap.getBoundingClientRect();
    const size = Math.max(120, Math.min(r.width, r.height));
    const dpr = Math.min(2.5, devicePixelRatio || 1);
    this.px = size; this.dpr = dpr;
    this.cv.width = size * dpr; this.cv.height = size * dpr; this.cv.style.width = size + 'px'; this.cv.style.height = size + 'px';
    this.cell = size / this.b.size;
    this.draw();
  }
  tapDouble() {
    const m = S.settings.tapMode;
    if (m === 'single') return false; if (m === 'double') return true;
    return this.cell < 30 && matchMedia('(pointer: coarse)').matches;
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
  down(e) {
    if (this.locked || !this.b) return;
    const c = this.cellAt(e); if (!c) return;
    const [x, y] = c;
    if (this.b.cells[y * this.b.size + x] !== EMPTY) return;
    if (this.tapDouble() && !(this.ghost && !this.ghost.hover && this.ghost.x === x && this.ghost.y === y)) {
      this.ghost = { x, y, pick: true }; this.draw(); return;
    }
    this.ghost = null;
    this.onCell(x, y);
  }
  drop(x, y, ms = 170, big = 1.35) { this.anims.push({ x, y, t0: performance.now(), ms, big }); this.kick(); }
  setWin(line, t0 = performance.now()) { this.win = { line, t0 }; this.kick(); }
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
  kick() { if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t)); }
  frame(t) {
    this.raf = 0;
    this.draw(t);
    const busy = this.anims.some(a => t - a.t0 < a.ms) || (this.win && t - this.win.t0 < 4000) || (this.hl.danger?.length || this.hl.warn?.length || this.hl.hint || this.hl.best || this.hl.look || this.hl.warnLook);
    this.anims = this.anims.filter(a => t - a.t0 < a.ms);
    if (busy) this.kick();
  }
  pos(i) { return (i + 0.5) * this.cell; }
  draw(t = performance.now()) {
    const b = this.b; if (!b) return;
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
    // 돌
    const moves = this.viewMoves || b.moves;
    const num = new Map();
    if (this.showNumbers) moves.forEach((m, i) => num.set(m[0] + ',' + m[1], i + 1));
    const cells = this.viewMoves ? this.cellsFrom(this.viewMoves) : b.cells;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = cells[y * n + x];
      if (v === ROCK) { g.font = `${c * 0.82}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🪨', this.pos(x), this.pos(y) + c * 0.03); continue; }
      if (v !== BLACK && v !== WHITE) continue;
      let sc = 1;
      const a = this.anims.find(a => a.x === x && a.y === y);
      if (a) { const k = Math.min(1, (t - a.t0) / a.ms); sc = 1 + (a.big - 1) * (1 - ease(k)); }
      this.stoneAt(x, y, v, sc);
      const k = num.get(x + ',' + y);
      if (k) { g.fillStyle = v === BLACK ? '#fff' : '#222'; g.font = `bold ${c * 0.36}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, this.pos(x), this.pos(y) + 1); }
    }
    for (const L of [this.hl.warnLook, this.hl.look]) if (L) this.lookOver(L, pulse);
    // 마지막 수
    const lm = moves[moves.length - 1];
    if (lm && !this.win && !this.showNumbers) { g.fillStyle = '#ff3b5c'; g.beginPath(); g.arc(this.pos(lm[0]), this.pos(lm[1]), c * 0.11, 0, 6.283); g.fill(); }
    // 이긴 줄 빛내기
    if (this.win) {
      const dt = t - this.win.t0;
      const L = this.win.line;
      g.save(); g.shadowColor = '#ffd700'; g.shadowBlur = 18;
      g.strokeStyle = 'rgba(255,215,0,.95)'; g.lineWidth = c * 0.16; g.lineCap = 'round';
      const shown = Math.min(L.length, Math.floor(dt / 140) + 1);
      g.beginPath(); g.moveTo(this.pos(L[0][0]), this.pos(L[0][1]));
      for (let i = 1; i < shown; i++) g.lineTo(this.pos(L[i][0]), this.pos(L[i][1]));
      if (shown > 1) g.stroke();
      for (let i = 0; i < shown; i++) this.ring(L[i][0], L[i][1], '#ffd700', 0.5, 4);
      g.restore();
    }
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
  stoneAt(x, y, color, sc = 1, flat = false) {
    const g = this.cx, cxp = this.pos(x), cyp = this.pos(y), r = this.cell * 0.46 * sc;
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
