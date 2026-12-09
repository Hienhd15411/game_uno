// Điều phối phòng. HostRoom giữ state game (nguồn sự thật), ClientRoom chỉ gửi hành động và nhận view.
import * as E from './engine.js';
import { botDecide, botJumpCard } from './bot.js';

const BOT_NAMES = ['Bé Mèo', 'Chú Gấu', 'Cáo Nhỏ', 'Thỏ Ngọc', 'Cú Mèo', 'Sóc Nâu', 'Rùa Già'];
const BOT_AVATARS = ['c3', 'c7', 'c1', 'c9', 'c5', 'c11', 'c2'];
const MAX_SEATS = 8;

export class HostRoom {
  constructor({ transport, code, mode, me, listener, snapshot }) {
    this.t = transport;
    this.code = code;
    this.mode = mode;
    this.isHost = true;
    this.myId = 'h';
    this.l = listener; // { view(v), fx(f), close(reason), error(msg) }
    this.seats = [{ id: 'h', name: me.name, avatar: me.avatar, bot: false, connected: true, host: true }];
    this.rules = { ...E.DEFAULT_RULES };
    this.state = null;
    this.scores = {};
    this.nextSeat = 1;
    this.timers = new Set();
    this.decided = new Set();
    this.botTimer = null;
    if (snapshot) this.restore(snapshot);

    transport.onJoin = () => {};
    transport.onData = (conn, msg) => this.onMsg(conn, msg);
    transport.onLeave = (conn) => this.onLeave(conn);
    transport.onError = (e) => this.l.error(e.message);
    this.tick = setInterval(() => this.onTick(), 400);
    queueMicrotask(() => { this.push(); this.scheduleBots(); });
  }

  // ---------- lưu/khôi phục (chủ phòng F5 vẫn giữ ván) ----------
  snapshot() {
    return { code: this.code, mode: this.mode, seats: this.seats.map((s) => ({ ...s, conn: null, connected: s.bot || s.host })), rules: this.rules, scores: this.scores, nextSeat: this.nextSeat, state: this.state };
  }
  restore(snap) {
    this.seats = snap.seats;
    this.rules = snap.rules;
    this.scores = snap.scores || {};
    this.nextSeat = snap.nextSeat || 1;
    if (snap.state) {
      this.state = snap.state;
      Object.defineProperty(this.state, '_rng', { value: Math.random, enumerable: false });
      Object.defineProperty(this.state, '_now', { value: Date.now, enumerable: false });
      this.state.turnStartedAt = Date.now();
    }
  }
  save() {
    try { localStorage.setItem('nou-host-' + this.code, JSON.stringify(this.snapshot())); } catch { /* đầy bộ nhớ: bỏ qua */ }
  }

  seat(id) { return this.seats.find((s) => s.id === id); }
  seatByConn(conn) { return this.seats.find((s) => s.conn === conn); }

  // ---------- tin nhắn từ client ----------
  onMsg(conn, msg) {
    if (!msg || typeof msg !== 'object') return;
    let seat = this.seatByConn(conn);
    if (msg.t === 'hello') {
      const name = String(msg.name || 'Khách').slice(0, 16);
      const avatar = /^c\d{1,2}$/.test(String(msg.avatar)) ? String(msg.avatar) : 'c0';
      let s = msg.token && this.seats.find((x) => x.token === msg.token && !x.bot);
      if (s) {
        if (s.conn && s.conn !== conn) this.t.drop && this.t.drop(s.conn);
        Object.assign(s, { conn, connected: true, lastSeen: Date.now() });
        if (!this.state) Object.assign(s, { name, avatar });
        this.fx({ k: 'toast', text: `${s.name} đã quay lại` });
      } else {
        if (this.state && this.state.phase === 'play') { this.t.send(conn, { t: 'error', msg: 'Ván đang diễn ra — chờ ván sau nhé', fatal: true }); return; }
        if (this.seats.length >= MAX_SEATS) { this.t.send(conn, { t: 'error', msg: 'Phòng đã đủ 8 người', fatal: true }); return; }
        s = { id: 'u' + this.nextSeat++, name, avatar, bot: false, connected: true, conn, token: msg.token, lastSeen: Date.now() };
        this.seats.push(s);
        this.state = null; // ván cũ (đã kết thúc) -> về sảnh khi có người mới
        this.fx({ k: 'toast', text: `${name} đã vào phòng` });
      }
      this.t.send(conn, { t: 'welcome', you: s.id, code: this.code });
      this.push();
      this.scheduleBots();
      return;
    }
    if (!seat) return;
    seat.lastSeen = Date.now();
    if (!seat.connected) { seat.connected = true; this.push(); }
    if (msg.t === 'act') this.act(seat.id, msg.act);
    else if (msg.t === 'fx') this.fx({ ...sanitizeFx(msg.fx), from: seat.id });
  }

