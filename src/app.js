// NoU — giao diện. Chủ phòng chạy HostRoom (giữ luật), người khác chạy ClientRoom.
import { COLORS, COLOR_NAME, cardLabel, cardPoints, cardOwner } from './engine.js';
import { HostRoom, ClientRoom } from './room.js';
import { openHost, openClient, makeCode, normalizeCode, hasCloud } from './net.js';
import { sound, sfx, buzz, music, bgm } from './sound.js';
import { beastSVG } from './beasts.js';
import { icon } from './icons.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const fxLayer = $('#fx-layer');
const params = new URLSearchParams(location.search);
// local: nhiều tab cùng máy (test) · cloud: qua Supabase Realtime (mặc định khi có cấu hình) · peer: WebRTC P2P
const NET = params.get('net') === 'local' ? 'local' : params.get('net') !== 'peer' && hasCloud() ? 'cloud' : 'peer';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Avatar = vòng tròn màu kiểu đồng xu poker (c0…c11) + chữ cái đầu tên; màu khai báo ở styles.css (--av-N)
const AVATARS = Array.from({ length: 12 }, (_, i) => 'c' + i);
const avKey = (a) => (/^c\d{1,2}$/.test(a || '') && Number(a.slice(1)) < 12 ? a : 'c0');
const initial = (name) => esc((String(name || '?').trim()[0] || '?').toUpperCase());
const chip = (p, cls = '') => `<span class="chip-av ${cls}" style="--chip:var(--av-${avKey(p && p.avatar).slice(1)})" aria-hidden="true">${initial(p && p.name)}</span>`;
const EMOJIS = ['🍅', '❤️', '💣', '😂', '😱', '👏', '🔥', '🧊'];
const QUICK = ['Nhanh lên!', 'Đợi đấy!', 'Hay đấy!', 'Ối giời ơi', 'Xin lỗi nha', 'Cứu tôi với', 'Chơi đẹp nào', 'GG!'];
const RULES = [
  ['stack', 'Cộng dồn', '+2 chồng +2; +4 và +10 chồng lên tất cả — người cuối nhận tổng'],
  ['multi', 'Đánh nhiều lá giống hệt', 'Đánh 2+ lá cùng màu cùng số/chức năng một lúc (2 lá +2 = +4). Nhiều lá +4/+10 thì chọn 1 màu. 2 lá Đảo chiều cùng màu: được đánh tiếp'],
  ['plus10', 'Lá +10', 'Thêm 2 lá +10 (đổi màu) mỗi bộ bài'],
  ['reflect', 'NoU! phản đòn', 'Bị +2/+4: đánh Đảo chiều cùng màu để dội ngược lượt phạt'],
  ['jumpIn', 'Chen ngang', 'Có lá giống hệt lá trên bàn thì đánh ngay, kể cả chưa tới lượt'],
  ['challenge', 'Thách thức +4', 'Nghi người đánh +4 còn lá đúng màu? Thách! Đúng: họ rút 4, sai: bạn rút 6'],
  ['zeroSwap', 'Lá 0 đổi bài', 'Đánh lá 0: chọn 1 người để đổi cả tay bài với họ'],
  ['drawUntil', 'Rút tới khi đánh được', 'Không có lá hợp lệ thì rút liên tục tới khi có'],
];

export const ARENAS = {
  forest: { name: 'Rừng Ngọc', beast: 'Bạch Hổ', emoji: '🐯', particle: '🍃', desc: 'Lá rơi, sương xanh' },
  volcano: { name: 'Núi Lửa', beast: 'Hỏa Long', emoji: '🐲', particle: '✦', desc: 'Than hồng bay lên' },
  ocean: { name: 'Vực Thẳm', beast: 'Thủy Quái', emoji: '🦑', particle: '○', desc: 'Bong bóng dưới đáy biển' },
  sky: { name: 'Thiên Không', beast: 'Kim Ưng', emoji: '🦅', particle: '✧', desc: 'Sao trời và mây vàng' },
  noel: { name: 'Đêm Giáng Sinh', beast: 'Tuần Lộc', emoji: '🦌', particle: '❄', desc: 'Tuyết rơi, chuông leng keng' },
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
  avatar: avKey(localStorage.getItem('nou-avatar') || AVATARS[Math.floor(Math.random() * AVATARS.length)]),
};
let quickTap = localStorage.getItem('nou-quick') === '1';
let room = null;
let view = null;
let lastEv = 0;
let sel = []; // các lá đang nhấc (lá đầu = lá dẫn)
let deadline = null;
let resultShown = false;
let lastTick = 0;
const handRects = new Map();
const newIds = new Set(); // lá mới đang chờ hiện (đang bay hoặc chờ hiện dần)
const bornNow = new Set(); // lá vừa tạo trong lần vẽ hiện tại
let flipPending = false;
const thinking = new Map();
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
  else if (c.v === 'd10') { center = `<span class="d4 d10">${ICON.wheel}<b>+10</b></span>`; corner = '+10'; }
  else { center = `<span class="d4">${ICON.wheel}<b>+4</b></span>`; corner = '+4'; }
  const s = suitSvg(c.c);
  return `<div class="card col-${c.c}" data-v="${c.v}"><span class="cn tl">${corner}${s}</span><span class="band"><span class="gl">${center}</span></span><span class="cn br">${corner}${s}</span></div>`;
}
const BACK = '<div class="card back"><span class="bk"><span>NoU</span></span></div>';
const BRAND = '<div class="brand"><span class="brand-fan" aria-hidden="true"><i></i><i></i><i></i><i></i></span><h1 class="logo">NoU</h1></div>';
const ringSVG = () => '<svg class="ring" viewBox="0 0 60 60" aria-hidden="true"><circle class="bg" cx="30" cy="30" r="27"/><circle class="fg" cx="30" cy="30" r="27" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"/></svg>';

const ORDER_C = { r: 0, y: 1, g: 2, b: 3, w: 4 };
const ORDER_V = (v) => (isNum(v) ? Number(v) : { skip: 10, rev: 11, d2: 12, wild: 13, d4: 14, d10: 15 }[v]);
const sortHand = (h) => h.slice().sort((a, b) => ORDER_C[a.c] - ORDER_C[b.c] || ORDER_V(a.v) - ORDER_V(b.v) || a.id - b.id);

// ===================== Tiện ích UI =====================
function toast(text, err = false) {
  const wrap = $('#toasts');
  // cùng nội dung đang hiện → làm mới cái cũ thay vì xếp chồng
  const same = [...wrap.children].find((t) => t.textContent === text);
  if (same) {
    clearTimeout(same._t);
    same._t = setTimeout(() => same.remove(), 2800);
    if (!REDUCED) same.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 180 });
    return;
  }
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = text;
  wrap.appendChild(el);
  while (wrap.children.length > 3) wrap.firstChild.remove();
  el._t = setTimeout(() => el.remove(), 2800);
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
    // không đổi opacity: opacity < 1 làm trình duyệt "dẹt" 3D → lộ mặt bài khi đang lật
    { transform: T(fx, fy, s0, 0, ry0) },
    { transform: T(mx, my, 1.25, spin / 2, ry0 / 2), offset: 0.5 },
    { transform: T(to.left, to.top, 1, spin, 0) },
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

