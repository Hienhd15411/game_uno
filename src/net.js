// Tầng mạng: PeerJS (WebRTC P2P) cho chơi thật; BroadcastChannel cho nhiều tab cùng máy (dev/test).
const PREFIX = 'nou-v1-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function makeCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}

export function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}

function hostShell() {
  return { onJoin() {}, onData() {}, onLeave() {}, onError() {}, send() {}, close() {} };
}

// ---------- PeerJS ----------
function waitPeerLib(ms = 8000) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    (function check() {
      if (window.Peer) return resolve(window.Peer);
      if (Date.now() - t0 > ms) return reject(new Error('Không tải được thư viện kết nối (PeerJS). Kiểm tra mạng.'));
      setTimeout(check, 100);
    })();
  });
}

// ?peer=host:port → dùng máy chủ PeerJS riêng (test e2e hoặc khi máy chủ công cộng trục trặc)
function peerOpts() {
  const o = { debug: 0 };
  const q = new URLSearchParams(location.search).get('peer');
  if (q) {
    const [host, port] = q.split(':');
    Object.assign(o, { host, port: Number(port) || 443, path: '/', secure: location.protocol === 'https:' && host !== 'localhost' });
  }
  return o;
}

function peerErrorText(e) {
  switch (e && e.type) {
    case 'unavailable-id': return 'Mã phòng đang được dùng';
    case 'peer-unavailable': return 'Không tìm thấy phòng — kiểm tra lại mã';
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed': return 'Không kết nối được máy chủ ghép phòng';
    case 'browser-incompatible': return 'Trình duyệt không hỗ trợ WebRTC';
    default: return (e && e.message) || 'Lỗi kết nối';
  }
}

async function peerHost(code) {
  const Peer = await waitPeerLib();
  return new Promise((resolve, reject) => {
    const t = hostShell();
    const conns = new Map();
    let opened = false;
    const peer = new Peer(PREFIX + code, peerOpts());
    peer.on('open', () => { opened = true; resolve(t); });
    peer.on('error', (e) => {
      if (!opened) { peer.destroy(); reject(Object.assign(new Error(peerErrorText(e)), { type: e.type })); }
      else if (e.type !== 'peer-unavailable') t.onError(new Error(peerErrorText(e)));
    });
    const revive = () => { if (!peer.destroyed && peer.disconnected) { try { peer.reconnect(); } catch { /* noop */ } } };
    peer.on('disconnected', () => setTimeout(revive, 1500));
    // Điện thoại tạm dừng trang khi chủ phòng sang app khác → quay lại là nối lại ngay, và kiểm tra định kỳ
    const onVis = () => { if (document.visibilityState === 'visible') revive(); };
    document.addEventListener('visibilitychange', onVis);
    const iv = setInterval(revive, 5000);
    peer.on('connection', (conn) => {
      const id = conn.connectionId;
      conn.on('open', () => { conns.set(id, conn); t.onJoin(id); });
      conn.on('data', (d) => t.onData(id, d));
      conn.on('close', () => { if (conns.delete(id)) t.onLeave(id); });
      conn.on('error', () => {});
    });
    t.send = (id, msg) => { const c = conns.get(id); if (c && c.open) c.send(msg); };
    t.drop = (id) => { const c = conns.get(id); if (c) c.close(); };
    t.close = () => { clearInterval(iv); document.removeEventListener('visibilitychange', onVis); peer.destroy(); };
  });
}