  onLeave(conn) {
    const s = this.seatByConn(conn);
    if (!s) return;
    s.conn = null;
    s.connected = false;
    if (!this.state) {
      this.seats = this.seats.filter((x) => x !== s);
      this.fx({ k: 'toast', text: `${s.name} đã rời phòng` });
    } else {
      this.fx({ k: 'toast', text: `${s.name} mất kết nối — bot tạm đánh thay` });
    }
    this.push();
    this.scheduleBots();
  }

  // ---------- API cho UI của chủ phòng ----------
  act(pid, a) {
    if (!this.state) return;
    const res = E.applyAction(this.state, pid, a);
    if (!res.ok) { this.errorTo(pid, res.error); return; }
    this.afterChange();
  }
  sendAct(a) { this.act(this.myId, a); }
  sendFx(f) { this.fx({ ...sanitizeFx(f), from: this.myId }); }

  start() {
    if (this.seats.length < 2) { this.l.error('Cần ít nhất 2 người — thêm bot hoặc mời bạn bè'); return; }
    this.clearTimers();
    this.decided.clear();
    this.state = E.createGame(this.seats.map((s) => ({ id: s.id, name: s.name, avatar: s.avatar, bot: s.bot })), this.rules, { scores: this.scores });
    this.afterChange();
  }
  nextRound() { if (this.state) this.scores = { ...this.state.scores }; this.start(); }
  toLobby() {
    if (this.state) this.scores = { ...this.state.scores };
    this.clearTimers();
    this.state = null;
    this.seats = this.seats.filter((s) => s.bot || s.connected);
    this.push();
  }
  addBot() {
    if (this.state || this.seats.length >= MAX_SEATS) return;
    const n = this.seats.filter((s) => s.bot).length;
    this.seats.push({ id: 'b' + this.nextSeat++, name: BOT_NAMES[n % BOT_NAMES.length], avatar: BOT_AVATARS[n % BOT_AVATARS.length], bot: true, connected: true });
    this.push();
  }
  kick(id) {
    if (this.state || id === 'h') return;
    const s = this.seat(id);
    if (!s) return;
    if (s.conn) { this.t.send(s.conn, { t: 'error', msg: 'Bạn đã bị mời ra khỏi phòng', fatal: true }); this.t.drop && this.t.drop(s.conn); }
    this.seats = this.seats.filter((x) => x !== s);
    this.push();
  }
  setRules(r) { if (!this.state) { this.rules = { ...this.rules, ...r }; this.push(); } }
  leave() {
    this.clearTimers();
    clearInterval(this.tick);
    for (const s of this.seats) if (s.conn) this.t.send(s.conn, { t: 'error', msg: 'Chủ phòng đã đóng phòng', fatal: true });
    try { localStorage.removeItem('nou-host-' + this.code); } catch { /* noop */ }
    setTimeout(() => this.t.close(), 200);
  }

  // ---------- phát dữ liệu ----------
  errorTo(pid, msg) {
    if (!msg) return;
    if (pid === this.myId) this.l.error(msg);
    else { const s = this.seat(pid); if (s && s.conn) this.t.send(s.conn, { t: 'error', msg }); }
  }
  fx(f) {
    for (const s of this.seats) if (s.conn) this.t.send(s.conn, { t: 'fx', fx: f });
    this.l.fx(f);
  }
  viewOf(pid) {
    const meta = { code: this.code, mode: this.mode, host: 'h', isHost: pid === 'h' };
    const seats = this.seats.map((s) => ({ id: s.id, name: s.name, avatar: s.avatar, bot: s.bot, connected: s.connected, host: !!s.host }));
    if (!this.state) return { ...meta, phase: 'lobby', you: pid, seats, rules: this.rules, scores: this.scores };
    const v = E.viewFor(this.state, pid);
    for (const p of v.players) { const s = this.seat(p.id); p.connected = s ? s.connected : false; }
    return { ...meta, ...v, seats };
  }
  push() {
    for (const s of this.seats) if (s.conn) this.t.send(s.conn, { t: 'view', view: this.viewOf(s.id) });
    this.l.view(this.viewOf(this.myId));
    this.save();
  }
  afterChange() {
    this.push();
    this.scheduleBots();
  }

