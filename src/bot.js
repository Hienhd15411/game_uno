// Bot đơn giản: chỉ dùng bài trên tay mình + số lá của người khác (không nhìn trộm).
import { COLORS, current, isPlayable, canChallenge, canJumpIn, groupMates } from './engine.js';

function bestColor(hand) {
  const cnt = { r: 0, y: 0, g: 0, b: 0 };
  for (const c of hand) if (cnt[c.c] != null) cnt[c.c]++;
  return COLORS.slice().sort((a, b) => cnt[b] - cnt[a])[0];
}

const rank = (c, threat) => {
  // điểm thấp hơn = ưu tiên đánh trước
  if (c.v === 'd4' || c.v === 'd10') return threat ? 1 : 9;
  if (c.c === 'w') return threat ? 6 : 8;
  if (c.v === 'd2' || c.v === 'skip') return threat ? 0 : 4;
  if (c.v === 'rev') return 3;
  return 2 - Number(c.v) / 10; // ưu tiên xả lá điểm cao
};

export function botDecide(s, pid, rng = Math.random) {
  const me = s.players.find((p) => p.id === pid);
  if (!me || current(s).id !== pid || s.phase !== 'play') return null;
  const n = s.players.length;
  const next = s.players[(((s.turn + s.dir) % n) + n) % n];
  const threat = next.hand.length <= 2;
  const playable = me.hand.filter((c) => isPlayable(s, pid, c));

  if (s.pending > 0) {
    const reflect = playable.find((c) => c.v === 'rev');
    const stack = playable.find((c) => c.v === 'd2') || playable.find((c) => c.v === 'd4');
    const pick = reflect || stack;
    if (pick) return withChoices(s, me, pick);
    if (canChallenge(s, pid) && rng() < 0.35) return { a: 'challenge' };
    return { a: 'draw' };
  }
  if (s.drawn != null) {
    const c = me.hand.find((x) => x.id === s.drawn);
    return c && isPlayable(s, pid, c) ? withChoices(s, me, c) : { a: 'pass' };
  }
  if (!playable.length) return { a: 'draw' };
  playable.sort((a, b) => rank(a, threat) - rank(b, threat));
  return withChoices(s, me, playable[0]);
}

function withChoices(s, me, card) {
  const act = { a: 'play', cardId: card.id };
  // đánh kèm mọi lá giống hệt (trừ khi đang phản đòn bằng Đảo chiều — 1 lá là đủ)
  const mates = s.pending > 0 && card.v === 'rev' ? [] : groupMates(s, me.id, card.id);
  if (mates.length) act.cardIds = [card.id, ...mates];
  const used = new Set(act.cardIds || [card.id]);
  if (card.c === 'w') act.color = bestColor(me.hand.filter((c) => !used.has(c.id)));
  if (card.v === '0' && s.rules.zeroSwap) {
    const others = s.players.filter((p) => p.id !== me.id).sort((a, b) => a.hand.length - b.hand.length);
    act.target = others[0].id;
  }
  return act;
}

export function botJumpCard(s, pid) {
  const me = s.players.find((p) => p.id === pid);
  return me ? me.hand.find((c) => canJumpIn(s, pid, c)) : null;
}