// Khách: chờ chủ phòng tối đa 30s (chủ phòng có thể đang ở app khác để gửi mã → trang bị tạm dừng),
// thử lại khi "không thấy phòng", và báo rõ khi mạng chặn kết nối trực tiếp.
const JOIN_WAIT = 30000;
async function peerClient(code, onStatus = () => {}) {
  const Peer = await waitPeerLib();
  return new Promise((resolve, reject) => {
    const t = { onData() {}, onClose() {}, send() {}, close() {} };
    let done = false;
    let conn = null;
    let missing = 0;
    let iceFailed = false;
    let brokerOk = false;
    const peer = new Peer(peerOpts());
    const fail = (err) => { if (!done) { done = true; clearTimeout(timer); peer.destroy(); reject(err); } };
    const timer = setTimeout(() => fail(new Error(
      iceFailed || (brokerOk && !missing) ? 'Mạng đang chặn kết nối trực tiếp tới chủ phòng — thử đổi Wi-Fi ↔ 4G rồi vào lại'
        : missing ? 'Không thấy phòng — kiểm tra mã, và nhờ chủ phòng mở NoU trên màn hình'
          : 'Không kết nối được máy chủ ghép phòng — kiểm tra mạng rồi thử lại')), JOIN_WAIT);
    const tryConnect = () => {
      if (done) return;
      if (conn) { try { conn.close(); } catch { /* noop */ } }
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn = c;
      c.on('open', () => {
        if (done || conn !== c) return;
        done = true; clearTimeout(timer); resolve(t);
      });
      c.on('data', (d) => { if (conn === c) t.onData(d); });
      c.on('close', () => { if (done && conn === c) t.onClose(); });
      c.on('error', () => {});
      // Theo dõi ICE: "failed" = hai mạng không nối thẳng được (NAT/tường lửa) → thử lại một lần qua máy chủ chuyển tiếp
      const watch = () => {
        const pc = c.peerConnection;
        if (!pc) { if (!done && conn === c) setTimeout(watch, 200); return; }
        pc.addEventListener('iceconnectionstatechange', () => {
          if (done || conn !== c) return;
          if (pc.iceConnectionState === 'checking') onStatus('Đang nối tới chủ phòng…');
          if (pc.iceConnectionState === 'failed') {
            if (iceFailed) { fail(new Error('Mạng đang chặn kết nối trực tiếp tới chủ phòng — thử đổi Wi-Fi ↔ 4G rồi vào lại')); return; }
            iceFailed = true;
            onStatus('Mạng hơi khó, đang thử đường khác…');
            setTimeout(tryConnect, 500);
          }
        });
      };
      watch();
    };
    t.send = (msg) => { if (conn && conn.open) conn.send(msg); };
    t.close = () => { done = true; clearTimeout(timer); peer.destroy(); };
    peer.on('error', (e) => {
      if (done) return;
      if (e.type === 'peer-unavailable') {
        missing++;
        onStatus('Chưa thấy phòng — đang chờ chủ phòng mở NoU…');
        setTimeout(tryConnect, Math.min(1000 + missing * 500, 3000));
        return;
      }
      fail(new Error(peerErrorText(e)));
    });
    peer.on('open', () => { brokerOk = true; onStatus('Đang tìm phòng…'); tryConnect(); });
  });
}

// ---------- BroadcastChannel (nhiều tab cùng trình duyệt) ----------
async function localHost(code) {
  const t = hostShell();
  const bc = new BroadcastChannel('nou-local-' + code);
  const conns = new Set();
  bc.onmessage = ({ data: m }) => {
    if (!m || m.to !== 'host') return;
    if (m.k === 'join') { conns.add(m.from); bc.postMessage({ k: 'accept', to: m.from }); t.onJoin(m.from); }
    else if (m.k === 'data' && conns.has(m.from)) t.onData(m.from, m.d);
    else if (m.k === 'leave' && conns.delete(m.from)) t.onLeave(m.from);
  };
  t.send = (id, msg) => bc.postMessage({ k: 'data', to: id, d: msg });
  t.drop = (id) => { conns.delete(id); bc.postMessage({ k: 'kick', to: id }); };
  t.close = () => { for (const id of conns) bc.postMessage({ k: 'kick', to: id }); bc.close(); };
  return t;
}

