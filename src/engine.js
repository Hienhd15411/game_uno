// NoU — engine luật thuần (không phụ thuộc DOM/mạng). Host giữ state, client chỉ nhận view.

export const COLORS = ['r', 'y', 'g', 'b'];
export const COLOR_NAME = { r: 'Đỏ', y: 'Vàng', g: 'Xanh lá', b: 'Xanh dương', w: 'Đổi màu' };
export const VALUE_NAME = { skip: 'Cấm lượt', rev: 'Đảo chiều', d2: '+2', wild: 'Đổi màu', d4: '+4' };

export const DEFAULT_RULES = {
  stack: true,       // cộng dồn +2/+4
  reflect: true,     // "NoU!": đánh Đảo chiều cùng màu để dội ngược lượt phạt
  jumpIn: true,      // chen ngang khi có lá giống hệt lá trên bàn
  sevenZero: false,  // 7 = đổi bài với 1 người, 0 = cả bàn chuyền bài
  challenge: true,   // được thách thức lá +4
  drawUntil: false,  // rút tới khi đánh được
  turnSeconds: 25,   // 0 = không giới hạn
  handSize: 7,
  arena: 'forest',   // sân đấu (chỉ ảnh hưởng giao diện)
};

const MAX_EVENTS = 40;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildDeck() {
  const deck = [];
  let id = 0;
  for (const c of COLORS) {
    deck.push({ id: id++, c, v: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'd2']) {
      deck.push({ id: id++, c, v });
      deck.push({ id: id++, c, v });
    }
  }
  for (let i = 0; i < 4; i++) deck.push({ id: id++, c: 'w', v: 'wild' });
  for (let i = 0; i < 4; i++) deck.push({ id: id++, c: 'w', v: 'd4' });
  return deck;
}

export function cardPoints(card) {
  if (card.c === 'w') return 50;
  if (/^\d$/.test(card.v)) return Number(card.v);
  return 20;
}

export function cardLabel(card) {
  if (!card) return '';
  const v = VALUE_NAME[card.v] || card.v;
  return card.c === 'w' ? v : `${COLOR_NAME[card.c]} ${v}`;
}

const isNumber = (card) => /^\d$/.test(card.v);

export function createGame(players, rules = {}, { rng = Math.random, scores = {}, now = Date.now } = {}) {
  if (players.length < 2 || players.length > 8) throw new Error('Cần 2–8 người chơi');
  const r = { ...DEFAULT_RULES, ...rules };
  const deck = shuffle(buildDeck(), rng);
  const state = {
    rules: r,
    players: players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, bot: !!p.bot, hand: [], armed: false, safe: false })),
    deck,
    discard: [],
    turn: Math.floor(rng() * players.length),
    dir: 1,
    color: null,
    pending: 0,
    pendingKind: null,
    lastD4: null,
    drawn: null,
    vulnerable: null,
    phase: 'play',
    winner: null,
    roundPoints: 0,
    scores: { ...scores },
    seq: 0,
    evSeq: 0,
    events: [],
    turnStartedAt: now(),
  };
  for (const p of state.players) if (state.scores[p.id] == null) state.scores[p.id] = 0;
  Object.defineProperty(state, '_rng', { value: rng, enumerable: false });
  Object.defineProperty(state, '_now', { value: now, enumerable: false });
  for (let i = 0; i < r.handSize; i++) for (const p of state.players) p.hand.push(state.deck.pop());
  // Lá mở đầu phải là lá số
  let first = state.deck.pop();
  while (!isNumber(first)) {
    state.deck.unshift(first);
    first = state.deck.pop();
  }
  state.discard.push(first);
  state.color = first.c;
  emit(state, { type: 'start', card: first, pid: state.players[state.turn].id });
  return state;
}

// ---------- tiện ích ----------
export const top = (s) => s.discard[s.discard.length - 1];
export const current = (s) => s.players[s.turn];
const idxOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
const playerOf = (s, pid) => s.players.find((p) => p.id === pid);
const mod = (a, n) => ((a % n) + n) % n;

function emit(s, ev) {
  ev.n = ++s.evSeq;
  s.events.push(ev);
  if (s.events.length > MAX_EVENTS) s.events.shift();
}

