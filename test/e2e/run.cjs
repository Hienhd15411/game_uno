// Kiểm thử giao diện bằng trình duyệt thật (Playwright). Tự dựng server tĩnh, chơi như người thật.
// Chạy: node test/e2e/run.cjs   (cần: npm i --no-save playwright && npx playwright install chromium)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, () => resolve(srv));
  });
}

const results = [];
let BASE = '';
let browser;

async function scenario(name, fn) {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 860 } });
  const errors = [];
  const page = async (who) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${who}: ${e.message}`));
    return p;
  };
  const t0 = Date.now();
  try {
    await fn(page);
    if (errors.length) throw new Error('Lỗi JS trên trang: ' + errors.join(' | '));
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✔ ${name} (${Date.now() - t0}ms)`);
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`  ✘ ${name}\n      ${e.message.split('\n').slice(0, process.env.E2E_VERBOSE ? 25 : 1).join('\n      ')}`);
  }
  await ctx.close();
}

function expect(cond, msg) { if (!cond) throw new Error(msg); }

async function createRoom(page, { bots = 1, guest = false, rules = {} } = {}) {
  const host = await page('host');
  await host.goto(BASE + '/?net=local&debug=1');
  await host.fill('#nm', 'Chủ');
  await host.click('#create');
  await host.waitForSelector('.room-code .code');
  const code = (await host.textContent('.room-code .code')).trim();
  let g = null;
  if (guest) {
    g = await page('guest');
    await g.goto(BASE + '/?net=local&debug=1');
    await g.fill('#nm', 'Khách');
    await g.fill('#code', code);
    await g.click('#join');
    await host.waitForFunction(() => document.querySelectorAll('.seat-list li').length === 2);
  }
  for (let i = 0; i < bots; i++) await host.click('#addbot');
  await host.evaluate((r) => window.__nou.room.setRules(r), { turnSeconds: 0, ...rules });
  return { host, guest: g, code };
}

async function start(host, guest) {
  await host.click('#start');
  await host.waitForSelector('.game');
  if (guest) await guest.waitForSelector('.game');
  await host.waitForTimeout(300);
}

// Dựng tình huống trên máy chủ phòng: dừng bot, đặt lượt + bài cho người chơi 0 (chủ phòng)
async function rig(host, setup) {
  await host.evaluate((src) => {
    const r = window.__nou.room;
    r.clearTimers();
    const s = r.state;
    // eslint-disable-next-line no-new-func
    new Function('s', 'r', src)(s, r);
    r.push();
  }, setup);
  await host.waitForTimeout(250);
}

const handLen = (p) => p.evaluate(() => window.__nou.view.hand.length);
// Chạm như người thật: tìm điểm trên lá mà lá đó thực sự nằm trên cùng (lá xoè đè nhau, đang trượt…)
async function tapSel(p, sel) {
  for (let i = 0; i < 20; i++) {
    const pt = await p.evaluate((q) => {
      const el = document.querySelector(q);
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      // chạm vào GIỮA phần đang lộ ra (như người thật), không chạm sát mép:
      // Chrome trên điện thoại tự "nắn" cú chạm sát mép sang phần tử bên cạnh
      for (const fy of [0.55, 0.4, 0.7, 0.25]) {
        const xs = [];
        for (let x = Math.max(0, r.left + 2); x < Math.min(innerWidth, r.right - 2); x += 3) {
          const hit = document.elementFromPoint(x, r.top + r.height * fy);
          if (hit && el.contains(hit)) xs.push(x);
        }
        if (xs.length) return { x: xs[Math.floor(xs.length / 2)], y: r.top + r.height * fy };
      }
      return null;
    }, sel);
    if (pt) { await p.mouse.click(pt.x, pt.y); return; }
    await p.waitForTimeout(100);
  }
  throw new Error(`không chạm được ${sel}`);
}
const tap = (p, id) => tapSel(p, `#hand .slot[data-id="${id}"] .hc`);

