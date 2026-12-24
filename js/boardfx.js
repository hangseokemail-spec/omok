// 판 위의 큰 장면: 별자리(다섯), 막기 한 방, 보스 규칙, 마법.
// 장면은 모두 '시작한 뒤 흐른 시간'만 보고 그려서 타이머가 없다. clear()를 부르면 그 자리에서 사라진다.
// 놀이는 장면을 기다리지 않는다. 장면이 잘못되면 그 장면만 버린다.
import { sound } from './audio.js';
import { calm } from './fx.js';

const TAU = 6.2832;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const span = (el, a, b) => clamp((el - a) / (b - a));            // el이 a~b 사이 어디쯤인가
const out = k => 1 - (1 - k) ** 3, inq = k => k * k;
const mix = (a, b, k) => a + (b - a) * k;
const back = k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;     // 살짝 넘쳤다 돌아오는 움직임
const fadeOut = (el, ms, tail) => clamp((ms - el) / tail);
const rnd = (seed, i) => { const s = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return s - Math.floor(s); };

// 셋 가운데 바로 앞 것만 피해서 고른다
export function pickOther(n, last, r = Math.random()) {
  if (last == null || last < 0 || last >= n) return Math.floor(r * n) % n;
  const k = Math.floor(r * (n - 1)) % (n - 1);
  return k >= last ? k + 1 : k;
}

// 별자리 모양: 앞의 다섯 별은 이긴 돌에서 올라오고, 나머지는 하늘에서 켜진다
export const STARS = [
  { name: '카시오페이아자리', pts: [[-1, -.42], [-.52, .42], [0, -.2], [.5, .46], [1, -.36]], links: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: '왕관자리', pts: [[-.92, -.42], [-.62, .18], [0, .46], [.62, .18], [.92, -.42]], links: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: '북두칠성', pts: [[-1.02, -.44], [-.6, -.3], [-.2, -.08], [.2, .06], [.3, .5], [.88, .46], [.98, -.06]], links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
];

// ---------- 그리기 조각
const roundBox = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
const dot = (g, x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
const circle = (g, x, y, r, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.stroke(); };
function star(g, x, y, r, rot, col, n = 5, inner = .45) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot - 1.5708 + i * Math.PI / n, q = i % 2 ? r * inner : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fill();
}
const line = (g, pts, k = 1) => { // 꺾은선을 앞에서부터 k만큼만
  const n = (pts.length - 1) * k, m = Math.floor(n); g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= m; i++) g.lineTo(pts[i][0], pts[i][1]);
  if (m < pts.length - 1) { const a = pts[m], b = pts[m + 1], q = n - m; g.lineTo(mix(a[0], b[0], q), mix(a[1], b[1], q)); }
  g.stroke();
};
// 들쭉날쭉한 금 한 줄
const jag = (seed, x, y, a, len, n = 4, bend = .5) => { const p = [[x, y]]; for (let i = 1; i <= n; i++) { const d = len * i / n, b = a + (rnd(seed, i) - .5) * bend * (i < n ? 1 : .4); p.push([x + Math.cos(b) * d, y + Math.sin(b) * d]); } return p; };
function crack(g, pts, k, c, alpha, w = 1) { // 밝은 속살을 비껴 깔고 어두운 금을 얹는다
  g.lineJoin = 'miter'; g.lineCap = 'butt'; g.globalAlpha = alpha;
  g.strokeStyle = 'rgba(255,246,222,.85)'; g.lineWidth = Math.max(1.5, c * .1 * w); line(g, pts.map(([x, y]) => [x + c * .035, y + c * .045]), k);
  g.strokeStyle = '#3b2412'; g.lineWidth = Math.max(1.2, c * .075 * w); line(g, pts, k); g.globalAlpha = 1;
}
function puffs(g, seed, x, y, c, k, n, reach, rgb = '196,160,112') { // 옆으로 퍼지는 먼지
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rnd(seed, i) * .7, d = c * (.45 + reach * out(k) * (.6 + rnd(seed, i + 40) * .4)); dot(g, x + Math.cos(a) * d, y + Math.sin(a) * d * .82, c * (.13 + .2 * k) * (.7 + rnd(seed, i + 80) * .6), `rgba(${rgb},${.62 * (1 - k)})`); }
}
function chips(g, seed, x, y, c, el, n, cols, pow = 1) { // 튀어 올랐다 떨어지는 조각
  const t = el / 1000; if (t <= 0) return;
  for (let i = 0; i < n; i++) {
    const a = rnd(seed, i) * TAU, v = c * (3 + rnd(seed, i + 20) * 5) * pow, X = x + Math.cos(a) * (c * .5 + v * t), Y = y + Math.sin(a) * (c * .5 + v * .6 * t) - c * 5 * pow * t + c * 17 * t * t;
    const s = c * (.08 + rnd(seed, i + 60) * .1), al = clamp(1.7 - t * 2.9); if (al <= 0) continue;
    g.save(); g.globalAlpha = al; g.translate(X, Y); g.rotate(rnd(seed, i + 90) * 6 + t * (rnd(seed, i + 7) - .5) * 20);
    g.fillStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(-s, -s * .5); g.lineTo(s * .9, -s * .7); g.lineTo(s * .5, s * .7); g.lineTo(-s * .7, s * .5); g.closePath(); g.fill(); g.restore();
  }
}
function leaf(g, x, y, s, r, col) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = col; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * .8, s, 0); g.quadraticCurveTo(0, s * .8, -s, 0); g.fill(); g.strokeStyle = 'rgba(60,40,10,.35)'; g.lineWidth = Math.max(1, s * .12); g.beginPath(); g.moveTo(-s, 0); g.lineTo(s * .7, 0); g.stroke(); g.restore(); }
function drop(g, x, y, r, a, col) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(r * 2.1, 0); g.quadraticCurveTo(r * .4, -r, -r * .3, -r * .9); g.arc(-r * .3, 0, r * .9, -1.5708, 1.5708, true); g.quadraticCurveTo(r * .4, r, r * 2.1, 0); g.fill(); g.restore(); }
function flake(g, x, y, r, rot, col, w) {
  g.save(); g.translate(x, y); g.rotate(rot); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6, q = (d, b) => [Math.cos(a + b) * d * r, Math.sin(a + b) * d * r]; g.moveTo(0, 0); g.lineTo(...q(1, 0)); for (const d of [.45, .72]) { g.moveTo(...q(d, 0)); g.lineTo(...q(d + .2, .32)); g.moveTo(...q(d, 0)); g.lineTo(...q(d + .2, -.32)); } }
  g.stroke(); g.restore();
}
function shard(g, x, y, s, r, col) { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = col; g.strokeStyle = '#4a9cc2'; g.lineWidth = Math.max(1, s * .14); g.beginPath(); g.moveTo(-s * .55, -s); g.lineTo(s * .55, -s * .8); g.lineTo(0, s * 1.3); g.closePath(); g.fill(); g.stroke(); g.restore(); }