function advance(s, steps = 1) {
  s.turn = mod(s.turn + s.dir * steps, s.players.length);
  s.drawn = null;
  s.turnStartedAt = s._now ? s._now() : Date.now();
  const p = current(s);
  p.armed = false;
}

function refill(s) {
  if (s.deck.length > 0) return;
  if (s.discard.length <= 1) return;
  const t = s.discard.pop();
  s.deck = shuffle(s.discard, s._rng || Math.random);
  s.discard = [t];
  emit(s, { type: 'reshuffle' });
}

function drawCards(s, p, n) {
  const got = [];
  for (let i = 0; i < n; i++) {
    refill(s);
    if (s.deck.length === 0) break;
    const c = s.deck.pop();
    p.hand.push(c);
    got.push(c);
  }
  if (p.hand.length !== 1) { p.safe = false; }
  if (s.vulnerable === p.id && p.hand.length !== 1) s.vulnerable = null;
  return got;
}

function clearVulnerableIfOther(s, pid) {
  if (s.vulnerable && s.vulnerable !== pid) s.vulnerable = null;
}

// ---------- luật đánh ----------
export function isPlayable(s, pid, card) {
  if (s.phase !== 'play' || !card) return false;
  const t = top(s);
  const isTurn = current(s).id === pid;
  if (!isTurn) {
    return canJumpIn(s, pid, card);
  }
  if (s.drawn != null && card.id !== s.drawn) return false;
  if (s.pending > 0) {
    if (s.rules.stack && card.v === 'd2' && s.pendingKind === 'd2') return true;
    if (s.rules.stack && card.v === 'd4') return true;
    if (s.rules.reflect && card.v === 'rev' && card.c === s.color) return true;
    return false;
  }
  if (card.c === 'w') return true;
  return card.c === s.color || card.v === t.v;
}

export function canJumpIn(s, pid, card) {
  if (!s.rules.jumpIn || s.phase !== 'play' || s.pending > 0 || !card) return false;
  if (current(s).id === pid) return false;
  const t = top(s);
  return card.c !== 'w' && t.c !== 'w' && card.c === t.c && card.v === t.v;
}

export function canChallenge(s, pid) {
  return !!(s.rules.challenge && s.phase === 'play' && s.lastD4 && s.pending === 4 &&
    top(s).v === 'd4' && current(s).id === pid && s.lastD4.by !== pid);
}

export function playableIds(s, pid) {
  const p = playerOf(s, pid);
  if (!p) return [];
  return p.hand.filter((c) => isPlayable(s, pid, c)).map((c) => c.id);
}

function fail(msg) { return { ok: false, error: msg }; }