(async () => {
  const srv = await serve();
  BASE = `http://localhost:${srv.address().port}`;
  browser = await chromium.launch();
  console.log('E2E NoU —', BASE);

  await scenario('Rút bài thường: mỗi lần đúng 1 lá (chủ phòng và khách)', async (page) => {
    const { host, guest } = await createRoom(page, { bots: 1, guest: true, rules: { drawUntil: false } });
    await start(host, guest);
    let checked = 0;
    for (let i = 0; i < 60 && checked < 12; i++) {
      for (const p of [host, guest]) {
        const v = await p.evaluate(() => window.__nou.view);
        if (v.phase !== 'play' || v.turn !== v.you) continue;
        if (v.drawn != null) { await p.click('#a-pass'); continue; }
        if (v.pending > 0) { await p.click('#a-draw'); continue; }
        const before = v.hand.length;
        await p.click('#a-draw');
        await p.waitForTimeout(200);
        const after = await handLen(p);
        expect(after - before === 1, `bấm Rút bài nhưng tăng ${after - before} lá`);
        checked++;
      }
      await host.waitForTimeout(400);
    }
    expect(checked >= 4, 'không đủ lượt để kiểm tra');
  });

  await scenario('Đang bị phạt: chạm nọc KHÔNG tự nhận; bấm "Nhận +N" nhận đúng N', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    await rig(host, `s.turn = 0; s.drawn = null; s.color = 'g'; s.discard.push({ id: 9100, c: 'w', v: 'd4' });
      s.pending = 6; s.pendingKind = 'd4'; s.pendingChain = [2, 4]; s.lastD4 = null;
      s.players[0].hand = [{ id: 9101, c: 'r', v: '1' }, { id: 9102, c: 'b', v: '2' }, { id: 9103, c: 'y', v: '3' }];`);
    await host.click('#deck');
    await host.waitForTimeout(300);
    expect((await handLen(host)) === 3, 'chạm nọc khi bị phạt mà vẫn nhận bài');
    expect(await host.isVisible('.toast.err'), 'không có thông báo nhắc đỡ/nhận');
    const btn = await host.textContent('#a-draw');
    expect(btn.includes('+6'), `nút nhận phải ghi +6, đang là "${btn}"`);
    await host.click('#a-draw');
    await host.waitForTimeout(300);
    expect((await handLen(host)) === 9, `nhận phạt sai: ${await handLen(host)} lá`);
  });

  await scenario('Combo: 2 lá +2 cùng màu = +4', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    await rig(host, `s.turn = 0; s.pending = 0; s.pendingChain = []; s.drawn = null; s.color = 'g'; s.discard.push({ id: 9200, c: 'g', v: '3' });
      s.players[0].hand = [{ id: 9201, c: 'g', v: 'd2' }, { id: 9202, c: 'g', v: 'd2' }, { id: 9203, c: 'b', v: '5' }];`);
    await tap(host, 9201);
    expect(await host.isVisible('#hand .slot[data-id="9202"] .hc.mate'), 'lá giống hệt không được gợi ý đánh kèm');
    await tap(host, 9202);
    expect((await host.textContent('#a-play')).includes('2 lá'), 'nút Đánh không hiện số lá');
    await host.click('#a-play');
    await host.waitForTimeout(300);
    const st = await host.evaluate(() => ({ p: window.__nou.room.state.pending, n: window.__nou.room.state.players[0].hand.length }));
    expect(st.p === 4 && st.n === 1, `mong +4 và còn 1 lá, thực tế +${st.p}, ${st.n} lá`);
  });

  await scenario('2 lá Đảo chiều cùng màu: được đánh tiếp, chiều giữ nguyên', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    await rig(host, `s.turn = 0; s.dir = 1; s.pending = 0; s.pendingChain = []; s.drawn = null; s.color = 'y'; s.discard.push({ id: 9300, c: 'y', v: '8' });
      s.players[0].hand = [{ id: 9301, c: 'y', v: 'rev' }, { id: 9302, c: 'y', v: 'rev' }, { id: 9303, c: 'y', v: '4' }, { id: 9304, c: 'b', v: '4' }];`);
    await tap(host, 9301); await tap(host, 9302); await tap(host, 9301);
    await host.waitForTimeout(300);
    const st = await host.evaluate(() => { const s = window.__nou.room.state; return { turn: s.players[s.turn].id, dir: s.dir }; });
    expect(st.turn === 'h' && st.dir === 1, `phải tới lượt chủ phòng lần nữa, thực tế ${JSON.stringify(st)}`);
    expect(await host.isVisible('#hand .hc.ok'), 'lượt thêm nhưng không có lá nào sáng');
  });

  await scenario('Lá +10 và nhiều lá +4: bắt buộc chọn 1 màu', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    await rig(host, `s.turn = 0; s.pending = 0; s.pendingChain = []; s.drawn = null; s.color = 'r'; s.discard.push({ id: 9400, c: 'r', v: '2' });
      s.players[0].hand = [{ id: 9401, c: 'w', v: 'd4' }, { id: 9402, c: 'w', v: 'd4' }, { id: 9403, c: 'w', v: 'd10' }, { id: 9404, c: 'b', v: '1' }];`);
    await tap(host, 9401); await tap(host, 9402); await host.click('#a-play');
    await host.waitForSelector('.color-pick');
    expect((await host.textContent('.sheet h2')).includes('2 lá'), 'bảng chọn màu không nói rõ số lá');
    await host.click('.color-pick [data-c="b"]');
    await host.waitForTimeout(300);
    const st = await host.evaluate(() => ({ p: window.__nou.room.state.pending, c: window.__nou.room.state.color }));
    expect(st.p === 8 && st.c === 'b', `mong +8 màu b, thực tế ${JSON.stringify(st)}`);
  });

  await scenario('Lá 0: chọn người và đổi cả tay bài; lá 7 không đổi bài', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    await rig(host, `s.turn = 0; s.pending = 0; s.pendingChain = []; s.drawn = null; s.color = 'r'; s.discard.push({ id: 9500, c: 'r', v: '5' });
      s.players[0].hand = [{ id: 9501, c: 'r', v: '0' }, { id: 9502, c: 'y', v: '1' }, { id: 9503, c: 'y', v: '2' }];
      s.players[2].hand = s.players[2].hand.slice(0, 6);`);
    const target = await host.evaluate(() => window.__nou.room.state.players[2].id);
    await tap(host, 9501); await tap(host, 9501);
    await host.waitForSelector('.target-pick');
    await host.click(`.target-pick [data-t="${target}"]`);
    await host.waitForTimeout(300);
    const n = await host.evaluate(() => window.__nou.room.state.players.map((p) => p.hand.length));
    expect(n[0] === 6 && n[2] === 2, `đổi bài sai: ${n}`);
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'r'; s.discard.push({ id: 9510, c: 'r', v: '5' });
      s.players[0].hand = [{ id: 9511, c: 'r', v: '7' }, { id: 9512, c: 'y', v: '1' }];`);
    const before = await host.evaluate(() => window.__nou.room.state.players.map((p) => p.hand.length));
    await tap(host, 9511); await tap(host, 9511);
    await host.waitForTimeout(300);
    expect(!(await host.isVisible('.target-pick')), 'lá 7 không được hỏi đổi bài');
    const after = await host.evaluate(() => window.__nou.room.state.players.map((p) => p.hand.length));
    expect(after[1] === before[1] && after[2] === before[2], 'lá 7 làm thay đổi bài người khác');
  });

  await scenario('Quên báo NoU: khách bấm BẮT! → chủ phòng +2', async (page) => {
    const { host, guest } = await createRoom(page, { bots: 1, guest: true });
    await start(host, guest);
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'b'; s.discard.push({ id: 9600, c: 'b', v: '3' });
      s.players[0].hand = [{ id: 9601, c: 'b', v: '9' }, { id: 9602, c: 'y', v: '1' }]; s.players[0].armed = false;`);
    await tap(host, 9601); await tap(host, 9601);
    await guest.waitForSelector('.catch-btn', { timeout: 3000 });
    await guest.click('.catch-btn', { force: true }); // nút nhấp nháy liên tục nên không bao giờ "đứng yên"
    await host.waitForTimeout(400);
    expect((await handLen(host)) === 3, `bị bắt phải còn 3 lá, thực tế ${await handLen(host)}`);
  });

  await scenario('Khách không nhìn thấy bài người khác', async (page) => {
    const { host, guest } = await createRoom(page, { bots: 1, guest: true });
    await start(host, guest);
    const v = await guest.evaluate(() => window.__nou.view);
    expect(v.players.every((p) => p.hand === undefined), 'view của khách chứa bài người khác');
    expect(v.hand.length === 7, 'khách không thấy bài của mình');
  });

  await scenario('Chủ phòng đổi luật/sân → khách thấy ngay', async (page) => {
    const host = await page('host');
    await host.goto(BASE + '/?net=local&debug=1');
    await host.fill('#nm', 'Chủ'); await host.click('#create');
    await host.waitForSelector('.room-code .code');
    const code = (await host.textContent('.room-code .code')).trim();
    const guest = await page('guest');
    await guest.goto(BASE + '/?net=local&debug=1');
    await guest.fill('#nm', 'Khách'); await guest.fill('#code', code); await guest.click('#join');
    await guest.waitForSelector('.seat-list');
    await host.click('[data-rule="multi"]');
    await host.click('.arena-card[data-arena="sky"]');
    await guest.waitForFunction(() => !document.querySelector('[data-rule="multi"]').checked && document.querySelector('.arena-card[data-arena="sky"]').getAttribute('aria-checked') === 'true', null, { timeout: 3000 });
    expect(await guest.isDisabled('[data-rule="stack"]'), 'khách sửa được luật');
  });

  await scenario('Thắng ván: hiện bảng kết quả, nhạc, chơi ván mới', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'b'; s.discard.push({ id: 9700, c: 'b', v: '1' });
      s.players[0].hand = [{ id: 9701, c: 'b', v: '7' }]; s.players[0].safe = true;`);
    await tap(host, 9701); await tap(host, 9701);
    await host.waitForSelector('.result-sheet', { timeout: 4000 });
    expect((await host.textContent('.res-hero h2')).includes('Bạn thắng'), 'không báo thắng');
    expect((await host.$$('.rank li')).length === 3, 'bảng điểm phải có 3 người');
    expect(await host.isVisible('.rank li.win .chip-av'), 'thiếu ảnh đại diện người thắng');
    await host.click('#again');
    await host.waitForTimeout(500);
    expect((await host.evaluate(() => window.__nou.room.state.phase)) === 'play', 'không mở được ván mới');
  });

  await scenario('2 lá +4: chạm nhãn "+ Kèm" và nút "Kèm hết" đều đánh kèm được; nhãn không bị cắt', async (page) => {
    const { host } = await createRoom(page, { bots: 2 });
    await start(host);
    const setup = `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'r'; s.discard.push({ id: 9850, c: 'r', v: '5' });
      s.players[0].hand = [{ id: 9851, c: 'w', v: 'd4' }, { id: 9852, c: 'w', v: 'd4' }, { id: 9853, c: 'b', v: '3' }, { id: 9854, c: 'g', v: '1' }, { id: 9855, c: 'y', v: '2' }];`;
    await rig(host, setup);
    await tap(host, 9851);
    await host.waitForTimeout(250);
    const clip = await host.evaluate(() => [...document.querySelectorAll('#tips .tip')].map((t) => { const r = t.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === t; }));
    expect(clip.length === 2 && clip.every(Boolean), `nhãn bị cắt/che: ${clip}`);
    // chạm thẳng vào nhãn "+ Kèm"
    const tip = await host.evaluate(() => { const r = document.querySelector(`#tips .tip[data-id="${document.querySelector('#hand .hc.mate').parentElement.dataset.id}"]`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await host.mouse.click(tip.x, tip.y);
    await host.waitForTimeout(200);
    expect((await host.evaluate(() => document.querySelectorAll('#hand .hc.sel').length)) === 2, 'chạm nhãn "+ Kèm" không chọn kèm được');
    await host.click('#a-play');
    await host.click('.color-pick button');
    await host.waitForTimeout(400);
    expect((await host.evaluate(() => window.__nou.room.state.pending)) === 8, 'đánh 2 lá +4 phải thành +8');
    // nút Kèm hết
    await rig(host, setup);
    await tap(host, 9851);
    await host.click('#a-all');
    await host.click('#a-play');
    await host.click('.color-pick button');
    await host.waitForTimeout(400);
    expect((await host.evaluate(() => window.__nou.room.state.pending)) === 8, 'nút Kèm hết + Đánh phải thành +8');
  });

  await scenario('Bảng Chat nhanh / Chọn màu có nút X để đóng (và không đánh bài khi đóng)', async (page) => {
    const { host } = await createRoom(page, { bots: 1 });
    await start(host);
    await host.click('#b-chat');
    await host.waitForSelector('.overlay .sheet-x');
    await host.click('.overlay .sheet-x');
    expect(!(await host.$('.overlay')), 'bấm X mà bảng chat không đóng');
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'r'; s.discard.push({ id: 9870, c: 'r', v: '5' });
      s.players[0].hand = [{ id: 9871, c: 'w', v: 'wild' }, { id: 9872, c: 'b', v: '3' }];`);
    await tap(host, 9871); await tap(host, 9871);
    await host.waitForSelector('.color-pick');
    await host.click('.overlay .sheet-x');
    await host.waitForTimeout(300);
    expect(!(await host.$('.overlay')), 'bấm X mà bảng chọn màu không đóng');
    expect((await handLen(host)) === 2, 'đóng bảng chọn màu mà lá vẫn bị đánh');
  });

  await scenario('Nhạc nền: chạm lần đầu thì phát, vào ván đổi bài ngẫu nhiên, thắng thì nhường nhạc thắng, nút tắt/bật', async (page) => {
    const host = await page('host');
    await host.goto(BASE + '/?net=local&debug=1');
    await host.fill('#nm', 'Chủ'); // lần chạm đầu tiên
    await host.click('.tagline');
    await host.waitForTimeout(600);
    const home = await host.evaluate(() => ({ els: [...document.querySelectorAll('audio')].length, t: window.__nou ? window.__nou.bgm.track : null }));
    await host.click('#solo');
    await host.waitForSelector('.game');
    await host.waitForTimeout(800);
    const b = () => host.evaluate(() => ({ track: window.__nou.bgm.track, playing: window.__nou.bgm.playing }));
    const g1 = await b();
    expect(g1.track >= 1 && g1.track <= 5, `vào ván phải có bài nền (track=${g1.track})`);
    expect(g1.playing, 'nhạc nền không phát trong ván');
    const ok = await host.evaluate(async () => (await fetch(`assets/music/${window.__nou.bgm.track}.mp3`, { method: 'HEAD' })).ok);
    expect(ok, 'file nhạc không tải được');
    // tắt rồi bật lại
    await host.click('#b-music');
    await host.waitForTimeout(200);
    expect(!(await b()).playing, 'bấm tắt mà nhạc nền vẫn phát');
    await host.click('#b-music');
    await host.waitForTimeout(400);
    expect((await b()).playing, 'bấm bật mà nhạc nền không phát lại');
    // thắng ván → nhạc nền dừng
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'b'; s.discard.push({ id: 9890, c: 'b', v: '1' });
      s.players[0].hand = [{ id: 9891, c: 'b', v: '7' }]; s.players[0].safe = true;`);
    await tap(host, 9891); await tap(host, 9891);
    await host.waitForSelector('.result-sheet', { timeout: 4000 });
    await host.waitForTimeout(500);
    expect(!(await b()).playing, 'kết thúc ván mà nhạc nền vẫn phát đè nhạc thắng');
    const before = (await b()).track;
    await host.click('#again');
    await host.waitForTimeout(900);
    const g2 = await b();
    expect(g2.playing && g2.track !== before, `ván mới phải đổi bài khác (cũ ${before}, mới ${g2.track}, phát ${g2.playing})`);
    void home;
  });

  await scenario('Sân Noel: tuần lộc, tuyết, không còn nhật ký ván, icon SVG', async (page) => {
    const { host } = await createRoom(page, { bots: 1, rules: { arena: 'noel' } });
    await start(host);
    expect((await host.evaluate(() => document.body.dataset.arena)) === 'noel', 'body không ở sân noel');
    expect(!!(await host.$('#beast-art svg[data-b="noel"]')), 'thiếu tuần lộc');
    expect(!(await host.$('#b-log')), 'nút nhật ký ván vẫn còn');
    expect((await host.$$('.topbar .btn svg.ic')).length >= 4, 'topbar thiếu icon SVG');
    const emo = await host.evaluate(() => /\p{Extended_Pictographic}/u.test(document.querySelector('.topbar').textContent + document.querySelector('#opps').textContent));
    expect(!emo, 'topbar/ghế còn emoji');
  });

  await scenario('Rút bài: lá bay vào đúng khe và hiện ra sau khi bay', async (page) => {
    const { host } = await createRoom(page, { bots: 1 });
    await start(host);
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'g'; s.discard.push({ id: 9800, c: 'g', v: '5' });
      s.players[0].hand = [{ id: 9801, c: 'r', v: '1' }, { id: 9802, c: 'b', v: '2' }];
      s.deck.push({ id: 9809, c: 'y', v: '8' });`);
    await host.click('#a-draw');
    await host.waitForTimeout(120);
    const mid = await host.evaluate(() => ({ hidden: !!document.querySelector('#hand .slot[data-id="9809"] .hc.incoming'), flyers: document.querySelectorAll('#fx-layer .flyer').length }));
    expect(mid.hidden && mid.flyers >= 1, `lá mới phải ẩn trong lúc bay (${JSON.stringify(mid)})`);
    await host.waitForTimeout(1200);
    const end = await host.evaluate(() => {
      const b = document.querySelector('#hand .slot[data-id="9809"] .hc');
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width * 0.9, r.top + r.height * 0.5);
      return { hidden: b.classList.contains('incoming'), visible: getComputedStyle(b).visibility, onTop: !!hit && b.contains(hit) };
    });
    expect(!end.hidden && end.visible === 'visible' && end.onTop, `sau khi bay lá phải hiện ra (${JSON.stringify(end)})`);
  });

  await scenario('Mobile 390×844: bảng kết quả gọn, không tràn ngang', async (page) => {
    const { host } = await createRoom(page, { bots: 3 });
    await host.setViewportSize({ width: 390, height: 844 });
    await start(host);
    await rig(host, `s.turn = 0; s.pending = 0; s.drawn = null; s.color = 'b'; s.discard.push({ id: 9900, c: 'b', v: '1' });
      s.players[0].hand = [{ id: 9901, c: 'b', v: '7' }]; s.players[0].safe = true;
      s.players[1].hand = Array.from({ length: 18 }, (_, i) => ({ id: 9910 + i, c: 'r', v: String(i % 10) }));`);
    await tap(host, 9901); await tap(host, 9901);
    await host.waitForSelector('.result-sheet', { timeout: 4000 });
    await host.waitForTimeout(400);
    const m = await host.evaluate(() => {
      const sh = document.querySelector('.result-sheet').getBoundingClientRect();
      return { w: sh.width, bottom: sh.bottom, more: !!document.querySelector('.mini-hand .more'), sx: document.documentElement.scrollWidth };
    });
    expect(m.w <= 390 && m.sx <= 390, `tràn ngang: ${JSON.stringify(m)}`);
    expect(Math.abs(m.bottom - 844) < 2, `bảng kết quả phải là bottom sheet (${m.bottom})`);
    expect(m.more, 'tay 18 lá phải rút gọn "+N"');
    expect(await host.isVisible('#again'), 'nút ván mới không thấy');
  });

  await scenario('Chơi trọn 1 ván 2 người + bot qua giao diện, không lỗi JS', async (page) => {
    const { host, guest } = await createRoom(page, { bots: 1, guest: true, rules: { arena: 'volcano', handSize: 5 } });
    await start(host, guest);
    let done = false;
    for (let i = 0; i < 250 && !done; i++) {
      for (const p of [host, guest]) {
        if (await p.$('.result-sheet')) { done = true; break; }
        const v = await p.evaluate(() => window.__nou.view);
        if (v.phase !== 'play' || v.turn !== v.you) continue;
        await p.keyboard.press('Escape'); // bỏ lá đang nhấc dở (nếu lượt trước bị chen ngang)
        const okId = await p.evaluate(() => { const b = document.querySelector('#hand .hc.ok'); return b && b.parentElement.dataset.id; });
        if (okId) {
          await tapSel(p, `#hand .slot[data-id="${okId}"] .hc`);
          const s = await p.$('#a-play'); if (s) await s.click();
          const cp = await p.$('.color-pick button'); if (cp) await cp.click();
          const tp = await p.$('.target-pick button'); if (tp) await tp.click();
        } else {
          const d = await p.$('#a-draw'); if (d) await d.click();
          const ps = await p.$('#a-pass'); if (ps) await ps.click();
        }
      }
      await host.waitForTimeout(350);
    }
    if (!done) {
      const dump = await host.evaluate(() => { const s = window.__nou.room.state; return JSON.stringify({ phase: s.phase, turn: s.turn, pending: s.pending, drawn: s.drawn, deck: s.deck.length, hands: s.players.map((p) => p.hand.length), last: s.events.slice(-6).map((e) => e.type + ':' + e.pid) }); });
      const ui = await Promise.all([host, guest].map((p) => p.evaluate(() => ({ v: { turn: window.__nou.view.turn, you: window.__nou.view.you, playable: window.__nou.view.playable, drawn: window.__nou.view.drawn }, actions: document.querySelector('#actions') && document.querySelector('#actions').innerText, ok: document.querySelectorAll('#hand .hc.ok').length, sel: document.querySelectorAll('#hand .hc.sel').length, overlay: !!document.querySelector('.overlay') }))));
      throw new Error(`ván không kết thúc sau 250 vòng: ${dump} ${JSON.stringify(ui)}`);
    }
  });

  await browser.close();
  srv.close();
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} kịch bản đạt`);
  process.exit(fail.length ? 1 : 0);
})();
