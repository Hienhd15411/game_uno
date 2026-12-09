// NoU — giao diện. Chủ phòng chạy HostRoom (giữ luật), người khác chạy ClientRoom.
import { COLORS, COLOR_NAME, cardLabel } from './engine.js';
import { HostRoom, ClientRoom } from './room.js';
import { openHost, openClient, makeCode, normalizeCode } from './net.js';
import { sound, sfx, buzz } from './sound.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const fxLayer = $('#fx-layer');
const params = new URLSearchParams(location.search);
const NET = params.get('net') === 'local' ? 'local' : 'peer';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const AVATARS = ['😎', '🐯', '🐼', '🐸', '🦄', '🐙', '🐵', '🐧', '🦁', '🐨', '🐲', '🤖'];
const EMOJIS = ['🍅', '❤️', '💣', '😂', '😱', '👏', '🔥', '🧊'];
const QUICK = ['Nhanh lên!', 'Đợi đấy!', 'Hay đấy!', 'Ối giời ơi', 'Xin lỗi nha', 'Cứu tôi với', 'Chơi đẹp nào', 'GG!'];
const RULES = [
  ['stack', 'Cộng dồn', '+2 chồng +2, +4 chồng tất cả — người cuối nhận tổng'],
  ['reflect', 'NoU! phản đòn', 'Bị +2/+4: đánh Đảo chiều cùng màu để dội ngược lượt phạt'],
  ['jumpIn', 'Chen ngang', 'Có lá giống hệt lá trên bàn thì đánh ngay, kể cả chưa tới lượt'],
  ['challenge', 'Thách thức +4', 'Nghi người đánh +4 còn lá đúng màu? Thách! Đúng: họ rút 4, sai: bạn rút 6'],
  ['sevenZero', 'Luật 7–0', 'Lá 7: đổi bài với 1 người. Lá 0: cả bàn chuyền bài'],
  ['drawUntil', 'Rút tới khi đánh được', 'Không có lá hợp lệ thì rút liên tục tới khi có'],
];

export const ARENAS = {
  forest: { name: 'Rừng Ngọc', beast: 'Bạch Hổ', emoji: '🐯', particle: '🍃', desc: 'Lá rơi, sương xanh' },
  volcano: { name: 'Núi Lửa', beast: 'Hỏa Long', emoji: '🐲', particle: '✦', desc: 'Than hồng bay lên' },
  ocean: { name: 'Vực Thẳm', beast: 'Thủy Quái', emoji: '🦑', particle: '○', desc: 'Bong bóng dưới đáy biển' },
  sky: { name: 'Thiên Không', beast: 'Kim Ưng', emoji: '🦅', particle: '✧', desc: 'Sao trời và mây vàng' },
};
const arenaOf = (v) => ARENAS[v && v.rules && v.rules.arena] ? v.rules.arena : 'forest';
function applyArena(key) {
  if (document.body.dataset.arena === key) return;
  document.body.dataset.arena = key;
  const pl = document.getElementById('particles');
  if (pl) buildParticles(pl, key);
}
function buildParticles(layer, key) {
  layer.innerHTML = '';
  if (REDUCED) return;
  const a = ARENAS[key];
  const up = key === 'volcano' || key === 'ocean';
  for (let i = 0; i < 16; i++) {
    const el = document.createElement('span');
    el.className = 'particle';
    el.textContent = a.particle;
    el.style.left = Math.random() * 100 + '%';
    el.style.fontSize = 10 + Math.random() * 14 + 'px';
    el.style.animationDuration = 9 + Math.random() * 10 + 's';
    el.style.animationDelay = -Math.random() * 18 + 's';
    el.style.animationName = up ? 'float-up' : 'float-down';
    layer.appendChild(el);
  }
}
function beastReact(kind) {
  const b = document.getElementById('beast');
  if (!b || REDUCED) return;
  b.classList.remove('roar', 'spin', 'cheer');
  void b.offsetWidth;
  b.classList.add(kind);
  setTimeout(() => b.classList.remove(kind), 1300);
  if (kind === 'roar') { const t = document.getElementById('table3d'); if (t) { t.classList.remove('quake'); void t.offsetWidth; t.classList.add('quake'); } }
}

const me = {
  name: localStorage.getItem('nou-name') || '',
  avatar: localStorage.getItem('nou-avatar') || AVATARS[Math.floor(Math.random() * AVATARS.length)],
};
let quickTap = localStorage.getItem('nou-quick') === '1';
let room = null;
let view = null;
let lastEv = 0;
let selected = null;
let deadline = null;
let resultShown = false;
let lastTick = 0;
const handRects = new Map();
const thinking = new Map();
const logItems = [];
const cooldown = new Map();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isNum = (v) => /^\d$/.test(v);

// ===================== Lá bài =====================
const SUIT = {
  r: '<circle cx="12" cy="12" r="9"/>',
  y: '<path d="M12 2.5 22.5 20.5h-21z"/>',
  g: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/>',
  b: '<path d="M12 1.5 22.5 12 12 22.5 1.5 12z"/>',
};
const suitSvg = (c, cls = 'suit') => (SUIT[c] ? `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${SUIT[c]}</svg>` : '');
const ICON = {
  skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/></svg>',
  rev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5h14l-4-4M20 15.5H6l4 4"/></svg>',
  wheel: '<svg class="wheel" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12V1.5A10.5 10.5 0 0 1 22.5 12z" fill="var(--c-r)"/><path d="M12 12h10.5A10.5 10.5 0 0 1 12 22.5z" fill="var(--c-b)"/><path d="M12 12v10.5A10.5 10.5 0 0 1 1.5 12z" fill="var(--c-g)"/><path d="M12 12H1.5A10.5 10.5 0 0 1 12 1.5z" fill="var(--c-y)"/></svg>',
};

function cardHTML(c) {
  if (!c) return '';
  let center;
  let corner;
  if (isNum(c.v)) { center = `<span class="${c.v === '6' || c.v === '9' ? 'u69' : ''}">${c.v}</span>`; corner = center; }
  else if (c.v === 'skip') { center = ICON.skip; corner = ICON.skip; }
  else if (c.v === 'rev') { center = ICON.rev; corner = ICON.rev; }
  else if (c.v === 'd2') { center = '+2'; corner = '+2'; }
  else if (c.v === 'wild') { center = ICON.wheel; corner = '★'; }
  else { center = `<span class="d4">${ICON.wheel}<b>+4</b></span>`; corner = '+4'; }
  const s = suitSvg(c.c);
  return `<div class="card col-${c.c}" data-v="${c.v}"><span class="cn tl">${corner}${s}</span><span class="band"><span class="gl">${center}</span></span><span class="cn br">${corner}${s}</span></div>`;
}
const BACK = '<div class="card back"><span class="bk"><span>NoU</span></span></div>';
const ringSVG = () => '<svg class="ring" viewBox="0 0 60 60" aria-hidden="true"><circle class="bg" cx="30" cy="30" r="27"/><circle class="fg" cx="30" cy="30" r="27" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"/></svg>';

const ORDER_C = { r: 0, y: 1, g: 2, b: 3, w: 4 };
const ORDER_V = (v) => (isNum(v) ? Number(v) : { skip: 10, rev: 11, d2: 12, wild: 13, d4: 14 }[v]);
const sortHand = (h) => h.slice().sort((a, b) => ORDER_C[a.c] - ORDER_C[b.c] || ORDER_V(a.v) - ORDER_V(b.v) || a.id - b.id);

