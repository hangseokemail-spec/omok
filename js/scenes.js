// 무대(배경): 하늘 + 장식 + 움직이는 입자. 판 바깥에서만 움직인다.
import { sceneById } from './data.js';
import { S } from './store.js';

let root, canvas, ctx, parts = [], raf = 0, last = 0, cur = null, sadOn = false, W = 0, H = 0, DPR = 1;

export function initScene(el) {
  root = el;
  canvas = document.createElement('canvas'); canvas.className = 'scene-canvas';
  ctx = canvas.getContext('2d');
  window.addEventListener('resize', resize);
  resize();
}
function resize() {
  if (!canvas) return;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
}

const R = (a, b) => a + Math.random() * (b - a);
function makeParticles(spec) {
  const [type, n0, chars] = spec;
  const n = Math.round(n0 * (S.settings.reduceMotion ? 0.35 : 1) * Math.min(1.3, Math.max(0.6, W / 900)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = chars ? chars[i % chars.length] : null;
    const p = { type, c, x: R(0, W), y: R(0, H), s: R(0.7, 1.3), ph: R(0, 6.28), t: 0 };
    switch (type) {
      case 'fall': p.y = R(-H, H); p.vy = R(25, 55); p.sz = R(16, 28); p.rot = R(0, 6); p.vr = R(-1, 1); break;
      case 'snow': p.y = R(-H, H); p.vy = R(15, 45); p.r = R(1, 3.5); break;
      case 'rain': p.y = R(-H, H); p.vy = R(450, 650); p.len = R(10, 20); break;
      case 'firefly': p.vx = R(-12, 12); p.vy = R(-10, 10); p.r = R(1.5, 3); break;
      case 'bubble': p.vy = -R(18, 50); p.r = R(2, 7); break;
      case 'ember': p.vy = -R(20, 60); p.r = R(1, 2.6); p.life = R(0, 1); break;
      case 'twinkle': p.r = R(0.6, 1.8); p.y = R(0, H * 0.75); break;
      case 'sparkle': p.sz = R(10, 18); break;
      case 'drift': p.y = R(H * 0.03, H * 0.35); p.vx = R(6, 16) * (Math.random() < 0.5 ? 1 : -1); p.sz = R(30, 56); break;
      case 'flutter': p.vx = R(-25, 25); p.vy = R(-15, 15); p.sz = R(18, 26); break;
      case 'rise': p.y = R(0, H * 1.5); p.vy = -R(18, 35); p.sz = R(26, 38); break;
      case 'swim': p.y = R(H * 0.1, H * 0.85); p.vx = R(20, 45) * (Math.random() < 0.5 ? 1 : -1); p.sz = R(24, 40); break;
      case 'shoot': p.next = R(2, 6); p.active = false; break;
      case 'train': p.x = -300; p.vx = 60; break;
    }
    out.push(p);
  }
  return out;
}

// 아이패드·아이폰 홈 화면 앱은 맨 위에 불투명한 고정 막대가 없으면 위쪽 화면을 흐리게 덮는다.
// 무대 하늘의 첫 색으로 얇은 띠를 두어 막는다(홈 화면 앱에서만).
function topEdge(sky) {
  if (!navigator.standalone) return;
  let e = document.getElementById('top-edge');
  if (!e) {
    e = document.createElement('i'); e.id = 'top-edge'; e.setAttribute('aria-hidden', 'true');
    e.style.cssText = 'position:fixed;top:0;left:0;right:0;height:12px;z-index:2;pointer-events:none';
    document.body.appendChild(e);
  }
  e.style.backgroundColor = (String(sky).match(/#[0-9a-f]{3,8}|rgb\([^)]*\)/i) || ['#cdeaff'])[0];
}

export function setScene(id, opts = {}) {
  const sc = sceneById(id);
  cur = sc; sadOn = false;
  root.className = 'scene' + (sc.dark ? ' dark' : '') + (opts.calm ? ' calm' : '');
  root.innerHTML = '';
  const sky = document.createElement('div'); sky.className = 'sky'; sky.style.background = sc.sky; root.appendChild(sky);
  topEdge(sc.sky);
  if (sc.rainbow) root.insertAdjacentHTML('beforeend', '<div class="rainbow-arc"></div>');
  if (sc.roof) root.insertAdjacentHTML('beforeend', `<svg class="roof" viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 60 Q40 18 90 22 L310 22 Q360 18 400 60 Z" fill="rgba(40,30,30,.55)"/><rect x="80" y="22" width="240" height="6" fill="rgba(20,10,10,.5)"/></svg>`);
  if (sc.city) {
    let r = ''; let x = 0;
    while (x < 400) { const w = 14 + Math.random() * 26, h = 20 + Math.random() * 60; r += `<rect x="${x}" y="${100 - h}" width="${w}" height="${h}" fill="rgba(10,15,40,.85)"/>`;
      for (let wy = 100 - h + 5; wy < 95; wy += 8) for (let wx = x + 3; wx < x + w - 3; wx += 6) if (Math.random() < 0.35) r += `<rect x="${wx}" y="${wy}" width="2.5" height="3" fill="#ffd977"/>`;
      x += w + 2; }
    root.insertAdjacentHTML('beforeend', `<svg class="city" viewBox="0 0 400 100" preserveAspectRatio="none">${r}</svg>`);
  }
  for (const [e, left, bottom, size, anim] of sc.deco) {
    const d = document.createElement('div');
    d.className = 'deco ' + (S.settings.reduceMotion ? '' : 'a-' + anim);
    d.textContent = e;
    d.style.left = left + '%'; d.style.bottom = bottom + '%'; d.style.fontSize = Math.round(size * Math.min(1, Math.max(0.6, window.innerWidth / 900))) + 'px';
    d.style.animationDelay = (-Math.random() * 5).toFixed(2) + 's';
    root.appendChild(d);
  }
  root.insertAdjacentHTML('beforeend', '<div class="vignette"></div><div class="sad-cloud">🌧️</div>');
  root.appendChild(canvas);
  parts = [];
  for (const spec of sc.p) parts.push(...makeParticles(spec));
  start();
  return sc;
}
export const currentScene = () => cur;

export function setSad(on) {
  if (!root) return;
  sadOn = on;
  root.classList.toggle('sad', on);
  if (on) parts.push(...makeParticles(['rain', 50]).map(p => (p.sad = true, p)));
  else parts = parts.filter(p => !p.sad);
}

function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }
function loop(t) {
  raf = requestAnimationFrame(loop);
  if (document.hidden) return;
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of parts) step(p, dt, t / 1000);
}
function wrapY(p) { if (p.y > H + 30) { p.y = -30; p.x = R(0, W); } }
function step(p, dt, T) {
  p.t += dt;
  switch (p.type) {
    case 'fall': {
      p.y += p.vy * dt; p.x += Math.sin(T * 1.3 + p.ph) * 22 * dt; p.rot += p.vr * dt; wrapY(p);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.font = p.sz + 'px serif'; ctx.globalAlpha = 0.9; ctx.fillText(p.c, 0, 0); ctx.restore(); break;
    }
    case 'snow': p.y += p.vy * dt; p.x += Math.sin(T + p.ph) * 12 * dt; wrapY(p);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); break;
    case 'rain': p.y += p.vy * dt; p.x -= 60 * dt; if (p.y > H + 20) { p.y = R(-60, -10); p.x = R(0, W + 100); }
      ctx.strokeStyle = 'rgba(200,220,255,.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 5, p.y - p.len); ctx.stroke(); break;
    case 'firefly': {
      p.vx += R(-20, 20) * dt; p.vy += R(-20, 20) * dt; p.vx *= 0.98; p.vy *= 0.98; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(T * 2 + p.ph));
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5); g.addColorStop(0, `rgba(255,240,120,${a})`); g.addColorStop(1, 'rgba(255,240,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 5, 0, 6.283); ctx.fill(); break;
    }
    case 'bubble': p.y += p.vy * dt; p.x += Math.sin(T * 2 + p.ph) * 10 * dt; if (p.y < -20) { p.y = H + 20; p.x = R(0, W); }
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.stroke(); break;
    case 'ember': p.y += p.vy * dt; p.x += Math.sin(T * 3 + p.ph) * 14 * dt; p.life += dt * 0.25; if (p.y < -10 || p.life > 1.2) { p.y = H + 10; p.x = R(0, W); p.life = 0; }
      ctx.fillStyle = `rgba(255,${120 + (p.r * 40) | 0},40,${Math.max(0, 1 - p.life)})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); break;
    case 'twinkle': ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * Math.abs(Math.sin(T * 1.5 + p.ph))})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); break;
    case 'sparkle': { const a = Math.max(0, Math.sin(T * 2.2 + p.ph)); if (a > 0.05) { ctx.globalAlpha = a; ctx.font = p.sz + 'px serif'; ctx.fillText('✨', p.x, p.y); ctx.globalAlpha = 1; } if (a < 0.02) { p.x = R(0, W); p.y = R(0, H); } break; }
    case 'drift': p.x += p.vx * dt; if (p.x > W + 80) p.x = -80; if (p.x < -80) p.x = W + 80;
      ctx.font = p.sz + 'px serif'; ctx.globalAlpha = 0.9; ctx.fillText(p.c, p.x, p.y); ctx.globalAlpha = 1; break;
    case 'flutter': p.vx += R(-40, 40) * dt; p.vy += R(-40, 40) * dt; p.vx = Math.max(-40, Math.min(40, p.vx)); p.vy = Math.max(-30, Math.min(30, p.vy));
      p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < 0) p.x = W; if (p.x > W) p.x = 0; if (p.y < 0) p.y = H * 0.6; if (p.y > H) p.y = 0;
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(0.7 + 0.3 * Math.abs(Math.sin(T * 9 + p.ph)), 1); ctx.font = p.sz + 'px serif'; ctx.fillText(p.c, 0, 0); ctx.restore(); break;
    case 'rise': p.y += p.vy * dt; p.x += Math.sin(T + p.ph) * 10 * dt; if (p.y < -60) { p.y = H + 60; p.x = R(0, W); }
      ctx.font = p.sz + 'px serif'; ctx.fillText(p.c, p.x, p.y); break;
    case 'swim': p.x += p.vx * dt; p.y += Math.sin(T * 1.5 + p.ph) * 8 * dt; if (p.x > W + 60) p.x = -60; if (p.x < -60) p.x = W + 60;
      ctx.save(); ctx.translate(p.x, p.y); if (p.vx > 0) ctx.scale(-1, 1); ctx.font = p.sz + 'px serif'; ctx.fillText(p.c, 0, 0); ctx.restore(); break;
    case 'shoot':
      if (!p.active) { p.next -= dt; if (p.next <= 0) { p.active = true; p.x = R(W * 0.2, W); p.y = R(0, H * 0.3); p.k = 0; } }
      else { p.k += dt * 1.6; const x = p.x - p.k * 380, y = p.y + p.k * 190; const g = ctx.createLinearGradient(x, y, x + 80, y - 40);
        g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 80, y - 40); ctx.stroke(); if (p.k > 1) { p.active = false; p.next = R(3, 8); } }
      break;
    case 'train': p.x += p.vx * dt; if (p.x > W + 300) p.x = -320; ctx.font = '40px serif'; ctx.fillText('🚂🚃🚃', p.x, H - 30); break;
  }
}