function closeOverlay() { document.querySelectorAll('.overlay, .popover').forEach((e) => e.remove()); }

function overlay(html, { dismiss = true } = {}) {
  closeOverlay();
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${dismiss ? `<button type="button" class="btn icon ghost sheet-x" aria-label="Đóng">${icon('x')}</button>` : ''}${html}</div>`;
  if (dismiss) o.dataset.dismiss = '1';
  document.body.appendChild(o);
  if (dismiss) o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('.sheet-x')) o.remove(); });
  const f = o.querySelector('.sheet > :not(.sheet-x) button, .sheet input, .sheet-x');
  if (f) f.focus();
  return o;
}

function pickColor(n = 1) {
  return new Promise((resolve) => {
    const o = overlay(`<h2>${n > 1 ? `Chọn 1 màu cho ${n} lá` : 'Chọn màu tiếp theo'}</h2><div class="color-pick">${COLORS.map((c) => `<button class="cp-${c}" data-c="${c}">${suitSvg(c, '')}${COLOR_NAME[c]}</button>`).join('')}</div>
      <p class="note">Gợi ý: chọn màu bạn đang có nhiều nhất.</p>`);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) { o.remove(); resolve(b.dataset.c); } else if (e.target === o || e.target.closest('.sheet-x')) resolve(null);
    });
  });
}

function pickTarget() {
  return new Promise((resolve) => {
    const others = view.players.filter((p) => p.id !== view.you);
    const o = overlay(`<h2>Đổi cả tay bài với ai?</h2><div class="target-pick">${others.map((p) => `<button data-t="${p.id}">${chip(p)}<span class="grow">${esc(p.name)}</span><b>${p.count} lá</b></button>`).join('')}</div>
      <p class="note">Bạn sẽ nhận toàn bộ bài của người đó, họ nhận bài của bạn.</p>`);
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) { o.remove(); resolve(b.dataset.t); } else if (e.target === o || e.target.closest('.sheet-x')) resolve(null);
    });
  });
}

// ===================== Màn hình chào =====================
// Nút bật/tắt nhạc nền (dùng ở màn chào, sảnh và bàn chơi)
const musicBtn = (id) => `<button class="btn icon ghost ${music.on ? '' : 'off'}" id="${id}" aria-pressed="${music.on}" aria-label="Nhạc nền">${icon('music_notes')}</button>`;
function bindMusicBtn(id) {
  const b = $('#' + id);
  if (!b) return;
  b.onclick = () => {
    sound.unlock();
    const on = music.toggle();
    if (on) bgm.ensure(view && view.phase === 'play' ? 'game' : 'home');
    b.classList.toggle('off', !on);
    b.setAttribute('aria-pressed', String(on));
    toast(on ? 'Đã bật nhạc nền' : 'Đã tắt nhạc nền');
  };
}

function saveMe() {
  localStorage.setItem('nou-name', me.name);
  localStorage.setItem('nou-avatar', me.avatar);
}

function renderHome(err = '') {
  closeOverlay();
  view = null;
  const roomParam = normalizeCode(params.get('room'));
  app.innerHTML = `<section class="screen"><div class="screen-tools">${musicBtn('m-home')}</div><div class="panel">
    ${BRAND}
    <p class="tagline">Game bài đổi màu — tạo phòng, gửi mã, chơi ngay.</p>
    <div class="card-box"><div class="field"><label for="nm">Tên của bạn</label>
      <input id="nm" class="input" maxlength="16" value="${esc(me.name)}" placeholder="Nhập tên" autocomplete="nickname"></div>
    <div class="field" style="margin-bottom:0"><label id="avl">Màu của bạn</label>
      <div class="avatars" role="group" aria-labelledby="avl">${AVATARS.map((a, i) => `<button type="button" data-av="${a}" aria-pressed="${a === me.avatar}" aria-label="Màu ${i + 1}">${chip({ avatar: a, name: me.name || '?' })}</button>`).join('')}</div></div></div>
    <div class="card-box"><div class="stack">
      ${roomParam ? `<button class="btn primary big" id="join-direct">Vào phòng ${roomParam}</button><div class="divider">hoặc</div>` : ''}
      <button class="btn ${roomParam ? '' : 'primary'} big" id="create">Tạo phòng mới</button>
      <div class="row"><input id="code" class="input code grow" maxlength="4" placeholder="MÃ" aria-label="Mã phòng 4 ký tự" autocomplete="off"><button class="btn" id="join">Vào phòng</button></div>
      <button class="btn ghost" id="solo">${icon('robot')} Chơi một mình với bot</button>
    </div></div>
    <p class="err" id="err" role="alert">${esc(err)}</p>
    <details class="howto"><summary>${icon('question')} Cách chơi NoU</summary><ul>
      <li>Đánh lá <b>cùng màu</b> hoặc <b>cùng số/biểu tượng</b> với lá trên bàn. Lá Đổi màu đánh lúc nào cũng được.</li>
      <li>Hết bài trước là thắng; điểm = tổng bài còn lại của người khác.</li>
      <li>Còn 1 lá phải bấm <b>NoU!</b> — ai bấm <b>BẮT!</b> trước thì bạn rút 2.</li>
      <li><b>Phản đòn NoU!</b>: bị +2/+4 thì đánh Đảo chiều cùng màu để dội lại.</li>
      <li><b>Chen ngang</b>: có lá giống hệt lá trên bàn thì đánh ngay dù chưa tới lượt.</li>
      <li>Lá <b>0</b>: chọn 1 người để đổi cả tay bài. Nhiều lá giống hệt có thể đánh cùng lúc.</li>
      <li>Chạm ảnh đại diện của người khác để ném cảm xúc hoặc giục họ.</li>
    </ul></details>
  </div></section>`;
  bindMusicBtn('m-home');
  const nm = $('#nm');
  nm.addEventListener('input', () => {
    me.name = nm.value.trim();
    app.querySelectorAll('[data-av] .chip-av').forEach((c) => { c.innerHTML = initial(me.name || '?'); });
  });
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
  app.innerHTML = `<section class="screen"><div class="panel" style="text-align:center">${BRAND}<p>${esc(text)}</p><p class="hint" id="busy-st" role="status" aria-live="polite"></p></div></section>`;
}
function busyStatus(text) { const el = $('#busy-st'); if (el) el.textContent = text; }

// Giữ màn hình chủ phòng luôn sáng: màn hình tắt → trình duyệt dừng trang → bạn bè không vào được
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (room && room.isHost && room.mode !== 'solo') keepAwake(true); });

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
  if (mode !== 'solo') { history.replaceState(null, '', `?room=${code}&host=1${NET === 'local' ? '&net=local' : ''}`); keepAwake(true); }
  else { room.addBot(); room.addBot(); room.addBot(); room.start(); }
}

async function joinRoom(raw) {
  const code = normalizeCode(raw);
  if (code.length !== 4) { $('#err').textContent = 'Mã phòng gồm 4 ký tự'; return; }
  saveMe();
  busy(`Đang vào phòng ${code}…`);
  const r = new ClientRoom({ connect: () => openClient(code, NET, busyStatus), code, mode: NET, me: { ...me }, listener });
  room = r;
  try { await r.open(); }
  catch (e) { room = null; renderHome(e.message); return; }
  history.replaceState(null, '', `?room=${code}${NET === 'local' ? '&net=local' : ''}`);
}

function leaveRoom() {
  if (!room) return;
  if (room.isHost && room.mode !== 'solo' && !confirm('Đóng phòng? Mọi người trong phòng sẽ bị thoát.')) return;
  room.leave();
  keepAwake(false);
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
  bgm.setMode('home');
  app.innerHTML = `<section class="screen"><div class="screen-tools">${musicBtn('m-lobby')}</div><div class="panel">
    <div class="card-box room-code"><span class="label">Mã phòng — gửi cho bạn bè</span><div class="code" aria-label="Mã phòng ${v.code.split('').join(' ')}">${v.code}</div>
      <div class="row"><button class="btn grow" id="copy">${icon('copy')} Sao chép link</button>${navigator.share ? `<button class="btn grow" id="share">${icon('share_network')} Chia sẻ</button>` : ''}</div>${host && NET !== 'local' ? '<p class="hint">Giữ NoU mở trên màn hình đến khi mọi người vào xong — đóng hoặc chuyển app lâu thì bạn bè không vào được.</p>' : ''}</div>
    <div class="card-box"><h3 class="section-title"><span>Người chơi · ${v.seats.length}/8</span>${host ? `<button class="btn" id="addbot" ${v.seats.length >= 8 ? 'disabled' : ''}>${icon('plus')} Bot</button>` : ''}</h3>
    <ul class="seat-list" aria-label="Người chơi">${v.seats.map((s) => `<li>${chip(s, 'sm')}<span class="nm">${esc(s.name)}${s.id === v.you ? ' (bạn)' : ''}</span>
      ${s.host ? `<span class="tag host">${icon('crown')} Chủ</span>` : ''}${s.bot ? `<span class="tag">${icon('robot')} Bot</span>` : ''}${!s.connected ? `<span class="tag off">${icon('wifi_slash')} Mất mạng</span>` : ''}
      ${hasScores ? `<span class="tag">${v.scores[s.id] || 0} đ</span>` : ''}
      ${host && !s.host ? `<button class="btn icon ghost" data-kick="${s.id}" aria-label="Mời ${esc(s.name)} ra">${icon('x')}</button>` : ''}</li>`).join('')}</ul></div>
    <div class="card-box"><h3 class="section-title"><span>Sân đấu</span>${host ? '' : '<span class="tag">chủ phòng chọn</span>'}</h3>
    <div class="arena-pick" role="radiogroup" aria-label="Sân đấu">${Object.entries(ARENAS).map(([k, a]) => `<button class="arena-card" data-arena="${k}" role="radio" aria-checked="${arenaOf(v) === k}" ${host ? '' : 'disabled'}>
      <span class="ae">${beastSVG(k)}</span><b>${a.name}</b><span>${a.beast} · ${a.desc}</span></button>`).join('')}</div></div>
    <div class="card-box"><h3 class="section-title"><span>Luật chơi</span>${host ? '' : '<span class="tag">chủ phòng chỉnh</span>'}</h3>
    <div class="rules">${RULES.map(([k, t, d]) => `<label class="rule"><input type="checkbox" data-rule="${k}" ${v.rules[k] ? 'checked' : ''} ${host ? '' : 'disabled'}><div><b>${t}</b><span>${d}</span></div></label>`).join('')}
      <label class="rule"><div class="grow"><b>Thời gian mỗi lượt</b></div><select class="input" id="secs" ${host ? '' : 'disabled'}>
        ${[15, 25, 40, 0].map((s) => `<option value="${s}" ${v.rules.turnSeconds === s ? 'selected' : ''}>${s ? s + ' giây' : 'Không giới hạn'}</option>`).join('')}</select></label>
      <label class="rule"><div class="grow"><b>Số bộ bài</b><span>Hết nọc sẽ xáo lại bài đã đánh. Nhiều người nên dùng 2 bộ.</span></div><select class="input" id="decks" ${host ? '' : 'disabled'}>
        ${[[0, 'Tự động'], [1, '1 bộ'], [2, '2 bộ'], [3, '3 bộ']].map(([d, t]) => `<option value="${d}" ${Number(v.rules.decks || 0) === d ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="rule"><input type="checkbox" id="quick" ${quickTap ? 'checked' : ''}><div><b>Chạm 1 lần để đánh</b><span>Cài đặt riêng máy bạn. Tắt: chạm để nhấc lá, chạm lần nữa mới đánh.</span></div></label>
    </div></div>
    <div class="stack" style="margin-top:14px">
      ${host ? `<button class="btn primary big" id="start" ${v.seats.length < 2 ? 'disabled' : ''}>${v.seats.length < 2 ? 'Cần ít nhất 2 người' : `Bắt đầu (${v.seats.length} người)`}</button>` : '<p class="tagline" style="margin:0">Chờ chủ phòng bắt đầu…</p>'}
      <button class="btn ghost" id="leave">${host ? 'Đóng phòng' : 'Rời phòng'}</button>
    </div>
  </div></section>`;
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast('Đã sao chép link mời'); } catch { prompt('Sao chép link này:', link); }
  };
  const sh = $('#share');
  if (sh) sh.onclick = () => navigator.share({ title: 'Vào chơi NoU', text: `Vào phòng ${v.code} chơi NoU với mình nhé!`, url: link }).catch(() => {});
  bindMusicBtn('m-lobby');
  $('#leave').onclick = leaveRoom;
  $('#quick').onchange = (e) => { quickTap = e.target.checked; localStorage.setItem('nou-quick', quickTap ? '1' : '0'); };
  if (host) {
    $('#addbot').onclick = () => room.addBot();
    $('#start').onclick = () => { sound.unlock(); room.start(); };
    app.querySelectorAll('[data-kick]').forEach((b) => { b.onclick = () => room.kick(b.dataset.kick); });
    app.querySelectorAll('[data-rule]').forEach((c) => { c.onchange = () => room.setRules({ [c.dataset.rule]: c.checked }); });
    app.querySelectorAll('[data-arena]').forEach((b) => { b.onclick = () => room.setRules({ arena: b.dataset.arena }); });
    $('#secs').onchange = (e) => room.setRules({ turnSeconds: Number(e.target.value) });
    $('#decks').onchange = (e) => room.setRules({ decks: Number(e.target.value) });
  }
}