const WOOD = ['#e3b06a', '#b97d3f', '#f4d39a', '#8a5a2b'], LEAF = ['#8cc152', '#e8a33d', '#d9713c', '#6da544'], INK = '#3b2f5c', INK2 = '#5a4a8a', JEL = ['#ff9dbd', '#ff7eaa', '#ffc4d8'], ICY = ['#dff5ff', '#a9ddf7', '#c9edff'];

// ---------- 장면. ms: 길이(처음/두 번째부터), hit: 판이 덜컹하는 때와 세기, under: 돌 아래, over: 판 위 겉그림
// q: { el 흐른 시간, k 0~1, v 모양 번호, seed, d 자료, c 칸 크기, X·Y 가운데, P(i) 칸→화면, view }
export const SCENES = {
  // 넷을 막은 한 방
  strike: {
    n: 3, ms: [900, 620], hit: q => [q.d.at, q.d.mine ? 6 : 3],
    under(g, q) {
      const { el, d, c, X, Y, seed, v } = q, at = d.at, k = span(el, at, at + 95), al = fadeOut(el, q.ms, 320) * (d.mine ? 1 : .75); if (el < at) return;
      const size = d.mine ? 1 : .72;
      if (v === 0) for (let i = 0; i < 9; i++) { // 사방으로 뻗는 금
        const a = i / 9 * TAU + rnd(seed, i) * .5, p = jag(seed + i, X, Y, a, c * size * (1.3 + rnd(seed, i + 30) * 1.2)); crack(g, p, k, c, al);
        if (i % 2) crack(g, jag(seed + i + 50, p[2][0], p[2][1], a + (i % 4 > 1 ? .8 : -.8), c * .6 * size, 2), span(el, at + 60, at + 150), c, al, .7);
      }
      if (v === 1) for (let r = 0; r < 2; r++) { // 움푹 팬 고리
        const R = c * size * (.78 + r * .66) * (.7 + .3 * k);
        for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r * .4 + rnd(seed, i) * .3, p = []; for (let j = 0; j < 4; j++) { const b = a + j * .2, z = R * (1 + (rnd(seed, i * 5 + j + r * 40) - .5) * .16); p.push([X + Math.cos(b) * z, Y + Math.sin(b) * z]); } crack(g, p, k, c, al * (r ? .8 : 1)); }
      }
      if (v === 1) for (let i = 0; i < 6; i++) crack(g, jag(seed + i, X + Math.cos(i * 1.05) * c * .7 * size, Y + Math.sin(i * 1.05) * c * .7 * size, i * 1.05, c * .75 * size, 3), k, c, al, .8);
      if (v === 2) { // 넷이 이어지던 줄을 가로질러 쪼개는 금
        const a = Math.atan2(d.dir[1], d.dir[0]) + 1.5708;
        for (const s of [0, Math.PI]) { const p = jag(seed + s, X, Y, a + s, c * 2.7 * size, 6, .42); crack(g, p, k, c, al, 1.5); for (const i of [2, 4]) crack(g, jag(seed + i + s, p[i][0], p[i][1], a + s + (i > 2 ? .9 : -.9), c * .8 * size, 2), span(el, at + 50, at + 140), c, al, .8); }
      }
    },
    over(g, q) {
      const { el, d, c, X, Y, seed, v } = q, at = d.at, big = d.mine ? 1 : .65;
      if (el < at) { if (d.fall) { const k = el / at; circle(g, X, Y, c * mix(1.7, .55, k), `rgba(60,40,25,${.55 * k})`, c * .1); } return; }
      const e = el - at, r = span(e, 0, 240);
      if (r < 1) circle(g, X, Y, c * (.5 + (v === 1 ? 2.1 : 1.6) * out(r) * big), `rgba(255,250,235,${.9 * (1 - r)})`, c * .16 * (1 - r) + 1);
      puffs(g, seed, X, Y, c, span(e, 0, 460), v === 1 ? 18 : 13, 1.5 * big);
      chips(g, seed, X, Y, c, e, d.mine ? 12 : 6, WOOD, big);
    },
    // 막힌 네 돌이 옆으로 밀렸다 돌아온다
    move(q, x, y) { const e = q.el - q.d.at; if (e < 0 || e > 260 || !q.d.stones.some(s => s[0] === x && s[1] === y)) return null; const D = Math.hypot(x - q.d.x, y - q.d.y) || 1, k = Math.sin(Math.PI * e / 260) * q.c * .2 / Math.sqrt(D); return [(x - q.d.x) / D * k, (y - q.d.y) / D * k]; },
  },
  // 10단계: 도토리가 떨어진다
  acorn: {
    n: 3, ms: [1300, 850], land: v => [420, 640, 480][v], hit: q => [q.land, 6],
    over(g, q) {
      const { el, c, X, Y, seed, v, view, land } = q, k = el / land;
      if (el < land) {
        let x = X, y, s = c * 1.5, r = 0;
        dot(g, X, Y, c * mix(1.25, .5, k), `rgba(70,40,10,${.12 + .22 * k})`);
        if (v === 0) y = Y - c * 5.5 * (1 - inq(k));
        if (v === 1) { const D = rnd(seed, 1) < .5 ? -1 : 1, h = k < .5 ? 1 - inq((k - .1) * 2.5) : k < .82 ? Math.sin((k - .5) / .32 * Math.PI) * .42 : Math.sin((k - .82) / .18 * Math.PI) * .14; x = X + D * c * 4 * (1 - k); y = Y - c * 3.6 * Math.max(0, h); r = D * (1 - k) * -5; s = c * mix(1.5, .8, k); }
        if (v === 2) { y = Y - c * 5 * (1 - k); x = X + Math.sin(k * 9) * c * .9 * (1 - k); r = k * 12.57; }
        g.save(); g.translate(x, y); g.rotate(r); view.acornAt(0, 0, mix(s, c * .7, inq(k)), g); g.restore();
        if (v === 2) for (let i = 0; i < 6; i++) { const t = k * 1.5 - i * .1; if (t > 0 && t < 1) view.acornAt(X + (rnd(seed, i) - .5) * c * 6, Y + (rnd(seed, i + 9) - .5) * c * 3 - c * 3.4 * (1 - t), c * .26, g); }
        return;
      }
      const e = el - land, r = span(e, 0, 320);
      if (r < 1) circle(g, X, Y, c * (.5 + 2.6 * out(r)), `rgba(150,95,40,${.75 * (1 - r)})`, c * .2 * (1 - r) + 1);
      puffs(g, seed, X, Y, c, span(e, 0, 500), 16, 1.9);
      const f = span(e, 0, q.ms - land);
      for (let i = 0; i < 11; i++) { const a = rnd(seed, i) * TAU, D = c * (1 + rnd(seed, i + 20) * 2.6) * out(f); g.globalAlpha = 1 - f * f; leaf(g, X + Math.cos(a) * D + Math.sin(f * 7 + i) * c * .25, Y + Math.sin(a) * D * .7 - c * 1.3 * Math.sin(f * Math.PI) + c * f, c * .24, a + f * 6, LEAF[i % 4]); }
      g.globalAlpha = 1;
    },
    // 둘레 돌들이 물결처럼 폴짝 뛴다
    move(q, x, y) { const D = Math.hypot(x - q.d.x, y - q.d.y), e = q.el - q.land - D * 45; return D && D < 4.3 && e > 0 && e < 240 ? [0, -Math.sin(Math.PI * e / 240) * q.c * .3 / (1 + D * .25)] : null; },
  },
  // 돌이 먼저 선 자리에 떨어진 도토리는 튕겨 나간다
  acornoff: {
    n: 3, ms: [850, 650], hit: () => [240, 3],
    over(g, q) {
      const { el, c, X, Y, seed, v, view } = q, L = 240;
      if (el < L) { view.acornAt(X, Y - c * .5 - c * 5 * (1 - inq(el / L)), c * 1.1, g); return; }
      const k = span(el, L, q.ms), D = v === 0 ? -1 : 1, dx = v === 2 ? .5 : 1;
      g.save(); g.translate(X + D * dx * c * 6 * k, Y - c * .5 - c * (v === 2 ? 11 : 6) * k + c * 9 * k * k); g.rotate(D * k * (v === 2 ? 16 : 9)); g.globalAlpha = clamp((1 - k) * 3); view.acornAt(0, 0, c * 1.1, g); g.restore();
      puffs(g, seed, X, Y, c, span(el, L, L + 320), 9, 1.1); const r = span(el, L, L + 200); if (r < 1) circle(g, X, Y, c * (.5 + 1.2 * out(r)), `rgba(255,250,235,${.9 * (1 - r)})`, c * .12);
    },
  },
  // 막던 도토리가 떠난다
  acorngo: {
    n: 3, ms: [650, 480],
    over(g, q) {
      const { k, c, X, Y, seed, v, view } = q;
      if (v === 2) { if (k < .45) view.acornAt(X, Y, c * .44 * (1 + k * .5), g); else for (let i = 0; i < 7; i++) { const f = span(k, .45, 1), a = i / 7 * TAU; g.globalAlpha = 1 - f; leaf(g, X + Math.cos(a) * c * 1.4 * out(f), Y + Math.sin(a) * c * out(f) - c * .4 * f, c * .22, a + f * 4, LEAF[i % 4]); } g.globalAlpha = 1; return; }
      const D = v ? 1 : -1, h = Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k * .5);
      g.save(); g.globalAlpha = clamp((1 - k) * 3); g.translate(X + D * c * 3.6 * k, Y - c * .9 * h); g.rotate(D * k * 9); view.acornAt(0, 0, c * .44, g); g.restore();
      puffs(g, seed, X, Y, c, span(k, 0, .6), 6, .7);
    },
  },
  // 20단계: 먹물이 덮는다
  ink: {
    n: 3, ms: [1250, 850], land: v => [430, 520, 560][v], hit: q => [q.land, 5],
    over(g, q) {
      const { el, c, X, Y, seed, v, land } = q, k = el / land, W = q.view.px;
      if (el < land) {
        g.fillStyle = INK;
        if (v === 0) { const y = Y - c * 6 * (1 - inq(k)), s = c * mix(.9, 1.35, k), h = 1.5 - .5 * k; g.beginPath(); g.moveTo(X, y - s * h * 1.8); g.quadraticCurveTo(X + s * .3, y - s * .8, X + s * .92, y + s * .1); g.arc(X, y + s * .1, s * .92, 0, Math.PI); g.quadraticCurveTo(X - s * .3, y - s * .8, X, y - s * h * 1.8); g.fill(); dot(g, X - s * .35, y + s * .1, s * .16, 'rgba(255,255,255,.5)'); }
        if (v === 1) { const D = X < W / 2 ? 1 : -1, x0 = D > 0 ? W + c * .5 : -c * .5, y0 = Math.max(-c, Y - c * 5); for (let i = 0; i < 15; i++) { const t = k * 1.55 - i * .042; if (t <= 0) continue; const u = Math.min(1, t), x = mix(x0, X, u), y = mix(y0, Y, u) - Math.sin(u * Math.PI) * c * 1.7, r = c * (.62 - i * .025) * (.8 + .2 * Math.sin(i * 2 + k * 9)); dot(g, x + (rnd(seed, i) - .5) * c * .5, y + (rnd(seed, i + 30) - .5) * c * .5, r, i % 4 ? INK : INK2); } }
        if (v === 2) for (let a = 0; a < 3; a++) for (let i = 0; i < 12; i++) { const u = clamp(k * 1.3 - i * .025), D = c * 4.2 * (1 - u * u * (3 - 2 * u)) + c * .2, b = a * 2.094 + u * 5 + i * .05; dot(g, X + Math.cos(b) * D, Y + Math.sin(b) * D, c * (.55 - i * .035), i % 5 === 2 ? INK2 : INK); }
        return;
      }
      const e = el - land, f = span(e, 0, q.ms - land);
      for (let i = 0; i < 17; i++) { const a = i / 17 * TAU + rnd(seed, i) * .5, D = c * (1.3 + (1 + rnd(seed, i + 20) * 1.5) * out(span(e, 0, 280))); g.globalAlpha = clamp((1 - f) * 1.8) * .95; drop(g, X + Math.cos(a) * D, Y + Math.sin(a) * D + c * .8 * f * f, c * (.1 + rnd(seed, i + 50) * .17), a + Math.PI, i % 3 ? INK : INK2); }
      g.strokeStyle = INK; g.lineCap = 'round'; for (let i = 0; i < 5; i++) { const x = X + c * (-1.15 + i * .56), l = c * (.3 + rnd(seed, i + 70) * .75) * out(f); g.globalAlpha = clamp((1 - f) * 2); g.lineWidth = c * (.12 + rnd(seed, i + 75) * .12); g.beginPath(); g.moveTo(x, Y + c * 1.3); g.lineTo(x, Y + c * 1.4 + l); g.stroke(); dot(g, x, Y + c * 1.42 + l, c * .13, INK); }
      const r = span(e, 0, 300); g.globalAlpha = 1; if (r < 1) circle(g, X, Y, c * (1.4 + 1.6 * out(r)), `rgba(90,74,138,${.7 * (1 - r)})`, c * .16 * (1 - r) + 1);
    },
  },
  // 먹물이 걷힌다: 가린 돌이 바로 보이게 짧고 옅게
  inkgo: {
    n: 3, ms: [620, 480],
    over(g, q) {
      const { k, c, X, Y, seed, v, view } = q, f = out(k);
      g.save(); g.globalAlpha = (1 - f) * .85;
      if (v === 0) { g.beginPath(); g.rect(X - c * 2.2, Y - c * 1.7 + c * 3.4 * f, c * 4.4, c * 4.5); g.clip(); view.inkAt(X, Y + c * .5 * f, c * 1.5, g, false); }
      if (v === 1) view.inkAt(X, Y, c * 1.5 * (1 - .75 * f), g, false);
      if (v === 2) { g.translate(X, Y); g.rotate(f * 4); view.inkAt(0, 0, c * 1.5 * (1 - f), g, false); }
      g.restore(); g.globalAlpha = 1 - k;
      for (let i = 0; i < 12; i++) { const x = X + (rnd(seed, i) - .5) * c * 3, y = Y + (rnd(seed, i + 20) - .5) * c * 2.6; if (v === 0) drop(g, x, y + c * 1.8 * k * k + c * .4, c * .11, -1.5708, INK2); else circle(g, x + Math.sin(k * 6 + i) * c * .15, y - c * 1.6 * k, c * (.12 + rnd(seed, i + 40) * .16) * (1 + k), INK2, Math.max(1.2, c * .05)); }
      g.globalAlpha = 1;
    },
  },
  // 30단계: 젤리에서 미끄러진다
  jelly: {
    n: 3, ms: [900, 620], hit: () => [165, 2],
    under(g, q) { // 커다란 젤리가 돌 밑에서 밀려간다
      const { el, c, d, v } = q, k = out(span(el, 0, 200)), a = Math.atan2(d.y - d.from[1], d.x - d.from[0]), x = mix(q.P(d.from[0]), q.X, k), y = mix(q.P(d.from[1]), q.Y, k), w = Math.sin(el / 45) * Math.exp(-el / 260), al = fadeOut(el, q.ms, 380);
      g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = al * .8; const L = c * (1.5 + (v === 1 ? .5 : 0)) * (1 + .22 * w), H = c * 1.25 * (1 - .2 * w);
      g.fillStyle = JEL[v]; g.strokeStyle = '#c9446f'; g.lineWidth = Math.max(2, c * .07); roundBox(g, -L, -H, L * 2, H * 2, c * .6); g.fill(); g.globalAlpha = al; g.stroke();
      g.globalAlpha = al * .6; g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = c * .14; g.beginPath(); g.moveTo(-L * .65, -H * .68); g.lineTo(-L * .1, -H * .68); g.stroke(); g.restore();
    },
    over(g, q) {
      const { el, c, d, v, seed, X, Y } = q, a = Math.atan2(d.y - d.from[1], d.x - d.from[0]), x0 = q.P(d.from[0]), y0 = q.P(d.from[1]), e = el - 165, f = span(e, 0, q.ms - 165);
      if (v === 0 && e > 0) for (let i = 0; i < 3; i++) { const r = span(e, i * 70, i * 70 + 380); if (r > 0 && r < 1) circle(g, X, Y, c * (.6 + 1.7 * out(r)), `rgba(255,110,160,${.8 * (1 - r)})`, c * .13 * (1 - r) + 1); }
      if (v === 1) { const s = 1 - span(el, 230, 420), px = -Math.sin(a), py = Math.cos(a); g.lineCap = 'round'; g.strokeStyle = '#ff7eaa'; for (const o of [-.3, 0, .3]) { if (s <= 0) break; g.lineWidth = c * .17 * s; g.beginPath(); g.moveTo(x0 + px * o * c, y0 + py * o * c); g.quadraticCurveTo((x0 + X) / 2, (y0 + Y) / 2 + c * .3 * o * s, X - Math.cos(a) * c * .4 + px * o * c, Y - Math.sin(a) * c * .4 + py * o * c); g.stroke(); } }
      if (e > 0) for (let i = 0; i < 12; i++) { const b = v === 1 ? a + Math.PI + (rnd(seed, i) - .5) * 2 : i / 12 * TAU, D = c * (.6 + (1 + rnd(seed, i + 20)) * out(f)), h = v === 2 ? Math.abs(Math.sin(f * 9)) * c * .5 : Math.sin(f * Math.PI) * c * .6; g.globalAlpha = 1 - f * f; const s = c * (.1 + rnd(seed, i + 40) * .1); dot(g, X + Math.cos(b) * D, Y + Math.sin(b) * D - h, s, JEL[i % 3]); dot(g, X + Math.cos(b) * D - s * .3, Y + Math.sin(b) * D - h - s * .3, s * .3, '#fff'); }
      g.globalAlpha = 1; wobbleAll(g, q);
    },
  },
  // 옆이 차서 젤리 위에 그대로 섰다
  jellystop: {
    n: 3, ms: [650, 480], hit: () => [90, 2],
    under(g, q) { const { el, c, X, Y, v } = q, w = Math.sin(el / 38) * Math.exp(-el / 220) * .3, al = fadeOut(el, q.ms, 250); g.globalAlpha = al * .85; g.fillStyle = JEL[v]; g.strokeStyle = '#c9446f'; g.lineWidth = Math.max(2, c * .06); const W = c * .85 * (1 + (v === 1 ? -w : w)), H = c * .85 * (1 + (v === 0 ? -w : w)); roundBox(g, X - W, Y - H, W * 2, H * 2, c * .35); g.fill(); g.stroke(); g.globalAlpha = 1; },
    over(g, q) { const { k, c, X, Y, v } = q; for (let i = 0; i < 4; i++) { const a = i * 1.5708 + (v ? .785 : 0), D = c * (.9 + .35 * Math.sin(k * 14) * (1 - k)); g.save(); g.globalAlpha = 1 - k; g.translate(X + Math.cos(a) * D, Y + Math.sin(a) * D); g.rotate(a); g.strokeStyle = '#ff5f95'; g.lineCap = 'round'; g.lineWidth = c * .1; g.beginPath(); g.arc(-c * .3, 0, c * .4, -.6, .6); g.stroke(); g.restore(); } g.globalAlpha = 1; wobbleAll(g, q); },
  },
  // 마법: 바람
  wind: {
    n: 3, ms: [950, 680],
    over(g, q) {
      const { el, k, c, d, v, seed, X, Y } = q, x0 = q.P(d.from[0]), y0 = q.P(d.from[1]), m = out(span(el, 0, 260)), x = mix(x0, X, m), y = mix(y0, Y, m), al = Math.min(1, el / 80) * fadeOut(el, q.ms, 300), W = q.view.px;
      g.lineCap = 'round';
      if (v === 0) for (let i = 0; i < 6; i++) { // 회오리
        const h = i / 5, r = c * (.45 + h * 1.35), yy = y + c * .5 - h * c * 2.6, b = el / 70 + i * .9, sway = Math.sin(el / 120 + i * .6) * c * .2;
        for (const [col, w] of [['rgba(58,134,184,.85)', .17], ['#f4fbff', .09]]) { g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = c * w; g.beginPath(); g.ellipse(x + sway, yy, r, r * .34, 0, b, b + 4.4); g.stroke(); }
      }
      if (v === 1) { const a = Math.atan2(Y - y0, X - x0); g.save(); g.beginPath(); g.rect(0, 0, W, W); g.clip(); g.translate(x0, y0); g.rotate(a); for (let i = 0; i < 9; i++) { const t = k * 1.6 - rnd(seed, i) * .5, off = (i - 4) * c * .5, len = c * (2.2 + rnd(seed, i + 9) * 2); if (t <= 0 || t >= 1.1) continue; const hx = mix(-c * 4, c * 7, t); g.globalAlpha = al * .95; for (const [col, w] of [['rgba(58,134,184,.8)', .16], ['#f4fbff', .085]]) { g.strokeStyle = col; g.lineWidth = c * w; g.beginPath(); g.moveTo(hx - len, off); g.bezierCurveTo(hx - len * .6, off - c * .45, hx - len * .4, off + c * .45, hx, off); if (i % 3 === 0) g.arc(hx, off - c * .32, c * .32, 1.5708, -2.2, true); g.stroke(); } } g.restore(); } // 줄바람
      for (let i = 0; i < (v === 2 ? 14 : 6); i++) { // 나뭇잎
        const b = i / (v === 2 ? 14 : 6) * TAU + el / (v === 2 ? 150 : 200), r = c * (v === 2 ? .8 + (i % 3) * .5 + k * .8 : 1 + k * 1.6); g.globalAlpha = al; leaf(g, x + Math.cos(b) * r, y + Math.sin(b) * r * (v === 0 ? .4 : .8) - (v === 0 ? c * (i % 3) * .8 : 0), c * .24, b * 2, LEAF[i % 4]);
      }
      if (v === 2) for (const r of [.75, 1.35]) { g.globalAlpha = al * .8; g.strokeStyle = '#3a86b8'; g.lineWidth = c * .11; g.beginPath(); g.arc(x, y, c * r, el / 130 * (r > 1 ? -1 : 1), el / 130 * (r > 1 ? -1 : 1) + 3.6); g.stroke(); }
      g.globalAlpha = 1;
    },
  },
  // 마법: 방패. 얼리지 못하는 둘레 여덟 칸이 함께 보인다
  shield: {
    n: 3, ms: [1000, 720], hit: q => [q.v === 2 ? 220 : 0, q.v === 2 ? 3 : 0],
    under(g, q) { const { el, c, X, Y } = q; g.globalAlpha = Math.min(1, el / 150) * fadeOut(el, q.ms, 350); g.fillStyle = 'rgba(64,190,130,.3)'; g.strokeStyle = 'rgba(47,158,107,.9)'; g.lineWidth = Math.max(2, c * .07); roundBox(g, X - c * 1.5, Y - c * 1.5, c * 3, c * 3, c * .35); g.fill(); g.stroke(); g.globalAlpha = 1; },
    over(g, q) {
      const { el, c, X, Y, v, seed } = q, al = fadeOut(el, q.ms, 320);
      if (v === 0) for (let i = 0; i < 8; i++) { // 방패 조각 여덟 장이 둘러선다
        const t = span(el, i * 45, i * 45 + 200); if (!t) continue; const a = i / 8 * TAU - 1.5708, D = c * (1.25 + .8 * (1 - back(t))), s = c * .38 * Math.max(0, back(t)); g.save(); g.globalAlpha = al * .95; g.translate(X + Math.cos(a) * D, Y + Math.sin(a) * D); g.rotate(a + 1.5708); emblem(g, s); g.restore();
      }
      if (v === 1) { // 유리 종이 덮인다
        const t = out(span(el, 0, 280)), r = c * mix(.4, 1.75, t); g.globalAlpha = al; const gr = g.createRadialGradient(X - r * .3, Y - r * .4, r * .1, X, Y, r); gr.addColorStop(0, 'rgba(235,255,245,.55)'); gr.addColorStop(.7, 'rgba(110,220,165,.18)'); gr.addColorStop(1, 'rgba(47,158,107,.55)'); g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill(); circle(g, X, Y, r, '#2f9e6b', c * .09); const s = span(el, 250, 620); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = c * .15; g.lineCap = 'round'; g.beginPath(); g.arc(X, Y, r * .82, 3.4 + s * 2.6, 3.9 + s * 2.6); g.stroke();
      }
      if (v === 2) { // 큰 방패가 내려와 박힌다
        const t = inq(span(el, 0, 220)), up = span(el, 420, q.ms); g.save(); g.globalAlpha = Math.min(al, 1 - up) * .92; g.translate(X, Y - c * 4 * (1 - t)); const sq = 1 + .18 * Math.sin(span(el, 220, 380) * Math.PI); g.scale(sq * (1 + up * .3), (2 - sq) * (1 + up * .3)); emblem(g, c * 1.25); g.restore(); puffs(g, seed, X, Y, c, span(el, 220, 600), 12, 1.5, '140,220,175');
      }
      for (let i = 0; i < 8; i++) { const t = span(el, 260 + i * 25, 700 + i * 25); if (t > 0 && t < 1) star(g, X + Math.cos(i * .785) * c * (1.5 + t * .7), Y + Math.sin(i * .785) * c * (1.5 + t * .7), c * .17 * Math.sin(t * Math.PI), t * 2, '#fff6b8', 4, .3); }
      g.globalAlpha = 1;
    },
  },
  // 마법: 얼음
  ice: {
    n: 3, ms: [1050, 740], hit: q => [q.v === 1 ? 230 : 0, q.v === 1 ? 4 : 0],
    under(g, q) { // 둘레로 번지는 성에
      const { el, c, X, Y, seed, v } = q, k = out(span(el, v === 1 ? 230 : 60, v === 1 ? 480 : 420)), al = fadeOut(el, q.ms, 380); if (!k) return;
      g.globalAlpha = al * .5; dot(g, X, Y, c * 1.7 * k, '#d6f3ff'); g.lineCap = 'round'; g.lineJoin = 'round';
      for (let i = 0; i < (v === 2 ? 14 : 8); i++) { const a = i / (v === 2 ? 14 : 8) * TAU + rnd(seed, i) * .3, p = jag(seed + i, X, Y, a, c * (v === 2 ? 2.3 : 1.5) * (.75 + rnd(seed, i + 9) * .4), 4, .5); g.globalAlpha = al; g.strokeStyle = '#6fbfe4'; g.lineWidth = c * .13; line(g, p, k); g.strokeStyle = '#fff'; g.lineWidth = c * .06; line(g, p, k); if (v === 2) line(g, jag(seed + i + 60, p[2][0], p[2][1], a + (i % 2 ? .8 : -.8), c * .55, 2), span(k, .5, 1)); }
      g.globalAlpha = 1;
    },
    over(g, q) {
      const { el, c, X, Y, v, seed } = q, al = fadeOut(el, q.ms, 380);
      if (v === 0) { const t = back(span(el, 0, 320)), r = c * 2 * Math.max(0, t) * (1 - .5 * span(el, 520, q.ms)); g.globalAlpha = al; flake(g, X, Y, r, el / 900, '#4a9cc2', c * .2); flake(g, X, Y, r, el / 900, '#f2fbff', c * .1); }
      if (v === 1) { const t = inq(span(el, 0, 230)); if (el < 230) shard(g, X, Y - c * .5 - c * 4.4 * (1 - t), c * .9, 0, '#c9edff'); else { chips(g, seed, X, Y, c, el - 230, 14, ICY, 1); const r = span(el, 230, 480); circle(g, X, Y, c * (.5 + 1.6 * out(r)), `rgba(255,255,255,${.95 * (1 - r)})`, c * .13); } }
      for (let i = 0; i < (v === 2 ? 14 : 8); i++) { const t = span(el, i * 30, i * 30 + 640), a = rnd(seed, i) * TAU, D = c * (.8 + rnd(seed, i + 10) * 1.6); if (t <= 0 || t >= 1) continue; g.globalAlpha = Math.sin(t * Math.PI); flake(g, X + Math.cos(a) * D, Y + Math.sin(a) * D * .8 - c * .5 + c * 1.2 * t, c * .19, t * 3, '#5aaad2', c * .05); }
      g.globalAlpha = 1;
    },
  },
  // 얼음이 녹거나 방패에 풀린다
  thaw: {
    n: 3, ms: [620, 460],
    over(g, q) {
      const { el, k, c, v, seed } = q;
      q.d.cells.forEach(([x, y], j) => { const X = q.P(x), Y = q.P(y); if (v !== 2) chips(g, seed + j, X, Y, c, el, 9, ICY, .7); for (let i = 0; i < 6; i++) { g.globalAlpha = 1 - k; const a = i * 1.047 + .5; if (v === 0) dot(g, X + (i - 2.5) * c * .16, Y + c * (.2 + 1.1 * k * k * (.5 + rnd(seed, i))), c * .09, '#6fc4ea'); else drop(g, X + Math.cos(a) * c * (.4 + .9 * out(k)), Y + Math.sin(a) * c * (.4 + .9 * out(k)), c * .1, a + Math.PI, '#7accf0'); } g.globalAlpha = 1; circle(g, X, Y, c * (.45 + .5 * out(k)), `rgba(111,196,234,${.8 * (1 - k)})`, c * .07); });
    },
  },
  // 다섯이 별자리가 된다. d: { line, win, slow }
  stars: {
    n: 3, ms: [3300, 2500],
    mid(g, q) { // 판에 밤이 내린다. 이긴 다섯은 그 위에 다시 그려져 또렷하다
      const al = Math.min(1, q.el / 350) * fadeOut(q.el, q.ms, 500); g.save(); g.globalAlpha = al * (q.d.win ? .62 : .52); g.fillStyle = q.d.win ? '#1b2152' : '#33415f'; g.fillRect(0, 0, q.view.px, q.view.px); g.restore();
      for (let i = 0; i < 26; i++) { g.globalAlpha = al * (.35 + .5 * Math.abs(Math.sin((q.still ? 0 : q.el) / 420 + i * 1.7))); dot(g, rnd(q.seed, i) * q.view.px, rnd(q.seed, i + 50) * q.view.px, q.view.px * (.002 + .003 * rnd(q.seed, i + 90)), '#fff'); }
      g.globalAlpha = 1;
    },
    over(g, q) { const f = q.ms / 3300, el = q.still ? 2100 : q.el / f, W = q.view.px, win = q.d.win, sh = STARS[q.v], p = skyPoints(q, el), al = Math.min(1, q.el / 200) * fadeOut(q.el, q.ms, 450), rise = i => out(span(el, 420 + i * 90, 1000 + i * 90));
      // 별이 돌에서 솟아 제자리로 간다
      const L = q.d.line, now = p.map((to, i) => { if (i >= L.length) return to; const k = rise(i), a = q.P(L[i][0]), b = q.P(L[i][1]); return [mix(a, to[0], k), mix(b, to[1], k) - Math.sin(k * Math.PI) * W * (win ? .1 : .03)]; });
      const col = win ? '#ffe27a' : '#cfe0ff';
      sh.links.forEach(([a, b], i) => { const k = span(el, 1420 + i * 85, 1560 + i * 85); if (!k) return; g.globalAlpha = al * (win ? .95 : .7) * (win ? 1 : 1 - span(el, 2300, 3000)); g.strokeStyle = col; g.lineWidth = W * (win ? .0085 : .005); g.lineCap = 'round'; if (win) { g.shadowColor = '#ffd34d'; g.shadowBlur = 10; } g.beginPath(); g.moveTo(...now[a]); g.lineTo(mix(now[a][0], now[b][0], k), mix(now[a][1], now[b][1], k)); g.stroke(); g.shadowBlur = 0; });
      now.forEach(([x, y], i) => {
        const own = i < L.length, t = own ? span(el, 400 + i * 90, 520 + i * 90) : back(span(el, 1250 + i * 60, 1450 + i * 60)); if (t <= 0) return;
        let r = W * (win ? .034 : .023) * t * (1 + .12 * Math.sin(el / 130 + i)), dy = 0, a = al;
        if (!win) { const z = span(el, 2250 + (i * 3 % 5) * 110, 3150); dy = inq(z) * W * .22; a *= 1 - z; } // 진 판의 별은 하나씩 조용히 내려앉는다
        g.globalAlpha = a * .35; dot(g, x, y + dy, r * 1.7, win ? '#ffd34d' : '#9fbcff'); g.globalAlpha = a; star(g, x, y + dy, r, win ? Math.sin(el / 300 + i) * .3 : 0, win ? '#fff3b0' : '#eef4ff', win ? 5 : 4, win ? .5 : .32);
        if (!win && dy > 1) { g.globalAlpha = a * .5; g.strokeStyle = '#dfe9ff'; g.lineWidth = r * .3; g.beginPath(); g.moveTo(x, y + dy - r); g.lineTo(x, y + dy - r - W * .05); g.stroke(); }
      });
      if (win) { // 모양마다 다른 마무리: 별 가루, 왕관 빛, 국자에서 쏟아지는 별
        const e = el - 1800, z = span(e, 0, 1300);
        if (z > 0 && z < 1) for (let i = 0; i < 16; i++) { const t = (z * 1.7 + i / 16) % 1, from = q.v === 2 ? now[4 + (i % 3)] : now[i % now.length], a = q.v === 1 ? -1.5708 + (i % 5 - 2) * .35 : q.v === 0 ? i * 2.4 : 0; const D = W * .11 * t; g.globalAlpha = al * Math.sin(t * Math.PI); star(g, from[0] + (q.v === 2 ? (rnd(q.seed, i) - .3) * W * .07 : Math.cos(a) * D), from[1] + (q.v === 2 ? W * .22 * t * t : Math.sin(a) * D), W * .009, t * 4, i % 2 ? '#fff' : '#ffd34d', 4, .35); }
        g.globalAlpha = al * span(el, 1750, 2000); g.font = `${Math.round(W * .056)}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const mid = p.reduce((s, a) => s + a[0], 0) / p.length, y0 = W * (skyUp(q) ? .05 : .945); g.lineJoin = 'round'; g.lineWidth = W * .013; g.strokeStyle = '#1b2152'; g.strokeText(sh.name, mid, y0); g.fillStyle = '#fff3b0'; g.fillText(sh.name, mid, y0);
      }
      g.globalAlpha = 1;
    },
  },
};
function emblem(g, s) { g.fillStyle = '#5fd39b'; g.strokeStyle = '#1f7a50'; g.lineWidth = Math.max(1.5, s * .13); g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * .5, -s * .75, s * .85, -s * .75); g.quadraticCurveTo(s * .95, s * .45, 0, s * 1.05); g.quadraticCurveTo(-s * .95, s * .45, -s * .85, -s * .75); g.quadraticCurveTo(-s * .5, -s * .75, 0, -s); g.closePath(); g.fill(); g.stroke(); star(g, 0, 0, s * .42, 0, '#fff6b8'); }
// 판 위의 젤리가 모두 함께 출렁인다
function wobbleAll(g, q) { const w = Math.sin(q.el / 42) * Math.exp(-q.el / 240); if (Math.abs(w) < .02) return; const c = q.c; g.strokeStyle = '#ff5f95'; g.lineWidth = Math.max(2, c * .07); for (const j of q.view.rule?.jelly || []) { const s = c * .47; roundBox(g, q.P(j.x) - s * (1 + w * .25), q.P(j.y) - s * (1 - w * .25), s * 2 * (1 + w * .25), s * 2 * (1 - w * .25), c * .18); g.globalAlpha = Math.min(1, Math.abs(w) * 1.5); g.stroke(); } g.globalAlpha = 1; }
// 별자리 자리: 이긴 줄이 아래쪽이면 위에, 위쪽이면 아래에. 다 이어진 뒤에는 모양마다 다르게 움직인다
const skyUp = q => q.d.line.reduce((s, p) => s + p[1], 0) / 5 >= (q.view.b.size - 1) / 2;
export function skyPoints(q, el) {
  const W = q.view.px, L = q.d.line, up = skyUp(q), cx = W / 2, cy = W * (up ? .27 : .73), R = W * .29, e = Math.max(0, el - 1800), win = q.d.win;
  const pts = STARS[q.v].pts, flip = L[0][0] > L[L.length - 1][0] ? -1 : 1, k = win ? Math.exp(-e / 1500) : 0;
  const rot = q.v === 1 ? Math.sin(e / 210) * .1 * k : q.v === 2 ? (win ? span(e, 0, 500) * .2 : 0) : 0, ca = Math.cos(rot), sa = Math.sin(rot);
  return pts.map(([x, y], i) => { const hop = q.v === 0 ? -Math.abs(Math.sin(clamp(e / 260 - i * .5, 0, 9.42))) * .16 * k : 0, a = x * flip * R, b = (y + hop) * R; return [cx + a * ca - b * sa, cy + a * sa + b * ca]; });
}

// ---------- 소리(코드로 만든다). at: 부딪히는 때(초)
const SND = {
  strike: (v, q) => { const a = q.d.at / 1000, w = q.d.mine ? 1 : .6; sound.tone(150, .24, .5 * w, 'sine', 48, a); sound.tone(330, .07, .16 * w, 'triangle', 120, a); sound.noise(.05, .26 * w, 2600, 1, a); sound.noise(.32, .2 * w, 420, .8, a + .02); if (v === 2) sound.noise(.16, .16 * w, 1500, 3, a + .06); },
  acorn: (v, q) => { const a = q.land / 1000; if (v !== 1) sound.tone(900, a, .07, 'sine', 260); else { sound.tone(300, .06, .14, 'triangle', 170, a * .5); sound.tone(340, .05, .11, 'triangle', 200, a * .82); } sound.tone(135, .26, .5, 'sine', 50, a); sound.noise(.06, .2, 1700, 1, a); sound.noise(.4, .09, 3800, .7, a + .08); },
  acornoff: () => { sound.tone(520, .06, .24, 'triangle', 300, .24); sound.tone(300, .22, .14, 'sine', 950, .27); },
  acorngo: () => { for (let i = 0; i < 3; i++) sound.tone(420 - i * 50, .05, .12, 'triangle', 260, i * .12); },
  ink: (v, q) => { const a = q.land / 1000; sound.noise(a, .07, 700, .6); sound.tone(190, .24, .34, 'sine', 70, a); sound.noise(.3, .26, 620, .7, a); for (let i = 0; i < 3; i++) sound.tone(520 + i * 130, .06, .08, 'sine', 900 + i * 100, a + .2 + i * .1); },
  inkgo: () => { for (let i = 0; i < 4; i++) sound.tone(360 + i * 120, .06, .09, 'sine', 620 + i * 140, i * .07); },
  jelly: v => { sound.tone(230, .16, .26, 'sine', 460); sound.tone(430, .2, .22, 'sine', [190, 700, 260][v], .15); if (v === 2) sound.tone(380, .12, .14, 'sine', 560, .34); },
  jellystop: v => { sound.tone(180 + v * 20, .1, .26, 'sine', 320); sound.tone(300, .16, .18, 'sine', 170, .1); },
  wind: v => { sound.noise(.5, .24, 900, 1.4, 0, 2400); sound.noise(.35, .14, 1800, 2, .2, 600); if (v === 2) for (let i = 0; i < 3; i++) sound.tone(1100 + i * 220, .07, .05, 'sine', 0, .15 + i * .1); },
  shield: v => { const a = v === 2 ? .22 : 0; if (v === 2) sound.tone(170, .2, .4, 'sine', 70, a); if (v === 0) for (let i = 0; i < 4; i++) sound.tone(440 + i * 90, .05, .1, 'triangle', 0, i * .09); sound.tone(660, .4, .16, 'sine', 0, a + .05); sound.tone(990, .5, .1, 'sine', 0, a + .08); },
  ice: v => { const a = v === 1 ? .23 : 0; if (v === 1) { sound.noise(.12, .25, 3200, 1, a); sound.tone(210, .12, .3, 'sine', 90, a); } [1568, 2093, 2637].forEach((f, i) => sound.tone(f, .16, .08, 'triangle', 0, a + .04 + i * .07)); sound.noise(.3, .06, 5200, 1.5, a + .05); },
  thaw: () => { sound.noise(.08, .13, 3400, 1); sound.tone(1300, .08, .08, 'triangle', 800, .03); },
  stars: (v, q) => { // 이긴 판은 도약하는 별 소리, 진 판은 낮고 느린 세 음
    const f = q.ms / 3300, w = q.d.win; if (w) { [523, 587, 659, 784, 1047].forEach((n, i) => sound.tone(n, .12, .26, 'triangle', 0, i * .09)); STARS[v].links.forEach((_, i) => sound.tone([784, 880, 1047, 1175, 1319, 1568, 1760][i], .22, .13, 'sine', 0, (1.42 + i * .085) * f)); }
    else [392, 330, 294].forEach((n, i) => sound.tone(n, .4, .11, 'sine', 0, (.45 + i * .3) * f)); },
};

const last = {}, seen = {};
export class BoardFx {
  constructor(view) {
    this.view = view; this.list = []; this.shift = '';
    this.cv = document.createElement('canvas'); this.cv.className = 'board-fx'; this.cv.hidden = true; view.wrap.appendChild(this.cv); this.g = this.cv.getContext('2d');
  }
  // 겉그림 도화지는 판보다 조금 넓다. 화면 밖으로는 나가지 않아 스크롤이 생기지 않는다
  layout() {
    const b = this.view.cv, c = this.view.cell, r = b.getBoundingClientRect(), w = Math.min(c * 1.2, Math.max(0, r.left), Math.max(0, innerWidth - r.right)), h = Math.min(c * 2.2, Math.max(0, r.top)), z = Math.min(c * .8, Math.max(0, innerHeight - r.bottom));
    const dpr = Math.min(2, devicePixelRatio || 1); this.m = [w, h, dpr]; const W = this.view.px + w * 2, H = this.view.px + h + z;
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    Object.assign(this.cv.style, { width: W + 'px', height: H + 'px', left: b.offsetLeft - w + 'px', top: b.offsetTop - h + 'px' });
  }
  // 장면을 시작한다. 돌아오는 값은 부딪히는 때(performance.now 기준)
  play(name, d = {}, { delay = 0, mute = false, v = null } = {}) {
    const s = SCENES[name], t0 = performance.now() + delay; if (!s) return t0;
    try {
      const i = v ?? pickOther(s.n, last[name]); last[name] = i; const again = !!seen[name]; seen[name] = true;
      const q = { name, s, d, v: i, t0, ms: s.ms[again ? 1 : 0], seed: Math.random() * 500 + 1, still: calm() };
      q.land = s.land ? s.land(i) * (again ? .8 : 1) : 0; if (q.still) { q.land = 0; if (d.at) d.at = 0; if (name !== 'stars') q.ms = 480; }
      if (!mute && SND[name]) sound.later(delay / 1000, () => SND[name](i, q));
      if (this.list.length >= 5) this.list.shift(); this.list.push(q); this.layout(); this.view.kick();
      return t0 + q.land;
    } catch (e) { console.warn('장면을 건너뜀', name, e); return t0; }
  }
  has(name) { return this.list.some(q => q.name === name); }
  clear() { this.list = []; this.paintOver(performance.now()); this.jolt(0); sound.hush(); }
  destroy() { this.clear(); this.cv.remove(); }
  ctx(q, t) { const w = this.view, el = t - q.t0; return Object.assign(q, { el, k: clamp(el / q.ms), c: w.cell, view: w, X: q.d.x == null ? 0 : w.pos(q.d.x), Y: q.d.y == null ? 0 : w.pos(q.d.y), P: i => w.pos(i) }); }
  each(part, g, t) {
    for (const q of [...this.list]) {
      const f = q.s[part]; if (!f || t < q.t0) continue; this.ctx(q, t); if (q.k >= 1) continue;
      if (q.still && q.name !== 'stars') { if (part === 'over') softRing(g, q); continue; } // 움직임 줄이기: 옅은 고리만
      g.save();
      try { f(g, q); g.restore(); } catch (e) { this.list = this.list.filter(p => p !== q); console.warn('장면을 버림', q.name, e); g.restore(); }
    }
  }
  move(x, y, t) { let ox = 0, oy = 0; for (const q of this.list) if (q.s.move && !q.still && t > q.t0) { try { const m = q.s.move(this.ctx(q, t), x, y); if (m) { ox += m[0]; oy += m[1]; } } catch (e) {} } return [ox, oy]; }
  // 판이 덜컹: 한 번에 하나만, 140ms, 6px까지
  jolt(t) {
    let p = '';
    if (t) for (const q of this.list) { if (!q.s.hit || q.still) continue; const [at, pw] = q.s.hit(this.ctx(q, t)), e = q.el - at; if (!pw || e < 0 || e > 140) continue; const k = (1 - e / 140) * pw; p = `translate(${(Math.sin(e / 11) * k * .6).toFixed(1)}px,${(Math.cos(e / 14) * k).toFixed(1)}px)`; }
    if (p !== this.shift) { this.shift = p; this.view.wrap.style.transform = p; }
  }
  paintOver(t) {
    const on = this.list.length > 0; if (!on && this.cv.hidden) return;
    this.cv.hidden = !on; if (!on || !this.m) return;
    const g = this.g, [w, h, dpr] = this.m; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.setTransform(dpr, 0, 0, dpr, w * dpr, h * dpr); this.each('over', g, t);
  }
  tick(t) { this.list = this.list.filter(q => t - q.t0 < q.ms); this.jolt(t); this.paintOver(t); return this.list.length > 0; }
}
function softRing(g, q) { for (const [x, y] of q.d.cells || [[q.d.x, q.d.y]]) circle(g, q.P(x), q.P(y), q.c * (q.name === 'ink' ? 1.6 : .62), `rgba(255,190,40,${.9 * (1 - q.k)})`, q.c * .1); }

// 규칙 상태가 바뀐 것을 보고 어떤 보스 장면을 보일지 정한다(순수 함수)
export function bossScenes(before, after, move, from) {
  const out = [];
  if (!after) return out;
  if (after.kind === 'jelly') {
    if (from) out.push(['jelly', { x: move.x, y: move.y, from }]);
    else if (after.jelly.some(j => j.x === move.x && j.y === move.y)) out.push(['jellystop', { x: move.x, y: move.y }]);
    return out;
  }
  const a = after.kind === 'acorn', on = before?.on, w = before?.warn;
  if (on && !after.on) out.push([a ? 'acorngo' : 'inkgo', { x: on.x, y: on.y }]);
  if (after.fell) out.push([a ? 'acorn' : 'ink', { x: after.on.x, y: after.on.y }]);
  else if (a && w && !after.warn && !after.on) out.push(['acornoff', { x: w.x, y: w.y }]);
  return out;
}
// 풀린 얼음 칸(다음 수에 녹았거나 방패가 녹인 것)
export const thawed = (before, after) => (before?.ice || []).filter(i => !(after?.ice || []).some(j => j.x === i.x && j.y === i.y)).map(i => [i.x, i.y]);
