// Âm thanh tổng hợp bằng WebAudio (không cần file) + rung.
let ctx = null;
let enabled = localStorage.getItem('nou-sound') !== '0';

export const sound = {
  get on() { return enabled; },
  toggle() { enabled = !enabled; localStorage.setItem('nou-sound', enabled ? '1' : '0'); return enabled; },
  unlock() {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  },
};

function tone(freq, dur = 0.12, { type = 'sine', vol = 0.18, slide = 0, delay = 0 } = {}) {
  if (!enabled || !ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

const SFX = {
  play: () => { tone(520, 0.09, { type: 'triangle', slide: 180 }); },
  draw: () => { tone(300, 0.08, { type: 'triangle', slide: -60, vol: 0.12 }); },
  turn: () => { tone(660, 0.1, { vol: 0.14 }); tone(880, 0.14, { vol: 0.14, delay: 0.1 }); },
  attack: () => { tone(220, 0.22, { type: 'sawtooth', slide: -120, vol: 0.12 }); },
  reverse: () => { tone(440, 0.1, { type: 'square', vol: 0.08, slide: 220 }); tone(660, 0.1, { type: 'square', vol: 0.08, slide: -220, delay: 0.1 }); },
  nou: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.12, { type: 'triangle', delay: i * 0.07 })); },
  caught: () => { tone(180, 0.3, { type: 'square', vol: 0.12, slide: -80 }); tone(140, 0.3, { type: 'square', vol: 0.1, delay: 0.12 }); },
  jump: () => { tone(900, 0.07, { type: 'square', vol: 0.08 }); tone(1200, 0.09, { type: 'square', vol: 0.08, delay: 0.06 }); },
  pop: () => { tone(760, 0.06, { slide: 400, vol: 0.12 }); },
  splat: () => { tone(160, 0.16, { type: 'sawtooth', vol: 0.1, slide: -90 }); },
  poke: () => { tone(1040, 0.05, { type: 'square', vol: 0.09 }); tone(1040, 0.05, { type: 'square', vol: 0.09, delay: 0.09 }); },
  tick: () => { tone(1200, 0.03, { type: 'square', vol: 0.05 }); },
  error: () => { tone(200, 0.12, { type: 'square', vol: 0.08 }); },
  win: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, { type: 'triangle', delay: i * 0.11 })); },
  lose: () => { [392, 349, 311].forEach((f, i) => tone(f, 0.22, { type: 'triangle', delay: i * 0.14, vol: 0.12 })); },
};

export function sfx(name) { try { SFX[name] && SFX[name](); } catch { /* noop */ } }

export function buzz(pattern) {
  if (enabled && navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* noop */ } }
}

// ===================== Nhạc meme khi kết thúc ván =====================
// Nhạc tự soạn bằng WebAudio (còi hơi + đoạn nhạc chiến thắng bass nặng / kèn buồn).
// Muốn dùng file nhạc riêng (có quyền sử dụng): thả assets/win.mp3 và assets/lose.mp3, game sẽ ưu tiên file đó.
const CLIP_START = 0;  // giây bắt đầu đoạn nhạc
const CLIP_END = 15;   // giây kết thúc đoạn nhạc
let musicTimer = null;
let musicNodes = [];
let musicEl = null;
let musicOn = localStorage.getItem('nou-music') !== '0';
let resultOn = false; // đang phát nhạc thắng/thua

function track(node) { musicNodes.push(node); return node; }

