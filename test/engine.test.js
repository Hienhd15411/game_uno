import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { botDecide, botJumpCard } from '../src/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const total = (s) => s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);
let fakeId = 1000;
const C = (c, v) => ({ id: fakeId++, c, v });

function setup(n = 3, rules = {}) {
  const s = E.createGame(P(n), rules, { rng: E.mulberry32(7) });
  s.turn = 0;
  return s;
}
function force(s, topCard, hands) {
  s.discard.push(topCard);
  s.color = topCard.c === 'w' ? s.color : topCard.c;
  hands.forEach((h, i) => { if (h) s.players[i].hand = h; });
}

test('bộ bài 108 lá, chia 7 lá, lá mở là lá số', () => {
  assert.equal(E.buildDeck().length, 108);
  assert.equal(E.buildDeck(2, true).length, 220);
  assert.equal(new Set(E.buildDeck(3, true).map((c) => c.id)).size, 330);
  const s = E.createGame(P(4), {}, { rng: E.mulberry32(1) });
  for (const p of s.players) assert.equal(p.hand.length, 7);
  assert.match(E.top(s).v, /^\d$/);
  assert.equal(total(s), 110, '108 lá + 2 lá +10');
  assert.equal(total(E.createGame(P(4), { plus10: false }, { rng: E.mulberry32(1) })), 108);
});

test('luật đánh cơ bản: cùng màu / cùng số / đổi màu', () => {
  const s = setup();
  const a = C('r', '5'), b = C('b', '5'), c = C('g', '3'), w = C('w', 'wild');
  force(s, C('r', '9'), [[a, b, c, w]]);
  assert.ok(E.isPlayable(s, 'p0', a));
  assert.ok(!E.isPlayable(s, 'p0', b));
  assert.ok(E.isPlayable(s, 'p0', w));
  assert.equal(E.play(s, 'p0', w.id, {}).ok, false, 'đổi màu bắt buộc chọn màu');
  assert.ok(E.play(s, 'p0', w.id, { color: 'g' }).ok);
  assert.equal(s.color, 'g');
  assert.equal(E.current(s).id, 'p1');
});

test('cấm lượt và đảo chiều (2 người = cấm lượt)', () => {
  const s = setup(3);
  const sk = C('r', 'skip');
  force(s, C('r', '1'), [[sk, C('y', '1')]]);
  E.play(s, 'p0', sk.id);
  assert.equal(E.current(s).id, 'p2');
  const s2 = setup(2);
  const rv = C('r', 'rev');
  force(s2, C('r', '1'), [[rv, C('y', '1')]]);
  E.play(s2, 'p0', rv.id);
  assert.equal(E.current(s2).id, 'p0');
});

test('cộng dồn +2 rồi +4, người cuối rút tổng', () => {
  const s = setup(3);
  const a = C('r', 'd2'), b = C('b', 'd2'), d4 = C('w', 'd4');
  force(s, C('r', '1'), [[a, C('y', '1')], [b, C('y', '2')], [d4, C('y', '3')]]);
  E.play(s, 'p0', a.id);
  assert.equal(s.pending, 2);
  assert.ok(E.play(s, 'p1', b.id).ok);
  assert.ok(E.play(s, 'p2', d4.id, { color: 'g' }).ok);
  assert.equal(s.pending, 8);
  const before = s.players[0].hand.length;
  E.draw(s, 'p0');
  assert.equal(s.players[0].hand.length, before + 8);
  assert.equal(E.current(s).id, 'p1');
});

test('NoU! đảo chiều cùng màu dội lượt phạt về người tấn công', () => {
  const s = setup(4);
  const a = C('r', 'd2'), rv = C('r', 'rev');
  force(s, C('r', '1'), [[a, C('y', '1')], [rv, C('y', '2'), C('y', '3')]]);
  E.play(s, 'p0', a.id);
  assert.equal(E.current(s).id, 'p1');
  assert.ok(E.play(s, 'p1', rv.id).ok);
  assert.equal(E.current(s).id, 'p0');
  assert.equal(s.pending, 2);
});

test('chen ngang với lá giống hệt', () => {
  const s = setup(4);
  const a = C('g', '7'), b = C('g', '7'), other = C('g', '8');
  force(s, C('g', '2'), [[a, C('y', '1')], null, [b, other, C('b', '1')]]);
  E.play(s, 'p0', a.id);
  assert.equal(E.current(s).id, 'p1');
  assert.ok(!E.isPlayable(s, 'p2', other));
  assert.ok(E.isPlayable(s, 'p2', b));
  assert.ok(E.play(s, 'p2', b.id).ok);
  assert.equal(E.current(s).id, 'p3', 'lượt chạy tiếp từ người chen');
});