export function play(s, pid, cardId, opts = {}) {
  const p = playerOf(s, pid);
  if (!p) return fail('Không có người chơi');
  const card = p.hand.find((c) => c.id === cardId);
  if (!card) return fail('Không có lá này');
  if (!isPlayable(s, pid, card)) return fail('Lá này chưa đánh được');
  if (card.c === 'w' && !COLORS.includes(opts.color)) return fail('Chọn màu');
  const jump = current(s).id !== pid;
  const reflect = s.pending > 0 && card.v === 'rev';
  const prevColor = s.color;

  if (card.v === 'd4') {
    s.lastD4 = { by: pid, hadMatch: p.hand.some((c) => c.id !== card.id && c.c === prevColor) };
  } else {
    s.lastD4 = null;
  }

  p.hand = p.hand.filter((c) => c.id !== cardId);
  s.discard.push(card);
  clearVulnerableIfOther(s, pid);
  if (jump) s.turn = idxOf(s, pid);
  s.drawn = null;
  s.color = card.c === 'w' ? opts.color : card.c;
  s.seq++;
  emit(s, { type: 'play', pid, card, jump, reflect, color: s.color });

  // NoU: còn 1 lá
  if (p.hand.length === 1) {
    if (p.armed) { p.safe = true; emit(s, { type: 'nou', pid }); }
    else { p.safe = false; s.vulnerable = pid; }
  } else { p.safe = false; }
  p.armed = false;

  if (p.hand.length === 0) {
    endRound(s, pid);
    return { ok: true };
  }

  const n = s.players.length;
  switch (card.v) {
    case 'skip': {
      const victim = s.players[mod(s.turn + s.dir, n)];
      emit(s, { type: 'skip', pid: victim.id });
      advance(s, 2);
      break;
    }
    case 'rev': {
      s.dir *= -1;
      emit(s, { type: 'reverse', pid, dir: s.dir, reflect });
      if (reflect) advance(s, 1);
      else advance(s, n === 2 ? 2 : 1);
      break;
    }
    case 'd2':
    case 'd4': {
      s.pending += card.v === 'd2' ? 2 : 4;
      s.pendingKind = card.v;
      advance(s, 1);
      emit(s, { type: 'attack', pid, target: current(s).id, amount: s.pending });
      if (!s.rules.stack && !s.rules.reflect && !canChallenge(s, current(s).id)) {
        // không có cách đỡ: rút luôn
        takePending(s, current(s));
      }
      break;
    }
    case '7':
    case '0': {
      if (s.rules.sevenZero && card.v === '7') {
        const target = playerOf(s, opts.target);
        const tgt = target && target.id !== pid ? target : s.players.filter((x) => x.id !== pid).sort((a, b) => a.hand.length - b.hand.length)[0];
        [p.hand, tgt.hand] = [tgt.hand, p.hand];
        emit(s, { type: 'swap', pid, target: tgt.id });
        normalizeNoU(s);
      } else if (s.rules.sevenZero && card.v === '0') {
        const hands = s.players.map((x) => x.hand);
        s.players.forEach((x, i) => { x.hand = hands[mod(i - s.dir, n)]; });
        emit(s, { type: 'rotate', pid, dir: s.dir });
        normalizeNoU(s);
      }
      advance(s, 1);
      break;
    }
    default:
      advance(s, 1);
  }
  return { ok: true };
}

function normalizeNoU(s) {
  s.vulnerable = null;
  for (const x of s.players) { x.safe = x.hand.length === 1; x.armed = false; }
}

function takePending(s, p) {
  const amount = s.pending;
  const got = drawCards(s, p, amount);
  s.pending = 0;
  s.pendingKind = null;
  s.lastD4 = null;
  emit(s, { type: 'draw', pid: p.id, count: got.length, cards: got, penalty: true });
  advance(s, 1);
}

export function draw(s, pid) {
  const p = current(s);
  if (s.phase !== 'play' || p.id !== pid) return fail('Chưa tới lượt');
  if (s.drawn != null) return fail('Đã rút rồi — đánh lá vừa rút hoặc bỏ lượt');
  clearVulnerableIfOther(s, pid);
  s.seq++;
  if (s.pending > 0) { takePending(s, p); return { ok: true }; }
  const got = [];
  for (;;) {
    const c = drawCards(s, p, 1)[0];
    if (!c) break;
    got.push(c);
    if (isPlayable(s, pid, c) || !s.rules.drawUntil) break;
  }
  emit(s, { type: 'draw', pid, count: got.length, cards: got });
  const last = got[got.length - 1];
  if (last && isPlayable(s, pid, last)) s.drawn = last.id;
  else advance(s, 1);
  return { ok: true };
}

export function pass(s, pid) {
  if (s.phase !== 'play' || current(s).id !== pid) return fail('Chưa tới lượt');
  if (s.drawn == null) return fail('Phải rút bài trước');
  s.seq++;
  emit(s, { type: 'pass', pid });
  advance(s, 1);
  return { ok: true };
}

export function callNoU(s, pid) {
  const p = playerOf(s, pid);
  if (!p || s.phase !== 'play') return fail('');
  if (p.hand.length === 1 && !p.safe) {
    p.safe = true;
    if (s.vulnerable === pid) s.vulnerable = null;
    s.seq++;
    emit(s, { type: 'nou', pid });
    return { ok: true };
  }
  if (p.hand.length === 2 && current(s).id === pid && !p.armed) {
    p.armed = true;
    s.seq++;
    emit(s, { type: 'nou', pid, armed: true });
    return { ok: true };
  }
  return fail('Chưa cần báo');
}

