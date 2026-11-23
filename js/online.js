// 가족 온라인 대전: 무료 공개 MQTT 중계 서버로 접속자 목록, 대전 신청·수락, 수 주고받기
// 가족 코드를 아는 사람끼리만 같은 방(토픽)을 쓴다.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');

function loadLib() {
  if (window.mqtt) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/mqtt.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
}

class Online {
  constructor() { this.client = null; this.members = new Map(); this.h = {}; this.state = 'off'; this.bi = 0; this.game = null; this.status = 'idle'; this.lastSeen = {}; }
  on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return () => { this.h[ev] = this.h[ev].filter(f => f !== fn); }; }
  emit(ev, ...a) { for (const f of this.h[ev] || []) try { f(...a); } catch (e) { console.error(e); } }
  setState(s, info) { this.state = s; this.emit('state', s, info); }

  async connect(family, me) {
    if (!family) return;
    if (this.client && this.family === family && this.me?.pid === me.pid) { this.me = me; this.publishProfile(); return; }
    this.disconnect();
    this.family = family; this.me = me; this.root = `obm1/${family}/`;
    this.setState('connecting');
    try { await loadLib(); } catch (e) { this.setState('error', '파일을 불러오지 못했어요'); return; }
    const q = new URLSearchParams(location.search).get('broker');
    const urls = q ? [q] : BROKERS;
    const url = urls[this.bi % urls.length];
    const c = window.mqtt.connect(url, {
      clientId: 'obm_' + me.pid.slice(0, 8) + '_' + rid(6), keepalive: 20, reconnectPeriod: 3000, connectTimeout: 9000, clean: true,
      will: { topic: this.root + 'on/' + me.pid, payload: '', retain: true, qos: 1 },
    });
    this.client = c; this.url = url;
    let okOnce = false;
    c.on('connect', () => {
      okOnce = true; this.fails = 0;
      c.subscribe([this.root + 'p/+', this.root + 'on/+', this.root + 'in/' + me.pid], { qos: 1 });
      if (this.game) c.subscribe(this.root + 'g/' + this.game.gid, { qos: 1 });
      this.publishProfile(); this.setStatus(this.status);
      this.setState('on', url);
    });
    c.on('message', (t, buf) => this.onMessage(t, buf));
    c.on('close', () => { if (this.client === c && this.state === 'on') this.setState('reconnecting'); });
    c.on('error', () => {});
    // 10초 안에 연결이 안 되면 다음 중계 서버로
    clearTimeout(this.connTimer);
    this.connTimer = setTimeout(() => {
      if (okOnce || q || this.client !== c) return;
      this.bi++; const m = this.me; this.client = null; c.end(true); this.connect(this.family, m);
    }, 10000);
    c.on('connect', () => clearTimeout(this.connTimer));
    clearInterval(this.hb);
    this.hb = setInterval(() => { if (this.state === 'on') { this.setStatus(this.status); } this.emit('members'); }, 45000);
  }
  disconnect() {
    clearInterval(this.hb);
    if (this.client) {
      try { this.client.publish(this.root + 'on/' + this.me.pid, '', { retain: true, qos: 1 }); } catch (e) {}
      const c = this.client; this.client = null; setTimeout(() => c.end(true), 200);
    }
    this.members.clear(); this.setState('off');
  }
  pub(topic, obj, opts = { qos: 1 }) { if (this.client) this.client.publish(this.root + topic, typeof obj === 'string' ? obj : JSON.stringify(obj), opts); }
  snapshot() { const p = this.me; return { pid: p.pid, name: p.name, avatar: p.avatar, level: p.level, r: p.rating.r, step: p.rating.step, title: p.equip.title || '', v: 1 }; }
  publishProfile(p) { if (p) this.me = p; if (!this.me) return; this.pub('p/' + this.me.pid, { ...this.snapshot(), ts: Date.now() }, { qos: 1, retain: true }); }
  setStatus(s) { this.status = s; if (this.me) this.pub('on/' + this.me.pid, { s, ts: Date.now() }, { qos: 1, retain: true }); }

  onMessage(topic, buf) {
    const rel = topic.slice(this.root.length);
    const text = buf.toString();
    let m = null; if (text) { try { m = JSON.parse(text); } catch (e) { return; } }
    const [kind, id] = rel.split('/');
    if (kind === 'p') {
      if (!m) { this.members.delete(id); this.emit('members'); return; }
      const cur = this.members.get(id) || {};
      this.members.set(id, { ...cur, profile: m }); this.emit('members');
    } else if (kind === 'on') {
      const cur = this.members.get(id) || {};
      this.members.set(id, { ...cur, online: !!m, s: m?.s || 'off', ts: m?.ts || 0 }); this.emit('members');
    } else if (kind === 'in') {
      if (!m || m.to && m.to !== this.me.pid) return;
      this.onInbox(m);
    } else if (kind === 'g') {
      if (!m || !this.game || id !== this.game.gid || m.by === this.me.pid) return;
      this.lastSeen[m.by] = Date.now();
      this.emit('game', m);
    }
  }
  list() {
    const now = Date.now();
    return [...this.members.entries()].filter(([pid, v]) => v.profile && pid !== this.me?.pid)
      .map(([pid, v]) => ({ pid, ...v.profile, online: !!v.online && now - (v.ts || 0) < 150000, s: v.s }))
      .sort((a, b) => (b.online - a.online) || Math.abs(a.r - (this.me?.rating.r || 1000)) - Math.abs(b.r - (this.me?.rating.r || 1000)));
  }

  // ---- 신청
  invite(toPid, mode, speed) {
    const inv = { t: 'inv', id: rid(), from: this.snapshot(), mode, speed, ts: Date.now(), to: toPid };
    this.outgoing = inv;
    this.pub('in/' + toPid, inv);
    return inv;
  }
  cancelInvite() { if (this.outgoing) { this.pub('in/' + this.outgoing.to, { t: 'cancel', id: this.outgoing.id, to: this.outgoing.to }); this.outgoing = null; } }
  respond(inv, accept) {
    this.pub('in/' + inv.from.pid, { t: accept ? 'acc' : 'dec', id: inv.id, from: this.snapshot(), to: inv.from.pid });
    if (accept) this.pendingAccept = inv;
  }
  onInbox(m) {
    if (m.t === 'inv') {
      if (this.status !== 'idle' || this.game) { this.pub('in/' + m.from.pid, { t: 'dec', id: m.id, from: this.snapshot(), to: m.from.pid, busy: true }); return; }
      if (Date.now() - m.ts > 30000) return;
      this.emit('invite', m);
    } else if (m.t === 'cancel') this.emit('cancel', m);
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
    let blackPid;
    if (rematchOf) blackPid = rematchOf.black === me.pid ? opp.pid : me.pid;
    else blackPid = Math.random() < 0.5 ? me.pid : opp.pid;
    const scenes = this.me.favScenes?.length ? this.me.favScenes : this.me.unlocked.scene;
    const start = { t: rematchOf ? 'restart' : 'start', id: inv.id, gid: rid(), prev: rematchOf?.gid, black: blackPid, white: blackPid === me.pid ? opp.pid : me.pid,
      mode: inv.mode, speed: inv.speed, scene: scenes[(Math.random() * scenes.length) | 0], players: { [me.pid]: me, [opp.pid]: opp }, to: opp.pid, rematch: !!rematchOf };
    this.pub('in/' + opp.pid, start);
    this.beginGame(start);
  }
  beginGame(s) {
    if (this.game) this.client?.unsubscribe(this.root + 'g/' + this.game.gid);
    const oppPid = s.black === this.me.pid ? s.white : s.black;
    this.game = { ...s, oppPid, myColor: s.black === this.me.pid ? 1 : 2 };
    this.lastSeen[oppPid] = Date.now();
    this.client?.subscribe(this.root + 'g/' + s.gid, { qos: 1 });
    this.setStatus('playing');
    this.emit('start', this.game);
  }
  send(m) { if (this.game) this.pub('g/' + this.game.gid, { ...m, by: this.me.pid, ts: Date.now() }); }
  requestRematch() { this.send({ t: 're' }); this.wantRematch = true; this.checkRematch(); }
  gotRematch() { this.oppRematch = true; this.checkRematch(); }
  checkRematch() {
    if (!(this.wantRematch && this.oppRematch && this.game)) return;
    this.wantRematch = this.oppRematch = false;
    // 아이디가 작은 쪽이 새 판을 연다
    if (this.me.pid < this.game.oppPid) this.hostStart({ id: rid(), mode: this.game.mode, speed: this.game.speed }, this.game.players[this.game.oppPid], this.game);
  }
  leaveGame(sendBye = true) {
    if (!this.game) return;
    if (sendBye) this.send({ t: 'bye' });
    this.client?.unsubscribe(this.root + 'g/' + this.game.gid);
    this.game = null; this.wantRematch = this.oppRematch = false;
    this.setStatus('idle');
  }
}
export const online = new Online();
