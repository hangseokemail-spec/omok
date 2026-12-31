// 음악 단추. 켜짐, 꺼짐, 아직 안 남(브라우저가 막음)을 그림·움직임·글자로 함께 보인다. 모양은 게임마다 CSS로 입힌다.
//   켜짐: 음표 + 뛰는 막대   꺼짐: 빗금 그은 음표, 막대 없음   아직: 세모(재생)가 두근거리며 「눌러서 켜기」
//   글자에 「소리」가 들어가면(효과음까지 함께 켜고 끄는 게임) 음표 대신 스피커를 그린다. 너비는 세 상태 가운데 가장 긴 것에 맞춘다
// 쓰는 법: 화면 어디든 MusicBtn.html('클래스')를 넣고 MusicBtn.init({ on, live, set })을 한 번 부른다.
//   on(): 고른 값   live(): 지금 정말 음악이 나는가   set(v): 켜거나 끄고 값을 기억(소리 잠금도 여기서 푼다)   names: 글자 바꾸기   tick(): 자주 불리는 자리(단추 숨기기 등)
(() => {
  const ART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="n" d="M9 17.5a3 3 0 1 1-2-2.83V5.2l11.5-2.2v11.8a3 3 0 1 1-2-2.83V6.6L9 8z"/><path class="k" d="M3 8v8h5l8.5 6V2L8 8z"/><path class="p" d="M7 3.6v16.8L20.5 12z"/><path class="x x2" d="M3.5 3.5l17 17"/><path class="x" d="M3.5 3.5l17 17"/></svg><u aria-hidden="true"><i></i><i></i><i></i></u>';
  const CSS = `:where(.mb){box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:48px;min-height:48px;padding:0 12px;border:0;border-radius:24px;font:inherit;font-weight:800;font-size:15px;line-height:1.1;white-space:nowrap;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.mb{background:var(--mb,#fff);color:var(--mbi,#222)}
.mb :where(svg){width:22px;height:22px;flex:none;overflow:visible}.mb .n,.mb .k,.mb .p{fill:currentColor}.mb .k,.mb .p,.mb[data-k=s] .n,.mb[data-s=wait] .n{display:none}.mb[data-k=s] .k,.mb[data-s=wait] .p{display:block}.mb[data-s=wait] .k{display:none!important}.mb .x{display:none;fill:none;stroke:var(--mbx,#e23b4e);stroke-width:3;stroke-linecap:round}.mb .x2{stroke:var(--mb0,#e4e0e6);stroke-width:7}.mb[data-k=s] .x2{stroke-width:5.6}
.mb u{display:flex;align-items:flex-end;gap:2px;height:16px;text-decoration:none}.mb u i{width:3px;height:100%;border-radius:2px;background:var(--mbb,currentColor);transform-origin:50% 100%;animation:mbb .8s -.1s ease-in-out infinite alternate}.mb u i:nth-child(2){animation-duration:.55s;animation-delay:-.4s}.mb u i:nth-child(3){animation-duration:.7s;animation-delay:-.25s}
@keyframes mbb{from{transform:scaleY(.25)}to{transform:scaleY(1)}}@keyframes mbw{0%,100%{transform:scale(.9)}50%{transform:scale(1.15)}}
.mb[data-s=off]{background:var(--mb0,#e4e0e6);color:var(--mb0i,#5d5666)}.mb[data-s=off] .x{display:block}.mb[data-s=off] u,.mb[data-s=wait] u{display:none}
.mb[data-s=wait]{background:var(--mbw,#ffe27a);color:var(--mbwi,#3a2c00)}.mb[data-s=wait] svg{animation:mbw .7s ease-in-out infinite}
.mb.mini{flex-flow:row wrap;align-content:center;width:52px;height:52px;padding:0;gap:2px 3px;font-size:13px}.mb.mini :where(svg){width:20px;height:20px}.mb.mini u{height:14px}.mb.mini span{flex:0 0 100%;text-align:center}.mb.mini.mb-lg span{font-size:.92em;letter-spacing:-.04em}
@media (prefers-reduced-motion:reduce){.mb u i,.mb svg{animation:none!important}.mb u i{transform:scaleY(.5)}.mb u i:nth-child(2){transform:none}.mb u i:nth-child(3){transform:scaleY(.75)}}`;
  let o = null, seen = null, lastLive = 0, asked = -9e9;
  const all = () => document.querySelectorAll('.mb'), now = () => performance.now();
  function state() {
    if (!o.on()) return 'off';
    if (o.live()) { lastLive = now(); return 'on'; }
    return lastLive && now() - lastLive < 1500 ? 'on' : 'wait';   // 곡과 곡 사이의 짧은 틈은 켜짐으로 둔다
  }
  // 세 상태를 한 번씩 재어 가장 넓은 것으로 고정한다. 화면 크기나 글꼴이 바뀌면 다시 잰다
  function fit(b, sp, nm) {
    const key = [innerWidth, innerHeight, document.fonts ? document.fonts.status : '', b.className, nm.on, nm.off, nm.wait].join();
    if (b._mb === key || !b.offsetWidth) return;
    const s0 = b.dataset.s, t0 = sp.textContent; let w = 0; b.style.minWidth = '';
    for (const s of ['on', 'off', 'wait']) { b.dataset.s = s; sp.textContent = nm[s]; w = Math.max(w, b.offsetWidth); }
    b.dataset.s = s0; sp.textContent = t0; b.style.minWidth = w + 'px'; b._mb = key;
  }
  function paint() {
    if (!o) return; const s = state(), busy = s === 'wait' && now() - asked < 4000, nm = { on: '음악 켜짐', off: '음악 꺼짐', wait: '눌러서 켜기', ...(o.names ? o.names() : 0) };
    const k = /소리/.test(nm[s]) ? 's' : 'n';
    for (const b of all()) {
      const mini = b.classList.contains('mini'), lg = mini && k === 's' && b.offsetWidth >= 58, sp = b.lastElementChild;
      const full = busy ? '켜는 중' : nm[s], t = mini && !lg ? busy ? '켜는중' : { on: '켜짐', off: '꺼짐', wait: '켜기' }[s] : full;
      if (mini) b.classList.toggle('mb-lg', lg); else fit(b, sp, nm);
      if (b.dataset.k !== k) b.dataset.k = k;
      if (b.dataset.s !== s) { b.dataset.s = s; b.setAttribute('aria-pressed', s === 'on'); }
      if (sp.textContent !== t) sp.textContent = t; if (b.getAttribute('aria-label') !== full) b.setAttribute('aria-label', full);
    }
    if (o.tick) o.tick();
  }
  const hit = e => e.target && e.target.closest && e.target.closest('.mb');
  // 누르는 순간 보이던 그림을 기억한다. 첫 손길에 소리가 풀리면서 켜짐으로 바뀐 것을 다시 끄지 않게
  addEventListener('pointerdown', e => { const b = hit(e); if (b) seen = b.dataset.s; }, true);
  addEventListener('click', e => {
    const b = hit(e); if (!b || !o) return; e.stopPropagation();
    const v = (e.detail && seen ? seen : b.dataset.s) !== 'on'; seen = null; lastLive = 0; asked = v ? now() : -9e9; o.set(v); paint(); setTimeout(paint, 60);
  }, true);
  globalThis.MusicBtn = {
    html: (cls = '', tag = '') => `<button type="button" class="mb ${cls}" data-s="${o ? state() : 'off'}" ${tag}>${ART}<span></span></button>`,
    make(cls) { const d = document.createElement('div'); d.innerHTML = this.html(cls); return d.firstChild; },
    init(x) {
      o = x; const st = document.createElement('style'); st.textContent = CSS; document.head.prepend(st); paint(); setInterval(() => document.hidden || paint(), 200);
      new MutationObserver(m => { if (m.some(r => r.addedNodes.length) && document.querySelector('.mb>span:empty')) paint(); }).observe(document.body, { childList: true, subtree: true });
    },
    paint,
  };
})();