export function catchNoU(s, pid, targetId) {
  if (s.phase !== 'play' || pid === targetId) return fail('');
  if (s.vulnerable !== targetId) return fail('Muộn rồi');
  const t = playerOf(s, targetId);
  s.vulnerable = null;
  const got = drawCards(s, t, 2);
  s.seq++;
  emit(s, { type: 'caught', pid, target: targetId, count: got.length, cards: got });
  return { ok: true };
}

export function challenge(s, pid) {
  if (!canChallenge(s, pid)) return fail('Không thể thách thức');
  const off = playerOf(s, s.lastD4.by);
  const me = playerOf(s, pid);
  const guilty = s.lastD4.hadMatch;
  s.seq++;
  s.pending = 0;
  s.pendingKind = null;
  s.lastD4 = null;
  if (guilty) {
    const got = drawCards(s, off, 4);
    emit(s, { type: 'challenge', pid, target: off.id, win: true, count: got.length, cards: got, loser: off.id });
    s.turnStartedAt = s._now ? s._now() : Date.now();
  } else {
    const got = drawCards(s, me, 6);
    emit(s, { type: 'challenge', pid, target: off.id, win: false, count: got.length, cards: got, loser: pid });
    advance(s, 1);
  }
  return { ok: true };
}

// Hết giờ / người rớt mạng: hành động mặc định
export function autoAct(s) {
  if (s.phase !== 'play') return;
  const p = current(s);
  if (s.drawn != null) { pass(s, p.id); return; }
  draw(s, p.id);
  if (s.phase === 'play' && current(s).id === p.id && s.drawn != null) pass(s, p.id);
}

function endRound(s, pid) {
  s.phase = 'over';
  s.winner = pid;
  s.vulnerable = null;
  let pts = 0;
  for (const p of s.players) if (p.id !== pid) for (const c of p.hand) pts += cardPoints(c);
  s.roundPoints = pts;
  s.scores[pid] = (s.scores[pid] || 0) + pts;
  emit(s, { type: 'win', pid, points: pts });
}

export function applyAction(s, pid, a) {
  switch (a && a.a) {
    case 'play': return play(s, pid, a.cardId, { color: a.color, target: a.target });
    case 'draw': return draw(s, pid);
    case 'pass': return pass(s, pid);
    case 'nou': return callNoU(s, pid);
    case 'catch': return catchNoU(s, pid, a.target);
    case 'challenge': return challenge(s, pid);
    default: return fail('Hành động không hợp lệ');
  }
}

// View riêng cho từng người: ẩn bài của người khác
export function viewFor(s, pid, now = Date.now()) {
  const me = playerOf(s, pid);
  const remainingMs = s.rules.turnSeconds > 0 ? Math.max(0, s.turnStartedAt + s.rules.turnSeconds * 1000 - now) : null;
  return {
    phase: s.phase,
    you: pid,
    hand: me ? me.hand.slice() : [],
    playable: me ? playableIds(s, pid) : [],
    jumpable: me ? me.hand.filter((c) => canJumpIn(s, pid, c)).map((c) => c.id) : [],
    players: s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, bot: p.bot, count: p.hand.length, safe: p.safe, armed: p.armed, hand: s.phase === 'over' ? p.hand : undefined })),
    top: top(s),
    deckCount: s.deck.length,
    turn: current(s).id,
    dir: s.dir,
    color: s.color,
    pending: s.pending,
    pendingKind: s.pendingKind,
    drawn: current(s).id === pid ? s.drawn : null,
    vulnerable: s.vulnerable,
    canChallenge: canChallenge(s, pid),
    winner: s.winner,
    roundPoints: s.roundPoints,
    scores: s.scores,
    rules: s.rules,
    seq: s.seq,
    remainingMs,
    events: s.events.map((e) => (e.cards && cardOwner(e) !== pid ? { ...e, cards: undefined } : e)),
  };
}

// Ai là người nhận các lá trong sự kiện rút bài
export function cardOwner(e) {
  if (e.type === 'caught') return e.target;
  if (e.type === 'challenge') return e.loser;
  return e.pid;
}