// ===================== Tiện ích UI =====================
function toast(text, err = false) {
  const wrap = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = text;
  wrap.appendChild(el);
  while (wrap.children.length > 3) wrap.firstChild.remove();
  setTimeout(() => el.remove(), 2800);
}
function announce(text) { const sr = $('#sr'); sr.textContent = ''; setTimeout(() => { sr.textContent = text; }, 30); }
const nameOf = (id) => {
  if (!view) return '';
  const p = (view.players || view.seats || []).find((x) => x.id === id) || (view.seats || []).find((x) => x.id === id);
  return p ? p.name : '?';
};
const N = (id) => (view && id === view.you ? 'Bạn' : nameOf(id));
const playerOf = (id) => view && view.players && view.players.find((p) => p.id === id);

function anchorOf(pid) {
  if (view && pid === view.you) return $('#me-ava');
  return $(`.seat[data-pid="${pid}"] .ava`);
}
function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
}

function bubble(pid, text, cls = '') {
  const a = anchorOf(pid);
  if (!a) return;
  const { x, r } = centerOf(a);
  const el = document.createElement('div');
  el.className = 'bubble ' + cls;
  el.textContent = text;
  el.style.left = x + 'px';
  el.style.top = r.top - 6 + 'px';
  fxLayer.appendChild(el);
  el.animate([{ opacity: 0, transform: 'translate(-50%,-80%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-100%) scale(1)' }], { duration: 180, easing: 'ease-out' });
  setTimeout(() => el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%,-140%)' }], { duration: 300, fill: 'forwards' }).finished.then(() => el.remove()), 1900);
}

function stamp(text, sub = '', color = '#fff') {
  const el = document.createElement('div');
  el.className = 'stamp';
  el.style.color = color;
  el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : '');
  fxLayer.appendChild(el);
  el.animate([
    { transform: 'translate(-50%,-50%) scale(.3) rotate(-12deg)', opacity: 0 },
    { transform: 'translate(-50%,-50%) scale(1.15) rotate(3deg)', opacity: 1, offset: 0.25 },
    { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: 0.4 },
    { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.8 },
    { transform: 'translate(-50%,-60%) scale(.95)', opacity: 0 },
  ], { duration: 1300, easing: 'ease-out' }).finished.then(() => el.remove());
}

function flash(gold = false) {
  const el = document.createElement('div');
  el.className = 'screen-flash' + (gold ? ' gold' : '');
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

function shakeSeat(pid) {
  const a = pid === view.you ? $('#me-ava') : $(`.seat[data-pid="${pid}"]`);
  if (!a) return;
  a.classList.remove('shake');
  void a.offsetWidth;
  a.classList.add('shake');
  setTimeout(() => a.classList.remove('shake'), 500);
}

function flyCard(html, from, to, { duration = 520, delay = 0, spin = -12, flip = false, lift = 60 } = {}) {
  if (!from || !to) return Promise.resolve();
  const el = document.createElement('div');
  el.className = 'flyer';
  el.innerHTML = flip ? `<div class="flip3d"><div class="face">${html}</div><div class="face backf">${BACK}</div></div>` : html;
  el.style.setProperty('--cw', to.width + 'px');
  el.style.width = to.width + 'px';
  fxLayer.appendChild(el);
  const s0 = Math.max(0.3, from.width / to.width);
  const fx = from.left + from.width / 2 - to.width / 2;
  const fy = from.top + from.height / 2 - to.height / 2;
  const mx = (fx + to.left) / 2;
  const my = Math.min(fy, to.top) - lift;
  const ry0 = flip ? 180 : 0;
  const T = (x, y, sc, rz, ry) => `perspective(900px) translate(${x}px,${y}px) scale(${sc}) rotateZ(${rz}deg) rotateY(${ry}deg)`;
  const anim = el.animate([
    { transform: T(fx, fy, s0, 0, ry0), opacity: 0.9 },
    { transform: T(mx, my, 1.25, spin / 2, ry0 / 2), opacity: 1, offset: 0.5 },
    { transform: T(to.left, to.top, 1, spin, 0), opacity: 1 },
  ], { duration: REDUCED ? 1 : duration, delay, easing: 'cubic-bezier(.25,.7,.25,1)', fill: 'both' });
  return anim.finished.then(() => el.remove());
}

function confetti() {
  if (REDUCED) return;
  const cols = ['var(--c-r)', 'var(--c-y)', 'var(--c-g)', 'var(--c-b)', '#fff'];
  for (let i = 0; i < 90; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = Math.random() * 100 + 'vw';
    el.style.background = cols[i % cols.length];
    fxLayer.appendChild(el);
    const dx = (Math.random() - 0.5) * 200;
    el.animate([
      { transform: 'translate(0,0) rotate(0)' },
      { transform: `translate(${dx}px, ${innerHeight + 40}px) rotate(${Math.random() * 900}deg)` },
    ], { duration: 1800 + Math.random() * 1600, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.6,.5,1)' }).finished.then(() => el.remove());
  }
}

function throwEmoji(fromPid, toPid, emoji) {
  const a = anchorOf(fromPid);
  const b = toPid ? anchorOf(toPid) : null;
  if (!a) return;
  const A = centerOf(a);
  const el = document.createElement('div');
  el.className = 'emoji-proj';
  el.textContent = emoji;
  fxLayer.appendChild(el);
  sfx('pop');
  if (!b) {
    // thả cảm xúc bay lên từ chính mình
    const dx = (Math.random() - 0.5) * 60;
    el.animate([
      { transform: `translate(${A.x - 20}px,${A.y - 20}px) scale(.5)`, opacity: 0 },
      { transform: `translate(${A.x - 20 + dx / 2}px,${A.y - 80}px) scale(1.2)`, opacity: 1, offset: 0.3 },
      { transform: `translate(${A.x - 20 + dx}px,${A.y - 170}px) scale(1)`, opacity: 0 },
    ], { duration: 1500, easing: 'ease-out' }).finished.then(() => el.remove());
    return;
  }
  const B = centerOf(b);
  const midX = (A.x + B.x) / 2;
  const midY = Math.min(A.y, B.y) - 120;
  el.animate([
    { transform: `translate(${A.x - 20}px,${A.y - 20}px) rotate(0) scale(.8)` },
    { transform: `translate(${midX - 20}px,${midY - 20}px) rotate(360deg) scale(1.3)`, offset: 0.5 },
    { transform: `translate(${B.x - 20}px,${B.y - 20}px) rotate(720deg) scale(1)` },
  ], { duration: REDUCED ? 1 : 650, easing: 'cubic-bezier(.3,.1,.6,1)' }).finished.then(() => {
    sfx('splat');
    shakeSeat(toPid);
    el.animate([
      { transform: `translate(${B.x - 20}px,${B.y - 20}px) scale(1)`, opacity: 1 },
      { transform: `translate(${B.x - 20}px,${B.y - 10}px) scale(2.2)`, opacity: 0 },
    ], { duration: 450, easing: 'ease-out' }).finished.then(() => el.remove());
    if (toPid === view.you) buzz(40);
  });
}

function closeOverlay() { document.querySelectorAll('.overlay, .popover, .log').forEach((e) => e.remove()); }

function overlay(html, { dismiss = true } = {}) {
  closeOverlay();
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(o);
  if (dismiss) o.addEventListener('click', (e) => { if (e.target === o) o.remove(); });
  const f = o.querySelector('button, input');
  if (f) f.focus();
  return o;
}

function pickColor() {
  return new Promise((resolve) => {
    const o = overlay(`<h2>Chọn màu tiếp theo</h2><div class="color-pick">${COLORS.map((c) => `<button class="cp-${c}" data-c="${c}">${suitSvg(c, '')}${COLOR_NAME[c]}</button>`).join('')}</div>
      <p style="color:var(--text-dim);font-size:13px;margin:10px 0 0">Gợi ý: chọn màu bạn đang có nhiều nhất.</p>`);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) { o.remove(); resolve(b.dataset.c); } else if (e.target === o) resolve(null);
    });
  });
}

