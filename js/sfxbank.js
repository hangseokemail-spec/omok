// 새로 만든 효과음을 트는 상자. 표(set)에서 한 줄을 지우면 그 순간은 전 소리로 돌아간다.
// f 파일 이름(여럿이면 앞과 다른 것을 골라 튼다), v 크기, jit 높낮이 흔들기(없으면 3%). 아직 못 받았으면 play가 false라 전 소리가 난다
export function makeSfxBank(base, set) {
  const buf = {}, last = {}; let busy = null;
  return {
    set, on: true,
    load(ac) {
      if (busy || !ac) return busy;
      return busy = Promise.all([...new Set(Object.values(set).flatMap(x => x.f))].map(n => fetch(base + n + '.mp3')
        .then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no)))
        .then(b => { // 파일 앞의 빈 곳은 건너뛰어 누르자마자 나게
          const d = b.getChannelData(0); let top = 0, i = 0; for (let k = 0; k < d.length; k++) top = Math.max(top, Math.abs(d[k]));
          while (i < d.length && Math.abs(d[i]) < top * 0.02) i++; buf[n] = [b, Math.max(0, i / b.sampleRate - 0.002)]; }).catch(() => {})));
    },
    get(n) { return buf[n]; },
    play(ac, out, k, { vol = 1, rate = 1, at = 0, i = null } = {}) {
      const s = this.on && set[k]; if (!s || !ac) return false;
      let q = i == null ? Math.random() * s.f.length | 0 : Math.min(i, s.f.length - 1);
      if (i == null && s.f.length > 1 && q === last[k]) q = (q + 1) % s.f.length;
      const b = buf[s.f[q]]; if (!b) return false; last[k] = q;
      const n = ac.createBufferSource(), g = ac.createGain(), j = s.jit ?? 0.03; n.buffer = b[0]; n.playbackRate.value = rate * (1 - j + Math.random() * j * 2); g.gain.value = (s.v ?? 1) * vol;
      n.connect(g); g.connect(out); n.start(ac.currentTime + at, b[1]); return n;
    },
  };
}
