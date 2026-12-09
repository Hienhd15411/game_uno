// Fuzz: chơi ngẫu nhiên (kể cả thao tác sai cố ý) và kiểm tra bất biến sau MỖI bước.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { botDecide, botJumpCard } from '../src/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const total = (s) => s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);
const allIds = (s) => [...s.deck, ...s.discard, ...s.players.flatMap((p) => p.hand)].map((c) => c.id);

function checkInvariants(s, T, ctx) {
  assert.equal(total(s), T, 'mất/thừa lá ' + ctx);
  const ids = allIds(s);
  assert.equal(new Set(ids).size, ids.length, 'trùng lá ' + ctx);
  assert.ok(s.pending >= 0, 'pending âm ' + ctx);
  assert.equal(s.pending, s.pendingChain.reduce((a, b) => a + b, 0), 'chuỗi phạt lệch tổng ' + ctx);
  assert.ok(E.COLORS.includes(s.color), 'màu hiện tại sai ' + ctx);
  if (s.phase === 'play') assert.ok(s.players.every((p) => p.hand.length > 0), 'có người 0 lá mà ván chưa kết thúc ' + ctx);
  if (s.vulnerable) assert.equal(s.players.find((p) => p.id === s.vulnerable).hand.length, 1, 'bắt nhầm người ' + ctx);
}

test('fuzz 1500 ván: không kẹt, bất biến luôn đúng, rút thường +1, nhận phạt = tổng chuỗi', () => {
  for (let g = 0; g < 1500; g++) {
    const rng = E.mulberry32(1000 + g);
    const rules = {
      stack: rng() < 0.8, reflect: rng() < 0.7, jumpIn: rng() < 0.6, multi: rng() < 0.7, plus10: rng() < 0.7,
      zeroSwap: rng() < 0.6, challenge: rng() < 0.6, drawUntil: rng() < 0.3, decks: Math.floor(rng() * 4),
    };
    const s = E.createGame(P(2 + Math.floor(rng() * 7)), rules, { rng });
    const T = total(s);
    checkInvariants(s, T, `ván ${g} lúc chia`);
    let steps = 0;
    while (s.phase === 'play' && steps++ < 6000) {
      const ctx = `ván ${g} bước ${steps}`;
      const cur = E.current(s);
      const r = rng();
      // thao tác sai cố ý: không được làm hỏng state
      if (r < 0.05) {
        const other = s.players.find((p) => p.id !== cur.id);
        const before = JSON.stringify(s.players.map((p) => p.hand.length));
        assert.equal(E.draw(s, other.id).ok, false, 'người ngoài lượt rút được ' + ctx);
        assert.equal(E.pass(s, other.id).ok || false, false);
        assert.equal(JSON.stringify(s.players.map((p) => p.hand.length)), before, 'thao tác sai làm đổi bài ' + ctx);
        continue;
      }
      if (r < 0.08 && s.vulnerable) {
        const c = s.players.find((p) => p.id !== s.vulnerable);
        const t = s.players.find((p) => p.id === s.vulnerable);
        const n0 = t.hand.length;
        const res = E.catchNoU(s, c.id, t.id);
        if (res.ok) assert.ok(t.hand.length === n0 + 2 || s.deck.length === 0, 'bắt NoU không +2 ' + ctx);
        checkInvariants(s, T, ctx);
        continue;
      }
      if (r < 0.12) {
        const j = s.players.find((p) => botJumpCard(s, p.id));
        if (j) { assert.ok(E.play(s, j.id, botJumpCard(s, j.id).id).ok, 'chen ngang hợp lệ bị từ chối ' + ctx); checkInvariants(s, T, ctx); continue; }
      }
      if (r < 0.2 && s.drawn == null) {
        // rút: thường đúng 1 lá (hoặc tới khi đánh được), phạt đúng tổng chuỗi
        const n0 = cur.hand.length;
        const pend = s.pending;
        const deckAvail = s.deck.length + s.discard.length - 1;
        assert.ok(E.draw(s, cur.id).ok, 'rút hợp lệ bị từ chối ' + ctx);
        const got = cur.hand.length - n0;
        if (pend > 0) assert.equal(got, Math.min(pend, deckAvail), 'nhận phạt sai số lá ' + ctx);
        else if (!s.rules.drawUntil) assert.equal(got, Math.min(1, deckAvail), 'rút thường không phải 1 lá ' + ctx);
        checkInvariants(s, T, ctx);
        continue;
      }
      if (cur.hand.length <= 3 && rng() < 0.5) E.callNoU(s, cur.id);
      const ev0 = s.evSeq;
      const act = botDecide(s, cur.id, rng);
      const res = act ? E.applyAction(s, cur.id, act) : { ok: false };
      if (!res.ok) E.autoAct(s);
      assert.ok(s.evSeq > ev0, 'ván bị kẹt, không tiến triển ' + ctx);
      checkInvariants(s, T, ctx);
    }
  }
});

test('view gửi cho client không lộ bài người khác (kể cả trong sự kiện)', () => {
  for (let g = 0; g < 200; g++) {
    const rng = E.mulberry32(77 + g);
    const s = E.createGame(P(4), { multi: true, zeroSwap: true }, { rng });
    let steps = 0;
    while (s.phase === 'play' && steps++ < 300) {
      const cur = E.current(s);
      const res = E.applyAction(s, cur.id, botDecide(s, cur.id, rng));
      if (!res.ok) E.autoAct(s);
      for (const p of s.players) {
        const v = E.viewFor(s, p.id);
        if (s.phase === 'play') assert.ok(v.players.every((x) => x.hand === undefined));
        for (const e of v.events) if (e.cards) assert.equal(E.cardOwner(e), p.id, 'lộ lá rút của người khác');
      }
    }
  }
});