function note(freq, t, dur, { type = 'square', vol = 0.08, filter = 0, vibrato = 0 } = {}) {
  const o = track(ctx.createOscillator());
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (vibrato) {
    const lfo = track(ctx.createOscillator());
    const lg = ctx.createGain();
    lfo.frequency.value = 6;
    lg.gain.value = vibrato;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
  }
  let out = o;
  if (filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); out = f; }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.setValueAtTime(vol, t + Math.max(0.02, dur - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function kick(t, vol = 0.5) {
  const o = track(ctx.createOscillator());
  const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 0.32);
}

function snare(t, vol = 0.12) {
  const len = Math.floor(ctx.sampleRate * 0.15);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = track(ctx.createBufferSource());
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 1500;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

function airhorn(t, dur) {
  for (const f of [466, 587, 698, 932]) note(f, t, dur, { type: 'sawtooth', vol: 0.045, filter: 2600, vibrato: 4 });
}

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function victoryLoop(t0) {
  const beat = 60 / 128;
  const s = beat / 2;
  // bass "bass boosted"
  const bass = [36, 36, 48, 36, 39, 39, 51, 41, 43, 43, 55, 43, 41, 41, 53, 39];
  bass.forEach((m, i) => note(hz(m), t0 + i * s, s * 0.9, { type: 'sawtooth', vol: 0.09, filter: 420 }));
  for (let b = 0; b < 8; b++) { kick(t0 + b * beat); if (b % 2 === 1) snare(t0 + b * beat); }
  // giai điệu kèn "ta-ta-ta TAAA"
  const mel = [[67, 0, 0.5], [67, 0.5, 0.5], [67, 1, 0.5], [72, 1.5, 1.5], [70, 3.5, 0.5], [72, 4, 0.5], [74, 4.5, 0.5], [75, 5, 1], [74, 6, 0.5], [72, 6.5, 1.5]];
  mel.forEach(([m, at, len]) => note(hz(m), t0 + at * beat, len * beat * 0.95, { type: 'square', vol: 0.05, filter: 3200, vibrato: 3 }));
  return 8 * beat;
}

function sadTrombone(t0) {
  const notes = [[62, 0, 0.45], [61, 0.5, 0.45], [60, 1, 0.45], [59, 1.5, 1.6]];
  notes.forEach(([m, at, len], i) => note(hz(m - 12), t0 + at, len, { type: 'sawtooth', vol: 0.09, filter: 900, vibrato: i === 3 ? 7 : 1.5 }));
  return 3.3;
}

function sleigh(t, vol = 0.05) {
  const len = Math.floor(ctx.sampleRate * 0.08);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = track(ctx.createBufferSource());
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 7000;
  f.Q.value = 2;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

// Giai điệu dân gian "Jingle Bells" (phạm vi công cộng) cho sân Đêm Giáng Sinh
const JINGLE = [[76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5], [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2]];
function jingleLoop(t0) {
  const beat = 0.3;
  let at = 0;
  for (const [m, len] of JINGLE) {
    note(hz(m), t0 + at * beat, len * beat * 0.9, { type: 'triangle', vol: 0.09 });
    note(hz(m + 12), t0 + at * beat, Math.min(0.25, len * beat * 0.6), { type: 'sine', vol: 0.025 });
    at += len;
  }
  const total = at;
  const bass = [48, 55, 48, 55, 53, 55, 48, 55];
  for (let b = 0; b < total; b += 2) note(hz(bass[(b / 2) % bass.length] - 12), t0 + b * beat, beat * 1.8, { type: 'triangle', vol: 0.07, filter: 600 });
  for (let b = 0; b < total; b += 0.5) sleigh(t0 + b * beat, b % 1 === 0 ? 0.06 : 0.03);
  return total * beat;
}

async function fileExists(url) {
  try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch { return false; }
}

export const music = {
  get on() { return musicOn; },
  toggle() {
    musicOn = !musicOn;
    localStorage.setItem('nou-music', musicOn ? '1' : '0');
    if (!musicOn) { this.stop(); bgm.pause(); } else bgm.resume();
    return musicOn;
  },
  stop() {
    clearTimeout(musicTimer);
    musicTimer = null;
    for (const n of musicNodes) { try { n.stop(); } catch { /* noop */ } }
    musicNodes = [];
    if (musicEl) { musicEl.pause(); musicEl = null; }
    resultOn = false;
  },
  async play(kind, arena = '') {
    this.stop();
    resultOn = true;
    bgm.pause(); // nhạc nền nhường chỗ cho nhạc thắng/thua
    if (!enabled || !musicOn) return;
    const file = kind === 'win' ? 'assets/win.mp3' : 'assets/lose.mp3';
    if (await fileExists(file)) {
      // chỉ phát đoạn 0–15 giây đầu rồi lặp lại (người thắng) / phát 1 lần đoạn đó (người thua)
      const el = new Audio(file);
      el.volume = 0.6;
      el.addEventListener('timeupdate', () => {
        if (el.currentTime >= CLIP_END) { if (kind === 'win') el.currentTime = CLIP_START; else el.pause(); }
      });
      el.addEventListener('ended', () => { if (kind === 'win') { el.currentTime = CLIP_START; el.play().catch(() => {}); } });
      el.currentTime = CLIP_START;
      el.play().catch(() => {});
      musicEl = el;
      return;
    }
    if (!ctx) return;
    const t = ctx.currentTime + 0.05;
    if (kind === 'win' && arena === 'noel') {
      let start = t;
      let loops = 0;
      const run = () => {
        start += jingleLoop(start);
        loops++;
        if (loops < 3) musicTimer = setTimeout(run, (start - ctx.currentTime - 0.6) * 1000);
      };
      run();
    } else if (kind === 'win') {
      airhorn(t, 0.18); airhorn(t + 0.26, 0.18); airhorn(t + 0.52, 0.7);
      let start = t + 1.4;
      let loops = 0;
      const run = () => {
        const len = victoryLoop(start);
        start += len;
        loops++;
        if (loops < 4) musicTimer = setTimeout(run, (start - ctx.currentTime - 0.6) * 1000);
      };
      run();
    } else {
      const len = sadTrombone(t);
      musicTimer = setTimeout(() => { if (musicOn) victoryLoop(ctx.currentTime + 0.05); }, len * 1000 + 300);
    }
  },
};

// ===== Nhạc nền: phát ngẫu nhiên các bài trong assets/music, hết bài thì sang bài ngẫu nhiên khác =====
const TRACKS = [1, 2, 3, 4, 5].map((n) => `assets/music/${n}.mp3`);
const BGM_VOL = { home: 0.5, game: 0.3 };
let bgmEl = null;
let bgmLast = -1;
let bgmMode = 'home';
let bgmWanted = false; // đã được yêu cầu phát (sau lần chạm đầu tiên)

function pickTrack() {
  if (TRACKS.length < 2) return 0;
  let i;
  do { i = Math.floor(Math.random() * TRACKS.length); } while (i === bgmLast);
  bgmLast = i;
  return i;
}

export const bgm = {
  get track() { return bgmEl ? bgmLast + 1 : 0; },
  get playing() { return !!bgmEl && !bgmEl.paused; },
  // Bài mới ngẫu nhiên (khác bài vừa nghe). mode: 'home' (màn chào/sảnh) hoặc 'game' (nhỏ hơn để nghe rõ hiệu ứng)
  next(mode = bgmMode) {
    bgmMode = mode;
    bgmWanted = true;
    if (bgmEl) { bgmEl.pause(); bgmEl = null; }
    if (!musicOn) return;
    const el = new Audio(TRACKS[pickTrack()]);
    el.preload = 'auto';
    el.volume = BGM_VOL[bgmMode];
    el.addEventListener('ended', () => { if (bgmEl === el) this.next(); });
    el.addEventListener('error', () => { if (bgmEl === el) bgmEl = null; });
    bgmEl = el;
    if (!resultOn && !document.hidden) el.play().catch(() => {});
  },
  // Bắt đầu nếu chưa phát (gọi sau lần chạm đầu tiên — trình duyệt chặn tự phát trước đó)
  ensure(mode = bgmMode) {
    if (!bgmEl) this.next(mode);
    else { this.setMode(mode); this.resume(); }
  },
  setMode(mode) { bgmMode = mode; if (bgmEl) bgmEl.volume = BGM_VOL[mode]; },
  pause() { if (bgmEl) bgmEl.pause(); },
  resume() {
    if (!musicOn || !bgmWanted || resultOn || document.hidden) return;
    if (!bgmEl) { this.next(); return; }
    bgmEl.play().catch(() => {});
  },
};

// Ẩn tab / khoá màn hình: dừng nhạc; quay lại: phát tiếp
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { bgm.pause(); if (musicEl) musicEl.pause(); }
  else if (musicEl) musicEl.play().catch(() => {});
  else if (!resultOn) bgm.resume();
});