function pickTarget() {
  return new Promise((resolve) => {
    const others = view.players.filter((p) => p.id !== view.you);
    const o = overlay(`<h2>Đổi bài với ai?</h2><div class="target-pick">${others.map((p) => `<button data-t="${p.id}"><span class="av">${esc(p.avatar)}</span>${esc(p.name)}<span class="spacer" style="flex:1"></span>${p.count} lá</button>`).join('')}</div>`);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) { o.remove(); resolve(b.dataset.t); } else if (e.target === o) resolve(null);
    });
  });
}

// ===================== Màn hình chào =====================
function saveMe() {
  localStorage.setItem('nou-name', me.name);
  localStorage.setItem('nou-avatar', me.avatar);
}

function renderHome(err = '') {
  closeOverlay();
  view = null;
  const roomParam = normalizeCode(params.get('room'));
  app.innerHTML = `<section class="screen"><div class="panel">
    <h1 class="logo" aria-label="NoU"><span>N</span><span>o</span><span>U</span></h1>
    <p class="tagline">Game bài đổi màu — tạo phòng, gửi mã, chơi ngay.</p>
    <div class="field"><label for="nm">Tên của bạn</label>
      <input id="nm" class="input" maxlength="16" value="${esc(me.name)}" placeholder="Nhập tên" autocomplete="nickname"></div>
    <div class="field"><label id="avl">Chọn avatar</label>
      <div class="avatars" role="group" aria-labelledby="avl">${AVATARS.map((a) => `<button type="button" data-av="${a}" aria-pressed="${a === me.avatar}" aria-label="Avatar ${a}">${a}</button>`).join('')}</div></div>
    <div class="stack">
      ${roomParam ? `<button class="btn primary big" id="join-direct">Vào phòng ${roomParam}</button><div class="divider">hoặc</div>` : ''}
      <button class="btn ${roomParam ? '' : 'primary'} big" id="create">Tạo phòng mới</button>
      <div class="row"><input id="code" class="input code" maxlength="4" placeholder="MÃ" aria-label="Mã phòng 4 ký tự" autocomplete="off"><button class="btn" id="join" style="flex:0 0 auto">Vào phòng</button></div>
      <button class="btn ghost" id="solo">Chơi một mình với bot</button>
    </div>
    <p class="err" id="err" role="alert">${esc(err)}</p>
    <details class="howto"><summary>Cách chơi NoU</summary><ul>
      <li>Đánh lá <b>cùng màu</b> hoặc <b>cùng số/biểu tượng</b> với lá trên bàn. Lá Đổi màu đánh lúc nào cũng được.</li>
      <li>Hết bài trước là thắng; điểm = tổng bài còn lại của người khác.</li>
      <li>Còn 1 lá phải bấm <b>NoU!</b> — ai bấm <b>BẮT!</b> trước thì bạn rút 2.</li>
      <li><b>Phản đòn NoU!</b>: bị +2/+4 thì đánh Đảo chiều cùng màu để dội lại.</li>
      <li><b>Chen ngang</b>: có lá giống hệt lá trên bàn thì đánh ngay dù chưa tới lượt.</li>
      <li>Chạm avatar người khác để ném emoji hoặc giục họ.</li>
    </ul></details>
  </div></section>`;
  const nm = $('#nm');
  nm.addEventListener('input', () => { me.name = nm.value.trim(); });
  app.querySelectorAll('[data-av]').forEach((b) => b.addEventListener('click', () => {
    me.avatar = b.dataset.av;
    app.querySelectorAll('[data-av]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  const need = () => {
    sound.unlock();
    if (!me.name) { $('#err').textContent = 'Nhập tên trước đã nhé'; nm.focus(); return false; }
    return true;
  };
  $('#create').onclick = () => need() && startHost(NET);
  $('#solo').onclick = () => { if (!me.name) me.name = 'Bạn'; sound.unlock(); startHost('solo'); };
  $('#join').onclick = () => need() && joinRoom($('#code').value);
  $('#code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#join').click(); });
  const jd = $('#join-direct');
  if (jd) jd.onclick = () => need() && joinRoom(roomParam);
}

function busy(text) {
  app.innerHTML = `<section class="screen"><div class="panel" style="text-align:center"><p class="logo" style="font-size:48px" aria-hidden="true"><span>N</span><span>o</span><span>U</span></p><p>${esc(text)}</p></div></section>`;
}

const listener = {
  view: (v) => onView(v),
  fx: (f) => onFx(f),
  error: (msg) => { toast(msg, true); sfx('error'); },
  close: (reason) => { room = null; view = null; lastEv = 0; history.replaceState(null, '', location.pathname + (NET === 'local' ? '?net=local' : '')); renderHome(reason); },
  reconnecting: (on) => toast(on ? 'Mất kết nối — đang thử kết nối lại…' : 'Đã kết nối lại'),
};

async function startHost(mode, resumeCode = null, snapshot = null) {
  saveMe();
  busy(resumeCode ? 'Đang mở lại phòng…' : 'Đang tạo phòng…');
  let code = resumeCode || makeCode();
  let t = null;
  for (let i = 0; i < 6 && !t; i++) {
    try { t = await openHost(code, mode); }
    catch (e) {
      if (e.type === 'unavailable-id' && !resumeCode) { code = makeCode(); continue; }
      if (e.type === 'unavailable-id' && resumeCode && i < 5) { await sleep(3000); continue; }
      renderHome(e.message);
      return;
    }
  }
  if (!t) { renderHome('Không tạo được phòng'); return; }
  room = new HostRoom({ transport: t, code, mode, me: { ...me }, listener, snapshot });
  if (mode !== 'solo') history.replaceState(null, '', `?room=${code}&host=1${NET === 'local' ? '&net=local' : ''}`);
  else { room.addBot(); room.addBot(); room.addBot(); room.start(); }
}

async function joinRoom(raw) {
  const code = normalizeCode(raw);
  if (code.length !== 4) { $('#err').textContent = 'Mã phòng gồm 4 ký tự'; return; }
  saveMe();
  busy(`Đang vào phòng ${code}…`);
  const r = new ClientRoom({ connect: () => openClient(code, NET), code, mode: NET, me: { ...me }, listener });
  room = r;
  try { await r.open(); }
  catch (e) { room = null; renderHome(e.message); return; }
  history.replaceState(null, '', `?room=${code}${NET === 'local' ? '&net=local' : ''}`);
}

function leaveRoom() {
  if (!room) return;
  if (room.isHost && room.mode !== 'solo' && !confirm('Đóng phòng? Mọi người trong phòng sẽ bị thoát.')) return;
  room.leave();
  room = null;
  view = null;
  lastEv = 0;
  history.replaceState(null, '', location.pathname + (NET === 'local' ? '?net=local' : ''));
  renderHome();
}

// ===================== Sảnh =====================
function renderLobby() {
  closeOverlay();
  const v = view;
  const host = v.isHost;
  const link = `${location.origin}${location.pathname}?room=${v.code}${NET === 'local' ? '&net=local' : ''}`;
  const hasScores = Object.values(v.scores || {}).some((x) => x > 0);
  applyArena(arenaOf(v));
  app.innerHTML = `<section class="screen"><div class="panel">
    <div class="room-code"><small>Mã phòng — gửi cho bạn bè</small><div class="code" aria-label="Mã phòng ${v.code.split('').join(' ')}">${v.code}</div>
      <div class="row" style="margin-top:10px"><button class="btn" id="copy">Sao chép link mời</button>${navigator.share ? '<button class="btn" id="share">Chia sẻ</button>' : ''}</div></div>
    <ul class="seat-list" aria-label="Người chơi">${v.seats.map((s) => `<li><span class="av">${esc(s.avatar)}</span><span class="nm">${esc(s.name)}${s.id === v.you ? ' (bạn)' : ''}</span>
      ${s.host ? '<span class="tag host">Chủ phòng</span>' : ''}${s.bot ? '<span class="tag">Bot</span>' : ''}${!s.connected ? '<span class="tag off">Mất kết nối</span>' : ''}
      ${hasScores ? `<span class="tag">${v.scores[s.id] || 0} đ</span>` : ''}
      ${host && !s.host ? `<button class="btn icon ghost" data-kick="${s.id}" aria-label="Mời ${esc(s.name)} ra">✕</button>` : ''}</li>`).join('')}</ul>
    ${host ? `<button class="btn" id="addbot" ${v.seats.length >= 8 ? 'disabled' : ''}>+ Thêm bot</button>` : ''}
    <h3 style="margin:18px 0 6px;font-size:15px">Sân đấu ${host ? '' : '<span class="tag">chủ phòng chọn</span>'}</h3>
    <div class="arena-pick" role="radiogroup" aria-label="Sân đấu">${Object.entries(ARENAS).map(([k, a]) => `<button class="arena-card" data-arena="${k}" role="radio" aria-checked="${arenaOf(v) === k}" ${host ? '' : 'disabled'}>
      <span class="ae">${a.emoji}</span><b>${a.name}</b><span>${a.beast} · ${a.desc}</span></button>`).join('')}</div>
    <h3 style="margin:18px 0 4px;font-size:15px">Luật chơi ${host ? '' : '<span class="tag">chủ phòng chỉnh</span>'}</h3>
    <div class="rules">${RULES.map(([k, t, d]) => `<label class="rule"><input type="checkbox" data-rule="${k}" ${v.rules[k] ? 'checked' : ''} ${host ? '' : 'disabled'}><div><b>${t}</b><span>${d}</span></div></label>`).join('')}
      <label class="rule"><div style="flex:1"><b>Thời gian mỗi lượt</b></div><select class="input" id="secs" style="width:auto" ${host ? '' : 'disabled'}>
        ${[15, 25, 40, 0].map((s) => `<option value="${s}" ${v.rules.turnSeconds === s ? 'selected' : ''}>${s ? s + ' giây' : 'Không giới hạn'}</option>`).join('')}</select></label>
      <label class="rule"><input type="checkbox" id="quick" ${quickTap ? 'checked' : ''}><div><b>Chạm 1 lần để đánh</b><span>Cài đặt riêng máy bạn. Tắt: chạm để nhấc lá, chạm lần nữa mới đánh.</span></div></label>
    </div>
    <div class="stack" style="margin-top:14px">
      ${host ? `<button class="btn primary big" id="start" ${v.seats.length < 2 ? 'disabled' : ''}>${v.seats.length < 2 ? 'Cần ít nhất 2 người' : `Bắt đầu (${v.seats.length} người)`}</button>` : '<p style="text-align:center;color:var(--text-dim)">Chờ chủ phòng bắt đầu…</p>'}
      <button class="btn ghost" id="leave">${host ? 'Đóng phòng' : 'Rời phòng'}</button>
    </div>
  </div></section>`;
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast('Đã sao chép link mời'); } catch { prompt('Sao chép link này:', link); }
  };
  const sh = $('#share');
  if (sh) sh.onclick = () => navigator.share({ title: 'Vào chơi NoU', text: `Vào phòng ${v.code} chơi NoU với mình nhé!`, url: link }).catch(() => {});
  $('#leave').onclick = leaveRoom;
  $('#quick').onchange = (e) => { quickTap = e.target.checked; localStorage.setItem('nou-quick', quickTap ? '1' : '0'); };
  if (host) {
    $('#addbot').onclick = () => room.addBot();
    $('#start').onclick = () => { sound.unlock(); room.start(); };
    app.querySelectorAll('[data-kick]').forEach((b) => { b.onclick = () => room.kick(b.dataset.kick); });
    app.querySelectorAll('[data-rule]').forEach((c) => { c.onchange = () => room.setRules({ [c.dataset.rule]: c.checked }); });
    app.querySelectorAll('[data-arena]').forEach((b) => { b.onclick = () => room.setRules({ arena: b.dataset.arena }); });
    $('#secs').onchange = (e) => room.setRules({ turnSeconds: Number(e.target.value) });
  }
}

