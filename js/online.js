// 온라인 대전: 파이어베이스 실시간 데이터베이스로 접속자 목록, 대전 신청·수락, 수 주고받기
// 링크로 들어온 사람은 모두 한 방(fam/<방>/)에서 주고받는다.
//   card/<pid>  대전실에 보이는 내 카드(이름·캐릭터·사진·점수)
//   on/<pid>    접속 상태(창을 닫거나 연결이 끊기면 서버가 자동으로 지움)
//   in/<pid>/…  나에게 온 신청·대답 (읽으면 지움)
//   g/<gid>/…   한 판의 수와 이모티콘
import { cloudReady, famRef, joinProfile } from './cloud.js';
import { isPhoto } from './photo.js';
import { SIZE0, sizeOf } from './engine/core.js';

const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const STALE = 180000;
const LETTER_DAYS = 3;
const SHOW_DAYS = 14; // 접속하지 않은 사람은 최근 2주 안에 왔던 사람만 보여 준다

class Online {
  constructor() { this.members = new Map(); this.h = {}; this.state = 'off'; this.game = null; this.status = 'idle'; this.lastSeen = {}; this.offs = []; this.gen = 0; this.gameOff = null; this.offset = 0; this.downAt = 0; this.attached = false; this.backlog = []; this.seen = new Set(); }
  // 이 창(기기)을 구분하는 표 — 같은 프로필이 두 기기에서 켜져 있는지 알아내려고
  get dev() { if (!this._dev) { try { this._dev = sessionStorage.getItem('omok-dev') || rid(6); sessionStorage.setItem('omok-dev', this._dev); } catch (e) { this._dev = rid(6); } } return this._dev; }
  // 서버 시각(기기마다 시계가 달라도 같은 기준으로 비교)
  now() { return Date.now() + this.offset; }
  stamp() { return this.L ? this.L.serverTimestamp() : Date.now(); }
  on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return () => { this.h[ev] = this.h[ev].filter(f => f !== fn); }; }
  emit(ev, ...a) { for (const f of this.h[ev] || []) try { f(...a); } catch (e) { console.error(e); } }
  setState(s, info) { this.downAt = s === 'on' ? 0 : this.downAt || Date.now(); this.state = s; this.emit('state', s, info); }

  async connect(family, me) {
    if (!family || !me) return;
    if (this.offs.length && this.family === family && this.me?.pid === me.pid) { this.me = me; this.publishProfile(); return; }
    this.disconnect();
    const gen = ++this.gen;
    this.family = family; this.me = me;
    this.setState('connecting');
    let c;
    try { c = await cloudReady(); }
    catch (e) {
      if (gen !== this.gen) return;
      this.setState('error', '인터넷 연결을 확인해 주세요');
      clearTimeout(this.retry); this.retry = setTimeout(() => { if (gen === this.gen) { this.offs = []; this.connect(family, this.me); } }, 15000);
      return;
    }
    if (gen !== this.gen) return;
    const L = c.lib, R = p => famRef(family, p), add = f => this.offs.push(f);
    this.L = L; this.R = R;
    const card = (s, gone) => { const id = s.key; if (gone) this.members.delete(id); else this.members.set(id, { ...(this.members.get(id) || {}), profile: s.val() }); this.emit('members'); };
    const on = (s, gone) => {
      const id = s.key, v = gone ? null : s.val();
      // 내 프로필이 다른 기기에서도 켜져 있으면 알림
      if (id === this.me?.pid && v && v.dev && v.dev !== this.dev) { this.otherDev = v.dev; this.emit('dupe', v); return; }
      this.members.set(id, { ...(this.members.get(id) || {}), online: !!v, s: v?.s || 'off', ts: v?.ts || 0 }); this.emit('members');
    };
    add(L.onChildAdded(R('card'), s => card(s))); add(L.onChildChanged(R('card'), s => card(s))); add(L.onChildRemoved(R('card'), s => card(s, true)));
    add(L.onChildAdded(R('on'), s => on(s))); add(L.onChildChanged(R('on'), s => on(s))); add(L.onChildRemoved(R('on'), s => on(s, true)));
    // 받은 편지함: 읽자마자 지운다
    add(L.onValue(L.ref(c.db, '.info/serverTimeOffset'), s => { this.offset = +s.val() || 0; }));
    let inbox = false;
    const openInbox = () => { if (inbox || gen !== this.gen) return; inbox = true; add(L.onChildAdded(R('in/' + me.pid), s => {
      const m = s.val(); L.remove(s.ref).catch(() => {});
      if (!m) return;
      const age = this.now() - (m.ts || 0);
      if (m.t === 'letter') { if (age < LETTER_DAYS * 86400000) this.onInbox(m); }
      else if (age < 120000) this.onInbox(m);
    }, () => { inbox = false; setTimeout(() => { if (gen === this.gen) joinProfile(family, this.me).then(openInbox); }, 61000); })); };
    // 연결될 때마다: 끊기면 접속 표시를 지우도록 서버에 맡겨 두고, 내 카드·상태를 올린다
    add(L.onValue(L.ref(c.db, '.info/connected'), async s => {
      if (s.val()) {
        this.setState('on');
        await joinProfile(family, this.me); // 주인으로 적힌 다음에야 내 편지함과 카드가 열린다
        if (gen !== this.gen) return;
        openInbox();
        // 같은 프로필이 다른 기기에서 이미 켜져 있는지 먼저 본다
        L.get(R('on/' + this.me.pid)).then(s => { const v = s.val(); if (v && v.dev && v.dev !== this.dev && this.now() - (+v.ts || 0) < STALE) { this.otherDev = v.dev; this.emit('dupe', v); } }).catch(() => {})
          .finally(() => L.onDisconnect(R('on/' + this.me.pid)).remove().then(() => { this.publishProfile(); this.setStatus(this.status); }).catch(() => {}));
      } else if (this.state === 'on') this.setState('reconnecting');
    }));
    if (this.game) this.watchGame(this.game.gid);
    // 지난번에 다 못 지운 대국 메시지 정리
    try { const old = JSON.parse(localStorage.getItem('omok-old-games') || '[]'); for (const gid of old) if (gid !== this.game?.gid) L.remove(R('g/' + gid)).catch(() => {}); localStorage.setItem('omok-old-games', '[]'); } catch (e) {}
    clearInterval(this.hb);
    this.hb = setInterval(() => { if (this.state === 'on') this.setStatus(this.status); this.emit('members'); }, 45000);
  }
  disconnect() {
    this.gen++;
    clearInterval(this.hb); clearTimeout(this.retry);
    // 접속 표시 지우기 — 같은 프로필이 다른 창(기기)에서도 켜져 있으면 그쪽 표시는 건드리지 않는다
    if (this.offs.length && this.me && this.R) {
      const r = this.R('on/' + this.me.pid);
      try { this.L.onDisconnect(r).cancel().catch(() => {}); } catch (e) {}
      if (!this.otherDev) this.L.remove(r).catch(() => {});
    }
    this.otherDev = null;
    for (const f of this.offs) try { f(); } catch (e) {}
    this.offs = [];
    if (this.gameOff) { this.gameOff(); this.gameOff = null; }
    this.members.clear(); if (this.state !== 'off') this.setState('off');
  }
  ready() { return this.offs.length && this.R; }
  // 창을 닫거나 다른 곳으로 갈 때 바로 '접속 안 함'으로 (서버의 자동 정리를 기다리지 않게)
  goodbye() { if (this.ready() && this.me && !this.otherDev) { try { this.L.remove(this.R('on/' + this.me.pid)); } catch (e) {} } }
  push(path, obj) {
    if (!this.ready()) return;
    for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
    try { this.L.push(this.R(path), obj).catch(e => console.warn('보내기 실패', e)); } catch (e) { console.warn('보내기 실패', e); }
  }

  snapshot() { const p = this.me; return { pid: p.pid, name: p.name, avatar: p.avatar, level: p.level, r: p.rating.r, step: p.rating.step, title: p.equip.title || '', v: 3 }; }
  publishProfile(p) {
    if (p) this.me = p;
    if (!this.me || !this.ready()) return;
    const card = { ...this.snapshot(), ts: this.stamp() };
    if (this.me.photo && this.me.showPhoto !== false && isPhoto(this.me.photo)) card.photo = this.me.photo;
    this.L.set(this.R('card/' + this.me.pid), card).catch(() => {});
  }
  setStatus(s) { this.status = s; if (this.me && this.ready()) this.L.set(this.R('on/' + this.me.pid), { s, ts: this.stamp(), dev: this.dev }).catch(() => {}); }
  photoOf(pid) { const ph = this.members.get(pid)?.profile?.photo; return isPhoto(ph) ? ph : null; }

  list() {
    const now = this.now();
    return [...this.members.entries()].filter(([pid, v]) => v.profile && pid !== this.me?.pid)
      .map(([pid, v]) => ({ ...v.profile, pid, photo: isPhoto(v.profile.photo) ? v.profile.photo : null, online: !!v.online && now - (v.ts || 0) < STALE, s: v.s }))
      .filter(m => m.online || now - (+m.ts || 0) < SHOW_DAYS * 86400000)
      .sort((a, b) => (b.online - a.online) || Math.abs(a.r - (this.me?.rating.r || 1000)) - Math.abs(b.r - (this.me?.rating.r || 1000)));
  }

  // ---- 신청
  // size(판 크기)는 v 3부터 안다. 옛 판을 켜 둔 상대와는 15줄로만 둔다
  invite(toPid, mode, speed, size) {
    const inv = { t: 'inv', id: rid(), from: this.snapshot(), mode, speed: speed || 30, size: sizeOf(size), ts: this.stamp(), to: toPid };
    this.outgoing = inv;
    this.push('in/' + toPid, inv);
    return inv;
  }
  cancelInvite() { if (this.outgoing) { this.push('in/' + this.outgoing.to, { t: 'cancel', id: this.outgoing.id, to: this.outgoing.to, ts: this.stamp() }); this.outgoing = null; } }
  // 지금 접속하지 않은 사람에게 '도전장' 남기기 — 다음에 들어오면 보인다
  sendLetter(toPid) { this.push('in/' + toPid, { t: 'letter', id: rid(), from: this.snapshot(), to: toPid, ts: this.stamp() }); }
  respond(inv, accept) {
    this.push('in/' + inv.from.pid, { t: accept ? 'acc' : 'dec', id: inv.id, from: this.snapshot(), to: inv.from.pid, ts: this.stamp() });
    if (accept) this.pendingAccept = inv;
  }
  onInbox(m) {
    if (m.from?.pid) m.from.photo = this.photoOf(m.from.pid);
    if (m.t === 'inv') {
      if ((this.status !== 'idle' && this.status !== 'adventure') || this.game) { this.push('in/' + m.from.pid, { t: 'dec', id: m.id, from: this.snapshot(), to: m.from.pid, busy: true, ts: this.stamp() }); return; }
      if (this.now() - m.ts > 60000) return;
      this.emit('invite', m);
    } else if (m.t === 'letter') this.emit('letter', m);
    else if (m.t === 'cancel') this.emit('cancel', m);
    else if (m.t === 'dec') { if (this.outgoing?.id === m.id) { this.outgoing = null; this.emit('declined', m); } }
    else if (m.t === 'acc') {
      if (this.outgoing?.id !== m.id) return;
      const inv = this.outgoing; this.outgoing = null;
      this.hostStart(inv, m.from);
    } else if (m.t === 'start') {
      if (this.pendingAccept?.id !== m.id && !m.rematch) return;
      this.pendingAccept = null;
      this.beginGame(m);
    } else if (m.t === 'restart') {
      if (this.game && this.game.gid === m.prev) this.beginGame(m);
    }
  }
  hostStart(inv, opp, rematchOf) {
    const me = this.snapshot();
    const o = { ...opp }; delete o.photo;
    let blackPid;
    if (rematchOf) blackPid = rematchOf.black === me.pid ? o.pid : me.pid;
    else blackPid = Math.random() < 0.5 ? me.pid : o.pid;
    const scenes = this.me.favScenes?.length ? this.me.favScenes : this.me.unlocked.scene;
    const start = { t: rematchOf ? 'restart' : 'start', id: inv.id, gid: rid(), prev: rematchOf?.gid || null, black: blackPid, white: blackPid === me.pid ? o.pid : me.pid,
      mode: inv.mode, speed: inv.speed || 30, size: knowsSize(o) ? sizeOf(inv.size) : SIZE0, scene: scenes[(Math.random() * scenes.length) | 0], players: { [me.pid]: me, [o.pid]: o }, to: o.pid, rematch: !!rematchOf, ts: this.stamp() };
    this.push('in/' + o.pid, start);
    // 이전 판 기록 정리(새 판을 여는 쪽이 지운다)
    if (rematchOf && this.ready()) this.L.remove(this.R('g/' + rematchOf.gid)).catch(() => {});
    this.beginGame(start);
  }
  beginGame(s) {
    const oppPid = s.black === this.me.pid ? s.white : s.black;
    const players = { ...s.players };
    for (const pid of Object.keys(players)) { const ph = this.photoOf(pid); players[pid] = { ...players[pid], photo: ph }; }
    this.game = { ...s, players, oppPid, myColor: s.black === this.me.pid ? 1 : 2 };
    this.lastSeen[oppPid] = Date.now();
    // 대국 화면이 뜨기 전(VS 화면)에 온 수를 모아 둔다
    this.attached = false; this.backlog = []; this.seen = new Set(); this.wantRematch = this.oppRematch = false;
    this.watchGame(s.gid);
    this.setStatus('playing');
    this.emit('start', this.game);
  }
  watchGame(gid) {
    if (this.gameOff) { this.gameOff(); this.gameOff = null; }
    if (!this.ready()) return;
    // 이 판의 메시지를 처음부터 받는다(늦게 들어와도 놓치지 않게)
    this.gameOff = this.L.onChildAdded(this.R('g/' + gid), s => {
      const m = s.val();
      if (!m || !this.game || this.game.gid !== gid || m.by === this.me.pid) return;
      if (this.seen.has(s.key)) return; // 다시 연결되면 처음부터 또 오므로 한 번 본 것은 지나친다
      this.seen.add(s.key);
      this.lastSeen[m.by] = Date.now();
      if (this.attached) this.emit('game', m); else this.backlog.push(m);
    });
  }
  // 대국 화면이 준비됐다: 모아 둔 메시지를 차례대로 넘긴다
  attach() { if (this.attached) return; this.attached = true; for (const m of this.backlog.splice(0)) this.emit('game', m); }
  // 상대가 1분 동안 조용할 때 '내가 이겼다'고 적고, 정말 내가 먼저인지 서버 기록으로 확인한다.
  // 'me' 내가 이김 · 'opp' 상대가 먼저 적음 · 'gone' 상대가 이미 정리하고 나감 · null 내 연결이 불안해 아직 모름
  async claimAbsent() {
    const g = this.game; if (!g || !this.ready() || this.state !== 'on') return null;
    try {
      await this.L.push(this.R('g/' + g.gid), { t: 'dc', by: this.me.pid, ts: this.stamp() });
      const list = []; (await this.L.get(this.R('g/' + g.gid))).forEach(s => { list.push({ k: s.key, ...s.val() }); });
      return judgeAbsent(list, this.me.pid);
    } catch (e) { return null; }
  }
  send(m) { if (this.game) this.push('g/' + this.game.gid, { ...m, by: this.me.pid, ts: this.stamp() }); }
  requestRematch() { this.send({ t: 're' }); this.wantRematch = true; this.checkRematch(); }
  gotRematch() { this.oppRematch = true; this.checkRematch(); }
  checkRematch() {
    if (!(this.wantRematch && this.oppRematch && this.game)) return;
    this.wantRematch = this.oppRematch = false;
    // 아이디가 작은 쪽이 새 판을 연다
    if (this.me.pid < this.game.oppPid) this.hostStart({ id: rid(), mode: this.game.mode, speed: this.game.speed, size: this.game.size }, this.game.players[this.game.oppPid], this.game);
  }
  leaveGame(sendBye = true) {
    if (!this.game) return;
    const gid = this.game.gid, host = this.me.pid < this.game.oppPid;
    if (sendBye) this.send({ t: 'bye' });
    if (this.gameOff) { this.gameOff(); this.gameOff = null; }
    // 한 판이 끝나면 메시지는 지운다(기록은 각자 games/에 남는다). 둘 다 지우고, 못 지우고 나가면 다음 접속 때 지운다
    if (this.ready()) setTimeout(() => this.L.remove(this.R('g/' + gid)).catch(() => {}), host ? 15000 : 30000);
    try { const old = JSON.parse(localStorage.getItem('omok-old-games') || '[]'); old.push(gid); localStorage.setItem('omok-old-games', JSON.stringify(old.slice(-20))); } catch (e) {}
    this.game = null; this.wantRematch = this.oppRematch = false;
    this.setStatus('idle');
  }
}
export const knowsSize = m => +m?.v >= 3;
// 서버에 남은 메시지로 '연결 끊김' 판정: 먼저 적은 쪽 하나만 이긴다
export function judgeAbsent(list, me) {
  const dc = list.filter(m => m.t === 'dc').sort((a, b) => (a.ts - b.ts) || (a.k < b.k ? -1 : 1));
  if (!dc.length) return null;
  if (dc[0].by !== me) return 'opp';
  return list.some(m => m.by !== me) ? 'me' : 'gone'; // 내가 돌아와 보낸 신호는 세지 않는다
}
export const online = new Online();