async function localClient(code) {
  const me = 'c' + Math.random().toString(36).slice(2, 10);
  const bc = new BroadcastChannel('nou-local-' + code);
  const t = { onData() {}, onClose() {}, send() {}, close() {} };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { bc.close(); reject(new Error('Không tìm thấy phòng — kiểm tra lại mã')); }, 2500);
    bc.onmessage = ({ data: m }) => {
      if (!m || m.to !== me) return;
      if (m.k === 'accept') { clearTimeout(timer); resolve(t); }
      else if (m.k === 'data') t.onData(m.d);
      else if (m.k === 'kick') { bc.close(); t.onClose(); }
    };
    t.send = (msg) => bc.postMessage({ k: 'data', to: 'host', from: me, d: msg });
    t.close = () => { bc.postMessage({ k: 'leave', to: 'host', from: me }); bc.close(); };
    window.addEventListener('pagehide', () => { try { t.close(); } catch { /* noop */ } });
    bc.postMessage({ k: 'join', to: 'host', from: me });
  });
}

// ---------- Supabase Realtime (qua máy chủ, chạy được trên mọi mạng: 4G, Wi-Fi công ty…) ----------
// Mỗi phòng có 1 kênh sảnh "nou-CODE" (xin vào, kiểm tra trùng mã) và mỗi khách 1 kênh riêng
// "nou-CODE-<id>" để chủ phòng gửi view riêng → khách không nhận tin của người khác, đỡ tốn quota.
const cfg = () => window.NOU_CONFIG || {};
export const hasCloud = () => !!(cfg().supabaseUrl && cfg().supabaseKey);
const HB = 4000; // nhịp tim
const DEAD = 15000; // im lặng quá lâu = mất kết nối
let sbClient = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.onload = resolve;
    s.onerror = () => reject(new Error('Không tải được thư viện kết nối — kiểm tra mạng'));
    document.head.appendChild(s);
  });
}

async function supa() {
  if (sbClient) return sbClient;
  if (!window.supabase) await loadScript(new URL('./vendor/supabase.js', import.meta.url).href);
  sbClient = window.supabase.createClient(cfg().supabaseUrl, cfg().supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 40 } },
  });
  return sbClient;
}

function subscribe(sb, topic, ms = 12000) {
  const ch = sb.channel(topic, { config: { broadcast: { self: false, ack: false } } });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Không kết nối được máy chủ — kiểm tra mạng rồi thử lại')), ms);
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') { clearTimeout(timer); resolve(ch); }
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); reject(new Error('Không kết nối được máy chủ — kiểm tra mạng rồi thử lại')); }
    });
  });
  return { ch, ready };
}
const say = (ch, event, payload) => ch.send({ type: 'broadcast', event, payload });
const rid = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join('');

async function cloudHost(code) {
  const sb = await supa();
  const t = hostShell();
  const me = rid(8);
  const peers = new Map(); // id → { ch, seen, sent }
  const lobby = subscribe(sb, 'nou-' + code);
  let live = false;
  let taken = false;
  lobby.ch.on('broadcast', { event: 'taken' }, ({ payload: m }) => { if (m && m.to === me) taken = true; });
  lobby.ch.on('broadcast', { event: 'probe' }, ({ payload: m }) => { if (live && m && m.from) say(lobby.ch, 'taken', { to: m.from }); });
  lobby.ch.on('broadcast', { event: 'join' }, async ({ payload: m }) => {
    if (!live || !m || typeof m.from !== 'string' || !/^[a-z0-9]{8,16}$/.test(m.from)) return;
    let p = peers.get(m.from);
    if (!p) {
      const sub = subscribe(sb, `nou-${code}-${m.from}`);
      p = { ch: sub.ch, seen: Date.now(), sent: 0, ready: sub.ready };
      peers.set(m.from, p);
      sub.ch.on('broadcast', { event: 'c' }, ({ payload: x }) => {
        if (!x || peers.get(m.from) !== p) return;
        p.seen = Date.now();
        if (x.k === 'data') t.onData(m.from, x.d);
        else if (x.k === 'leave') gone(m.from);
      });
      try { await sub.ready; } catch { peers.delete(m.from); sb.removeChannel(sub.ch); return; }
      t.onJoin(m.from);
    } else { try { await p.ready; } catch { return; } }
    p.seen = Date.now();
    say(lobby.ch, 'accept', { to: m.from });
  });
  const gone = (id) => {
    const p = peers.get(id);
    if (!p) return;
    peers.delete(id);
    sb.removeChannel(p.ch);
    t.onLeave(id);
  };
  const out = (id, x) => { const p = peers.get(id); if (p) { p.sent = Date.now(); say(p.ch, 'h', x); } };
  const iv = setInterval(() => {
    const now = Date.now();
    for (const [id, p] of peers) {
      if (now - p.seen > DEAD) gone(id);
      else if (now - p.sent > HB) out(id, { k: 'hb' });
    }
  }, 1000);
  try { await lobby.ready; } catch (e) { clearInterval(iv); sb.removeChannel(lobby.ch); throw e; }
  // Mã đã có chủ phòng khác đang mở → báo trùng để tạo mã mới
  say(lobby.ch, 'probe', { from: me });
  await new Promise((r) => setTimeout(r, 900));
  if (taken) { clearInterval(iv); sb.removeChannel(lobby.ch); throw Object.assign(new Error('Mã phòng đang được dùng'), { type: 'unavailable-id' }); }
  live = true;
  t.send = (id, msg) => out(id, { k: 'data', d: msg });
  t.drop = (id) => { out(id, { k: 'kick' }); setTimeout(() => gone(id), 300); };
  t.close = () => {
    clearInterval(iv);
    for (const id of [...peers.keys()]) out(id, { k: 'kick' });
    setTimeout(() => { for (const p of peers.values()) sb.removeChannel(p.ch); peers.clear(); sb.removeChannel(lobby.ch); }, 300);
  };
  return t;
}