  // ---------- bot + người rớt mạng ----------
  later(ms, fn) {
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
  }
  clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    clearTimeout(this.botTimer);
  }
  autoSeat(pid) {
    const s = this.seat(pid);
    return !s || s.bot || !s.connected;
  }
  scheduleBots() {
    const st = this.state;
    clearTimeout(this.botTimer);
    if (!st || st.phase !== 'play') return;
    const cur = E.current(st);
    if (this.autoSeat(cur.id)) {
      const s = this.seat(cur.id);
      const delay = s && s.bot ? 850 + Math.random() * 900 : 2500;
      const seq = st.seq;
      this.botTimer = setTimeout(() => this.botStep(seq), delay);
    }
    const key = (k) => `${k}:${st.evSeq}`;
    // bot tự báo NoU / bắt người quên báo
    if (st.vulnerable && !this.decided.has(key('v'))) {
      this.decided.add(key('v'));
      const victim = st.vulnerable;
      if (this.autoSeat(victim) && Math.random() < 0.82) {
        this.later(500 + Math.random() * 1300, () => { if (st === this.state && E.callNoU(st, victim).ok) this.afterChange(); });
      }
      const catchers = st.players.filter((p) => p.id !== victim && this.seat(p.id) && this.seat(p.id).bot);
      if (catchers.length && Math.random() < 0.7) {
        const c = catchers[Math.floor(Math.random() * catchers.length)];
        this.later(1700 + Math.random() * 1800, () => { if (st === this.state && E.catchNoU(st, c.id, victim).ok) this.afterChange(); });
      }
    }
    // bot chen ngang
    if (st.rules.jumpIn && !this.decided.has(key('j'))) {
      this.decided.add(key('j'));
      for (const p of st.players) {
        if (!this.seat(p.id) || !this.seat(p.id).bot || p.id === cur.id) continue;
        const card = botJumpCard(st, p.id);
        if (card && Math.random() < 0.55) {
          const seq = st.seq;
          this.later(700 + Math.random() * 1100, () => {
            if (st !== this.state || st.seq !== seq) return;
            if (E.play(st, p.id, card.id).ok) this.afterChange();
          });
          break;
        }
      }
    }
  }
  botStep(seq) {
    const st = this.state;
    if (!st || st.phase !== 'play' || st.seq !== seq) return;
    const cur = E.current(st);
    if (!this.autoSeat(cur.id)) return;
    if (cur.hand.length === 2 && !cur.armed && Math.random() < 0.7) E.callNoU(st, cur.id);
    const act = botDecide(st, cur.id);
    const res = act ? E.applyAction(st, cur.id, act) : { ok: false };
    if (!res.ok) E.autoAct(st);
    this.afterChange();
  }
  onTick() {
    const now = Date.now();
    for (const s of this.seats) {
      if (s.conn && s.connected && s.lastSeen && now - s.lastSeen > 15000) {
        s.connected = false;
        this.fx({ k: 'toast', text: `${s.name} mất kết nối` });
        this.push();
        this.scheduleBots();
      }
    }
    const st = this.state;
    if (!st || st.phase !== 'play' || !st.rules.turnSeconds) return;
    if (now > st.turnStartedAt + st.rules.turnSeconds * 1000 + 250) {
      const pid = E.current(st).id;
      E.autoAct(st);
      this.fx({ k: 'timeout', pid });
      this.afterChange();
    }
  }
}

function sanitizeFx(f) {
  if (!f || typeof f !== 'object') return {};
  const out = { k: String(f.k || '').slice(0, 12) };
  if (f.to != null) out.to = String(f.to).slice(0, 8);
  if (f.e != null) out.e = String(f.e).slice(0, 8);
  if (f.text != null) out.text = String(f.text).slice(0, 80);
  if (f.idx != null) out.idx = Number(f.idx) || 0;
  if (f.on != null) out.on = !!f.on;
  return out;
}

export class ClientRoom {
  constructor({ connect, code, mode, me, listener }) {
    this.connect = connect; // () => Promise<transport>
    this.code = code;
    this.mode = mode;
    this.me = me;
    this.l = listener;
    this.isHost = false;
    this.myId = null;
    this.closed = false;
    const key = 'nou-token-' + code;
    this.token = localStorage.getItem(key) || Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(key, this.token);
  }
  async open() {
    this.t = await this.connect();
    this.t.onData = (m) => this.onMsg(m);
    this.t.onClose = () => this.onClose();
    this.t.send({ t: 'hello', name: this.me.name, avatar: this.me.avatar, token: this.token });
    clearInterval(this.ping);
    this.ping = setInterval(() => this.t.send({ t: 'ping' }), 4000);
  }
  onMsg(m) {
    if (!m) return;
    if (m.t === 'welcome') this.myId = m.you;
    else if (m.t === 'view') this.l.view(m.view);
    else if (m.t === 'fx') this.l.fx(m.fx);
    else if (m.t === 'error') {
      if (m.fatal) { this.closed = true; clearInterval(this.ping); this.t.close(); this.l.close(m.msg); }
      else this.l.error(m.msg);
    }
  }
  async onClose() {
    clearInterval(this.ping);
    if (this.closed) return;
    this.l.reconnecting(true);
    for (let i = 0; i < 12 && !this.closed; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      try { await this.open(); this.l.reconnecting(false); return; } catch { /* thử lại */ }
    }
    if (!this.closed) this.l.close('Mất kết nối với chủ phòng');
  }
  sendAct(a) { this.t && this.t.send({ t: 'act', act: a }); }
  sendFx(f) { this.t && this.t.send({ t: 'fx', fx: f }); }
  leave() { this.closed = true; clearInterval(this.ping); try { this.t.close(); } catch { /* noop */ } }
}