// ===================== Bàn chơi =====================
function buildGame() {
  closeOverlay();
  app.innerHTML = `<section class="game">
    <header class="topbar"><span class="title" aria-hidden="true">NoU</span><span class="roomtag" id="roomtag"></span><span class="spacer"></span>
      <button class="btn icon ghost" id="b-emoji" aria-label="Thả cảm xúc">${icon('smiley')}</button>
      <button class="btn icon ghost" id="b-chat" aria-label="Chat nhanh">${icon('chat_circle_dots')}</button>
      ${musicBtn('b-music')}
      <button class="btn icon ghost" id="b-sound" aria-label="Bật/tắt âm thanh"></button>
      <button class="btn icon ghost" id="b-leave" aria-label="Rời phòng">${icon('sign_out')}</button></header>
    <div class="opponents" id="opps" aria-label="Người chơi khác"></div>
    <div class="particles" id="particles" aria-hidden="true"></div>
    <div class="table" id="table"><div class="table3d" id="table3d">
      <div class="color-glow" id="glow"></div><div class="dir-ring" id="ring" aria-hidden="true"></div>
      <div class="beast" id="beast" aria-hidden="true"><div class="beast-art" id="beast-art"></div><span class="beast-name" id="beast-name"></span></div>
      <div class="pile"><button class="deck-btn" id="deck" aria-label="Rút bài">${BACK}${BACK}</button><div class="count" id="deckcount"></div></div>
      <div class="pile discard" id="discard"><div class="ghost"></div><div class="ghost"></div><div id="top"></div><div class="cur-color" id="curcolor"></div><div id="pending"></div></div>
    </div></div>
    <div class="mebar">
      <div class="me-ava" id="me-ava"></div>
      <div class="hint" id="hint" aria-live="polite"></div>
      <div class="actions" id="actions"></div>
    </div>
    <div class="hand-wrap"><div class="hand" id="hand" role="group" aria-label="Bài của bạn"></div><div class="hand-tips" id="tips"></div></div>
  </section>`;
  document.body.dataset.arena = '';
  applyArena(arenaOf(view));
  const sIcon = (on) => icon(on ? 'speaker_high' : 'speaker_slash');
  $('#b-sound').innerHTML = sIcon(sound.on);
  $('#b-sound').onclick = () => { $('#b-sound').innerHTML = sIcon(sound.toggle()); };
  bindMusicBtn('b-music');
  $('#b-leave').onclick = leaveRoom;
  $('#deck').onclick = () => {
    if (!canDraw()) return;
    if (view.pending > 0) {
      // không tự nhận phạt khi chạm nọc — bắt buộc bấm nút "Nhận +N" cho rõ ràng
      toast(`Bạn đang bị +${view.pending}. Đỡ bằng lá sáng màu hoặc bấm "Nhận +${view.pending}"`, true);
      const pb = $('#pending .pending');
      if (pb) { pb.classList.remove('shake'); void pb.offsetWidth; pb.classList.add('shake'); }
      sfx('error');
      return;
    }
    act({ a: 'draw' });
  };
  $('#discard').onclick = () => { if (sel.length) attemptPlay(sel); };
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
  if (params.get('debug') === '1') window.__nou = { room, view: v, bgm };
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
  sel = sel.filter((id) => v.hand.some((c) => c.id === id));
  if (sel.length && !isPlayableId(sel[0])) sel = [];
  if (v.phase === 'play' && prev && prev.phase === 'over') music.stop();
  // mỗi ván mới: đổi sang 1 bài ngẫu nhiên
  if (v.phase === 'play' && (!prev || prev.phase !== 'play')) bgm.next('game');

  captureHandRects();
  flipPending = true;
  bornNow.clear();
  renderGame();
  const incoming = new Set();
  for (const e of fresh) if (e.cards && cardOwner(e) === v.you && e.type !== 'start') e.cards.forEach((c) => incoming.add(c.id));
  revealNew(incoming, new Set(bornNow));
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
  cc.innerHTML = `${suitSvg(v.color, 'ic')} Màu ${COLOR_NAME[v.color]}`;
  cc.style.background = `var(--c-${v.color})`;
  cc.style.color = `var(--ink-${v.color})`;
  $('#discard').style.setProperty('--cur', `var(--c-${v.color})`);
  $('#ring').classList.toggle('rev', v.dir < 0);
  const ar = ARENAS[arenaOf(v)];
  applyArena(arenaOf(v));
  const art = $('#beast-art');
  if (art.dataset.k !== arenaOf(v)) { art.dataset.k = arenaOf(v); art.innerHTML = beastSVG(arenaOf(v)); }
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
  $('#me-ava').innerHTML = `${chip(mp || me)}${myTurn() ? ringSVG() : ''}`;
  renderActions();
  renderHand();
}