// ===================== Bàn chơi =====================
function buildGame() {
  closeOverlay();
  app.innerHTML = `<section class="game">
    <header class="topbar"><span class="title" aria-hidden="true">NoU</span><span class="roomtag" id="roomtag"></span><span class="spacer"></span>
      <button class="btn icon ghost" id="b-sound" aria-label="Bật/tắt âm thanh"></button>
      <button class="btn icon ghost" id="b-log" aria-label="Nhật ký ván">📜</button>
      <button class="btn icon ghost" id="b-leave" aria-label="Rời phòng">⏻</button></header>
    <div class="opponents" id="opps" aria-label="Người chơi khác"></div>
    <div class="particles" id="particles" aria-hidden="true"></div>
    <div class="table" id="table"><div class="table3d" id="table3d">
      <div class="color-glow" id="glow"></div><div class="dir-ring" id="ring" aria-hidden="true"></div>
      <div class="beast" id="beast" aria-hidden="true"><svg class="runes" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92"/><circle cx="100" cy="100" r="78"/><path d="M100 8 L180 146 L20 146 Z M100 192 L20 54 L180 54 Z"/></svg><span class="beast-emoji" id="beast-emoji"></span><span class="beast-name" id="beast-name"></span></div>
      <div class="pile"><button class="deck-btn" id="deck" aria-label="Rút bài">${BACK}${BACK}</button><div class="count" id="deckcount"></div></div>
      <div class="pile discard" id="discard"><div class="ghost"></div><div class="ghost"></div><div id="top"></div><div class="cur-color" id="curcolor"></div><div id="pending"></div></div>
    </div></div>
    <div class="mebar">
      <div class="me-ava" id="me-ava"></div>
      <div class="hint" id="hint" aria-live="polite"></div>
      <div class="actions" id="actions"></div>
      <div class="social"><button class="btn icon" id="b-emoji" aria-label="Thả cảm xúc">😀</button><button class="btn icon" id="b-chat" aria-label="Chat nhanh">💬</button></div>
    </div>
    <div class="hand-wrap"><div class="hand" id="hand" role="group" aria-label="Bài của bạn"></div></div>
  </section>`;
  document.body.dataset.arena = '';
  applyArena(arenaOf(view));
  $('#b-sound').textContent = sound.on ? '🔊' : '🔇';
  $('#b-sound').onclick = () => { $('#b-sound').textContent = sound.toggle() ? '🔊' : '🔇'; };
  $('#b-log').onclick = openLog;
  $('#b-leave').onclick = leaveRoom;
  $('#deck').onclick = () => { if (canDraw()) act({ a: 'draw' }); };
  $('#discard').onclick = () => { if (selected != null) attemptPlay(selected); };
  $('#b-emoji').onclick = (e) => openEmojiPop(e.currentTarget, null);
  $('#b-chat').onclick = openChat;
  $('#opps').addEventListener('click', (e) => {
    const c = e.target.closest('[data-catch]');
    if (c) { e.stopPropagation(); act({ a: 'catch', target: c.dataset.catch }); return; }
    const s = e.target.closest('.seat');
    if (s) openEmojiPop(s, s.dataset.pid);
  });
}

