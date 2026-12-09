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
