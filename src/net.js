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
    const peer = new Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => { opened = true; resolve(t); });
    peer.on('error', (e) => {
      if (!opened) { peer.destroy(); reject(Object.assign(new Error(peerErrorText(e)), { type: e.type })); }
      else if (e.type !== 'peer-unavailable') t.onError(new Error(peerErrorText(e)));
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { /* noop */ } }, 1500); });
    peer.on('connection', (conn) => {
      const id = conn.connectionId;
      conn.on('open', () => { conns.set(id, conn); t.onJoin(id); });
      conn.on('data', (d) => t.onData(id, d));
      conn.on('close', () => { if (conns.delete(id)) t.onLeave(id); });
      conn.on('error', () => {});
    });
    t.send = (id, msg) => { const c = conns.get(id); if (c && c.open) c.send(msg); };
    t.drop = (id) => { const c = conns.get(id); if (c) c.close(); };
    t.close = () => peer.destroy();
  });
}

async function peerClient(code) {
  const Peer = await waitPeerLib();
  return new Promise((resolve, reject) => {
    const t = { onData() {}, onClose() {}, send() {}, close() {} };
    let done = false;
    const peer = new Peer({ debug: 0 });
    const fail = (err) => { if (!done) { done = true; peer.destroy(); reject(err); } };
    const timer = setTimeout(() => fail(new Error('Hết thời gian kết nối — phòng có thể đã đóng hoặc mạng chặn P2P')), 15000);
    peer.on('error', (e) => { if (!done) { clearTimeout(timer); fail(new Error(peerErrorText(e))); } });
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => { done = true; clearTimeout(timer); resolve(t); });
      conn.on('data', (d) => t.onData(d));
      conn.on('close', () => { if (done) t.onClose(); });
      t.send = (msg) => { if (conn.open) conn.send(msg); };
      t.close = () => { done = true; peer.destroy(); };
    });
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

export function openHost(code, mode) {
  if (mode === 'solo') return Promise.resolve(hostShell());
  return mode === 'local' ? localHost(code) : peerHost(code);
}

export function openClient(code, mode) {
  return mode === 'local' ? localClient(code) : peerClient(code);
}