const myTurn = () => view && view.phase === 'play' && view.turn === view.you;
const canDraw = () => myTurn() && view.drawn == null;
const meP = () => playerOf(view.you);

function act(a) {
  sound.unlock();
  if (!room) return;
  room.sendAct(a);
}

function onView(v) {
  const prev = view;
  view = v;
  if (v.phase === 'lobby') { lastEv = 0; resultShown = false; renderLobby(); return; }
  if (!prev || prev.phase === 'lobby' || !$('.game')) { buildGame(); lastEv = 0; }
  const maxN = v.events.length ? v.events[v.events.length - 1].n : 0;
  if (maxN < lastEv) lastEv = 0;
  const fresh = lastEv === 0 ? v.events.filter((e) => e.type === 'start') : v.events.filter((e) => e.n > lastEv);
  lastEv = maxN;
  deadline = v.remainingMs != null ? performance.now() + v.remainingMs : null;
  if (v.phase === 'play') resultShown = false;
  if (selected != null && !v.hand.some((c) => c.id === selected)) selected = null;
  if (selected != null && !v.playable.includes(selected) && !v.jumpable.includes(selected)) selected = null;

  captureHandRects();
  renderGame();
  runEvents(fresh, prev);
  if (v.phase === 'play' && v.turn === v.you && (!prev || prev.turn !== v.you || prev.phase !== 'play')) {
    sfx('turn');
    buzz(25);
    announce('Đến lượt bạn');
  }
  if (v.phase === 'over' && !resultShown) {
    resultShown = true;
    setTimeout(showResult, 900);
  }
}

function captureHandRects() {
  handRects.clear();
  document.querySelectorAll('#hand .slot').forEach((s) => handRects.set(Number(s.dataset.id), s.firstElementChild.getBoundingClientRect()));
}

function renderGame() {
  const v = view;
  $('#roomtag').textContent = v.mode === 'solo' ? 'Chơi với bot' : `Phòng ${v.code}`;
  renderOpps();
  // bàn
  $('#top').innerHTML = cardHTML(v.top);
  const cc = $('#curcolor');
  cc.innerHTML = `${suitSvg(v.color, '')} Màu ${COLOR_NAME[v.color]}`;
  cc.style.background = `var(--c-${v.color})`;
  cc.style.color = `var(--ink-${v.color})`;
  cc.querySelector('svg') && Object.assign(cc.querySelector('svg').style, { width: '10px', height: '10px', fill: 'currentColor' });
  $('#glow').style.background = `var(--c-${v.color})`;
  $('#ring').classList.toggle('rev', v.dir < 0);
  const ar = ARENAS[arenaOf(v)];
  applyArena(arenaOf(v));
  $('#beast-emoji').textContent = ar.emoji;
  $('#beast-name').textContent = `${ar.beast} · ${ar.name}`;
  $('#beast').classList.toggle('alert', v.players.some((p) => p.count === 1));
  $('#beast').classList.toggle('rev', v.dir < 0);
  $('#deckcount').textContent = `${v.deckCount} lá`;
  $('#pending').innerHTML = v.pending > 0 ? `<div class="pending" aria-label="Lượt phạt cộng ${v.pending}">+${v.pending}</div>` : '';
  const mustDraw = myTurn() && v.drawn == null && (v.pending > 0 ? !v.playable.length : !v.playable.length);
  $('#deck').classList.toggle('ready', mustDraw);
  $('#deck').setAttribute('aria-label', v.pending > 0 && myTurn() ? `Nhận ${v.pending} lá` : 'Rút bài');
  // tôi
  const mp = meP();
  $('#me-ava').innerHTML = `${esc(mp ? mp.avatar : me.avatar)}${myTurn() ? ringSVG() : ''}`;
  renderActions();
  renderHand();
}

function renderOpps() {
  const v = view;
  const i = v.players.findIndex((p) => p.id === v.you);
  const n = v.players.length;
  const others = [];
  for (let k = 1; k < n; k++) others.push(v.players[(i + k) % n]);
  const arrow = `<span class="dir-arrow ${v.dir < 0 ? 'rev' : ''}" aria-hidden="true">›</span>`;
  $('#opps').innerHTML = others.map((p, k) => {
    const turn = v.phase === 'play' && v.turn === p.id;
    const th = thinking.get(p.id);
    const lift = th != null && turn ? th % Math.max(1, Math.min(p.count, 8)) : -1;
    const fan = Array.from({ length: Math.min(p.count, 8) }, (_, j) => `<i class="${j === lift ? 'lift' : ''}"></i>`).join('');
    const status = p.safe ? '<span class="chip safe">NoU!</span>' : (turn && th != null ? '<span class="chip think">đang chọn…</span>' : '');
    return `${k ? arrow : ''}<div style="position:relative">
      <button class="seat ${turn ? 'turn' : ''} ${p.connected === false ? 'offline' : ''}" data-pid="${p.id}" aria-label="${esc(p.name)}, ${p.count} lá${turn ? ', đang tới lượt' : ''}${p.connected === false ? ', mất kết nối' : ''}. Chạm để ném emoji hoặc giục">
        <div class="ava">${esc(p.avatar)}${turn ? ringSVG() : ''}<span class="cnt ${p.count === 1 ? 'one' : ''}">${p.count}</span></div>
        <div class="nm">${p.bot ? 'Bot · ' : ''}${esc(p.name)}</div>
        <div class="mini-fan" aria-hidden="true">${fan}</div>${status}
      </button>
      ${v.vulnerable === p.id ? `<button class="catch-btn" data-catch="${p.id}" aria-label="Bắt ${esc(p.name)} quên báo NoU">BẮT!</button>` : ''}
    </div>`;
  }).join('');
}

function renderActions() {
  const v = view;
  const box = $('#actions');
  const hint = $('#hint');
  const mp = meP();
  const cnt = v.hand.length;
  const btns = [];
  let h = '';
  hint.classList.remove('mine');
  if (v.phase !== 'play') {
    h = 'Ván đã kết thúc';
  } else if (myTurn()) {
    hint.classList.add('mine');
    if (v.pending > 0) {
      const ways = [];
      if (v.rules.stack) ways.push('chồng +2/+4');
      if (v.rules.reflect) ways.push(`<b>NoU!</b> bằng Đảo chiều ${COLOR_NAME[v.color]}`);
      if (v.canChallenge) ways.push('thách thức');
      h = `Bạn bị <b>+${v.pending}</b>! ${v.playable.length ? 'Đỡ: ' + ways.join(', ') : 'Không có lá đỡ'}`;
      btns.push(`<button class="btn danger" id="a-draw">Nhận +${v.pending}</button>`);
      if (v.canChallenge) btns.push('<button class="btn" id="a-chal">Thách thức</button>');
    } else if (v.drawn != null) {
      h = 'Lá vừa rút đánh được — đánh luôn hoặc bỏ lượt';
      btns.push('<button class="btn" id="a-pass">Bỏ lượt</button>');
    } else if (v.playable.length) {
      h = quickTap ? 'Lượt của bạn — chạm lá sáng để đánh' : 'Lượt của bạn — chạm lá để nhấc, chạm lần nữa hoặc vuốt lên để đánh';
      btns.push('<button class="btn" id="a-draw">Rút bài</button>');
    } else {
      h = 'Không có lá hợp lệ — rút 1 lá';
      btns.push('<button class="btn primary" id="a-draw">Rút bài</button>');
    }
  } else {
    h = `Đang chờ <b>${esc(nameOf(v.turn))}</b>…`;
    if (v.jumpable.length) h = '<b style="color:var(--accent)">Bạn có lá giống hệt — chen ngang ngay!</b>';
    if (v.vulnerable && v.vulnerable !== v.you) h = `<b style="color:var(--danger)">${esc(nameOf(v.vulnerable))} chưa báo NoU — BẮT ngay!</b>`;
  }
  const nouHot = mp && v.phase === 'play' && ((cnt === 1 && !mp.safe) || (cnt === 2 && myTurn() && !mp.armed && v.playable.length > 0));
  const nouDone = mp && (mp.safe || mp.armed);
  btns.push(`<button class="btn nou-btn ${nouHot ? 'hot' : ''}" id="a-nou" ${nouHot ? '' : 'disabled'} aria-label="Báo NoU">${nouDone ? 'NoU ✓' : 'NoU!'}</button>`);
  if (v.vulnerable === v.you) h = '<b style="color:var(--danger)">Còn 1 lá — bấm NoU! ngay kẻo bị bắt!</b>';
  hint.innerHTML = h;
  box.innerHTML = btns.join('');
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on('#a-draw', () => act({ a: 'draw' }));
  on('#a-pass', () => act({ a: 'pass' }));
  on('#a-chal', () => act({ a: 'challenge' }));
  on('#a-nou', () => act({ a: 'nou' }));
}