function renderOpps() {
  const v = view;
  const i = v.players.findIndex((p) => p.id === v.you);
  const n = v.players.length;
  const others = [];
  for (let k = 1; k < n; k++) others.push(v.players[(i + k) % n]);
  const arrow = `<span class="dir-arrow ${v.dir < 0 ? 'rev' : ''}" aria-hidden="true">${icon('play')}</span>`;
  const html = others.map((p, k) => {
    const turn = v.phase === 'play' && v.turn === p.id;
    const th = thinking.get(p.id);
    const lift = th != null && turn ? th % Math.max(1, Math.min(p.count, 8)) : -1;
    const fan = Array.from({ length: Math.min(p.count, 8) }, (_, j) => `<i class="${j === lift ? 'lift' : ''}"></i>`).join('');
    const status = p.safe ? '<span class="chip safe">NoU!</span>' : (turn && th != null ? '<span class="chip think">đang chọn…</span>' : '');
    return `${k ? arrow : ''}<div class="seat-wrap">
      <button class="seat ${turn ? 'turn' : ''} ${p.connected === false ? 'offline' : ''}" data-pid="${p.id}" aria-label="${esc(p.name)}, ${p.count} lá${turn ? ', đang tới lượt' : ''}${p.connected === false ? ', mất kết nối' : ''}. Chạm để ném emoji hoặc giục">
        <div class="ava">${chip(p)}${turn ? ringSVG() : ''}<span class="cnt ${p.count === 1 ? 'one' : ''}">${p.count}</span></div>
        <div class="nm">${p.bot ? icon('robot') : ''}${esc(p.name)}</div>
        <div class="mini-fan" aria-hidden="true">${fan}</div>${status}
      </button>
      ${v.vulnerable === p.id ? `<button class="catch-btn" data-catch="${p.id}" aria-label="Bắt ${esc(p.name)} quên báo NoU">${icon('hand_grabbing')} BẮT!</button>` : ''}
    </div>`;
  }).join('');
  // chỉ vẽ lại khi thay đổi: tránh mất cú chạm (vd. nút BẮT!) khi người khác đang nhấc lá
  const box = $('#opps');
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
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
      if (v.rules.stack) ways.push('chồng +2/+4/+10');
      if (v.rules.reflect) ways.push(`<b>NoU!</b> bằng Đảo chiều ${COLOR_NAME[v.color]}`);
      if (v.canChallenge) ways.push('thách thức');
      const chain = v.pendingChain && v.pendingChain.length > 1 ? ` (${v.pendingChain.map((x) => '+' + x).join(' ')})` : '';
      h = `Bạn bị <b>+${v.pending}</b>${chain}! ${v.playable.length ? 'Đỡ: ' + ways.join(', ') : 'Không có lá đỡ — bấm Nhận'}`;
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
    if (v.jumpable.length) h = '<span class="go">Bạn có lá giống hệt — chen ngang ngay!</span>';
    if (v.vulnerable && v.vulnerable !== v.you) h = `<span class="warn">${esc(nameOf(v.vulnerable))} chưa báo NoU — BẮT ngay!</span>`;
  }
  if (sel.length && v.phase === 'play') btns.unshift(`<button class="btn primary" id="a-play">Đánh ${sel.length > 1 ? sel.length + ' lá' : 'lá này'}</button>`);
  const extra = sel.length && v.phase === 'play' ? matesOf(sel[0]).filter((id) => !sel.includes(id)) : [];
  if (extra.length) btns.splice(1, 0, `<button class="btn" id="a-all">${icon('cards')} Kèm hết (×${sel.length + extra.length})</button>`);
  if (sel.length > 1) h = `Combo <b>×${sel.length}</b> — chạm lá dẫn, nút Đánh hoặc vuốt lên`;
  const nouHot = mp && v.phase === 'play' && ((cnt === 1 && !mp.safe) || v.canArm);
  const nouDone = mp && (mp.safe || mp.armed);
  btns.push(`<button class="btn nou-btn ${nouHot ? 'hot' : ''}" id="a-nou" ${nouHot ? '' : 'disabled'} aria-label="Báo NoU">${nouDone ? 'NoU ✓' : 'NoU!'}</button>`);
  if (v.vulnerable === v.you) h = '<span class="warn">Còn 1 lá — bấm NoU! ngay kẻo bị bắt!</span>';
  hint.innerHTML = h;
  box.innerHTML = btns.join('');
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on('#a-play', () => attemptPlay(sel));
  on('#a-all', () => { sel = [sel[0], ...matesOf(sel[0])]; sfx('pop'); renderHand(); renderActions(); });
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
  const mateSet = new Set(sel.length ? matesOf(sel[0]) : []);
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
      if (handRects.size) { slot.firstElementChild.classList.add('incoming'); newIds.add(c.id); bornNow.add(c.id); }
    }
    const b = slot.firstElementChild;
    const isSel = sel.includes(c.id);
    const isMate = !isSel && mateSet.has(c.id);
    const state = isSel ? 'sel' : isMate ? 'mate' : ok.has(c.id) ? 'ok' : jump.has(c.id) ? 'jump' : myTurn() ? 'dim' : '';
    b.classList.remove('sel', 'ok', 'jump', 'dim', 'mate');
    if (state) b.classList.add(state);
    const playable = ok.has(c.id) || jump.has(c.id);
    b.setAttribute('aria-label', `${cardLabel(c)}${playable ? (jump.has(c.id) ? ', chen ngang được' : ', đánh được') : ''}`);
    b.setAttribute('aria-disabled', String(!playable));
    const tipText = isSel ? (c.id === sel[0] ? (sel.length > 1 ? `Đánh ×${sel.length}` : 'Đánh') : 'Bỏ kèm') : isMate ? '+ Kèm' : jump.has(c.id) ? 'Chen!' : '';
    if (tipText) b.dataset.tip = tipText; else delete b.dataset.tip;
    order.push(slot);
  }
  existing.forEach((el) => el.remove());
  order.forEach((s) => hand.appendChild(s));
  layoutHand();
  flipHand();
}