async function cloudClient(code, onStatus = () => {}) {
  const sb = await supa();
  const me = rid(12);
  const t = { onData() {}, onClose() {}, send() {}, close() {} };
  const mine = subscribe(sb, `nou-${code}-${me}`);
  const lobby = subscribe(sb, 'nou-' + code);
  let accepted = false;
  let closed = false;
  let seen = Date.now();
  let iv = null;
  const end = () => {
    if (closed) return;
    closed = true; clearInterval(iv);
    sb.removeChannel(mine.ch); sb.removeChannel(lobby.ch);
  };
  mine.ch.on('broadcast', { event: 'h' }, ({ payload: x }) => {
    if (!x || closed) return;
    seen = Date.now();
    if (x.k === 'data') t.onData(x.d);
    else if (x.k === 'kick') { end(); t.onClose(); }
  });
  try { await Promise.all([mine.ready, lobby.ready]); } catch (e) { end(); throw e; }
  onStatus('Đang tìm phòng…');
  await new Promise((resolve, reject) => {
    const t0 = Date.now();
    lobby.ch.on('broadcast', { event: 'accept' }, ({ payload: m }) => { if (m && m.to === me && !accepted) { accepted = true; resolve(); } });
    const ask = () => {
      if (accepted || closed) return;
      if (Date.now() - t0 > 30000) { end(); reject(new Error('Không thấy phòng — kiểm tra mã, và nhờ chủ phòng mở NoU trên màn hình')); return; }
      if (Date.now() - t0 > 3000) onStatus('Chưa thấy phòng — đang chờ chủ phòng mở NoU…');
      say(lobby.ch, 'join', { from: me });
      setTimeout(ask, 1500);
    };
    ask();
  });
  sb.removeChannel(lobby.ch); // vào rồi thì rời kênh sảnh, chỉ nghe kênh riêng
  seen = Date.now();
  iv = setInterval(() => { if (Date.now() - seen > DEAD) { end(); t.onClose(); } }, 1000);
  t.send = (msg) => { if (!closed) say(mine.ch, 'c', { k: 'data', d: msg }); };
  t.close = () => { if (!closed) say(mine.ch, 'c', { k: 'leave' }); setTimeout(end, 200); };
  addEventListener('pagehide', () => { try { t.close(); } catch { /* noop */ } });
  return t;
}

export function openHost(code, mode) {
  if (mode === 'solo') return Promise.resolve(hostShell());
  if (mode === 'cloud') return cloudHost(code);
  return mode === 'local' ? localHost(code) : peerHost(code);
}

export function openClient(code, mode, onStatus) {
  if (mode === 'cloud') return cloudClient(code, onStatus);
  return mode === 'local' ? localClient(code) : peerClient(code, onStatus);
}