function renderHand() {
  const v = view;
  const hand = $('#hand');
  const ok = new Set(v.phase === 'play' && myTurn() ? v.playable : []);
  const jump = new Set(v.phase === 'play' && !myTurn() ? v.jumpable : []);
  const existing = new Map([...hand.children].map((el) => [Number(el.dataset.id), el]));
  const order = [];
  for (const c of sortHand(v.hand)) {
    let slot = existing.get(c.id);
    if (slot) existing.delete(c.id);
    else {
      slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.id = c.id;
      slot.innerHTML = `<button class="hc">${cardHTML(c)}</button>`;
      bindCard(slot.firstElementChild, c.id);
      if (lastEv && handRects.size) slot.firstElementChild.classList.add('new');
    }
    const b = slot.firstElementChild;
    const state = selected === c.id ? 'sel' : ok.has(c.id) ? 'ok' : jump.has(c.id) ? 'jump' : myTurn() ? 'dim' : '';
    b.classList.remove('sel', 'ok', 'jump', 'dim');
    if (state) b.classList.add(state);
    if (state === 'jump' && selected !== c.id) b.classList.add('jump');
    const playable = ok.has(c.id) || jump.has(c.id);
    b.setAttribute('aria-label', `${cardLabel(c)}${playable ? (jump.has(c.id) ? ', chen ngang được' : ', đánh được') : ''}`);
    b.setAttribute('aria-disabled', String(!playable));
    let tip = b.querySelector('.tip');
    const tipText = selected === c.id ? (quickTap ? '' : 'Chạm để đánh') : jump.has(c.id) ? 'Chen!' : '';
    if (tipText && !tip) { tip = document.createElement('span'); tip.className = 'tip'; b.appendChild(tip); }
    if (tip) { if (tipText) tip.textContent = tipText; else tip.remove(); }
    order.push(slot);
  }
  existing.forEach((el) => el.remove());
  order.forEach((s) => hand.appendChild(s));
  layoutHand();
}

function layoutHand() {
  const hand = $('#hand');
  const n = hand.children.length;
  if (!n) return;
  const cw = hand.firstElementChild.firstElementChild.getBoundingClientRect().width || 80;
  const W = hand.clientWidth - 8;
  let ov = n > 1 ? (W - n * cw) / (n - 1) : 0;
  ov = Math.max(-cw * 0.74, Math.min(-4, ov));
  hand.style.setProperty('--overlap', ov + 'px');
  const step = Math.min(5, 48 / n);
  [...hand.children].forEach((slot, i) => {
    const off = i - (n - 1) / 2;
    slot.style.transform = REDUCED ? '' : `rotate(${off * step}deg) translateY(${Math.abs(off) * Math.abs(off) * step * 0.18}px)`;
  });
}
addEventListener('resize', () => { if ($('#hand')) layoutHand(); });

function bindCard(btn, id) {
  let sx = 0;
  let sy = 0;
  let drag = false;
  let down = false;
  btn.addEventListener('pointerdown', (e) => {
    down = true; drag = false; sx = e.clientX; sy = e.clientY;
    try { btn.setPointerCapture(e.pointerId); } catch { /* noop */ }
  });
  btn.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    if (!drag && dy < -12 && Math.abs(dy) > Math.abs(dx)) { drag = true; btn.classList.add('dragging'); }
    if (drag) btn.style.transform = `perspective(600px) translate(${dx}px, ${Math.min(0, dy)}px) rotateZ(${dx / 12}deg) rotateX(${Math.min(30, -dy / 5)}deg) scale(1.08)`;
  });
  const end = (e, cancel) => {
    if (!down) return;
    down = false;
    const dy = e.clientY - sy;
    btn.classList.remove('dragging');
    btn.style.transform = '';
    if (cancel) return;
    if (drag) { if (dy < -70) attemptPlay(id, true); else if (isPlayableId(id)) select(id); }
    else onTap(id);
  };
  btn.addEventListener('pointerup', (e) => end(e, false));
  btn.addEventListener('pointercancel', (e) => end(e, true));
  btn.addEventListener('click', (e) => { if (e.detail === 0) onTap(id); }); // bàn phím
}

const isPlayableId = (id) => view && view.phase === 'play' && (myTurn() ? view.playable.includes(id) : view.jumpable.includes(id));

function onTap(id) {
  sound.unlock();
  if (!isPlayableId(id)) {
    const b = $(`#hand .slot[data-id="${id}"] .hc`);
    if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
    sfx('error');
    if (!myTurn()) toast(`Chưa tới lượt bạn — đang chờ ${nameOf(view.turn)}`);
    else if (view.pending > 0) toast('Đang bị phạt: chỉ đỡ được bằng +2/+4 hoặc Đảo chiều cùng màu');
    else if (view.drawn != null) toast('Chỉ đánh được lá vừa rút');
    else toast('Lá này không cùng màu hoặc cùng số');
    return;
  }
  if (quickTap || selected === id || !myTurn()) attemptPlay(id);
  else select(id);
}

function select(id) {
  if (selected === id) return;
  selected = id;
  renderHand();
  const idx = sortHand(view.hand).findIndex((c) => c.id === id);
  room && room.sendFx({ k: 'hover', idx, on: true });
}

async function attemptPlay(id) {
  if (!isPlayableId(id)) { onTap(id); return; }
  const card = view.hand.find((c) => c.id === id);
  const a = { a: 'play', cardId: id };
  if (card.c === 'w') {
    const c = await pickColor();
    if (!c) return;
    a.color = c;
  }
  if (card.v === '7' && view.rules.sevenZero) {
    const t = await pickTarget();
    if (!t) return;
    a.target = t;
  }
  selected = null;
  room && room.sendFx({ k: 'hover', on: false });
  act(a);
}

// ===================== Hiệu ứng theo sự kiện =====================
function runEvents(evs) {
  evs.forEach((e, i) => setTimeout(() => animateEvent(e), i * 160));
  for (const e of evs) { const t = eventText(e); if (t) { logItems.push({ text: t }); announce(t); } }
  if (logItems.length > 120) logItems.splice(0, logItems.length - 120);
  refreshLog();
}

function rectOfSeat(pid) { const a = anchorOf(pid); return a ? a.getBoundingClientRect() : null; }

