// 축하 효과: 색종이·이모지 폭죽, 화면 흔들기, 도장
import { S } from './store.js';
let cv, cx, ps = [], raf = 0, W = 0, H = 0, DPR = 1;
// 설정의 '움직임 줄이기'나 기기의 같은 설정
export const calm = () => S.settings.reduceMotion || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
const COLORS = ['#ff5a7a', '#ffb703', '#8ac926', '#1982c4', '#6a4c93', '#ff70a6', '#00c2ff'];

export function initFx(canvas) {
  cv = canvas; cx = cv.getContext('2d');
  const rs = () => { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; };
  addEventListener('resize', rs); rs();
}
export function burst({ x = W / 2, y = H / 2, n = 120, chars = null, power = 1, spread = Math.PI * 2, up = false } = {}) {
  if (calm()) n = Math.round(n * 0.35);
  for (let i = 0; i < n; i++) {
    const a = up ? -Math.PI / 2 + (Math.random() - 0.5) * spread : Math.random() * spread;
    const v = (250 + Math.random() * 550) * power;
    ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up ? 0 : 200), r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12,
      c: chars ? chars[i % chars.length] : null, col: COLORS[i % COLORS.length], s: chars ? 18 + Math.random() * 18 : 6 + Math.random() * 6, life: 0, max: 2.2 + Math.random() * 1.5 });
  }
  if (!raf) { let last = performance.now(); const loop = (t) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; draw(dt); raf = ps.length ? requestAnimationFrame(loop) : 0; }; raf = requestAnimationFrame(loop); }
}
// 위에서 쏟아지는 비
export function shower(chars, n = 60) {
  if (calm()) n = Math.round(n * 0.35);
  for (let i = 0; i < n; i++) ps.push({ x: Math.random() * W, y: -40 - Math.random() * H * 0.8, vx: (Math.random() - 0.5) * 60, vy: 120 + Math.random() * 160, r: 0, vr: (Math.random() - 0.5) * 3,
    c: chars ? chars[i % chars.length] : null, col: COLORS[i % COLORS.length], s: chars ? 20 + Math.random() * 16 : 7, life: 0, max: 6, noGrav: true });
  burst({ n: 0 });
}
function draw(dt) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (const p of ps) {
    p.life += dt;
    if (!p.noGrav) { p.vy += 900 * dt; p.vx *= 0.99; p.vy *= 0.99; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    const a = Math.max(0, Math.min(1, (p.max - p.life) / 0.6));
    cx.save(); cx.globalAlpha = a; cx.translate(p.x, p.y); cx.rotate(p.r);
    if (p.c) { cx.font = p.s + 'px serif'; cx.fillText(p.c, 0, 0); }
    else { cx.fillStyle = p.col; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
    cx.restore();
  }
  ps = ps.filter(p => p.life < p.max && p.y < H + 80);
}
export function shake(el, ms = 450) {
  if (!el || calm()) return;
  el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  setTimeout(() => el.classList.remove('shake'), ms);
}
export function stamp(text, color = '#e63946') {
  const d = document.createElement('div'); d.className = 'stamp'; d.textContent = text; d.style.color = color; d.style.borderColor = color;
  document.body.appendChild(d); setTimeout(() => d.remove(), 2200);
}
export function floatText(text, x, y, color = '#fff') {
  const d = document.createElement('div'); d.className = 'float-text'; d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.color = color;
  document.body.appendChild(d); setTimeout(() => d.remove(), 1400);
}
