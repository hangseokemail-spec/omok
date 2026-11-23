// 프로필 사진: 사진함에서 고르기 / 카메라로 바로 찍기 → 동그랗게 자르기 → 작은 그림(데이터 주소)으로 돌려준다.
// modal(html, opts)은 main.js의 창 함수를 받아 쓴다.

export const PHOTO_SIZE = 240;

// 가족 대전실로 받은 사진도 안전하게 쓰도록 모양을 검사한다.
export const isPhoto = s => typeof s === 'string' && s.length < 120000 && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(s);

const isPhone = () => matchMedia('(pointer: coarse)').matches && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

// 파일 고르기 창 열기 (버튼 누른 그 순간에 불러야 함)
function openFile(camera) {
  return new Promise(resolve => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.hidden = true;
    if (camera) inp.setAttribute('capture', 'user');
    let done = false;
    const end = v => { if (done) return; done = true; inp.remove(); resolve(v); };
    inp.addEventListener('change', () => end(inp.files && inp.files[0] || null));
    inp.addEventListener('cancel', () => end(null));
    document.body.appendChild(inp);
    inp.click();
  });
}

// 사진 파일 → 그림(긴 쪽 최대 1280px, 사진의 회전 정보 반영)
async function loadImage(file) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (e) {
    src = await new Promise((res, rej) => { const im = new Image(); const u = URL.createObjectURL(file); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('사진을 열 수 없어요')); }; im.src = u; });
  }
  const w = src.width, h = src.height, k = Math.min(1, 1280 / Math.max(w, h));
  const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height);
  if (src.close) src.close();
  return cv;
}

// 컴퓨터에서 카메라로 찍기 (휴대폰은 기본 카메라 앱을 쓴다)
async function webcamShot(modal) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 } }, audio: false }); }
  catch (e) { return 'fail'; }
  const m = modal(`<h2>📷 카메라로 찍기</h2><div class="cam-box"><video autoplay playsinline muted></video><div class="crop-ring"></div></div>
    <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" data-v="shot">📸 찰칵!</button></div>`, { dismiss: false });
  const v = m.el.querySelector('video'); v.srcObject = stream;
  const ans = await m.done;
  let cv = null;
  if (ans === 'shot' && v.videoWidth) {
    cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight;
    const c = cv.getContext('2d'); c.translate(cv.width, 0); c.scale(-1, 1); c.drawImage(v, 0, 0); // 거울처럼 보이던 그대로
  }
  stream.getTracks().forEach(t => t.stop());
  return cv;
}

// 동그랗게 자르기: 끌어서 옮기고, 두 손가락·바퀴·막대로 크게/작게, 돌리기
function cropModal(srcCanvas, modal) {
  const VIEW = 280, R = 2; // 화면 크기(css px), 선명도 배율
  const m = modal(`<h2>✂️ 얼굴이 동그라미 안에 오게!</h2>
    <div class="crop-box"><canvas width="${VIEW * R}" height="${VIEW * R}"></canvas><div class="crop-ring"></div></div>
    <div class="crop-tools"><span>➖</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="크게 작게"><span>➕</span><button class="btn-icon" data-act="rot" title="돌리기">↻</button></div>
    <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" data-v="ok">완료!</button></div>`, { dismiss: false });
  const cv = m.el.querySelector('canvas'), ctx = cv.getContext('2d'), range = m.el.querySelector('input');
  let src = srcCanvas, z = 1, ox = 0, oy = 0;
  const W = VIEW * R;
  const base = () => Math.max(W / src.width, W / src.height);
  const clamp = () => {
    const s = base() * z, mx = Math.max(0, (src.width * s - W) / 2), my = Math.max(0, (src.height * s - W) / 2);
    ox = Math.max(-mx, Math.min(mx, ox)); oy = Math.max(-my, Math.min(my, oy));
  };
  const drawTo = (c, size) => {
    const k = size / W, s = base() * z * k;
    c.fillStyle = '#fff'; c.fillRect(0, 0, size, size);
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, size / 2 - src.width * s / 2 + ox * k, size / 2 - src.height * s / 2 + oy * k, src.width * s, src.height * s);
  };
  const draw = () => { clamp(); drawTo(ctx, W); };
  draw();

  const pts = new Map(); let last = null;
  const snap = () => { const a = [...pts.values()]; if (a.length === 1) return { x: a[0].x, y: a[0].y, d: 0 }; const [p, q] = a; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.hypot(p.x - q.x, p.y - q.y) }; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = snap(); e.preventDefault(); });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = snap();
    if (last) {
      ox += (now.x - last.x) * R; oy += (now.y - last.y) * R;
      if (now.d && last.d) { z = Math.max(1, Math.min(4, z * now.d / last.d)); range.value = z; }
    }
    last = now; draw();
  });
  const up = e => { pts.delete(e.pointerId); last = pts.size ? snap() : null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); z = Math.max(1, Math.min(4, z * (e.deltaY < 0 ? 1.1 : 0.9))); range.value = z; draw(); }, { passive: false });
  range.addEventListener('input', () => { z = +range.value; draw(); });
  m.el.querySelector('[data-act="rot"]').addEventListener('click', () => {
    const r = document.createElement('canvas'); r.width = src.height; r.height = src.width;
    const c = r.getContext('2d'); c.translate(r.width, 0); c.rotate(Math.PI / 2); c.drawImage(src, 0, 0);
    src = r; ox = oy = 0; draw();
  });

  return m.done.then(v => {
    if (v !== 'ok') return null;
    const out = document.createElement('canvas'); out.width = out.height = PHOTO_SIZE;
    drawTo(out.getContext('2d'), PHOTO_SIZE);
    for (const q of [0.82, 0.7, 0.55]) {
      let url = out.toDataURL('image/webp', q);
      if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/jpeg', q + 0.05);
      if (isPhoto(url)) return url;
    }
    return null;
  });
}

// how: 'album' | 'camera'. 버튼 클릭 처리기 안에서 바로 불러야 한다(파일 창이 막히지 않게).
export async function pickPhoto(how, modal, toast) {
  let srcCanvas = null;
  try {
    if (how === 'camera' && !isPhone() && navigator.mediaDevices?.getUserMedia) {
      const shot = await webcamShot(modal);
      if (shot === 'fail') { toast('카메라를 열 수 없어요. 🖼️ 사진함에서 골라 주세요', 2600); return null; }
      if (!shot) return null;
      srcCanvas = shot;
    } else {
      const f = await openFile(how === 'camera');
      if (!f) return null;
      if (!/^image\//.test(f.type || 'image/')) { toast('사진 파일만 쓸 수 있어요'); return null; }
      srcCanvas = await loadImage(f);
    }
  } catch (e) { toast('사진을 열 수 없어요'); return null; }
  return cropModal(srcCanvas, modal);
}