test('quên báo NoU bị bắt +2, báo sớm thì an toàn', () => {
  const s = setup(3);
  const a = C('r', '4');
  force(s, C('r', '1'), [[a, C('y', '1')]]);
  E.play(s, 'p0', a.id);
  assert.equal(s.vulnerable, 'p0');
  assert.ok(E.catchNoU(s, 'p2', 'p0').ok);
  assert.equal(s.players[0].hand.length, 3);
  // báo sớm
  const s2 = setup(3);
  const b = C('r', '4');
  force(s2, C('r', '1'), [[b, C('y', '1')]]);
  assert.ok(E.callNoU(s2, 'p0').ok);
  E.play(s2, 'p0', b.id);
  assert.equal(s2.vulnerable, null);
  assert.equal(E.catchNoU(s2, 'p1', 'p0').ok, false);
});

test('cơ hội bắt hết khi người kế tiếp hành động', () => {
  const s = setup(3);
  const a = C('r', '4');
  force(s, C('r', '1'), [[a, C('y', '1')]]);
  E.play(s, 'p0', a.id);
  E.draw(s, 'p1');
  assert.equal(s.vulnerable, null);
});

test('thách thức +4: có tội thì người đánh rút 4, vô tội thì người thách rút 6', () => {
  const s = setup(3, { stack: false, reflect: false });
  const d4 = C('w', 'd4');
  force(s, C('r', '1'), [[d4, C('r', '9'), C('y', '1')]]);
  E.play(s, 'p0', d4.id, { color: 'b' });
  assert.ok(E.canChallenge(s, 'p1'));
  const h0 = s.players[0].hand.length;
  E.challenge(s, 'p1');
  assert.equal(s.players[0].hand.length, h0 + 4);
  assert.equal(E.current(s).id, 'p1');

  const s2 = setup(3, { stack: false, reflect: false });
  const d42 = C('w', 'd4');
  force(s2, C('r', '1'), [[d42, C('y', '9'), C('y', '1')]]);
  E.play(s2, 'p0', d42.id, { color: 'b' });
  const h1 = s2.players[1].hand.length;
  E.challenge(s2, 'p1');
  assert.equal(s2.players[1].hand.length, h1 + 6);
  assert.equal(E.current(s2).id, 'p2');
});

test('lá 0: đổi cả tay bài với người được chọn; lá 7 không có hiệu ứng', () => {
  const s = setup(3);
  const zero = C('r', '0');
  const h2 = [C('b', '1'), C('b', '2'), C('b', '3'), C('b', '4')];
  force(s, C('r', '1'), [[zero, C('y', '1'), C('y', '2')], null, h2]);
  assert.ok(E.play(s, 'p0', zero.id, { target: 'p2' }).ok);
  assert.equal(s.players[0].hand, h2);
  assert.equal(s.players[2].hand.length, 2);
  assert.equal(E.current(s).id, 'p1');
  const s2 = setup(3);
  const seven = C('r', '7');
  force(s2, C('r', '1'), [[seven, C('y', '1')]]);
  const h1 = s2.players[1].hand.length;
  E.play(s2, 'p0', seven.id);
  assert.equal(s2.players[1].hand.length, h1);
});

test('rút bài thường chỉ 1 lá; khi bị phạt thì nhận đúng tổng chuỗi', () => {
  const s = setup(3, { drawUntil: false });
  force(s, C('r', '1'), [[C('b', '9'), C('y', '8')]]);
  E.draw(s, 'p0');
  assert.equal(s.players[0].hand.length, 3);
  const s2 = setup(3);
  const a = C('r', 'd2'), b = C('r', 'd2');
  force(s2, C('r', '1'), [[a, C('y', '1')], [b, C('y', '2')], [C('y', '3'), C('b', '4')]]);
  E.play(s2, 'p0', a.id); E.play(s2, 'p1', b.id);
  assert.deepEqual(s2.pendingChain, [2, 2]);
  E.draw(s2, 'p2');
  assert.equal(s2.players[2].hand.length, 6);
  const ev = s2.events.filter((e) => e.type === 'draw').pop();
  assert.deepEqual(ev.chain, [2, 2]);
});

test('view ẩn bài người khác', () => {
  const s = E.createGame(P(3), {}, { rng: E.mulberry32(3) });
  const v = E.viewFor(s, 'p1');
  assert.equal(v.hand.length, 7);
  assert.ok(v.players.every((p) => p.hand === undefined));
  E.draw(s, E.current(s).id);
  const drawer = E.current(s).id;
  const other = s.players.find((p) => p.id !== drawer && p.id !== E.current(s).id);
  const ev = E.viewFor(s, other ? other.id : 'p1').events.filter((e) => e.type === 'draw').pop();
  if (ev && ev.pid !== (other ? other.id : 'p1')) assert.equal(ev.cards, undefined);
});