function animateEvent(e) {
  if (!view || !$('.game')) return;
  const you = view.you;
  const top = $('#top .card');
  switch (e.type) {
    case 'play': {
      const src = e.pid === you ? handRects.get(e.card.id) || $('#me-ava').getBoundingClientRect() : rectOfSeat(e.pid);
      if (top && view.top && view.top.id === e.card.id) {
        top.style.visibility = 'hidden';
        flyCard(cardHTML(e.card), src, top.getBoundingClientRect(), { spin: e.pid === you ? 360 : -360, flip: e.pid !== you, duration: 600 }).then(() => {
          top.style.visibility = '';
          const t = $('#top .card');
          if (t && !REDUCED) t.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
        });
      } else if (top) flyCard(cardHTML(e.card), src, top.getBoundingClientRect(), { spin: 360, flip: e.pid !== you });
      sfx('play');
      if (e.jump) { stamp('CHEN NGANG!', N(e.pid), 'var(--accent)'); sfx('jump'); }
      if (e.reflect) { stamp('NoU!', `${N(e.pid)} dội ngược +${view.pending || ''}`, 'var(--ok)'); sfx('nou'); }
      if (e.card.c === 'w' && !e.reflect) bubble(e.pid, `Đổi sang ${COLOR_NAME[e.color]}`);
      break;
    }
    case 'skip':
      bubble(e.pid, 'Mất lượt!');
      shakeSeat(e.pid);
      if (e.pid === you) { flash(); buzz(60); }
      break;
    case 'reverse':
      if (!e.reflect) { bubble(e.pid, 'Đảo chiều!'); sfx('reverse'); }
      beastReact('spin');
      break;
    case 'attack':
      setTimeout(() => {
        bubble(e.target, `+${e.amount}!`);
        shakeSeat(e.target);
        sfx('attack');
        if (e.amount >= 4) beastReact('roar');
        if (e.target === you) { flash(); buzz([60, 40, 120]); if (e.amount >= 4) stamp(`+${e.amount}`, 'Đỡ hoặc nhận?', 'var(--danger)'); }
      }, 300);
      break;
    case 'draw': {
      const deck = $('#deck').getBoundingClientRect();
      const n = Math.min(e.count, 8);
      if (e.pid === you && e.cards) {
        e.cards.slice(0, 8).forEach((c, k) => {
          const b = $(`#hand .slot[data-id="${c.id}"] .hc`);
          if (!b) return;
          b.classList.add('incoming');
          flyCard(cardHTML(c), deck, b.getBoundingClientRect(), { delay: k * 110, spin: 8, flip: true, lift: 30 }).then(() => b.classList.remove('incoming'));
        });
      } else {
        const to = rectOfSeat(e.pid);
        if (to) for (let k = 0; k < n; k++) flyCard(BACK, deck, { left: to.left + to.width / 2 - 20, top: to.top, width: 40, height: 59 }, { delay: k * 80, spin: 20, lift: 30 });
      }
      sfx('draw');
      if (e.penalty) bubble(e.pid, `Nhận ${e.count} lá`);
      break;
    }
    case 'pass': bubble(e.pid, 'Bỏ lượt'); break;
    case 'nou':
      bubble(e.pid, e.armed ? 'Sẵn sàng NoU!' : 'NoU!', 'nou');
      sfx('nou');
      break;
    case 'caught':
      stamp('BẮT ĐƯỢC!', `${N(e.pid)} bắt ${N(e.target)} · +2`, 'var(--danger)');
      shakeSeat(e.target);
      sfx('caught');
      beastReact('roar');
      if (e.target === you) { flash(); buzz([100, 50, 100]); }
      if (e.pid === you) confettiSmall();
      break;
    case 'challenge':
      stamp(e.win ? 'Thách thức đúng!' : 'Thách thức sai!', e.win ? `${N(e.target)} rút 4` : `${N(e.pid)} rút 6`, e.win ? 'var(--ok)' : 'var(--danger)');
      shakeSeat(e.loser);
      sfx(e.win ? 'nou' : 'caught');
      break;
    case 'swap': stamp('ĐỔI BÀI!', `${N(e.pid)} ⇄ ${N(e.target)}`, 'var(--accent)'); sfx('reverse'); break;
    case 'rotate': stamp('CHUYỀN BÀI!', 'Cả bàn đổi tay', 'var(--accent)'); sfx('reverse'); break;
    case 'reshuffle': toast('Xáo lại nọc bài'); break;
    case 'win': beastReact('cheer'); break;
    case 'start': stamp('Bắt đầu!', `${N(e.pid)} đi trước`, 'var(--accent)'); break;
    default: break;
  }
}