// FLIP: lá cũ trượt mượt từ chỗ cũ sang chỗ mới khi tay bài thêm/bớt lá
function flipHand() {
  if (!flipPending) return;
  flipPending = false;
  if (REDUCED || !handRects.size) return;
  document.querySelectorAll('#hand .slot').forEach((slot) => {
    const old = handRects.get(Number(slot.dataset.id));
    if (!old) return;
    const b = slot.firstElementChild;
    const now = b.getBoundingClientRect();
    const dx = old.left + old.width / 2 - (now.left + now.width / 2);
    const dy = old.top + old.height / 2 - (now.top + now.height / 2);
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    slot.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}

// Đích bay của 1 lá trong tay: tâm thật của lá + góc xoè của khe
function slotTarget(id) {
  const slot = $(`#hand .slot[data-id="${id}"]`);
  if (!slot) return null;
  const b = slot.firstElementChild;
  const r = b.getBoundingClientRect();
  const w = b.offsetWidth;
  const h = b.offsetHeight;
  return { el: b, rect: { left: r.left + r.width / 2 - w / 2, top: r.top + r.height / 2 - h / 2, width: w, height: h }, angle: Number(slot.dataset.angle || 0) };
}

// Lá từ nọc bay vào tay mình: cuộn tới lá mới, lật mặt, xoay đúng góc xoè
function flyIntoHand(cards) {
  const deck = $('#deck .card:last-child') || $('#deck');
  const from = deck.getBoundingClientRect();
  const hand = $('#hand');
  const list = cards.slice(0, 10);
  const first = list.length && $(`#hand .slot[data-id="${list[0].id}"]`);
  if (first && hand.classList.contains('scroll')) first.scrollIntoView({ block: 'nearest', inline: 'center', behavior: REDUCED ? 'auto' : 'smooth' });
  setTimeout(() => {
    list.forEach((c, k) => {
      const t = slotTarget(c.id);
      if (!t) return;
      t.el.classList.add('incoming');
      setTimeout(() => t.el.classList.remove('incoming'), 3000 + k * 120); // lưới an toàn
      flyCard(cardHTML(c), from, t.rect, { delay: k * 120, spin: t.angle, flip: true, lift: 40, duration: 560 }).then(() => {
        t.el.classList.remove('incoming');
        newIds.delete(c.id);
        if (!REDUCED) t.el.animate([{ transform: 'translateY(-8px)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
      });
    });
    cards.slice(10).forEach((c) => { const t = slotTarget(c.id); if (t) t.el.classList.remove('incoming'); newIds.delete(c.id); });
  }, first && hand.classList.contains('scroll') ? 180 : 0);
}

// Lá mới không đến từ nọc (vd. đổi bài lá 0): hiện dần tại chỗ
// Chỉ xét lá sinh ra trong lần vẽ này: lá đang bay từ lần trước không bị lộ sớm
function revealNew(skip, born) {
  [...born].forEach((id) => {
    if (skip.has(id)) { setTimeout(() => { const t = slotTarget(id); if (t) t.el.classList.remove('incoming'); newIds.delete(id); }, 4000); return; }
    if (!newIds.has(id)) return;
    const t = slotTarget(id);
    newIds.delete(id);
    if (!t) return;
    t.el.classList.remove('incoming');
    if (!REDUCED) t.el.animate([{ opacity: 0, transform: 'translateY(30px) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: 200, easing: 'ease-out', fill: 'backwards' });
  });
}

function layoutHand() {
  const hand = $('#hand');
  const n = hand.children.length;
  if (!n) return;
  const cw = hand.firstElementChild.firstElementChild.offsetWidth || 80;
  const W = hand.parentElement.clientWidth - 64 - cw * 0.35; // chừa chỗ cho lá rìa nghiêng khi xoè
  const MIN_VISIBLE = 32; // mỗi lá luôn lộ ít nhất 32px để chạm được
  let ov = n > 1 ? (W - n * cw) / (n - 1) : 0;
  ov = Math.max(-(cw - MIN_VISIBLE), Math.min(-4, ov));
  hand.style.setProperty('--overlap', ov + 'px');
  const overflow = n * cw + (n - 1) * ov > W;
  hand.classList.toggle('scroll', overflow);
  const step = overflow ? 0 : Math.min(4, 24 / n); // xoè tối đa ±12°
  [...hand.children].forEach((slot, i) => {
    const off = i - (n - 1) / 2;
    slot.dataset.angle = REDUCED || !step ? 0 : off * step;
    slot.style.transform = REDUCED || !step ? '' : `rotate(${off * step}deg) translateY(${Math.abs(off) * Math.abs(off) * step * 0.18}px)`;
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
    if (drag) { if (dy < -70) attemptPlay(sel.includes(id) ? sel : [id]); else if (isPlayableId(id) && !sel.includes(id)) select([id]); }
    else onTap(id);
  };
  btn.addEventListener('pointerup', (e) => end(e, false));
  btn.addEventListener('pointercancel', (e) => end(e, true));
  btn.addEventListener('click', (e) => { if (e.detail === 0) onTap(id); }); // bàn phím
}

const isPlayableId = (id) => view && view.phase === 'play' && (myTurn() ? view.playable.includes(id) : view.jumpable.includes(id));

// Lá giống hệt có thể đánh kèm lá dẫn
function matesOf(leadId) {
  if (!view || !view.rules.multi || view.drawn != null) return [];
  const lead = view.hand.find((c) => c.id === leadId);
  if (!lead) return [];
  return view.hand.filter((c) => c.id !== leadId && c.v === lead.v && (lead.c === 'w' || c.c === lead.c)).map((c) => c.id);
}

function shakeCard(id) {
  const b = $(`#hand .slot[data-id="${id}"] .hc`);
  if (b) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
}

function onTap(id) {
  sound.unlock();
  if (sel.includes(id)) {
    if (id === sel[0]) attemptPlay(sel);
    else { sel = sel.filter((x) => x !== id); renderHand(); renderActions(); }
    return;
  }
  if (sel.length && matesOf(sel[0]).includes(id)) {
    sel = [...sel, id];
    sfx('pop');
    renderHand();
    renderActions();
    return;
  }
  if (!isPlayableId(id)) {
    shakeCard(id);
    sfx('error');
    if (!myTurn()) toast(`Chưa tới lượt bạn — đang chờ ${nameOf(view.turn)}`);
    else if (view.pending > 0) toast('Đang bị phạt: chỉ đỡ bằng +2/+4/+10 hoặc Đảo chiều cùng màu');
    else if (view.drawn != null) toast('Chỉ đánh được lá vừa rút');
    else toast('Lá này không cùng màu hoặc cùng số');
    return;
  }
  const hasMates = matesOf(id).length > 0;
  if (!hasMates && (quickTap || !myTurn())) attemptPlay([id]);
  else select([id]);
}

function select(ids) {
  sel = ids;
  renderHand();
  renderActions();
  const idx = sortHand(view.hand).findIndex((c) => c.id === ids[0]);
  room && room.sendFx({ k: 'hover', idx, on: true });
  if (matesOf(ids[0]).length) toast('Có lá giống hệt — chạm để đánh kèm');
}

function clearSel() {
  if (!sel.length) return;
  sel = [];
  renderHand();
  renderActions();
  room && room.sendFx({ k: 'hover', on: false });
}

async function attemptPlay(ids) {
  ids = Array.isArray(ids) ? ids : [ids];
  if (!ids.length) return;
  if (!isPlayableId(ids[0])) { onTap(ids[0]); return; }
  const card = view.hand.find((c) => c.id === ids[0]);
  const a = { a: 'play', cardIds: ids };
  if (card.c === 'w') {
    const c = await pickColor(ids.length);
    if (!c) return;
    a.color = c;
  }
  if (card.v === '0' && view.rules.zeroSwap && view.hand.length > ids.length) {
    const t = await pickTarget();
    if (!t) return;
    a.target = t;
  }
  sel = [];
  room && room.sendFx({ k: 'hover', on: false });
  act(a);
}

// ===================== Hiệu ứng theo sự kiện =====================
function runEvents(evs) {
  evs.forEach((e, i) => setTimeout(() => animateEvent(e), i * 160));
  const t = evs.map(eventText).filter(Boolean).join('. ');
  if (t) announce(t);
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
      if (e.count > 1 && top) {
        const dst = top.getBoundingClientRect();
        (e.played || []).slice(0, -1).forEach((c, k) => {
          const from = e.pid === you ? handRects.get(c.id) || src : src;
          flyCard(cardHTML(c), from, dst, { spin: 360, flip: e.pid !== you, duration: 520, delay: 90 * (k + 1) });
        });
        setTimeout(() => { stamp(`COMBO ×${e.count}`, `${N(e.pid)} đánh ${e.count} lá ${cardLabel(e.card)}`, 'var(--brass)'); sfx('jump'); }, 250);
        beastReact('roar');
      }
      if (e.jump) { stamp('CHEN NGANG!', N(e.pid), 'var(--brass)'); sfx('jump'); }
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
      if (e.bonus) { setTimeout(() => stamp('ĐÁNH TIẾP!', `${N(e.pid)} đảo chiều ×${e.count} — thêm 1 lượt`, 'var(--ok)'), 700); sfx('reverse'); }
      else if (!e.reflect) { bubble(e.pid, 'Đảo chiều!'); sfx('reverse'); }
      beastReact('spin');
      break;
    case 'attack':
      setTimeout(() => {
        bubble(e.target, `+${e.amount}!`);
        shakeSeat(e.target);
        sfx('attack');
        if (e.amount >= 4) beastReact('roar');
        if (e.target === you) {
          flash();
          buzz([60, 40, 120]);
          const ch = e.chain && e.chain.length > 1 ? e.chain.map((x) => '+' + x).join(' ') + ' = ' : '';
          stamp(`+${e.amount}`, `${ch}+${e.amount} — đỡ hoặc bấm Nhận`, 'var(--danger)');
        }
      }, 300);
      break;
    case 'draw': {
      const deck = $('#deck').getBoundingClientRect();
      const n = Math.min(e.count, 8);
      if (e.pid === you && e.cards) {
        flyIntoHand(e.cards);
      } else {
        const to = rectOfSeat(e.pid);
        if (to) for (let k = 0; k < n; k++) flyCard(BACK, deck, { left: to.left + to.width / 2 - 20, top: to.top, width: 40, height: 59 }, { delay: k * 80, spin: 20, lift: 30 });
      }
      sfx('draw');
      if (e.penalty) bubble(e.pid, `Nhận ${e.count} lá`);
      else bubble(e.pid, `Rút ${e.count} lá`);
      if (e.pid === you) {
        if (e.penalty) toast(`${e.auto ? 'Hết giờ — ' : ''}Bạn nhận ${e.count} lá phạt${e.chain && e.chain.length ? ` (${e.chain.map((x) => '+' + x).join(' ')})` : ''}`, true);
        else if (e.auto) toast(`Hết giờ — tự rút ${e.count} lá`, true);
        else if (e.count > 1) toast(`Rút ${e.count} lá (luật rút tới khi đánh được)`);
      }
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
      if (e.target === you) { flash(); buzz([100, 50, 100]); toast('Bạn quên báo NoU khi còn 1 lá — bị bắt, rút 2', true); if (e.cards) flyIntoHand(e.cards); }
      if (e.pid === you) confettiSmall();
      break;
    case 'challenge':
      stamp(e.win ? 'Thách thức đúng!' : 'Thách thức sai!', e.win ? `${N(e.target)} rút 4` : `${N(e.pid)} rút 6`, e.win ? 'var(--ok)' : 'var(--danger)');
      shakeSeat(e.loser);
      sfx(e.win ? 'nou' : 'caught');
      if (e.loser === you) { toast(`Thách thức ${e.win ? 'bị lật tẩy' : 'sai'} — bạn rút ${e.count} lá`, true); if (e.cards) flyIntoHand(e.cards); }
      break;
    case 'reshuffle': {
      const from = $('#discard').getBoundingClientRect();
      const to = $('#deck').getBoundingClientRect();
      for (let k = 0; k < 6; k++) flyCard(BACK, from, to, { delay: k * 70, spin: 180, lift: 40, duration: 450 });
      stamp('XÁO BÀI!', `Nọc hết — xáo lại ${e.count || ''} lá đã đánh`, 'var(--brass)');
      sfx('reverse');
      break;
    }
    case 'win': beastReact('cheer'); break;
    case 'swap': {
      stamp('ĐỔI BÀI!', `${N(e.pid)} ⇄ ${N(e.target)}`, 'var(--brass)');
      sfx('reverse');
      const a = rectOfSeat(e.pid);
      const b = rectOfSeat(e.target);
      const sz = (r) => r && { left: r.left + r.width / 2 - 20, top: r.top, width: 40, height: 59 };
      for (let k = 0; k < 4; k++) { flyCard(BACK, a, sz(b), { delay: k * 70, spin: 30, lift: 50 }); flyCard(BACK, b, sz(a), { delay: k * 70, spin: -30, lift: 50 }); }
      shakeSeat(e.pid); shakeSeat(e.target);
      if (e.target === you) toast(`${nameOf(e.pid)} đổi bài với bạn — giờ bạn có ${e.counts ? e.counts[1] : view.hand.length} lá`, true);
      break;
    }
    case 'start': stamp('Bắt đầu!', `${N(e.pid)} đi trước`, 'var(--brass)'); break;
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
    case 'play': return `${N(e.pid)} ${e.jump ? 'chen ngang, ' : ''}đánh ${e.count > 1 ? e.count + ' lá ' : ''}${cardLabel(e.card)}${e.card.c === 'w' ? ` → ${COLOR_NAME[e.color]}` : ''}${e.reflect ? ' — NoU! dội ngược' : ''}`;
    case 'draw': return e.penalty ? `${N(e.pid)} nhận ${e.count} lá phạt` : `${N(e.pid)} rút ${e.count} lá`;
    case 'skip': return `${N(e.pid)} mất lượt`;
    case 'reverse': return e.reflect ? '' : e.bonus ? `${N(e.pid)} đánh ${e.count} lá Đảo chiều — được đánh tiếp` : 'Đảo chiều vòng chơi';
    case 'attack': return `${N(e.target)} đang bị +${e.amount}`;
    case 'pass': return `${N(e.pid)} bỏ lượt`;
    case 'nou': return e.armed ? `${N(e.pid)} sẵn sàng NoU!` : `${N(e.pid)} hô NoU!`;
    case 'caught': return `${N(e.pid)} bắt ${N(e.target)} quên báo NoU — rút 2`;
    case 'challenge': return e.win ? `${N(e.pid)} thách thức đúng — ${N(e.target)} rút 4` : `${N(e.pid)} thách thức sai — rút 6`;
    case 'reshuffle': return 'Hết nọc — xáo lại bài đã đánh';
    case 'swap': return `${N(e.pid)} đánh lá 0, đổi bài với ${N(e.target)}`;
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
      announce(`${N(f.from)}: ${f.text}`);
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
    ${target ? `<button class="btn" id="poke" ${view.turn === targetPid ? '' : 'disabled'}>${icon('hand_pointing')} Giục ${esc(target.name)}</button>` : ''}`;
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
    <form id="chatf" class="row" style="margin-top:12px"><input class="input grow" id="chati" maxlength="60" placeholder="Tự gõ…" autocomplete="off"><button class="btn primary">Gửi</button></form>`);
  const send = (text) => {
    text = text.trim();
    if (!text || !cool('chat', 800)) return;
    room.sendFx({ k: 'chat', text });
    o.remove();
  };
  o.addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) send(b.dataset.q); });
  $('#chatf', o).addEventListener('submit', (e) => { e.preventDefault(); send($('#chati', o).value); });
}

// ===================== Kết thúc ván =====================
function showResult() {
  const v = view;
  if (!v || v.phase !== 'over') return;
  const w = playerOf(v.winner);
  const iWon = v.winner === v.you;
  music.play(iWon ? 'win' : 'lose', arenaOf(v));
  if (iWon) confetti();
  const MAX = 10;
  const ranked = v.players.slice().sort((a, b) => (v.scores[b.id] || 0) - (v.scores[a.id] || 0) || (a.id === v.winner ? -1 : b.id === v.winner ? 1 : 0));
  const rows = ranked.map((p, i) => {
    const hand = p.hand || [];
    const left = hand.reduce((t, c) => t + cardPoints(c), 0);
    const mini = hand.length
      ? hand.slice(0, MAX).map(cardHTML).join('') + (hand.length > MAX ? `<span class="more">+${hand.length - MAX}</span>` : '')
      : `<span class="done">${p.id === v.winner ? 'Hết bài' : '—'}</span>`;
    return `<li class="${p.id === v.winner ? 'win' : ''}">
      <span class="pos">${i + 1}</span>${chip(p, 'sm')}
      <div class="who"><b>${esc(p.name)}${p.id === v.you ? ' (bạn)' : ''}</b><div class="mini-hand" aria-label="${hand.length} lá còn lại">${mini}</div></div>
      <div class="pts"><b>${v.scores[p.id] || 0}</b><small>${p.id === v.winner ? `+${v.roundPoints} ván này` : `${hand.length} lá · ${left}đ`}</small></div></li>`;
  }).join('');
  const o = overlay(`<div class="res-hero">
      <div class="res-beast" aria-hidden="true">${beastSVG(arenaOf(v))}</div>
      <span class="crown">${icon('crown')}</span>${chip(w, 'xl')}
      <h2>${iWon ? 'Bạn thắng!' : `${esc(w ? w.name : '')} thắng!`}</h2>
      <p>Nhận <b>+${v.roundPoints} điểm</b> từ bài còn lại của mọi người</p></div>
    <ol class="rank" aria-label="Bảng điểm">${rows}</ol>
    <div class="res-actions">
      ${v.isHost ? `<button class="btn primary big wide" id="again">${icon('play')} Chơi ván mới</button><button class="btn" id="lobby">${icon('users')} Về sảnh</button>` : '<p>Chờ chủ phòng mở ván mới…</p>'}
      <button class="btn" id="mus" aria-pressed="${music.on}">${icon(music.on ? 'music_notes' : 'speaker_slash')} ${music.on ? 'Tắt nhạc' : 'Bật nhạc'}</button>
      <button class="btn ghost ${v.isHost ? 'wide' : ''}" id="quit">${icon('sign_out')} ${v.isHost ? 'Đóng phòng' : 'Rời phòng'}</button>
    </div>`, { dismiss: false });
  o.firstElementChild.classList.add('result-sheet');
  o.firstElementChild.setAttribute('aria-label', 'Kết quả ván');
  if (!v.isHost) $('#quit', o).classList.add('wide');
  $('#mus', o).onclick = (e) => {
    const on = music.toggle();
    const b = e.currentTarget;
    b.innerHTML = `${icon(on ? 'music_notes' : 'speaker_slash')} ${on ? 'Tắt nhạc' : 'Bật nhạc'}`;
    b.setAttribute('aria-pressed', String(on));
    if (on) music.play(iWon ? 'win' : 'lose', arenaOf(v));
  };
  const ag = $('#again', o);
  if (ag) ag.onclick = () => { music.stop(); o.remove(); room.nextRound(); };
  const lb = $('#lobby', o);
  if (lb) lb.onclick = () => { music.stop(); o.remove(); room.toLobby(); bgm.resume(); };
  $('#quit', o).onclick = () => { music.stop(); o.remove(); leaveRoom(); bgm.setMode('home'); bgm.resume(); };
}

// ===================== Đồng hồ lượt =====================
// Nhãn trên lá (Đánh / + Kèm / Chen!) nằm ở lớp riêng phía trên cả tay bài:
// không lá nào che được nhãn, và chạm nhãn = chạm lá đó.
function placeTips() {
  const layer = $('#tips');
  if (!layer) return;
  const want = new Map();
  const hand = $('#hand');
  const hr = hand.getBoundingClientRect();
  const lr = layer.getBoundingClientRect();
  document.querySelectorAll('#hand .hc[data-tip]').forEach((b) => {
    if (b.classList.contains('incoming')) return;
    const r = b.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    if (cx < Math.max(0, hr.left) || cx > Math.min(innerWidth, hr.right)) return; // lá đang cuộn khuất
    want.set(b.parentElement.dataset.id, { text: b.dataset.tip, cx, top: r.top });
  });
  const have = new Map([...layer.children].map((t) => [t.dataset.id, t]));
  have.forEach((t, id) => { if (!want.has(id)) t.remove(); });
  const SHORT = { '+ Kèm': '+', 'Bỏ kèm': '−', 'Chen!': 'Chen' };
  const items = [...want.entries()].map(([id, w]) => {
    let t = have.get(id);
    if (!t) {
      t = document.createElement('button');
      t.type = 'button';
      t.className = 'tip';
      t.dataset.id = id;
      t.tabIndex = -1;
      t.addEventListener('click', () => onTap(Number(id)));
      layer.appendChild(t);
    }
    if (t.dataset.full !== w.text) { t.dataset.full = w.text; t.textContent = w.text; t.setAttribute('aria-label', w.text); }
    return { t, w, id };
  }).sort((a, b) => a.w.cx - b.w.cx);
  // nhãn chen nhau (lá xếp sát): rút gọn nhãn phụ, vẫn chạm thì xếp tầng
  const spanOf = (it) => { const half = it.t.offsetWidth / 2; const x = Math.min(innerWidth - 6 - half, Math.max(6 + half, it.w.cx)); return [x - half, x + half, x]; };
  const crowded = items.some((it, i) => i && spanOf(items[i - 1])[1] + 3 > spanOf(it)[0]);
  items.forEach((it) => {
    const txt = crowded && SHORT[it.w.text] ? SHORT[it.w.text] : it.w.text;
    if (it.t.textContent !== txt) it.t.textContent = txt;
  });
  const rows = [];
  items.forEach((it) => {
    const [l, r, x] = spanOf(it);
    const h = it.t.offsetHeight;
    let row = 0;
    while ((rows[row] || []).some(([a, b]) => l < b + 3 && r > a - 3)) row++;
    (rows[row] = rows[row] || []).push([l, r]);
    it.t.style.transform = `translate(${l - lr.left}px, ${it.w.top - lr.top - (h + 4) * (row + 1)}px)`;
    void x;
  });
}

function frame() {
  requestAnimationFrame(frame);
  if (view && $('#tips')) placeTips();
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
  if (e.key === 'Escape') { closeOverlay(); clearSel(); return; }
  if (document.querySelector('.overlay')) return;
  const k = e.key.toLowerCase();
  if (k === 'd' && canDraw()) act({ a: 'draw' });
  else if (k === 'n') act({ a: 'nou' });
  else if (k === 'b' && view.vulnerable && view.vulnerable !== view.you) act({ a: 'catch', target: view.vulnerable });
  else if (k === 'p' && myTurn() && view.drawn != null) act({ a: 'pass' });
  else if (k === 'c' && view.canChallenge) act({ a: 'challenge' });
});
// Trình duyệt chỉ cho phát tiếng sau lần chạm/bấm phím đầu tiên → bật nhạc nền lúc đó
function firstGesture() {
  sound.unlock();
  bgm.ensure(view && view.phase === 'play' ? 'game' : 'home');
  removeEventListener('pointerdown', firstGesture, true);
  removeEventListener('keydown', firstGesture, true);
}
addEventListener('pointerdown', firstGesture, true);
addEventListener('keydown', firstGesture, true);

// ===================== Khởi động =====================
(function boot() {
  const code = normalizeCode(params.get('room'));
  if (code && params.get('host') === '1') {
    let snap = null;
    try { snap = JSON.parse(localStorage.getItem('nou-host-' + code) || 'null'); } catch { snap = null; }
    if (snap) { startHost(snap.mode === 'solo' ? 'solo' : NET, code, snap); return; }
  }
  renderHome();
})();