test('đánh nhiều lá giống hệt; khác màu thì không', () => {
  const s = setup(3);
  const a = C('r', '5'), b = C('r', '5'), c = C('b', '5');
  force(s, C('r', '1'), [[a, b, c, C('y', '1')]]);
  assert.equal(E.play(s, 'p0', [a.id, c.id]).ok, false);
  assert.ok(E.play(s, 'p0', [a.id, b.id]).ok);
  assert.equal(s.players[0].hand.length, 2);
  assert.equal(E.current(s).id, 'p1');
});

test('2 lá +2 cùng màu = +4; 2 lá +4 chọn 1 màu = +8; +10 chồng lên tất cả', () => {
  const s = setup(3);
  const a = C('g', 'd2'), b = C('g', 'd2');
  const d4a = C('w', 'd4'), d4b = C('w', 'd4');
  const ten = C('w', 'd10');
  force(s, C('g', '1'), [[a, b, C('y', '1')], [d4a, d4b, C('y', '2')], [ten, C('y', '3')]]);
  E.play(s, 'p0', [a.id, b.id]);
  assert.equal(s.pending, 4);
  assert.equal(E.play(s, 'p1', [d4a.id, d4b.id], {}).ok, false, 'phải chọn màu');
  assert.ok(E.play(s, 'p1', [d4a.id, d4b.id], { color: 'b' }).ok);
  assert.equal(s.pending, 12);
  assert.equal(s.color, 'b');
  assert.ok(E.play(s, 'p2', ten.id, { color: 'r' }).ok);
  assert.equal(s.pending, 22);
  assert.ok(!E.canChallenge(s, 'p0'));
});

test('2 lá Đảo chiều cùng màu: được đánh tiếp, chiều giữ nguyên', () => {
  const s = setup(4);
  const a = C('y', 'rev'), b = C('y', 'rev');
  force(s, C('y', '1'), [[a, b, C('y', '2'), C('b', '3')]]);
  assert.ok(E.play(s, 'p0', [a.id, b.id]).ok);
  assert.equal(E.current(s).id, 'p0');
  assert.equal(s.dir, 1);
  assert.ok(E.isPlayable(s, 'p0', s.players[0].hand[0]));
});

test('2 lá Cấm lượt: cấm 2 người kế tiếp', () => {
  const s = setup(4);
  const a = C('r', 'skip'), b = C('r', 'skip');
  force(s, C('r', '1'), [[a, b, C('y', '2')]]);
  E.play(s, 'p0', [a.id, b.id]);
  assert.equal(E.current(s).id, 'p3');
});

test('báo NoU sớm khi đánh nhiều lá để còn 1', () => {
  const s = setup(3);
  const a = C('r', '5'), b = C('r', '5');
  force(s, C('r', '1'), [[a, b, C('y', '1')]]);
  assert.ok(E.callNoU(s, 'p0').ok);
  E.play(s, 'p0', [a.id, b.id]);
  assert.equal(s.vulnerable, null);
  assert.ok(s.players[0].safe);
});

test('5 người tự dùng 2 bộ bài; hết nọc thì xáo lại bài đã đánh', () => {
  const s = E.createGame(P(5), {}, { rng: E.mulberry32(5) });
  assert.equal(total(s), 220);
  s.discard.unshift(...s.deck.splice(0));
  E.draw(s, E.current(s).id);
  assert.ok(s.events.some((e) => e.type === 'reshuffle'));
  assert.equal(total(s), 220);
});

test('mô phỏng 300 ván toàn bot: bảo toàn số lá, ván luôn kết thúc', () => {
  for (let g = 0; g < 300; g++) {
    const rng = E.mulberry32(g + 11);
    const rules = { multi: g % 2 === 0, zeroSwap: g % 3 !== 1, drawUntil: g % 3 === 0, stack: g % 5 !== 0 };
    const s = E.createGame(P(2 + (g % 7)), rules, { rng });
    const T = total(s);
    let steps = 0;
    while (s.phase === 'play' && steps < 5000) {
      steps++;
      // đôi khi có người chen ngang / bắt NoU / báo NoU
      if (s.vulnerable && rng() < 0.3) {
        const catcher = s.players.find((p) => p.id !== s.vulnerable);
        E.catchNoU(s, catcher.id, s.vulnerable);
      }
      for (const p of s.players) if (p.hand.length === 2 && E.current(s).id === p.id && rng() < 0.5) E.callNoU(s, p.id);
      const jumper = s.players.find((p) => botJumpCard(s, p.id));
      if (jumper && rng() < 0.5) { E.play(s, jumper.id, botJumpCard(s, jumper.id).id); continue; }
      const cur = E.current(s);
      const act = botDecide(s, cur.id, rng);
      const res = E.applyAction(s, cur.id, act);
      if (!res.ok) E.autoAct(s);
      assert.equal(total(s), T);
    }
    assert.equal(s.phase, 'over', 'ván ' + g + ' không kết thúc');
    assert.equal(s.players.find((p) => p.id === s.winner).hand.length, 0);
  }
});