function confettiSmall() {
  const a = $('#me-ava');
  if (!a || REDUCED) return;
  const { x, y } = centerOf(a);
  for (let i = 0; i < 18; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.background = `var(--c-${COLORS[i % 4]})`;
    fxLayer.appendChild(el);
    const ang = Math.random() * Math.PI * 2;
    const d = 60 + Math.random() * 80;
    el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + Math.cos(ang) * d}px,${y + Math.sin(ang) * d}px) rotate(400deg)`, opacity: 0 }], { duration: 800, easing: 'ease-out' }).finished.then(() => el.remove());
  }
}

function eventText(e) {
  switch (e.type) {
    case 'start': return `Ván mới — ${N(e.pid)} đi trước`;
    case 'play': return `${N(e.pid)} ${e.jump ? 'chen ngang, ' : ''}đánh ${cardLabel(e.card)}${e.card.c === 'w' ? ` → ${COLOR_NAME[e.color]}` : ''}${e.reflect ? ' — NoU! dội ngược' : ''}`;
    case 'draw': return e.penalty ? `${N(e.pid)} nhận ${e.count} lá phạt` : `${N(e.pid)} rút ${e.count} lá`;
    case 'skip': return `${N(e.pid)} mất lượt`;
    case 'reverse': return e.reflect ? '' : 'Đảo chiều vòng chơi';
    case 'attack': return `${N(e.target)} đang bị +${e.amount}`;
    case 'pass': return `${N(e.pid)} bỏ lượt`;
    case 'nou': return e.armed ? `${N(e.pid)} sẵn sàng NoU!` : `${N(e.pid)} hô NoU!`;
    case 'caught': return `${N(e.pid)} bắt ${N(e.target)} quên báo NoU — rút 2`;
    case 'challenge': return e.win ? `${N(e.pid)} thách thức đúng — ${N(e.target)} rút 4` : `${N(e.pid)} thách thức sai — rút 6`;
    case 'swap': return `${N(e.pid)} đổi bài với ${N(e.target)}`;
    case 'rotate': return 'Cả bàn chuyền bài';
    case 'reshuffle': return 'Xáo lại nọc bài';
    case 'win': return `${N(e.pid)} thắng ván (+${e.points} điểm)`;
    default: return '';
  }
}

// ===================== Tương tác xã hội =====================
function onFx(f) {
  if (!view) return;
  switch (f.k) {
    case 'toast': toast(f.text); break;
    case 'timeout':
      if (f.pid === view.you) toast('Hết giờ — đã tự động rút bài', true);
      else bubble(f.pid, 'Hết giờ!');
      break;
    case 'emoji':
      if (!$('.game')) break;
      throwEmoji(f.from, f.to || null, f.e);
      break;
    case 'poke':
      if (!$('.game')) break;
      shakeSeat(f.to);
      bubble(f.to, `${N(f.from)} giục!`);
      if (f.to === view.you) { flash(true); buzz([80, 60, 80]); sfx('poke'); toast(`${nameOf(f.from)} đang giục bạn!`); }
      break;
    case 'chat':
      if ($('.game')) bubble(f.from, f.text);
      logItems.push({ text: `${N(f.from)}: ${f.text}`, chat: true });
      refreshLog();
      sfx('pop');
      break;
    case 'hover':
      if (f.from === view.you) break;
      if (f.on) thinking.set(f.from, f.idx); else thinking.delete(f.from);
      if ($('.game') && view.phase !== 'lobby') renderOpps();
      break;
    default: break;
  }
}

function cool(key, ms) {
  const now = Date.now();
  if ((cooldown.get(key) || 0) > now) return false;
  cooldown.set(key, now + ms);
  return true;
}

function openEmojiPop(anchor, targetPid) {
  closeOverlay();
  const target = targetPid ? playerOf(targetPid) : null;
  const pop = document.createElement('div');
  pop.className = 'popover';
  pop.setAttribute('role', 'dialog');
  pop.innerHTML = `<div class="ttl">${target ? `Ném vào ${esc(target.name)}` : 'Thả cảm xúc'}</div>
    <div class="emojis">${EMOJIS.map((e) => `<button data-e="${e}" aria-label="${e}">${e}</button>`).join('')}</div>
    ${target ? `<button class="btn" id="poke" ${view.turn === targetPid ? '' : 'disabled'}>👉 Giục ${esc(target.name)}</button>` : ''}`;
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  const left = Math.min(innerWidth - 246, Math.max(10, r.left + r.width / 2 - 118));
  const below = r.bottom + 8 + pop.offsetHeight < innerHeight;
  pop.style.left = left + 'px';
  pop.style.top = (below ? r.bottom + 8 : r.top - pop.offsetHeight - 8) + 'px';
  pop.querySelector('button').focus();
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]');
    if (b && cool('emoji', 600)) { room.sendFx({ k: 'emoji', e: b.dataset.e, to: targetPid || undefined }); pop.remove(); }
    if (e.target.closest('#poke')) {
      if (cool('poke', 4000)) room.sendFx({ k: 'poke', to: targetPid });
      else toast('Từ từ nào, vừa giục xong');
      pop.remove();
    }
  });
  setTimeout(() => document.addEventListener('pointerdown', function off(ev) {
    if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('pointerdown', off); }
  }), 0);
}

function openChat() {
  const o = overlay(`<h2>Chat nhanh</h2><div class="quick">${QUICK.map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form id="chatf" class="row" style="margin-top:12px"><input class="input" id="chati" maxlength="60" placeholder="Tự gõ…" autocomplete="off"><button class="btn primary" style="flex:0 0 auto">Gửi</button></form>`);
  const send = (text) => {
    text = text.trim();
    if (!text || !cool('chat', 800)) return;
    room.sendFx({ k: 'chat', text });
    o.remove();
  };
  o.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) send(b.dataset.q); });
  $('#chatf', o).addEventListener('submit', (e) => { e.preventDefault(); send($('#chati', o).value); });
}

function openLog() {
  closeOverlay();
  const p = document.createElement('aside');
  p.className = 'log';
  p.setAttribute('aria-label', 'Nhật ký ván');
  p.innerHTML = '<div class="row" style="margin-bottom:10px"><h2 style="margin:0;font-size:18px">Nhật ký ván</h2><button class="btn icon ghost" id="logx" aria-label="Đóng" style="flex:0 0 auto">✕</button></div><ol id="logl"></ol>';
  document.body.appendChild(p);
  $('#logx').onclick = () => p.remove();
  refreshLog();
}
function refreshLog() {
  const l = $('#logl');
  if (!l) return;
  l.innerHTML = logItems.slice().reverse().map((x) => `<li class="${x.chat ? 'chat' : ''}">${esc(x.text)}</li>`).join('');
}

// ===================== Kết thúc ván =====================
function showResult() {
  const v = view;
  if (!v || v.phase !== 'over') return;
  const w = playerOf(v.winner);
  const iWon = v.winner === v.you;
  sfx(iWon ? 'win' : 'lose');
  if (iWon) confetti();
  const rows = v.players.slice().sort((a, b) => (v.scores[b.id] || 0) - (v.scores[a.id] || 0)).map((p) => `<tr>
    <td>${esc(p.avatar)} ${esc(p.name)}${p.id === v.you ? ' (bạn)' : ''}</td>
    <td><div class="left-cards">${(p.hand || []).map(cardHTML).join('') || (p.id === v.winner ? '<b style="color:var(--ok)">Hết bài</b>' : '')}</div></td>
    <td class="num"><b>${v.scores[p.id] || 0}</b></td></tr>`).join('');
  const o = overlay(`<div class="result"><div class="big-ava" aria-hidden="true">${esc(w ? w.avatar : '')}</div>
    <h2>${iWon ? 'Bạn thắng!' : `${esc(w ? w.name : '')} thắng!`}</h2>
    <p style="text-align:center;margin:0;color:var(--text-dim)">+${v.roundPoints} điểm từ bài còn lại của mọi người</p>
    <table><thead><tr><th>Người chơi</th><th>Bài còn lại</th><th class="num">Tổng</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="stack">${v.isHost ? '<button class="btn primary big" id="again">Chơi ván mới</button><button class="btn" id="lobby">Về sảnh</button>' : '<p style="text-align:center;color:var(--text-dim)">Chờ chủ phòng mở ván mới…</p>'}
    <button class="btn ghost" id="quit">${v.isHost ? 'Đóng phòng' : 'Rời phòng'}</button></div></div>`, { dismiss: false });
  const ag = $('#again', o);
  if (ag) ag.onclick = () => { o.remove(); room.nextRound(); };
  const lb = $('#lobby', o);
  if (lb) lb.onclick = () => { o.remove(); room.toLobby(); };
  $('#quit', o).onclick = () => { o.remove(); leaveRoom(); };
}

// ===================== Đồng hồ lượt =====================
function frame() {
  requestAnimationFrame(frame);
  if (!view || view.phase !== 'play' || deadline == null) return;
  const total = (view.rules.turnSeconds || 1) * 1000;
  const left = Math.max(0, deadline - performance.now());
  const frac = left / total;
  document.querySelectorAll('.ring').forEach((r) => {
    const fg = r.querySelector('.fg');
    fg.setAttribute('stroke-dashoffset', String(100 * (1 - frac)));
    r.classList.toggle('low', left < 5000);
  });
  if (myTurn() && left < 5000 && left > 0) {
    const s = Math.ceil(left / 1000);
    if (s !== lastTick) { lastTick = s; sfx('tick'); if (s === 3) buzz(20); }
  }
}
requestAnimationFrame(frame);

// ===================== Phím tắt =====================
document.addEventListener('keydown', (e) => {
  if (!view || view.phase !== 'play' || e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape') { closeOverlay(); if (selected != null) { selected = null; renderHand(); room.sendFx({ k: 'hover', on: false }); } return; }
  if (document.querySelector('.overlay')) return;
  const k = e.key.toLowerCase();
  if (k === 'd' && canDraw()) act({ a: 'draw' });
  else if (k === 'n') act({ a: 'nou' });
  else if (k === 'b' && view.vulnerable && view.vulnerable !== view.you) act({ a: 'catch', target: view.vulnerable });
  else if (k === 'p' && myTurn() && view.drawn != null) act({ a: 'pass' });
  else if (k === 'c' && view.canChallenge) act({ a: 'challenge' });
});
document.addEventListener('pointerdown', () => sound.unlock(), { once: true });

// ===================== Khởi động =====================
(function boot() {
  const code = normalizeCode(params.get('room'));
  if (code && params.get('host') === '1') {
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem('nou-host-' + code) || 'null'); } catch { snap = null; }
    if (snap) { startHost(snap.mode || NET, code, snap); return; }
  }
  renderHome();
})();
